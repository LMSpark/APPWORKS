"""Evidence-aware one-shot verification. Success is tied to the exact input fingerprint."""
from pathlib import Path
import os
import re
import sys
from time import monotonic
from runtime import HERE, ROOT, Unsafe, digest, now, read, DATA
from commands import execute, workspace

PLAN_CHECK = "notes/verify-appworks-plan-tree.md"


def command(name):
    tools = read(DATA / "paths.json")
    pnpm = [tools["node"], tools["pnpm"]]
    if name == "tree":
        text = (ROOT / PLAN_CHECK).read_text("utf-8")
        code = re.search(r"^" + chr(96)*3 + r"js\n(.*?)\n" + chr(96)*3 + r"[ \t]*$", text, re.M | re.S)
        if not code:
            raise Unsafe("no-tree-check")
        return [tools["node"], "--input-type=module", "-"], code[1].encode()
    if name == "controller":
        return [sys.executable, "-B", str(HERE / "test_recovery.py"), "-v"], b""
    if name in {"typecheck", "verify", "test:run", "verify:docs", "build", "verify:dist",
                "generate:class-model-surface", "verify:class-model", "verify:lowcode-contracts"}:
        return pnpm + ["run", name], b""
    match = re.fullmatch(r"(@spark-appworks/[a-z0-9-]+) (typecheck|test:run|lint)", name)
    if match:
        package, script = match.groups()
        manifest = read(ROOT / "packages" / package.split("/")[1] / "package.json")
        if manifest["name"] != package or script not in manifest["scripts"]:
            raise Unsafe("missing-package-script")
        return pnpm + ["--filter", package, "run", script], b""
    kind, *files = name.split()
    if kind == "cross" and len(files) != 2:
        raise Unsafe("invalid-pair")
    if kind not in ("focused", "cross") or not files:
        raise Unsafe("missing-targets")
    for file in files:
        if (not re.fullmatch(r"(?:src|packages|tests)/[\w./-]+\.test\.ts", file)
                or not (ROOT / file).is_file() or not (ROOT / file).resolve().is_relative_to(ROOT)):
            raise Unsafe("unsafe-target")
    return pnpm + (["exec", "vitest", "run"] if kind == "focused" else ["run", "verify:cross-layer"]) + files, b""


def fingerprint(snapshot, env):
    return digest(repr((snapshot["head"], snapshot["fingerprint"], sorted(env.items()))).encode())


def failed_vitest(text):
    """Keep Vitest file, position and count data only. Never store assertions or case names."""
    paths = r"(?:tests|src|packages)/[\w./-]+\.test\.[cm]?[jt]sx?"
    files = []
    for path in re.findall(r"(?m)^[ \t]*FAIL[ \t]+(" + paths + r")(?=\s|$)", text.replace("\\", "/")):
        if ".." not in Path(path).parts and path not in files and len(files) < 40:
            files.append(path)
    positions = []
    for path, loc in re.findall(r"(?<![\w./-])(" + paths + r")(:\d+:\d+)\b", text.replace("\\", "/")):
        if path in files and len(positions) < 40:
            positions.append(path + loc)
    totals = {}
    for label, key in (("Test Files", "files"), ("Tests", "tests")):
        result = re.search(r"(?m)^[ \t]*" + label + r"\s+(\d+) failed(?:\s*\|\s*(\d+) passed)?[^\n]*?\((\d+)\)", text)
        if result:
            totals[key] = [int(n or 0) for n in result.groups()]
    limits = re.findall(r"Test timed out in (\d+)ms", text)
    return dict(failedFiles=files, positions=positions, totals=totals,
                timeoutMs=sorted({int(n) for n in limits}))


def failed_rule(text, scripts):
    """Record only the last recognized command in the repository's sequential root check."""
    names = set()
    for suite in ("verify", "verify:rules"):
        for entry in scripts.get(suite, "").split(" && "):
            match = re.fullmatch(r"pnpm run ((?:verify:[a-z0-9-]+|typecheck|lint))", entry)
            if match and match[1] in scripts:
                names.add(match[1])
    latest = None
    for line in text.splitlines():
        if not line.startswith(("$ ", "> ")):
            continue
        command = line[2:].strip()
        for name in names:
            if command == scripts[name] or command == "pnpm run " + name:
                latest = name
    return latest


def compiler_inputs():
    """Include the actual compiler installations, manifests, lock files and project settings."""
    names = ["package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml", "node_modules/.pnpm/lock.yaml",
             "node_modules/typescript/package.json", "node_modules/vue-tsc/package.json",
             "node_modules/@vue/language-core/package.json"]
    for pattern in ("tsconfig*.json", "packages/*/tsconfig*.json", "packages/*/package.json"):
        names.extend(path.relative_to(ROOT).as_posix() for path in ROOT.glob(pattern))
    files = [(name, digest((ROOT/name).read_bytes()) if (ROOT/name).is_file() else None)
             for name in sorted(set(names))]
    return digest(repr(files).encode())


