"""One approved local intake. The ledger still owns orders, budgets and external waits."""
import json
import re
from runtime import ROOT, Unsafe, digest
from commands import git, workspace, work_roots, execute
from orders import can_begin
from transport import permission

ASSETS = ROOT / "artifacts/appworks-implementation-takeover"
MANIFEST = "ed0cf87da7aca8b1eccc7acd6746fc998d4ca386644701bd602389eb947b7898"


def asset(name, expected):
    path = ASSETS / name
    if (not re.fullmatch(r"[\w-]+\.(?:json|patch)", name) or path.resolve() != path or not path.is_file()):
        raise Unsafe("local-fix-path")
    content = path.read_bytes()
    if digest(content) != expected:
        raise Unsafe("local-fix-fingerprint")
    return content


def manifest():
    return json.loads(asset("4b844bb8a-intake.json", MANIFEST))


def priority(state, rows):
    """Select only pending original owners. This is never a formal input for a blocked order."""
    if state.get("approvedIntake") != MANIFEST:
        return None
    done = {k for k, row in rows.items() if row["status"] == "已验"} - state.get("exhausted", {}).keys()
    for key, entry in manifest()["groups"].items():
        if key in state.get("appliedFixes", {}) or key in state["blockers"] or key in state.get("exhausted", {}):
            continue
        row = rows[key]
        if (row["status"] == "待办" and row["ids"] == entry["members"] and can_begin(row, done)
                and state.get("attempts", {}).get(key, 0) < 3):
            return key
    return None


def claim(state, rows, key):
    if not key or key != priority(state, rows):
        return None
    return dict(order=key, version=MANIFEST, claimed=state["generation"], step="selected")


def selected(state):
    fix = state.get("localFix")
    if not fix:
        return None
    key = state["order"]
    if (fix["order"] != key or fix["version"] != MANIFEST or state.get("approvedIntake") != MANIFEST
            or key in state.get("appliedFixes", {})):
        raise Unsafe("local-fix-owner")
    entry = manifest()["groups"][key]
    if entry["members"] != state["members"]:
        raise Unsafe("local-fix-members")
    return entry


def notice(state):
    entry = selected(state)
    if entry is None:
        return ""
    return ("\n用户批准本令优先修复本地反例，须覆盖以下路径的最小目录。"
            + "、".join(entry["files"]) + "。关联原节点 " + "、".join(entry["links"]) + "。"
            + entry["detail"] + " 外部证据仍由原令接收。不得以本地结果修改其他令状态。")


def versions(entry, roots):
    """Only tracked regular files under the approved scope, with the same committed LF content."""
    result = {}
    for name in entry["files"]:
        path = ROOT / name
        if (not re.fullmatch(r"(?:packages|tests|src)/[\w.@/-]+\.(?:ts|vue)", name)
                or not path.is_file() or path.resolve() != path or not any(path.is_relative_to(p) for p in roots)):
            raise Unsafe("local-fix-scope")
        result[name] = digest(path.read_bytes().replace(b"\r\n", b"\n"))
    return result


def remaining(entry, actual, applying):
    missing = []
    for name, (before, after) in entry["files"].items():
        if actual[name] == before:
            missing.append(name)
        elif actual[name] != after or not applying:
            raise Unsafe("local-fix-drift")
    return missing


def apply_once(session, snapshot):
    """Never replay an applied action. Recover a partial file set only under our prior write checkpoint."""
    state = session.state
    entry = selected(state)
    if not entry:
        return ""
    fix = state["localFix"]
    base = state["baseline"]
    if fix["step"] != "applied":
        from delivery import order_contract
        from orders import table
        rows = table()
        key = state["order"]
        if (state["work"] != "implement" or state.get("pending") or state.get("staging") is not None
                or fix["step"] not in ("selected", "applying") or priority(state, rows) != key
                or state["orderContract"] != order_contract(rows, key) or not state.get("baselineSource")
                or state["baselineSource"] != (state.get("typeBaseline") or {}).get("head")
                or state["typeBaseline"]["proof"]["exit"] != 0 or state["typeBaseline"]["environment"] != state["environment"]
                or snapshot["head"] != base["head"] or base["changes"] or workspace() != snapshot):
            raise Unsafe("local-fix-baseline")
        permission(session)
        origin = manifest()["base"]
        if git("merge-base", origin, base["head"]) != origin:
            raise Unsafe("local-fix-history")
        roots = work_roots(session)
        files = entry["files"]
        if set(git("ls-files", "--", *files).splitlines()) != set(files):
            raise Unsafe("local-fix-untracked")
        patch = b"".join(asset(name, sha) for name, sha in entry["sources"].items())
        missing = remaining(entry, versions(entry, roots), fix["step"] == "applying")
        if snapshot["changes"].keys() != files.keys() - set(missing):
            raise Unsafe("local-fix-unowned")
        if missing:
            args = ["git", "--no-optional-locks", "apply", "--whitespace=error",
                    *("--include=" + name for name in missing)]
            if execute(session, [*args, "--check", "-"], patch)[0]:
                raise Unsafe("local-fix-inapplicable")
            session.checkpoint("before-local-fix", "inspect-local-fix", localFix=dict(fix, step="applying"))
            permission(session)
            if workspace() != snapshot or execute(session, [*args, "-"], patch)[0]:
                raise Unsafe("local-fix-apply")
        after = workspace()
        if (after["head"] != base["head"] or after["changes"].keys() != files.keys()
                or remaining(entry, versions(entry, roots), True)):
            raise Unsafe("local-fix-incomplete")
        session.checkpoint("local-fix-applied", "implement", candidate=after,
                           localFix=dict(fix, step="applied", applied=state["generation"], patch=digest(patch)))
    return (notice(state) + " 控制器已核基线与范围并应用本令补丁。逐文件审阅现有差异，"
            "保留全部生产代码和正式断言，按原令验证并交接，禁止再应用或覆盖。本批补丁为 "
            + "、".join(entry["sources"]) + "。测试与修复均计入原令。")


def require_tests(state, files, needed):
    entry = selected(state)
    if not entry:
        return
    if state["localFix"]["step"] != "applied" or not entry["files"].keys() <= set(files):
        raise Unsafe("local-fix-lost")
    covered = {path for name in needed if name.startswith(("focused ", "cross ")) for path in name.split()[1:]}
    tests = {name for name in entry["files"] if name.startswith("tests/") and name.endswith(".test.ts")}
    if state["order"] == "03-07-06-01":
        tests.add("tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts")
    if tests - covered:
        needed.append("focused " + " ".join(sorted(tests - covered)))


def recorded(state, head):
    fix = state.get("localFix")
    if not fix:
        return {}
    tip = state["outbox"][-1] if state.get("outbox") else {}
    if (tip.get("order") != state["order"] or tip.get("head") != head or state.get("commit") != head
            or not tip.get("tree") or tip["tree"] != (state.get("pending") or {}).get("tree")
            or fix["order"] != state["order"] or fix["step"] != "applied" or fix["version"] != MANIFEST
            or state.get("localHead") != head):
        raise Unsafe("local-fix-commit")
    history = {**state.get("appliedFixes", {}), state["order"]: dict(fix, head=head, tree=tip["tree"])}
    return dict(appliedFixes=history, localFix=None, approvedIntake=None if len(history) == 6 else MANIFEST)
