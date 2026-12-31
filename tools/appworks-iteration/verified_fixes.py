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


def paired_targets(entry):
    """Only the original tested package/consumer pair can cover both layers in one cross gate."""
    consumers = {
        "spark-batch": "tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts",
        "spark-project-model": "tests/app/services/project/blueprint-workspace-dataview.test.ts",
        "spark-reference-data": ("tests/app/features/application/application-function-management/"
                                 "application-function-page-entry.dimension-and-delivery.test.ts"),
        "spark-component": "tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts",
    }
    for name in entry["files"]:
        if name.startswith("packages/") and name.endswith(".test.ts"):
            package = name.split("/")[1]
            yield package, name, consumers[package]


def confirmed_targets(entry, files):
    """Use exact repository test paths. Fixtures are inputs, never runnable test filters."""
    from gates import command
    checks = []
    hosts = {path for path in files if path.startswith("tests/") and path.endswith(".test.ts")}
    for package, test, consumer in paired_targets(entry):
        checks.extend([f"cross {test} {consumer}", f"@spark-appworks/{package} typecheck",
                       f"@spark-appworks/{package} test:run"])
        hosts.discard(consumer)
    if hosts:
        checks.append("focused " + " ".join(sorted(hosts)))
    for name in checks:
        command(name)
    return checks


def review_scope(state):
    entry = selected(state)
    if not entry:
        return ""
    checks = confirmed_targets(entry, entry["files"])
    return ("\n仅限本次已应用的原令。用 git diff 审阅全部实际变化、两份规约、授权正文、主责节点及对应服务合同，"
            "逐成员核实真实调用、拒绝与恢复，按现有证据只补未覆盖的反例。"
            "清单内补丁在 4b844bb8a 上做过隔离定向测试，证据在 artifacts/appworks-implementation-takeover/ 的"
            "同编号日志和 4b844bb8a-local-evidence.log。它们只说明隔离候选。不得冒作当前主仓或实服通过。"
            "请一次性写入必要的主责、台账及度量，列明当前候选尚待控制器实测。"
            "本轮以下精确目标在交接后由控制器对最终候选统一执行，禁止重复运行或猜测通过。"
            + "；".join(checks) + "。已有目标无需复述，needed 仅列新增的合规目标，没有则返回空数组。"
            "命令行选项、夹具和目录不能作测试目标。若确需补验额外反例，子环境已验证可用 node node_modules/vitest/vitest.mjs run --configLoader runner 加仓根真实测试文件。只用于额外烟测，选项不进入 needed。不得省略额外影响所需的门禁。")


def require_tests(state, files, needed):
    entry = selected(state)
    if not entry:
        return
    if state["localFix"]["step"] != "applied" or not entry["files"].keys() <= set(files):
        raise Unsafe("local-fix-lost")
    from gates import command
    checks = confirmed_targets(entry, files)
    planned = {path for name in checks if name.startswith(("focused ", "cross ")) for path in name.split()[1:]}
    for name in needed:
        # A sandbox workaround is not a test path. Reject it as an executable option.
        # Only recover the known loader spelling on the exact generated target(s).
        if name.startswith(("focused ", "cross ", "@spark-appworks/")):
            spec = re.sub(r" --configLoader(?: |[=])runner(?= |$)", "", name).replace(" -- ", " ").removesuffix(" --")
            if name != spec and (spec in checks or (spec.startswith("focused ") and spec.split()[1:]
                                                      and set(spec.split()[1:]) <= planned)):
                continue
        command(name)
        if name.startswith("focused "):
            extra = [path for path in name.split()[1:] if path not in planned]
            if not extra:
                continue
            name = "focused " + " ".join(extra)
            planned.update(extra)
        if name not in checks:
            checks.append(name)
    needed[:] = checks


def covers_consumer(state, needed):
    """The cross gate checks one real root suite with its own config and all cases passing."""
    if any(name.startswith("focused ") for name in needed):
        return True
    entry = selected(state)
    return bool(entry and any(f"cross {test} {consumer}" in needed for _, test, consumer in paired_targets(entry)))


def review_checkpoint(session, result, after):
    """Bind a minimal validated handoff to the candidate before processing optional model targets."""
    state = session.state
    if not state.get("localFix") or result["result"] not in ("candidate", "external", "decision"):
        return
    from delivery import checked_changes
    files, order = checked_changes(session, result, after)
    expected = []
    require_tests(state, files, expected)
    receipt = result["receipt"]
    if re.fullmatch(r"[a-z][a-z0-9-]{3,96}", receipt):
        session.update(localReview=dict(order=state["order"], generation=state["generation"], run=state["run"],
                       head=after["head"], candidate=after["fingerprint"], members=order["ids"],
                       targets=expected, receipt=receipt, environment=state["environment"]))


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


def external_status(text, receipt, key):
    """Recognize one explicit external result. No inference from prose or other orders."""
    anchor = '<a id="' + receipt + '"></a>'
    if text.count(anchor) != 1:
        return None
    tail = text.split(anchor, 1)[1].lstrip()
    tail = re.sub(r"^#{1,6} [^\n]*\n", "", tail, count=1)
    body = re.split(r"(?m)^[ \t]*(?:<a id=|<!--|#{1,6} )", tail, maxsplit=1)[0]
    if re.findall(r"(?m)^工程状态[：:]\s*([^。\n]+)", body) != ["外部"]:
        return None
    lines = [line for line in text.splitlines() if line.startswith("| " + key + " |")]
    if len(lines) != 1 or not lines[0].endswith("| 待办 |"):
        return None
    return text.replace(lines[0], lines[0].removesuffix("待办 |") + "外部 |")


def reconcile_receipt(session, result, after, gap):
    """Only correct a missing pending-to-external handoff after all original members passed."""
    from runtime import LEDGER
    from delivery import LOG, METRICS, checked_changes, check_members, ReceiptGap, changed
    state = session.state
    if (not isinstance(gap, ReceiptGap) or gap.issues != ["order-status"] or result["result"] != "external"
            or not state.get("localFix") or state["localFix"]["step"] != "applied"
            or state["baseline"]["changes"] or not state.get("turnCompleted") or state.get("modelExit") != 0
            or result["generation"] != state["generation"] or result["run"] != state["run"]
            or result["order"] != state["order"] or not state.get("commandCount")):
        return None
    files, order = checked_changes(session, result, after)
    if order["status"] != "待办" or LOG not in files or METRICS not in files:
        return None
    receipt = result["receipt"]
    raw = LEDGER.read_bytes()
    revised = external_status(raw.decode("utf8"), receipt, state["order"])
    if revised is None or digest(raw) != after["changes"][LOG]:
        return None
    check_members(state, '<a id="' + receipt + '"></a>', order)
    permission(session)
    if workspace() != after or LEDGER.read_bytes() != raw:
        raise Unsafe("receipt-target-drift")
    LEDGER.write_bytes(revised.encode("utf8"))
    corrected = workspace()
    if changed(after, corrected) != [LOG] or corrected["changes"][LOG] != digest(revised.encode("utf8")):
        raise Unsafe("receipt-update-drift")
    session.update(receiptCorrection=dict(order=state["order"], generation=state["generation"],
                   receipt=receipt, before=after["fingerprint"], after=corrected["fingerprint"]))
    return corrected