def phase_compiles(scripts=None):
    chain = (scripts if scripts is not None else read(ROOT / "package.json")["scripts"]).get("verify", "").split(" && ")
    return "pnpm run typecheck" in chain and all(re.fullmatch(r"pnpm run [\w:-]+", step) for step in chain)


def compile_scope(state, name, snapshot):
    """Require the changed program and its actual test entry points in the correct project."""
    if name == "verify":
        if not phase_compiles():
            return None
    elif name != "typecheck" and not name.endswith(" typecheck"):
        return None
    project = name.split()[0].split("/")[-1] if name.startswith("@") else "root"
    inputs = set()
    if state.get("work") != "baseline":
        # A separately verified, unchanged SDK study is outside the frontend projects.
        # Keep it in the workspace fingerprint and always include explicit consumers.
        base = state.get("baseline") or {}
        independent = base.get("changes", {})
        assigned = set(state.get("files", []))
        move = state.get("researchMove") or {}
        evidence = {}
        if (move.get("source") == "notes/research-spark-data-sdk/"
                and move.get("target") == "notes/evidence/spark-data-sdk/"):
            evidence = {move["target"] + name: value for name, value in move.get("hashes", {}).items()
                        if name in ("contracts.ts", "local.ts", "prototype.ts")}
        for path, value in snapshot.get("changes", {}).items():
            research = (evidence.get(path) == value if move else path.startswith("notes/research-spark-data-sdk/"))
            if (research and path not in assigned
                    and path.endswith((".ts", ".tsx", ".mts", ".cts", ".vue"))
                    and snapshot.get("head") and snapshot["head"] == base.get("head")
                    and independent.get(path) == value and re.fullmatch("[0-9a-f]{64}", value)
                    and (ROOT / path).is_file() and digest((ROOT / path).read_bytes()) == value):
                from commands import git
                if git("ls-files", "--others", "--exclude-standard", "-z", "--", path) == path + "\0":
                    continue
            inputs.add(path)
        for gate in state.get("gates", []):
            if gate.startswith(("focused ", "cross ")):
                inputs.update(gate.split()[1:])
        if "test:run" in state.get("gates", []):
            for paths in state.get("phaseFiles", {}).values():
                inputs.update(paths)
            for entry in state.get("phaseChecks", {}).values():
                inputs.update(entry["consumers"])
    folder = "packages/" + project + "/"
    targets = sorted(p for p in inputs if p.endswith((".vue", ".ts", ".tsx", ".mts", ".cts"))
                     and snapshot.get("changes", {}).get(p) != "removed" and (ROOT / p).is_file()
                     and (p.startswith(folder) if project != "root" else
                          not p.startswith("packages/") or (p.startswith("packages/spark-component/src/tests/") and p.endswith(".typecheck.ts"))))
    return dict(project=project, targets=targets, compiler=compiler_inputs())


def collection(scope, output, result):
    """Read the compiler's own list. Entries in logs or same-named files do not count."""
    folder = ROOT if scope["project"] == "root" else ROOT / "packages" / scope["project"]
    files = set()
    for line in output.decode("utf8", "replace").splitlines():
        entry = line.strip().replace("\\", "/")
        if not entry.endswith((".ts", ".tsx", ".vue", ".mts", ".cts")) or "node_modules/" in entry:
            continue
        path = folder / entry
        if ".." in path.parts or not path.is_relative_to(ROOT) or not path.is_file():
            continue
        files.add(path.relative_to(ROOT).as_posix())
    prefix = (folder / "src").relative_to(ROOT).as_posix() + "/"
    total = sum(p.startswith(prefix) and not p.endswith((".d.ts", ".d.cts", ".d.mts"))
                and "/tests/" not in p and not p.endswith(".test.ts") for p in files)
    missing = sorted(set(scope["targets"]) - files)
    return dict(**scope, collected=len(files), production=total, filesHash=digest("\n".join(sorted(files)).encode()),
                missing=missing, exit=result)


def covers(proof, scope):
    detail = proof.get("collection") or {}
    return bool(detail.get("exit") == 0 and detail.get("production") and detail.get("missing") == []
                and all(detail.get(k) == v for k, v in scope.items()))


def check_tree(session, argv, data, snapshot):
    """Allow links to new files of this verified order only. Never touch the worktree index."""
    import tempfile
    state = session.state
    if (state.get("work") != "verify" or not state.get("files") or state["baseline"]["changes"]
            or not any(not p.endswith(".md") for p in state["files"])):
        return execute(session, argv, data)
    files = state["files"]
    if (snapshot != state["candidate"] or sorted(snapshot["changes"]) != sorted(files)
            or state["baseline"]["head"] != snapshot["head"] or os.environ.get("GIT_INDEX_FILE")):
        raise Unsafe("tree-index-scope")
    from commands import git
    new = git("ls-files", "--others", "--exclude-standard", "-z")
    if not new:
        return execute(session, argv, data)
    if not set(new.rstrip("\0").split("\0")) <= set(files):
        raise Unsafe("tree-index-scope")
    with tempfile.TemporaryDirectory(dir=session.folder, prefix="tree-index-") as folder:
        env = dict(os.environ, GIT_INDEX_FILE=str(Path(folder) / "index"))

        def isolated(*args):
            code, out, _ = execute(session, ["git", *args], env=env)
            if code:
                raise Unsafe("tree-index-failed")
            return out.decode("utf8")

        isolated("read-tree", snapshot["head"])
        isolated("--literal-pathspecs", "add", "--", *files)
        names = isolated("diff", "--cached", "--no-renames", "--name-only", "-z")
        if sorted(names.rstrip("\0").split("\0")) != sorted(files) or workspace() != snapshot:
            raise Unsafe("tree-index-drift")
        return execute(session, argv, data, env=env)


