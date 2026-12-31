"""One approved local intake. The ledger still owns orders, budgets and external waits."""
import json
from pathlib import Path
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


def report_digest(result):
    fields = ("needed", "increment", "evidence", "failed", "blocked", "inputs")
    return digest(json.dumps({k: result[k] for k in fields}, sort_keys=True).encode())


def matches_review(state, result, after):
    """Bind corrections to this lease, approved order, environment and exact submitted bytes."""
    proof = state.get("localReview")
    return bool(proof and proof.get("contract") and state.get("turnCompleted") and state.get("modelExit") == 0 and state.get("commandCount")
                and all(result.get(n) == state[n] == proof[n] for n in ("run", "order", "generation"))
                and result["result"] == proof["result"] and result["receipt"] == proof["receipt"]
                and proof["members"] == state["members"] and proof["contract"] == state["orderContract"]
                and proof["environment"] == state["environment"]
                and proof["head"] == after["head"] == state["baseline"]["head"]
                and proof["candidate"] == after["fingerprint"]
                and sorted(result["files"]) == proof["files"]
                and proof["report"] == report_digest(result))


def review_checkpoint(session, result, after):
    """Keep only validated identifiers, target names and hashes, never raw model answers."""
    from delivery import (COVERAGE, REVIEW, LOG, ORDER_STATUS, SUBJECT, check_members,
                          checked_changes, check_report_identity, MissingMember)
    state = session.state
    if (state["order"] in (COVERAGE, REVIEW) or result["result"] not in ORDER_STATUS
            or not state.get("turnCompleted") or state.get("modelExit") != 0):
        return
    check_report_identity(state, result)
    if state["generation"] != result.get("generation") or state["baseline"]["head"] != after["head"]:
        raise Unsafe("review-identity-drift")
    files, order = checked_changes(session, result, after)
    if order["ids"] != state["members"] or workspace() != after:
        raise Unsafe("review-candidate-drift")
    receipt = result["receipt"]
    if not re.fullmatch(r"[a-z][a-z0-9-]{3,96}", receipt):
        return
    from gates import command
    targets = list(dict.fromkeys(result["needed"]))
    require_tests(state, files, targets)
    for target in targets:
        if target == "controller":
            raise Unsafe("controller-reserved")
        command(target)
    proof = dict(order=state["order"], generation=state["generation"], run=state["run"],
                 head=after["head"], candidate=after["fingerprint"], members=order["ids"],
                 contract=state["orderContract"], files=files, targets=targets, receipt=receipt,
                 report=report_digest(result),
                 environment=state["environment"], result=result["result"], subjectRepaired=False)
    session.update(localReview=proof)
    if (SUBJECT.fullmatch(result["message"]) or LOG not in files or result["failed"]
            or not result["increment"].strip() or not any(item.strip() for item in result["evidence"])
            or not set(order["files"]).issubset(files) or not matches_review(state, result, after)):
        return
    from runtime import LEDGER
    if LEDGER.read_text("utf8").count('<a id="' + receipt + '"></a>') != 1:
        return
    try:
        check_members(state, '<a id="' + receipt + '"></a>', order)
    except MissingMember:
        return
    # Only the frozen order's title and ID can supply a replacement, never free-form details.
    names = re.findall(r"\[([\w 一-鿿、，。/.-]{2,40})\]\(", order["outcome"])
    if names and re.fullmatch(r"\d+(?:-\d+)+", state["order"]):
        kind = "docs" if all(p.endswith(".md") for p in files) else "fix"
        title = kind + ": " + state["order"] + " " + "及".join(dict.fromkeys(names))[:78]
        if SUBJECT.fullmatch(title) and workspace() == after:
            result["message"] = title
            session.update(localReview=dict(proof, subjectRepaired=True))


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


def conclusion(text, anchor):
    """Return None for legacy evidence without a status. Never trust contradictory prose."""
    tail = text.split(anchor, 1)[1].lstrip()
    tail = re.sub(r"^#{1,6} [^\n]*\n", "", tail, count=1)
    body = re.split(r"(?m)^[ \t]*(?:<a id=|<!--|#{1,6} )", tail, maxsplit=1)[0]
    count = len(re.findall(r"工程状态[：:]", body))
    if not count:
        return None
    labels = re.findall(r"(?m)^工程状态[：:][ \t]*(已验|外部|待决)。?[ \t]*\r?$", body)
    return labels[0] if count == 1 and len(labels) == 1 else ""


