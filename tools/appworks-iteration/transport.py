"""Git transport and recovery. No blind retry of a commit or a previously accepted ref."""
import re
import subprocess as sp
from pathlib import Path
from runtime import ROOT, DATA, Unsafe, control, now, read
from commands import REFS, Temporary, git, remote, execute, workspace, read_refs


def permission(session):
    session.guard()
    if session.state.get("version") == 2:
        from policy import check
        from orders import table
        check(session.state, table())
    if control() != "READY" or git("branch", "--show-current") != "main":
        raise Unsafe("write-not-current")


def revision(base, current, tree):
    """Only a direct child with the verified tree can be our interrupted commit."""
    if current == base:
        return None
    if git("show", "-s", "--format=%P %T", current).split() != [base, tree]:
        raise Unsafe("ambiguous-commit")
    return current


def missing_refs(current, heads):
    pending = []
    for name in REFS:
        if heads[name] == current:
            continue
        if sp.run(["git", "merge-base", "--is-ancestor", heads[name], current],
                  cwd=ROOT, capture_output=True, creationflags=sp.CREATE_NO_WINDOW).returncode:
            raise Unsafe("not-fast-forward-" + name)
        pending.append(name)
    return pending


def publish(session, current):
    refs = read_refs(remote, lambda done: session.update(remotes=done))
    for name in missing_refs(current, refs):
        permission(session)
        if git("rev-parse", "HEAD") != current:
            raise Unsafe("head-drift")
        session.checkpoint("before-push-" + name, "read-" + name, status="DELIVERING")
        if remote(name) != refs[name]:
            raise Unsafe("remote-drift-" + name)
        code, _, _ = execute(session, ["git", "push", name, current + ":refs/heads/" + REFS[name]])
        refs[name] = remote(name)
        if refs[name] != current:
            session.update(remotes=dict(refs))
            if code:
                raise Temporary("push-" + name)
            raise Unsafe("unconfirmed-" + name)
        session.checkpoint("pushed-" + name, "reconcile-remotes", remotes=dict(refs))
    actual = read_refs(remote)
    if set(actual.values()) != {current} or git("rev-parse", "HEAD") != current:
        raise Unsafe("final-readback")
    session.checkpoint("readback", "record-handoff", remotes=actual,
                       lastDelivery={"head": current, "at": now().isoformat(), "order": session.state["order"]})

def staged_blobs(session, base, paths, patch):
    """Apply the identical patch to a disposable index to know expected blobs before touching main."""
    import os
    import tempfile
    with tempfile.TemporaryDirectory(dir=session.folder, prefix="stage-") as scratch:
        env = dict(os.environ, GIT_INDEX_FILE=str(Path(scratch) / "index"))
        def isolated(args, data=b""):
            code, out, _ = execute(session, ["git", *args], data, env=env)
            if code:
                raise Unsafe("isolated-stage")
            return out.decode("utf8").strip()
        isolated(["read-tree", base["head"]])
        isolated(["apply", "--cached", "-"], patch)
        return {name: isolated(["rev-parse", ":" + name]) for name in paths}


def verify_index(staged, expected):
    for path in staged:
        if git("rev-parse", ":" + path) != expected[path]:
            raise Unsafe("staging-index-drift")


def stage(session, base, candidate, paths, shared):
    """Never absorb previous edits. Shared Markdown gets only a clean, context-checked delta."""
    import difflib
    if workspace() != candidate or base["head"] != candidate["head"] or git("diff", "--cached", "--name-only"):
        raise Unsafe("prepare-drift")
    ordinary = []
    changes = []
    for path in paths:
        if path not in base["changes"]:
            ordinary.append(path)
            continue
        if path not in shared or not path.endswith(".md"):
            raise Unsafe("overlapping-source")
        before = shared[path].decode("utf-8").replace("\r\n", "\n")
        after = (ROOT / path).read_text("utf-8")
        changes.extend(difflib.unified_diff(before.splitlines(True), after.splitlines(True),
                                             "a/" + path, "b/" + path, n=3))
    patch = "".join(changes).encode()
    if patch:
        permission(session)
        if execute(session, ["git", "apply", "--check", "--cached", "-"], patch)[0]:
            raise Unsafe("shared-hunk-not-isolated")
    permission(session)
    # Record the target blobs before the first index mutation. An interrupted add
    # is recoverable without clearing or restoring the user's index.
    partial = staged_blobs(session, base, shared, patch) if patch else {}
    hashes = {path: git("hash-object", "--", path) if (ROOT / path).is_file() else None for path in paths}
    session.checkpoint("before-stage", "inspect-index", status="DELIVERING", staging=hashes, sharedIndex=partial)
    if patch:
        permission(session)
        if execute(session, ["git", "apply", "--cached", "-"], patch)[0]:
            raise Unsafe("shared-hunk-conflict")
    if ordinary:
        permission(session)
        if execute(session, ["git", "--literal-pathspecs", "add", "--", *ordinary])[0]:
            raise Unsafe("stage-failed")
    return finish_stage(session, base, paths)


