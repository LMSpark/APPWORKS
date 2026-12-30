"""Evidence-aware one-shot verification. Success is tied to the exact input fingerprint."""
from pathlib import Path
import re
import sys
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


def check(session, name):
    state = session.state
    candidate = fingerprint(workspace(), state["environment"])
    prior = state["verified"].get(name)
    if prior and prior["candidate"] == candidate and prior["exit"] == 0:
        return True
    argv, data = command(name)
    session.checkpoint("before:" + name, name, status="VERIFYING", activeGate=name)
    code, output, err = execute(session, argv, data)
    text = re.sub(r"\x1b\[[0-9;]*m", "", (output + err).decode("utf-8", "replace"))
    counts = [int(n) for n in re.findall(r"\bTests\s+(\d+)\s+passed", text)]
    if name.startswith("cross "):
        counts = [int(passed) for passed, total in re.findall(r"(\d+)/(\d+) passed", text) if passed == total]
        if len(counts) != 2:
            counts = []
    evidence = dict(candidate=candidate, at=now().isoformat(), exit=code, counts=counts,
                    outputHash=digest(output + err))
    if code or (name.startswith(("focused ", "cross ")) or name.endswith("test:run")) and not counts:
        session.checkpoint("failed:" + name, "diagnose", activeGate=None, failure=evidence)
        return False
    if fingerprint(workspace(), state["environment"]) != candidate:
        raise Unsafe("candidate-changed-during-test")
    session.checkpoint("passed:" + name, "next-gate", activeGate=None,
                       verified={**state["verified"], name: evidence})
    return True