def regression_covered(state, files, needed):
    """Only proven local counterexamples require their implementation and a changed, collected suite."""
    scope = state.get("scopeProof") or {}
    if not scope.get("reviewed"):
        return True
    from commands import reviewed_evidence
    record = reviewed_evidence(state)
    proof = record.get("inspected", {}).get(state["order"])
    if not proof or scope["order"] != state["order"] or proof["owners"] != state["members"]:
        return False
    source, test = proof["targets"]
    if source not in files or not (ROOT / source).is_file():
        return False
    covered = {path for gate in needed if gate.startswith(("focused ", "cross ")) for path in gate.split()[1:]}
    if not set(proof.get("checks", [])) <= covered:
        return False
    if source.startswith("packages/"):
        package = Path(source).parts[1]
        return (test in covered and any(path.startswith(f"packages/{package}/src/tests/") and path in files
                                       and path in covered for path in proof.get("checks", []))
                and any(path.startswith("tests/") and path in files and path in covered for path in (test, *proof.get("checks", []))))
    return any(name.endswith(".test.ts") and name in covered and Path(name).parent == Path(test).parent
               and (ROOT / name).is_file() for name in files)


def external_status(text, receipt, key, status="外部", *, members=None):
    """A pending row may become blocked only. Never infer acceptance from a candidate."""
    if status not in ("外部", "待决"):
        return None
    anchor = '<a id="' + receipt + '"></a>'
    if text.count(anchor) != 1:
        return None
    stated = conclusion(text, anchor)
    if stated is None and members:
        start = text.index(anchor) + len(anchor)
        tail = text[start:]
        header = re.match(r"\A\s*#{1,6} [^\n]*(?:\n|$)", tail)
        start += header.end() if header else 0
        body = re.split(r"(?m)^[ \t]*(?:<a id=|<!--|#{1,6} )", text[start:], maxsplit=1)[0]
        if "工程状态" in body:
            return None
        ends = []
        for member in members:
            matches = list(re.finditer(r"(?m)^[-*] +\x60?" + re.escape(member) + r"\x60? +[^\r\n]+", body))
            if len(matches) != 1:
                return None
            ends.append(matches[0].end())
        position = start + max(ends)
        newline = "\r\n" if "\r\n" in text else "\n"
        text = text[:position] + newline + "工程状态：" + status + "。" + text[position:]
        stated = conclusion(text, anchor)
    if stated != status:
        return None
    lines = [line for line in text.splitlines() if line.startswith("| " + key + " |")]
    if len(lines) != 1 or not lines[0].endswith("| 待办 |"):
        return None
    return text.replace(lines[0], lines[0].removesuffix("待办 |") + status + " |")


def reconcile_receipt(session, result, after, gap):
    """Apply a single pending-to-blocked transition following complete member and coverage checks."""
    from runtime import LEDGER
    from delivery import LOG, METRICS, ORDER_STATUS, checked_changes, check_members, ReceiptGap, changed
    state = session.state
    if (not isinstance(gap, ReceiptGap) or gap.issues != ["order-status"] or result["result"] not in ("external", "decision")
            or (state.get("localFix") and state["localFix"]["step"] != "applied")
            or state["baseline"]["changes"] or not state.get("turnCompleted") or state.get("modelExit") != 0
            or result["generation"] != state["generation"] or result["run"] != state["run"]
            or result["order"] != state["order"] or not state.get("commandCount")
            or not matches_review(state, result, after) or result["failed"]
            or not result["increment"].strip() or not any(item.strip() for item in result["evidence"])
            or not any(item.strip() for item in result.get("blocked", []))
            or not any(item.strip() for item in result.get("inputs", []))):
        return None
    files, order = checked_changes(session, result, after)
    if (order["status"] != "待办" or order["ids"] != state["members"] or LOG not in files
            or not set(order["files"]).issubset(files)
            or (METRICS not in files and any(not f.endswith(".md") for f in files))):
        return None
    receipt = result["receipt"]
    raw = LEDGER.read_bytes()
    revised = external_status(raw.decode("utf8"), receipt, state["order"], ORDER_STATUS[result["result"]],
                              members=order["ids"])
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
    session.update(localReview=dict(state["localReview"], candidate=corrected["fingerprint"]),
                   receiptCorrection=dict(order=state["order"], generation=state["generation"],
                   receipt=receipt, before=after["fingerprint"], after=corrected["fingerprint"]))
    return corrected


def shifted_sources(before, after):
    """Map only non-empty, identical lines in their original context. Never guess a replacement."""
    from difflib import SequenceMatcher
    from collections import Counter
    old, new = before.splitlines(), after.splitlines()
    if max(len(old), len(new)) > 5000:
        return {}
    old_counts, new_counts = Counter(old), Counter(new)
    return {a + offset + 1: b + offset + 1
            for a, b, size in SequenceMatcher(a=old, b=new, autojunk=False).get_matching_blocks()
            if size >= 3 and a != b
            for offset in range(size) if old[a + offset].strip()
            and old_counts[old[a + offset]] == new_counts[old[a + offset]] == 1}