def resume_stage(session):
    state = session.state
    permission(session)
    base = state["baseline"]
    targets = state["staging"]
    if (ROOT / ".git/index.lock").exists():
        raise Temporary("git-in-use")
    if git("rev-parse", "HEAD") != base["head"]:
        raise Unsafe("staging-head-drift")
    staged = set(git("-c", "core.quotepath=false", "diff", "--cached", "--no-renames",
                     "--name-only", "-z").strip("\0").split("\0")) - {""}
    if not targets or not staged <= targets.keys():
        raise Unsafe("ambiguous-index")
    partial = state.get("sharedIndex", {})
    for path, expected in targets.items():
        present = (ROOT / path).is_file()
        if (git("hash-object", "--", path) if present else None) != expected:
            raise Unsafe("staging-content-drift")
        if path in staged and path not in partial and git("--literal-pathspecs", "diff", "--name-only", "--", path):
            raise Unsafe("staging-index-drift")
    if partial:
        if not partial.keys() & staged and not staged:
            from delivery import original_notes
            current = workspace()
            return stage(session, base, current, state["files"], original_notes(state, current))
        if not partial.keys() <= staged:
            raise Unsafe("incomplete-shared-index")
        verify_index(partial.keys(), partial)
    missing = sorted(targets.keys() - staged)
    if missing:
        permission(session)
        if execute(session, ["git", "--literal-pathspecs", "add", "--", *missing])[0]:
            raise Unsafe("stage-failed")
    return finish_stage(session, base, state["files"])


def finish_stage(session, base, paths):
    actual = git("-c", "core.quotepath=false", "diff", "--cached", "--no-renames", "--name-only", "-z")
    if sorted(actual.strip("\0").split("\0")) != sorted(paths):
        raise Unsafe("unexpected-index")
    expected = {**session.state["staging"], **session.state.get("sharedIndex", {})}
    verify_index([path for path in paths if expected[path] is not None], expected)
    if execute(session, ["git", "diff", "--cached", "--check"])[0]:
        raise Unsafe("patch-check")
    permission(session)
    tree = git("write-tree")
    session.checkpoint("before-commit", "reconcile-head",
                       staging=None, sharedIndex={}, pending=dict(head=base["head"], tree=tree, message=session.state["message"]))
    return commit(session)


def commit(session):
    expected = session.state["pending"]
    current = revision(expected["head"], git("rev-parse", "HEAD"), expected["tree"])
    if current is None:
        permission(session)
        if git("write-tree") != expected["tree"]:
            raise Unsafe("candidate-tree-changed")
        code, _, _ = execute(session, ["git", "commit", "-m", expected["message"]])
        current = revision(expected["head"], git("rev-parse", "HEAD"), expected["tree"])
        if current is None:
            raise Unsafe("commit-unconfirmed-" + str(code))
    if "localHead" in session.state:
        update = local_revision(session.state, expected, current)
        session.checkpoint("committed", "record-local-order", commit=current, **update)
    else:
        session.checkpoint("committed", "read-before-push", commit=current)
        publish(session, current)
    return current


def local_revision(state, expected, current):
    """A pending tree may reach HEAD before its checkpoint. Append the verified child only once."""
    backlog = state["outbox"]
    if state["localHead"] == current:
        if not backlog or backlog[-1]["head"] != current or backlog[-1]["tree"] != expected["tree"]:
            raise Unsafe("unowned-local-commit")
        return {}
    parent = state["localHead"]
    if parent != expected["head"] or revision(parent, current, expected["tree"]) != current:
        raise Unsafe("local-chain-drift")
    item = dict(parent=parent, head=current, tree=expected["tree"], message=expected["message"],
                order=state["order"], confirmed={}, generation=state["generation"])
    return dict(localHead=current, outbox=[*backlog, item])


def due(state):
    """A remote backoff never delays the next local order."""
    from datetime import datetime
    for name in ("origin", "github", "gitlab"):
        wait = state.get("remoteWait", {}).get(name)
        if wait and (not wait["retry"] or datetime.fromisoformat(wait["retry"]) > now()):
            continue
        if any(name not in item["confirmed"] for item in state.get("outbox", [])):
            yield name


