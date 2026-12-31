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


def check(session, name):
    state = session.state
    environment = state["environment"]
    options = {}
    if name == "test:run":
        # The limits belong only to this process, and form part of its proof.
        environment = {**environment, "VITEST_MAX_WORKERS": "4"}
        options["env"] = {**os.environ, "VITEST_MAX_WORKERS": environment["VITEST_MAX_WORKERS"]}
    candidate = fingerprint(workspace(), environment)
    prior = state["verified"].get(name)
    vitest = name.startswith(("focused ", "cross ")) or name.endswith("test:run")
    if (prior and prior["candidate"] == candidate and prior["exit"] == 0
            and (not vitest or (prior["counts"] and min(prior["counts"]) > 0))):
        return True
    argv, data = command(name)
    session.checkpoint("before:" + name, name, status="VERIFYING", activeGate=name)
    started, clock = now().isoformat(), monotonic()
    code, output, err = execute(session, argv, data, **options)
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
    if code or (vitest and (not counts or min(counts) < 1)):
        if name == "verify":
            rule = failed_rule(text, read(ROOT / "package.json")["scripts"])
            if rule:
                evidence["lastRule"] = rule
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