def reference_text(text, original, shifts, owner):
    """Adjust a single appended handoff and old links. Keep unrecognized structures for tree checks."""
    if owner and text.startswith(original) and original.count("\n## ") == 6:
        extra = text[len(original):].strip()
        if (re.fullmatch(r"## (?:本批|本轮|本令|[\d-]+ 本批)(?:候选)?交接[^\n]*\n.+", extra, re.S)
                and not re.search(r"(?m)^#{1,6} ", extra.split("\n", 1)[1])
                and original.count("\n## 验收标准\n") == 1
                and 0 <= original.find("\n## 交付与接收\n") < original.find("\n## 验收标准\n")):
            text = original.replace("\n## 验收标准\n", "\n#" + extra + "\n\n## 验收标准\n")
    for path, lines in shifts.items():
        if path not in text or not lines:
            continue
        def update(match):
            label, target, start, end = match.groups()
            old = int(start)
            first = lines.get(old, old)
            last = lines.get(int(end), int(end)) if end else None
            if last is not None and (last < first or last - first != int(end) - old):
                return match[0]
            name = Path(path).name
            prior = re.search(re.escape(name) + r" ([0-9]+)$", label)
            if prior and lines.get(int(prior[1])) == old and int(prior[1]) != old:
                original_link = match[0].replace("#L" + start, "#L" + prior[1])
                if original_link in original:
                    return match[0].replace(name + " " + prior[1] + "]", name + " " + start + "]")
            if match[0] not in original or text.count(match[0]) != original.count(match[0]):
                return match[0]
            if label.endswith(name + " " + start):
                label = label[:-len(start)] + str(first)
            suffix = "-L" + str(last) if end else ""
            return f"[{label}]({target}#L{first}{suffix})"
        pattern = r"\[([^\]\n]+)\]\(((?:\.\./){1,2}" + re.escape(path) + r")#L(\d+)(?:-L(\d+))?\)"
        text = re.sub(pattern, update, text)
    return text


def align_references(session, result, after, checks):
    """Only normalize checked handoffs and tracked Markdown. A new snapshot must pass all original gates."""
    from runtime import LEDGER, PLAN
    from delivery import changed, checked_changes, validate_result
    from policy import region
    state = session.state
    files, gates = checks
    if not matches_review(state, result, after) or state["baseline"]["changes"]:
        return after, files, gates
    _, order = checked_changes(session, result, after)
    sources = [name for name in files if name.endswith((".vue", ".ts", ".js", ".mjs"))]
    if not sources and not order["files"]:
        return after, files, gates
    tracked = set(git("ls-files", "--", "notes/plan-tree", "notes/data-space-retirement-ledger.md",
                      "src", "packages", "config", "tests").splitlines())
    shifts = {}
    for name in sources:
        if name in tracked and (ROOT / name).is_file():
            lines = shifted_sources(git("show", after["head"] + ":" + name), (ROOT / name).read_text("utf8"))
            if lines:
                shifts[name] = lines
    edits = {}
    for file in [LEDGER, *sorted(PLAN.parent.glob("*.md"))]:
        name = file.relative_to(ROOT).as_posix()
        if file == PLAN or name not in tracked or file.resolve() != file or not file.is_file():
            continue
        raw = file.read_bytes()
        text = raw.decode("utf8").replace("\r\n", "\n")
        owner = name in order["files"]
        if not owner and not any(p in text for p in shifts):
            continue
        original = git("show", after["head"] + ":" + name).replace("\r\n", "\n") if name in files else text
        updated = reference_text(text, original, shifts, owner)
        if updated == text:
            continue
        if file == LEDGER and (region(text, "orders") != region(updated, "orders")
                               or region(text, "ledger") != region(updated, "ledger")):
            continue
        edits[name] = (raw, (updated.replace("\n", "\r\n") if b"\r\n" in raw else updated).encode("utf8"))
    if not edits:
        return after, files, gates
    if workspace() != after:
        raise Unsafe("reference-target-drift")
    expected = dict(after["changes"])
    for name, (raw, revised) in edits.items():
        permission(session)
        file = ROOT / name
        if file.resolve() != file or file.read_bytes() != raw or git("rev-parse", "HEAD") != after["head"]:
            raise Unsafe("reference-target-drift")
        file.write_bytes(revised)
        expected[name] = digest(revised)
    current = workspace()
    if current["changes"] != expected or current["head"] != after["head"]:
        raise Unsafe("reference-output-drift")
    result["files"] = changed(state["baseline"], current)
    revised_files, gates = validate_result(session, result, current)
    session.update(referenceCorrection=dict(order=state["order"], generation=state["generation"],
                   files=sorted(edits), before=after["fingerprint"], after=current["fingerprint"]),
                   localReview=dict(state["localReview"], candidate=current["fingerprint"], files=revised_files))
    return current, revised_files, gates
