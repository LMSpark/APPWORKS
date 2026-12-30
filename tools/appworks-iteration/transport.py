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
    session.checkpoint("committed", "read-before-push", commit=current)
    publish(session, current)
    return current