def verify_lineage(state):
    parent = state["lastDelivery"]["head"]
    tip = state["localHead"]
    if git("rev-parse", "HEAD") != tip:
        raise Unsafe("unowned-local-head")
    chain = []
    for item in state["outbox"]:
        if item["parent"] != parent or any(value["head"] != item["head"] for value in item["confirmed"].values()):
            raise Unsafe("outbox-drift")
        chain.append(" ".join([item["head"], parent, item["tree"]]))
        parent = item["head"]
    if (parent != tip or git("log", "--reverse", "--first-parent", "--format=%H %P %T",
                              state["lastDelivery"]["head"] + ".." + tip).splitlines() != chain):
        raise Unsafe("outbox-history")


def bounded_transfer(session, argv, seconds=45):
    """A private nested Windows job owns only this transfer and its network helpers."""
    import sys
    from runtime import HERE
    wrapper = """
import subprocess, sys
sys.path.insert(0, sys.argv[1])
from runtime import own_process_tree, control
own_process_tree()
if control() != 'READY':
    sys.exit(126)
try:
    result = subprocess.run(sys.argv[3:], timeout=float(sys.argv[2]), stdin=subprocess.DEVNULL,
                            creationflags=subprocess.CREATE_NO_WINDOW)
    sys.exit(result.returncode)
except subprocess.TimeoutExpired:
    sys.exit(124)
"""
    code, _, _ = execute(session, [sys.executable, "-B", "-c", wrapper, str(HERE), str(seconds), *argv])
    if control() != "READY":
        raise Unsafe("manual-control")
    if code == 124:
        raise Temporary("push-timeout")
    return code


def reconcile_ref(session, name, item):
    """Read a previously unknown result first. Only the exact recorded parent can be advanced."""
    state = session.state
    target = item["head"]
    actual = remote(name)
    session.update(remotes={**state["remotes"], name: actual})
    if actual == target:
        return
    if actual != item["parent"]:
        raise Unsafe("remote-drift-" + name)
    permission(session)
    if git("rev-parse", "HEAD") != state["localHead"]:
        raise Unsafe("head-drift")
    session.update(remoteIntent={**state.get("remoteIntent", {}), name: target})
    code = bounded_transfer(session, ["git", "push", name, target + ":refs/heads/" + REFS[name]])
    actual = remote(name)
    session.update(remotes={**state["remotes"], name: actual})
    if actual != target:
        if actual == item["parent"] and code:
            raise Temporary("push-" + name)
        raise Unsafe("remote-drift-" + name)


def flush(session):
    """Durable per-ref readback. No second executor, alternate branch or unverified push."""
    from commands import backoff
    state = session.state
    if not state.get("outbox") or state.get("pending") or state.get("staging") is not None:
        return
    verify_lineage(state)
    for name in list(due(state)):
        for index, item in enumerate(state["outbox"]):
            if name in item["confirmed"]:
                continue
            waits = dict(state.get("remoteWait", {}))
            try:
                reconcile_ref(session, name, item)
            except (Temporary, Unsafe) as error:
                if isinstance(error, Unsafe) and str(error) not in ("remote-drift-" + name, "remote-ref-" + name):
                    raise
                count = waits.get(name, {}).get("failures", 0)
                retry = backoff(count, error) if isinstance(error, Temporary) else None
                waits[name] = dict(failures=count+1, retry=retry, target=item["head"],
                                   error=error.reason if retry else str(error))
                session.update(remoteWait=waits)
                if not retry or count >= 2:
                    session.alert("remote-" + name)
                break
            waits.pop(name, None)
            record = dict(head=item["head"], at=now().isoformat())
            queue = list(state["outbox"])
            queue[index] = dict(item, confirmed={**item["confirmed"], name: record})
            intents = dict(state.get("remoteIntent", {}))
            intents.pop(name, None)
            session.update(outbox=queue, remoteWait=waits, remoteIntent=intents)
            session.resolved("remote-" + name)
    while state["outbox"] and state["outbox"][0]["confirmed"].keys() == REFS.keys():
        item = state["outbox"][0]
        receipt = dict(head=item["head"], at=now().isoformat(), order=item["order"], refs=item["confirmed"])
        session.update(lastDelivery=receipt, outbox=state["outbox"][1:],
                       deliveryReceipts={**state.get("deliveryReceipts", {}), item["head"]: receipt})