def check(session, name):
    state = session.state
    environment = state["environment"]
    options = {}
    if name == "test:run":
        # The limits belong only to this process, and form part of its proof.
        environment = {**environment, "VITEST_MAX_WORKERS": "4"}
        options["env"] = {**os.environ, "VITEST_MAX_WORKERS": environment["VITEST_MAX_WORKERS"]}
    snapshot = workspace()
    candidate = fingerprint(snapshot, environment)
    scope = compile_scope(state, name, snapshot)
    prior = state["verified"].get(name)
    vitest = name.startswith(("focused ", "cross ")) or name.endswith("test:run")
    if (prior and prior["candidate"] == candidate and prior["exit"] == 0
            and (not scope or covers(prior, scope))
            and (not vitest or (prior["counts"] and min(prior["counts"]) > 0))):
        return True
    argv, data = command(name)
    session.checkpoint("before:" + name, name, status="VERIFYING", activeGate=name)
    started, clock = now().isoformat(), monotonic()
    listing = None
    if name == "tree":
        code, output, err = check_tree(session, argv, data, snapshot)
    elif scope and name != "verify":
        code, output, err = execute(session, argv + ["--listFiles", "--pretty", "false"], data)
        listing = collection(scope, output, code)
    else:
        code, output, err = execute(session, argv, data, **options)
        if scope and not code:
            # verify already compiled. Only collect its project, never count this as a second compilation.
            if workspace() != snapshot:
                raise Unsafe("candidate-changed-during-test")
            collect, _ = command("typecheck")
            result, paths, _ = execute(session, collect + ["--listFilesOnly", "--pretty", "false"])
            listing = collection(scope, paths, result)
    elapsed = round(monotonic() - clock, 2)
    text = re.sub(r"\x1b\[[0-9;]*m", "", (output + b"\n" + err).decode("utf-8", "replace"))
    counts = [int(n) for n in re.findall(r"\bTests\s+(\d+)\s+passed", text)]
    if name.startswith("cross "):
        counts = [int(passed) for passed, total in re.findall(r"(\d+)/(\d+) passed", text) if passed == total]
        if len(counts) != 2:
            counts = []
    evidence = dict(candidate=candidate, at=now().isoformat(), started=started, seconds=elapsed, exit=code, counts=counts,
                    outputHash=digest(output + err))
    if name == "test:run":
        evidence["workerLimit"] = int(environment["VITEST_MAX_WORKERS"])
    if scope and scope["compiler"] != compiler_inputs():
        raise Unsafe("compile-input-drift")
    if listing:
        evidence["collection"] = listing
        if not code and not covers(evidence, scope):
            evidence.update(exit="not-collected", issues=["missing-compiler-targets"], failedFiles=listing["missing"])
            session.checkpoint("failed:" + name, "diagnose", activeGate=None, failure=evidence)
            return False
    if code or (vitest and (not counts or min(counts) < 1)):
        if name == "verify":
            rule = failed_rule(text, read(ROOT / "package.json")["scripts"])
            if rule:
                evidence["lastRule"] = rule
        if code and (name == "typecheck" or name.endswith(" typecheck") or evidence.get("lastRule") == "typecheck"):
            matches = re.findall(r"(?m)^(?:.*?[/\\])?((?:src|packages|tests|backend-api-contracts)[/\\][\w./\\-]+\.(?:vue|tsx?))\((\d+,\d+)\): error (TS\d+):", text)
            errors = [(p.replace(chr(92), "/"), at, error) for p, at, error in matches if ".." not in Path(p).parts]
            if errors:
                evidence.update(failedFiles=sorted({p for p, _, _ in errors})[:40],
                                positions=[f"{p}({at}) {error}" for p, at, error in errors[:40]])
        if vitest:
            evidence.update(failed_vitest(text))
        if name == "tree":
            match = re.search(r"(?m)^AssertionError \[ERR_ASSERTION\]: (\d{2,}(?:-\d{2,})*) 正文出现平行计划号\r?$", text)
            if match:
                evidence.update(planNode=match[1], issues=["parallel-plan-number"])
        session.checkpoint("failed:" + name, "diagnose", activeGate=None, failure=evidence)
        return False
    if fingerprint(workspace(), environment) != candidate:
        raise Unsafe("candidate-changed-during-test")
    session.checkpoint("passed:" + name, "next-gate", activeGate=None,
                       verified={**state["verified"], name: evidence})
    return True
