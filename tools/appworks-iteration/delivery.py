"""One invocation, one result. Planning and acceptance remain in the WBS and ledger."""
import json
import verified_fixes
from pathlib import Path
import re

from runtime import DATA, ROOT, HERE, LEDGER, PLAN, Unsafe, now, digest, read
from commands import ask, git, workspace, work_roots
from gates import check, command, compiler_inputs, covers, compile_scope, phase_compiles
from orders import table, choose, watch, action_notice, waiting_actions, node_context
from transport import commit, stage

LOG = LEDGER.relative_to(ROOT).as_posix()
METRICS = "notes/ai-code-metrics.md"
COVERAGE = "00-coverage"
REVIEW = "00-review"
ORDER_STATUS = {"candidate": "已验", "external": "外部", "decision": "待决"}
SUBJECT = re.compile(r"(feat|fix|docs|refactor|test|chore)(\([\w-]+\))?: [\w 一-鿿、，。/.-]{4,115}")


def records(snapshot):
    """Only Markdown already open in this batch can receive independently staged hunks."""
    return {name: (ROOT / name).read_bytes() for name in snapshot["changes"]
            if name.startswith("notes/") and name.endswith(".md") and (ROOT / name).is_file()}


def changed(base, candidate):
    if candidate["head"] != base["head"]:
        raise Unsafe("unexpected-commit")
    a, b = base["changes"], candidate["changes"]
    return sorted(k for k in a.keys() | b.keys() if a.get(k) != b.get(k))


def order_contract(rows, key):
    """Only this order's status may change during ordinary implementation."""
    frozen = {name: dict(row) for name, row in rows.items()}
    frozen[key].pop("status")
    return digest(json.dumps(frozen, sort_keys=True).encode())


def check_report_identity(state, result):
    """The same identity is required even for repair and interrupted handoffs."""
    if result["run"] != state["run"]:
        raise Unsafe("result-run-mismatch")
    if result["order"] != state["order"]:
        raise Unsafe("result-order-mismatch")
    if not state["commandCount"]:
        raise Unsafe("result-no-commands")


class ReceiptGap(Exception):
    """Only fixed diagnostic codes can be stored or sent to the next attempt."""
    def __init__(self, issues):
        self.issues = issues
        super().__init__(", ".join(issues))


class MissingMember(Exception):
    """An incomplete receipt is repairable within the original order budget."""


def check_members(state, anchor, order):
    """Require a new receipt and an individual evidence line for each assigned leaf."""
    original = git("show", state["baseline"]["head"] + ":" + LOG)
    prior = state.get("baselineLines", {}).get(LOG, [])
    if anchor in original or digest((anchor + "\n").encode()) in prior or digest(anchor.encode()) in prior:
        raise Unsafe("result-reused-receipt")
    tail = LEDGER.read_text("utf-8").split(anchor, 1)[1]
    body = re.sub(r"\A\s*#{1,6} [^\n]*(?:\n|$)", "", tail, count=1)
    section = re.split(r'(?m)^[ \t]*(?:<a id=|<!--|#{1,6} )', body, maxsplit=1)[0]
    for item in order["ids"]:
        lines = re.findall(r"(?m)^[-*] +`?" + re.escape(item) + r"`? +(.+)$", section)
        if len(lines) != 1 or lines[0] in original:
            raise MissingMember(item)
        link = re.compile(r"\[[^\]]+\]\(([^)#]+)(?:#[^)]*)?\)")
        if not link.sub("", lines[0]).strip() or not any(valid_reference(path) for path in link.findall(lines[0])):
            raise MissingMember(item)


def valid_reference(target):
    path = Path(target)
    if path.drive or path.root or "\\" in target or ":" in target:
        return False
    local = (LEDGER.parent / path).resolve()
    return local.is_relative_to(ROOT) and local != LEDGER and local.is_file()


STATE_FIELDS = ("状态只按字段读取。PowerShell 用 $v=(Get-Content -Raw -Encoding UTF8 artifacts/appworks-iteration/state.json|"
                "ConvertFrom-Json).value，再 $v|Select-Object run,order,generation。按需取本令子项，不打印 $v 全文。")

def member_prompt(state):
    key = state["order"]
    rows = table()
    if order_contract(rows, key) != state["orderContract"]:
        raise Unsafe("order-contract-drift")
    row = rows[key]
    statuses = "，".join(f"{result} 对应{label}" for result, label in ORDER_STATUS.items())
    return (node_context(row, rows) + action_notice(row, rows, state.get("exhausted", {})) +
            "本令覆盖同一行所有末级项，不能只做主责编号。成员为 " + "、".join(row["ids"]) +
            "。逐项核对 " + row["outcome"] + "。主责节点均须记录本批结果，文件为 " + "、".join(row["files"]) +
            "。原计划正文用合同全称，平行编号只在台账中引用。交出前按计划树规则检查新增正文中的平行计划号。"
            "前端使用稳定类型。优先复用正式声明，用具名类型、可穷尽联合和明确的返回值约束调用方，外部输入先按合同收窄。禁用 any、强制断言、忽略诊断或放宽配置掩盖错误。改前基线见 value.typeBaseline 和 value.baselineSource，定稿由调度核编译。不得在日常批次运行根工程门禁。"
            "遵守第十五、二十节。明确正式模型、输入输出、身份、状态及消费者。改静态合同时核正确样例与编译反例，"
            "逐项记录正式签名、实际消费入口、正确与错误调用、预期和实得的诊断位置及代码。用项目配置和真实声明，"
            "路径导入失败不算反例。验证动态配置和真实消费，编译无法替代权限与服务核验。"
            "定稿编译由调度按项目核实际收集。把所有适用消费者测试入口放在 focused 或 cross，不填夹具或参数。"
            "外部条件的 inputs 只填正式合同、接口登记或本项独立取证文件，不填共享计划节点或总台账。"
            "人工审阅当次差异与调用链，复用同一候选已核材料。已确认 Node 版本后，宿主烟测可直接用 node node_modules/vitest/vitest.mjs run --configLoader runner 加仓根测试文件。"
            "needed 只能填真实命令描述，不能带运行器选项，不能把夹具当作测试入口。"
            "在本批唯一新增的台账锚点下，紧跟本批标题连续写证据，每个成员分别写一行，行首格式为 - 末级编号 具体结果及接收方 [证据](相对文件路径)。"
            "链接指向可核对的源码、测试、合同或原节点文件，使用相对台账的仓内 Markdown 文件链接，"
            "不指回台账自身。逐项写清实测和未验范围。仅当全部成员工程已验才能改本行工程状态为已验。"
            "逐成员只写事实、证据和待核条件。结论以结构化 result 为准，"+statuses+"。"
            "candidate 必须 blocked=[] 且 failed=[]。本令必需的正式回读、前置或接收证据有缺口，只能返回 external 或需要用户决定的 decision。"
            "不可为交出 candidate 删掉实际阻塞。只属于后续阶段且本令不要求的验收，在逐成员未验范围写责任方、缺口和恢复首项，不放入 blocked。"
            "未解决的工程失败仍按 repair 或 handoff 处理。不得推断已验，不能用“候选”代替矩阵状态。"
            "本批不要在回执写工程状态。external 或 decision 只在返回值填一次结论，blocked 和 inputs 分别写真实缺口与正式来源。"
            "返回 external 或 decision 时本行待办保持原样，程序核完后生成矩阵与回执的待证状态。已验仍须逐成员确认证据并明确将本行标为已验，禁止自动提升。"
            "不得改其他行或原令分组。"
            "交出前核实本批受改动的文件规模，源码不超过 1000 行，测试不超过 1500 行，存量按原基线。超限按职责拆分并补齐测试入口。计划节点沿用六个二级标题，交接写入已有交付与接收栏。核对受改动影响的源码链接、行号标签与 #L 范围，"
            "以实际实现和调用者为准。未入库的隔离日志只用行内代码标路径。")


def registered_sdk_file(state, after, file):
    """Only the approved first-package registration. The model never owns the root."""
    if state.get("order") != "01-01-04-04":
        return False
    from policy import SDK_AUTHORITY, signature
    sealed = state.get("sdkRootFiles") or {}
    if state.get("sdkActivation") != SDK_AUTHORITY or signature(sealed) != "015027064b64592a03a295e9a3069b4b7c2fc354c34566285d77670853ce9263":
        return False
    return (file in sealed and file not in state["baseline"]["changes"]
            and all(after["changes"].get(p) == expected for p, expected in sealed.items()))


def checked_changes(session, result, after):
    """Check ownership before accepting any kind of handoff or scheduling repairs."""
    state = session.state
    base = state["baseline"]
    files = changed(base, after)
    if sorted(result["files"]) != files:
        raise Unsafe("result-files-mismatch")
    allowed = work_roots(session)
    for file in files:
        if registered_sdk_file(state, after, file):
            continue
        path = ROOT / file
        if not any(path.resolve().is_relative_to(folder) for folder in allowed):
            raise Unsafe("out-of-scope-change")
        if (not re.fullmatch(r"(?:src|tests|packages|config|backend-api-contracts|notes|docs)/[\w.@ /-]+", file)
                or ".." in Path(file).parts or not path.resolve().is_relative_to(ROOT)
                or path.name in ("AGENTS.md", ".env") or path.suffix.lower() not in
                {".ts", ".js", ".mjs", ".vue", ".css", ".json", ".md", ".scss", ".html"}):
            raise Unsafe("outside-work-order")
        if file in base["changes"] and not (file.startswith("notes/") and file.endswith(".md")):
            raise Unsafe("preexisting-file")
        if state["order"] in (COVERAGE, REVIEW) and not file.endswith(".md"):
            raise Unsafe("audit-must-be-docs")
    if state["order"] not in (COVERAGE, REVIEW):
        rows = table()
        key = state["order"]
        if key not in rows or order_contract(rows, key) != state["orderContract"]:
            raise Unsafe("order-contract-drift")
        return files, rows[key]
    return files, None


def reviewed_checks(state):
    """Pair an inspected package with the actual host; no unrelated focused targets are implied."""
    from commands import reviewed_evidence
    scope = state.get("scopeProof") or {}
    if not scope.get("reviewed") or scope.get("order") != state["order"]:
        return []
    review = reviewed_evidence(state)["inspected"][state["order"]]
    production, host = review["targets"]
    cases = [host, *review.get("checks", [])]
    checks = []
    if production.startswith("packages/"):
        package = Path(production).parts[1]
        source = next((p for p in cases if p.startswith(f"packages/{package}/src/tests/")), None)
        if not source or not host.startswith("tests/"):
            raise Unsafe("missing-consumer-pair")
        checks.append(f"cross {source} {host}")
        cases.remove(source)
        cases.remove(host)
        manifest = read(ROOT / "packages" / package / "package.json")
        checks.extend(manifest["name"] + " " + name for name in ("typecheck", "test:run") if name in manifest["scripts"])
    if cases:
        checks.append("focused " + " ".join(cases))
    for name in checks:
        command(name)
    return checks


def validate_result(session, result, after):
    state = session.state
    files, order = checked_changes(session, result, after)
    if not re.fullmatch(r"[a-z][a-z0-9-]{3,96}", result["receipt"]):
        raise Unsafe("missing-receipt")
    anchor = '<a id="' + result["receipt"] + '"></a>'
    if result["result"] not in ORDER_STATUS or not files:
        raise Unsafe("no-delivery-increment")
    issues = []
    if LOG not in files or LEDGER.read_text("utf-8").count(anchor) != 1:
        issues.append("receipt-count")
    if not result["increment"].strip():
        issues.append("missing-increment")
    if not any(item.strip() for item in result["evidence"]):
        issues.append("missing-evidence")
    if result["failed"]:
        issues.append("reported-failures")
    if not SUBJECT.fullmatch(result["message"]):
        raise Unsafe("commit-subject")
    needed = list(dict.fromkeys(result["needed"]))
    required = reviewed_checks(state)
    if required:
        for name in needed:
            command(name)
        paired = {p for gate in required if gate.startswith(("cross ", "focused ")) for p in gate.split()[1:]}
        extra = []
        for name in needed:
            if name.startswith("focused "):
                targets = [p for p in name.split()[1:] if p not in paired]
                if targets:
                    extra.append("focused " + " ".join(targets))
            else:
                extra.append(name)
        needed = list(dict.fromkeys(required + extra))
    verified_fixes.require_tests(state, files, needed)
    for name in needed:
        if name == "controller":
            raise Unsafe("controller-reserved")
        command(name)
    if order is None:
        reviewed = table()
        from policy import guard_sdk
        guard_sdk(reviewed, activation=state.get("sdkActivation"))
        if any(row["status"] == "已验" and waiting_actions(row, reviewed, state.get("exhausted", {}))
               for row in reviewed.values()):
            raise Unsafe("review-missing-action-prerequisite")
        if state["order"] == REVIEW:
            for key in state.get("blockers", {}):
                if key in reviewed and reviewed[key]["status"] in ("待办", "已验") and (
                        key in state.get("exhausted", {}) or
                        state.get("screened", {}).get(key, {}).get("finding") != "satisfied"):
                    raise Unsafe("review-cannot-unblock")
        if issues:
            raise Unsafe(issues[0])
    else:
        if (result["result"] == "candidate" and order.get("actionDependencies")
                and waiting_actions(order, table(), state.get("exhausted", {}))):
            issues.append("missing-action-prerequisite")
        if "receipt-count" not in issues:
            conclusion = verified_fixes.conclusion(LEDGER.read_text("utf8"), anchor)
            if conclusion is not None and conclusion != ORDER_STATUS[result["result"]]:
                issues.append("contradictory-receipt")
        if state.get("localCorrection") and (state["localCorrection"] != state["order"]
                or not (state.get("scopeProof") or {}).get("reviewed")
                or result["result"] != "external" or not any(i.strip() for i in result.get("blocked", []))
                or not any(i.strip() for i in result.get("inputs", []))):
            issues.append("local-correction-needs-original-wait")
        if not verified_fixes.regression_covered(state, files, needed):
            issues.append("missing-reviewed-regression")
        if result["result"] == "candidate" and result.get("blocked"):
            issues.append("unresolved-member-block")
        if order["status"] != ORDER_STATUS[result["result"]]:
            issues.append("order-status")
        if not set(order["files"]).issubset(files):
            issues.append("missing-owner-node")
        if "receipt-count" not in issues:
            try:
                check_members(state, anchor, order)
            except MissingMember as missing:
                if not issues:
                    raise
                issues.append("member-evidence-" + str(missing))
    code = any(not path.endswith(".md") for path in files)
    if code:
        paired = any(gate.startswith("cross ") and gate in needed for gate in required)
        if METRICS not in files or not (paired or verified_fixes.covers_consumer(state, needed)):
            raise Unsafe("missing-metrics-or-focused-tests")
        packages = {p.split("/")[1] for p in files if p.startswith("packages/") and not p.endswith(".md")}
        for package in packages:
            manifest = read(ROOT / "packages" / package / "package.json")
            for script in ("typecheck", "test:run"):
                if script in manifest["scripts"] and manifest["name"] + " " + script not in needed:
                    raise Unsafe("missing-package-coverage")
        if packages and not any(n.startswith("cross ") for n in needed):
            raise Unsafe("missing-consumer-pair")
    gates = plan_checks(state, files, needed)
    if issues:
        raise ReceiptGap(issues)
    return files, gates


def phase_exit(state, code, requested):
    """Only an actual build or the last eligible order of a priority closes a phase."""
    if "build" in requested:
        return True
    if not code and not state.get("phasePending"):
        return False
    key = state["order"]
    if key in (COVERAGE, REVIEW):
        return key == REVIEW
    from health import readiness
    rows = table()
    rank = rows[key]["rank"]
    return not any(rows[k]["rank"] == rank for k in readiness(state, rows)["eligible"])


def phase_update(state, head):
    """Retain the original contributors through interrupted commits and documentation orders."""
    key = state["order"]
    pending = list(state.get("phasePending", []))
    owners = dict(state.get("phaseFiles", {}))
    code = [p for p in state.get("files", []) if not p.endswith(".md")]
    if code and key not in (COVERAGE, REVIEW, "00-maintenance"):
        if key not in pending:
            pending.append(key)
        owners[key] = sorted(set(owners.get(key, [])) | set(code))
    # Remember unchanged consumers too. The next phase check needs their project, not just changed files.
    checks = dict(state.get("phaseChecks", {}))
    if code and key in pending:
        proof = {name: value for name, value in state.get("verified", {}).items()
                 if name in state["gates"] and (name.startswith(("cross ", "focused ")) or value.get("collection"))}
        consumers = {p for name in proof if name.startswith(("focused ", "cross ")) for p in name.split()[1:]}
        checks[key] = dict(head=head, consumers=sorted(set(checks.get(key, {}).get("consumers", [])) | consumers),
                           gates=proof)
    if "test:run" not in state.get("gates", []):
        return dict(phasePending=pending, phaseFiles=owners, phaseChecks=checks)
    proofs = state.get("verified", {})
    full = proofs.get("test:run", {})
    counts = full.get("counts")
    if (proofs.get("verify", {}).get("exit") != 0 or full.get("exit") != 0
            or not counts or min(counts) < 1):
        raise Unsafe("missing-phase-proof")
    return dict(phasePending=[], phaseFiles={}, phaseChecks={}, phaseFailure=None,
                phaseProof=dict(head=head, orders=pending, files=owners, checks=checks,
                                verify=proofs["verify"], tests=full))


def can_reuse_typecheck(state, snapshot):
    """A clean worktree and a notes-only delta preserve the original baseline proof."""
    prior = state.get("typeBaseline")
    if (not prior or snapshot["changes"] or prior.get("environment") != state["environment"]
            or prior.get("proof", {}).get("exit") != 0
            or not covers(prior["proof"], dict(project="root", compiler=compiler_inputs()))):
        return False
    delta = git("diff", "--no-renames", "--name-only", "-z", prior["head"], snapshot["head"], "--")
    return all(p.endswith(".md") and p.startswith(("docs/", "notes/"))
               for p in delta.split("\0") if p)


def plan_checks(state, files, requested):
    """Root gates are scheduled by the controller, independently of model suggestions."""
    code = any(not path.endswith(".md") for path in files)
    needed = [name for name in requested if name not in ("verify", "test:run", "typecheck", "verify:dist")]
    if "build" in needed and "verify:dist" in requested:
        needed.append("verify:dist")
    if code and any(p.startswith("backend-api-contracts/") for p in files):
        needed.append("verify:lowcode-contracts")
    if any(p.endswith(".md") for p in files):
        needed.extend(["tree", "verify:docs"])
    bundled = False
    if phase_exit(state, code, needed):
        needed.extend(["verify", "test:run"])
        # Fold automatic post-checks only if the current scripts require them.
        scripts = read(ROOT / "package.json")["scripts"]
        chain = scripts.get("verify", "").split(" && ")
        bundled = phase_compiles(scripts)
        # Earlier package tests belong to independent projects even with a green root verify.
        packages = {file.split("/")[1] for paths in state.get("phaseFiles", {}).values()
                    for file in paths if file.startswith("packages/")}
        packages.update(p.split("/")[1] for entry in state.get("phaseChecks", {}).values()
                        for p in entry["consumers"] if p.startswith("packages/"))
        for package in sorted(packages):
            manifest = read(ROOT / "packages" / package / "package.json")
            task = manifest["name"] + " typecheck"
            if "typecheck" not in manifest["scripts"]:
                raise Unsafe("missing-package-script")
            if task not in needed:
                needed.insert(needed.index("verify"), task)
        rules = scripts.get("verify:rules", "").split(" && ")
        if "pnpm run verify:rules" in chain and all(
                re.fullmatch(r"pnpm run [\w:-]+", step) for step in chain + rules):
            for child in ("verify:docs", "verify:lowcode-contracts"):
                if child not in requested and "pnpm run " + child in rules:
                    needed = [name for name in needed if name != child]
    if code or "verify" in needed:
        # A phase verify already compiles the entire frontend. Keep ordinary batches targeted.
        if not bundled:
            needed.insert(needed.index("verify") if "verify" in needed else len(needed), "typecheck")
    return list(dict.fromkeys(needed))


def require_compilers(state):
    """Check persisted compiler receipts again on resuming a previously verified candidate."""
    from gates import fingerprint
    files = [p for p in state["files"] if not p.endswith(".md")]
    if not files and "test:run" not in state["gates"]:
        return
    projects = {p.split("/")[1] for p in files if p.startswith("packages/")}
    if "test:run" in state["gates"]:
        projects.update(p.split("/")[1] for paths in state.get("phaseFiles", {}).values()
                        for p in paths if p.startswith("packages/"))
    waiting = {"root", *projects}
    candidate = fingerprint(state["candidate"], state["environment"])
    for name in state["gates"]:
        scope = compile_scope(state, name, state["candidate"])
        if scope:
            proof = state["verified"].get(name, {})
            if not (proof.get("exit") == 0 and proof.get("candidate") == candidate and covers(proof, scope)):
                raise Unsafe("compile-proof-drift")
            waiting.discard(scope["project"])
    if waiting:
        raise Unsafe("missing-compiler-project")


def compiled_baseline(state, head):
    """Reuse the actual pre-commit compilation only for the identical delivered source tree."""
    from gates import fingerprint
    pending = state.get("pending") or {}
    if (not pending.get("tree") or state.get("commit") != head or state.get("localHead") != head
            or state.get("baseline", {}).get("changes") or state.get("order") == "00-maintenance"):
        return {}
    name = "typecheck" if "typecheck" in state["gates"] else "verify"
    if name not in state["gates"]:
        return {}
    proof = state["verified"].get(name)
    if (not proof or proof.get("exit") != 0
            or not covers(proof, dict(project="root", compiler=compiler_inputs()))
            or proof.get("candidate") != fingerprint(state["candidate"], state["environment"])):
        raise Unsafe("compile-proof-drift")
    tree = pending["tree"]
    if (pending["head"] != state["candidate"]["head"] or git("rev-parse", head + "^{tree}") != tree
            or workspace().get("changes")):
        raise Unsafe("compile-tree-drift")
    return dict(typeBaseline=dict(head=head, tree=tree, gate=name, environment=state["environment"], proof=proof))


def lines_for_recovery(snapshot):
    """Store line fingerprints, never an extra copy of shared notes or private inputs."""
    return {key: [digest(line) for line in value.replace(b"\r\n", b"\n").splitlines(True)]
            for key, value in records(snapshot).items()}


def original_notes(state, current):
    """Reconstruct only to isolate our patch; a line not present in HEAD or the working file
    belongs to another editor and cannot be replaced by the automation.
    """
    restored = {}
    for name, hashes in state.get("baselineLines", {}).items():
        if state["baseline"]["changes"].get(name) == current["changes"].get(name):
            continue
        original = git("show", "HEAD:" + name).encode("utf-8") + b"\n"
        live = (ROOT / name).read_bytes().replace(b"\r\n", b"\n")
        lines = {digest(line): line for data in (original, live) for line in data.splitlines(True)}
        if any(key not in lines for key in hashes):
            raise Unsafe("overlapping-markdown")
        restored[name] = b"".join(lines[key] for key in hashes)
    return restored


def record_failure(state, gate):
    """One observed failure can affect several orders. Charge once per distinct failed candidate."""
    from policy import signature
    attempts = dict(state.get("attempts", {}))
    failures = dict(state.get("failureGroups", {}))
    evidence = state["failure"]
    key = state["order"]
    location = (sorted(evidence.get("failedFiles", [])) or evidence.get("planNode")
                or sorted(evidence.get("issues", [])) or evidence.get("details"))
    # Generic receipt errors in independent orders are not the same defect.
    if evidence.get("issues") and not evidence.get("planNode"):
        location = [key, location]
    if not location or not evidence.get("candidate"):
        attempts[key] = attempts.get(key, 0) + 1
        return attempts, failures, None
    group = signature([gate.split()[0], location,
                       sorted(evidence.get("positions", [])), evidence.get("exit")])
    prior = failures.get(group, {})
    if not prior.get("affected"):
        prior = {}
    events = list(prior.get("events", []))
    candidate = evidence["candidate"]
    if candidate not in events:
        events.append(candidate)
    count = max(prior.get("used", 0), attempts.get(key, 0))
    if candidate not in prior.get("events", []):
        count += 1
    attempts[key] = count
    affected = sorted(set(prior.get("affected", [])) | {key})
    failures[group] = dict(events=events, affected=affected, used=count, owner=prior.get("owner", key),
                           remedies=prior.get("remedies", []))
    return attempts, failures, group


def engineering_block(session, name):
    """Only a changed failure or an explicit, actionable correction can consume another batch."""
    state = session.state
    attempts, groups, group = record_failure(state, name)
    key = state["order"]
    count = attempts[key]
    session.update(failureGroups=groups, failureGroup=group)
    if count >= 3:
        # Preserve every file, leave the failed candidate out of subsequent commits.
        # Independent work can proceed only with a readable, intact formal matrix.
        independent = state.get("coverage") and key not in (COVERAGE, REVIEW)
        if independent:
            try:
                active = table()
                independent = key in active
            except (ValueError, IndexError, Unsafe):
                independent = False
        if independent:
            affected = groups[group]["affected"] if group else [key]
            blocked = {**state["blockers"], **{item: [] for item in affected}}
            exhausted = dict(state.get("exhausted", {}))
            for item in affected:
                exhausted[item] = dict(gate=name, evidence=state["failure"], affected=state.get("files", []),
                                       cause=group, fixes=state.get("fixes", []), at=now().isoformat())
            session.checkpoint("repair-budget", "select-ready", attempts=attempts, exhausted=exhausted,
                               blockers=blocked, status="READY", error="repair-budget", work=None,
                               fixes=[], candidate=workspace())
        else:
            session.checkpoint("repair-budget", "await-decision", attempts=attempts,
                               status="WAIT_DECISION", error="repair-budget", inputs=[])
        session.alert("repair-budget-" + key)
        return
    session.checkpoint("repair-required", "diagnose", work="repair", status="READY",
                       failedGate=name, attempts=attempts, candidate=workspace())


def plan_repair(session, snapshot):
    state = session.state
    if snapshot != state["candidate"]:
        raise Unsafe("repair-drift")
    failure = state["failure"]
    prompt = ("只读诊断已批准工作令 " + state["order"] + " 的失败。先核本次目标、根规约、通用规程、"
              "本令节点、原回执和对应候选差异，不展开整个计划或无关历史。" + STATE_FIELDS +
              "禁止改动、重跑全量、开启服务、实服操作或另开代理。"
              "本次未通过的检查 " + state["failedGate"] + "，结果 " + str(failure["exit"]) +
              "。同时查看 value.failure 的脱敏定位。若为回执问题，核实每个 issues 条目，"
              "对照实际实现和可复核依据，不得把未通过项删掉或改称成功。"
              "run 必须等于 " + state["run"] +
              "。根据实际改动和可读取的证据说明新根因与具体有效修法，没证据时填空。"
              "只输出 run, order, rootCause, fix, verification。verification 为能推翻修法的具体复验方法。核 failureGroups 中同一定位的原整改，不重复修法。不得输出源码原文、日志原文或凭据。")
    analysis = ask(session, prompt, "repair.json")
    key = digest(re.sub(r"\s+", "", analysis["rootCause"] + analysis["fix"]).encode())
    group = state.get("failureGroups", {}).get(state.get("failureGroup"), {})
    if (analysis["run"] != state["run"] or analysis["order"] != state["order"]
            or not analysis["rootCause"].strip() or not analysis["fix"].strip()
            or not analysis.get("verification", "").strip() or key in group.get("remedies", [])
            or key in state.get("fixes", []) or state.get("attempts", {}).get(state["order"], 0) >= 3
            or workspace() != snapshot):
        raise Unsafe("repair-evidence-insufficient")
    return analysis, key


def external_inputs(row, sources):
    """Only independent evidence can reopen an external order. Keep prior fingerprints."""
    members = [f"artifacts/acceptance/{key}.json" for key in row["ids"]]
    if row.get("actionDependencies"):
        from inputs import action_sources
        members.extend(sorted(action_sources(row, table())))
    selected = {}
    for source in sources:
        path = Path(source["path"]).as_posix()
        name = path.casefold()
        if name == LOG.casefold() or name.startswith("notes/plan-tree/") or (ROOT / path).is_dir():
            continue
        if re.fullmatch(r"artifacts/acceptance/\d+(?:-\d+)*\.json", name) and name not in members:
            continue
        selected.setdefault(name, source)
    # Older receipts sometimes watched only the shared work plan. Give them
    # real inputs without resetting any stored hash of a changed contract.
    extra = []
    if not any(not name.startswith("artifacts/acceptance/") for name in selected):
        extra = ["docs/architecture/appworks-project-planning/project-governance-contracts.md",
                 "backend-api-contracts/api-metadata.json"]
    return list(selected.values()) + watch([path for path in extra + members if path not in selected])


def dispatch(session, snapshot):
    state = session.state
    if not state.get("coverage"):
        return COVERAGE
    orders = table()
    priority = verified_fixes.priority(state, orders)
    if priority:
        return priority
    from run import source_changed
    blockers = dict(state["blockers"])
    for key in state.get("exhausted", {}):
        blockers[key] = []
        if key in orders:
            orders[key]["status"] = "待决"
    for item, sources in list(blockers.items()):
        if item in orders and orders[item]["status"] == "外部":
            blockers[item] = external_inputs(orders[item], sources)
    if blockers != state["blockers"]:
        session.update(blockers=dict(blockers))
    from inputs import screen, review_version
    qualified = screen(session, orders, blockers, snapshot, source_changed)
    # Validate the real dependencies, including blocked or exhausted prerequisites.
    resumed = {**orders, **qualified}
    pending = blockers.keys() - qualified.keys()
    key = choose(resumed, pending | (orders.keys() - qualified.keys()))
    if key is None:
        from commands import local_corrections
        proven = local_corrections(state, orders, snapshot)
        key = choose({**orders, **proven}, orders.keys() - proven.keys()) if proven else None
    if key is None:
        key = choose(orders, blockers)
    if key is not None:
        return key
    if state.get("reviewVersion") != review_version(state, snapshot["head"]):
        return REVIEW
    inputs = watch([LOG, "backend-api-contracts/api-metadata.json"])
    inputs.extend(watch([item["path"] for item in state.get("reviewInputs", [])]))
    # Keep the editions actually assessed. An arrival after screen() must wake us again.
    waiting = {item["path"]: item for item in inputs}
    for key, group in blockers.items():
        if key in orders and orders[key]["status"] == "外部":
            waiting.update({source["path"]: source for source in group})
    inputs = list(waiting.values())
    session.update(status="WAIT_DECISION" if any(row["status"] == "待决" for row in orders.values())
                   else "WAIT_EXTERNAL", inputs=inputs)
    session.alert("waiting-for-input")
    return None


def completed(session, head):
    state = session.state
    key = state["order"]
    block = dict(state["blockers"])
    if key in (COVERAGE, REVIEW):
        for order, row in table().items():
            if row["status"] == "外部":
                if order not in block:
                    pending = state.get("externalWatches", {}).get(order)
                    block[order] = pending or external_inputs(row, state.get("watch", []))
            elif row["status"] == "待决":
                block.setdefault(order, watch(row["files"]) + state.get("watch", []))
            elif row["status"] == "已验":
                block.pop(order, None)
            elif row["status"] == "待办" and order in block:
                if (order in state.get("exhausted", {}) or
                        state.get("screened", {}).get(order, {}).get("finding") != "satisfied"):
                    raise Unsafe("review-cannot-unblock")
                block.pop(order)
    if state.get("outcome") in ("external", "decision") and key not in (COVERAGE, REVIEW):
        block[key] = (external_inputs(table()[key], state["watch"])
                      if state["outcome"] == "external" else state["watch"])
    corrections = dict(state.get("localCorrections", {}))
    if state.get("localCorrection"):
        if state["localCorrection"] != key or state["outcome"] != "external" or key not in state["blockers"]:
            raise Unsafe("local-correction-lost-wait")
        block[key] = external_inputs(table()[key], [*state["blockers"][key], *state["watch"]])
        corrections[key] = dict(head=head, baseline=state["baseline"]["head"],
                                evidence=state["typedUpgrade"]["inspectedHashes"][key])
    groups = dict(state.get("failureGroups", {}))
    for group, issue in groups.items():
        if key in issue["affected"]:
            groups[group] = dict(issue, affected=[item for item in issue["affected"] if item != key])
    from inputs import review_version
    assessed = dict(state.get("screened", {}))
    # Keep the pre-verification edition. Never absorb an arrival during gates.
    rows = table() if state.get("watchScopes") else {}
    for item, scopes in state.get("watchScopes", {}).items():
        if item in block and item != state.get("localCorrection"):
            assessed[item] = dict(scope=scopes, finding="incomplete")
            if item in rows and rows[item].get("actionDependencies"):
                assessed[item]["waitingActions"] = waiting_actions(rows[item], rows, state.get("exhausted", {}))
    review_sources = state.get("watch", []) if key in (COVERAGE, REVIEW) else state.get("reviewInputs", [])
    version = state.get("reviewVersion")
    if key == REVIEW:
        reviewed = {**state, "reviewInputs": review_sources, "blockers": block}
        version = review_version(reviewed, head)
        if any(v["hash"] != w["hash"] for v, w in zip(review_sources, watch([s["path"] for s in review_sources]))):
            version = None
    session.checkpoint("batch-committed" if "localHead" in state else "batch-delivered",
                       "select-ready", status="READY", pending=None, work=None,
                       candidate=workspace(), coverage=key == COVERAGE or state.get("coverage", False),
                       localCorrections=corrections, localCorrection=None,
                       blockers=block, failureGroups=groups, externalWatches={}, screened=assessed, watchScopes={}, reviewVersion=version, review=head if key == REVIEW else state.get("review"),
                       reviewInputs=state.get("watch", []) if key in (COVERAGE, REVIEW) else state.get("reviewInputs", []),
                       failures=0, error=None, retry=None, baselineLines={}, fixes=[], inputs=[],
                       **verified_fixes.recorded(state, head), **phase_update(state, head), **compiled_baseline(state, head))
    session.checkpoint("next-scheduled", "select-ready", order="00", members=[])


def closure_evidence(state, snapshot):
    """A review may ask for closure only with an explicit per-condition evidence index."""
    if (state.get("outbox") or state.get("remoteWait") or state.get("remoteIntent")
            or not state.get("accepted") or state.get("review") != snapshot["head"]
            or state.get("phasePending") or state.get("phaseFiles") or state.get("phaseChecks") or state.get("phaseFailure")
            or state.get("blockers") or state.get("exhausted") or snapshot["changes"]
            or not can_reuse_typecheck(state, snapshot)
            or state.get("outcome") != "candidate" or not state.get("coverage")):
        return None
    text = LEDGER.read_text("utf-8")
    if text.count("<!-- iteration:final -->") != 1 or text.count("<!-- /iteration:final -->") != 1:
        return None
    section = text.split("<!-- iteration:final -->")[1].split("<!-- /iteration:final -->")[0]
    entries = re.findall(r"^([0-9]{2}) +#([a-z][a-z0-9-]+) +(.+)$", section, re.M)
    if ([i for i, _, _ in entries] != [f"{n:02}" for n in range(1, 21)]
            or any(text.count('<a id="' + ref + '"></a>') != 1 for _, ref, _ in entries)
            or len({description for _, _, description in entries}) != 20
            or not all(row["status"] == "已验" for row in table().values())):
        return None
    return section


def confirm_closure(session, snapshot):
    from commands import remote, read_refs
    from transport import permission
    state = session.state
    section = closure_evidence(state, snapshot)
    if not section:
        return False
    prompt = ("只读独立复核，勿改文件或调用业务服务。重读总计划完整批准目标、两份规约、"
              "原台账 iteration:final 的二十项证据及各原始取证依据、最终工程门禁和三端回读。"
              "核对第十五、二十节的正式类型、编译反例、实际收集、消费者及阶段证据，未验不得通过。"
              "逐项确认第二十八节双向核查、第二十九节二十项关闭条件、真实验收与运维移交。禁止将模拟、本地测试或声明当作签收。"
              "不确定时只列缺项，严禁推定通过。按 schema 返回运行身份、HEAD 及逐项有实证的编号（两位数字）。"
              "run 取 artifacts/appworks-iteration/state.json 的 value.run，missing 填缺失编号。")
    result = ask(session, prompt, "closure.json")
    head = snapshot["head"]
    if (result.get("run") != state["run"] or result.get("head") != head or not state["commandCount"]
            or result.get("missing") or result.get("confirmed") != [f"{n:02}" for n in range(1,21)]):
        missing = [k for k in result.get("missing", []) if re.fullmatch(r"0[1-9]|1\d|20", k)]
        session.update(closureDenied=state["reviewVersion"], missingFinal=missing or ["independent-review"])
        return False
    permission(session)
    refs = read_refs(remote)
    from inputs import review_version
    if (workspace() != snapshot or set(refs.values()) != {head}
            or state["reviewVersion"] != review_version(state, head)):
        raise Unsafe("final-delivery-drift")
    session.checkpoint("closure-confirmed", "disable-schedule", closing=True, status="DELIVERING",
                       remotes=refs, closure=dict(head=head, evidence=digest(section.encode()), at=now().isoformat()))
    return True


def advance(session, snapshot):
    state = session.state
    if ((state.get("staging") is not None or state.get("pending")) and state.get("typedUpgrade")
            and state["order"] != "00-maintenance"):
        require_compilers(state)
    if state.get("pending"):
        completed(session, commit(session))
        return
    if state.get("staging") is not None:
        from transport import resume_stage
        completed(session, resume_stage(session))
        return
    if "localHead" in state:
        if state["localHead"] != snapshot["head"]:
            raise Unsafe("local-head-drift")
    elif any(head != snapshot["head"] for head in state["remotes"].values()):
        raise Unsafe("not-current")
    work = state.get("work")
    if not work:
        from inputs import review_version
        if (state.get("reviewVersion") and state.get("closureDenied") != state["reviewVersion"]
                and state["reviewVersion"] == review_version(state, snapshot["head"])
                and confirm_closure(session, snapshot)):
            return
        key = dispatch(session, snapshot)
        from policy import guard_sdk
        guard_sdk({}, key, state.get("sdkActivation"))
        if not key:
            return
        session.resolved("waiting-for-input")
        contract = None if key in (COVERAGE, REVIEW) else order_contract(table(), key)
        members = [] if contract is None else table()[key]["ids"]
        correction = (key if contract and table()[key]["status"] == "外部"
                      and state.get("screened", {}).get(key, {}).get("finding") != "satisfied" else None)
        remaining = {k: v for k, v in state["blockers"].items() if k != key or correction}
        if correction:
            from commands import local_corrections
            if correction not in local_corrections(state, table(), snapshot):
                raise Unsafe("local-correction-drift")
        session.checkpoint("order", "baseline", order=key, baseline=snapshot, fixes=[], members=members,
                           blockers=remaining, watchScopes={}, repairInFlight=False, localCorrection=correction,
                           orderContract=contract, files=[], gates=[], message=None, watch=[],
                           localFix=verified_fixes.claim(state, table(), key) if contract else None,
                           priorValidation=state.get("verified", {}), scopeProof=None, localReview=None,
                           work="baseline", commit=None, candidate=snapshot, verified={}, writeRoots=None,
                           baselineLines=lines_for_recovery(snapshot))
    key = state["order"]
    if state["work"] == "baseline":
        if state["baseline"] != snapshot:
            raise Unsafe("baseline-drift")
        if key not in (COVERAGE, REVIEW):
            if can_reuse_typecheck(state, snapshot):
                session.checkpoint("reuse-type-baseline", "implement", baselineSource=state["typeBaseline"]["head"])
            else:
                if not check(session, "typecheck"):
                    session.update(status="WAIT_DECISION", error="typecheck-baseline")
                    return
                proof = dict(head=snapshot["head"], environment=state["environment"],
                             proof=state["verified"]["typecheck"]) if not snapshot["changes"] else None
                session.update(typeBaseline=proof, baselineSource=snapshot["head"])
        session.checkpoint("baseline", "implement", work="implement")
    if state["work"] in ("implement", "repair"):
        prompt = INSTRUCTIONS + "\n" + STATE_FIELDS + "本次正式工作令 " + key + "。"
        if key in (COVERAGE, REVIEW):
            prompt += "专项按批准范围逐项遍历，逐节点处理，保留完整授权核对与全覆盖验收。"
        if state["work"] == "repair":
            fix, identity = plan_repair(session, snapshot)
            prompt += "\n本批仅修复以下已复现失败及全部关联消费者。先核反例，保留已成功的增量。" + fix["rootCause"] + "，" + fix["fix"]
            prompt += "。复验 " + fix.get("verification", "")
            session.update(plannedRepair=identity)
        elif state.get("repairInFlight"):
            original_notes(state, snapshot)
            prompt += ("纠偏中断。仅接续原失败和原修法，核对 value.failure、候选差异、已修部分和剩余验证。"
                       "不能确认原修法或归属时报告 decision，禁止重新领取预算。")
        elif changed(state["baseline"], snapshot):
            original_notes(state, snapshot)
            prompt += ("\n本令中断，已有变动，先按原批记录、初始差异和实际文件恢复。仅在能核清归属时接续，"
                       "不确定必须报告 decision。返回的 files 按初始 baseline 计算，保留已有验证。")
        if key == COVERAGE:
            prompt += "\n" + AUDIT
        elif key == REVIEW:
            prompt += ("\n只按第二十八节作全项目双向复核，在台账登记新漏项和必要恢复条件。仅更新已授权表内项，"
                       "inputs 列本次独立验收、合同、部署、授权、接收证据和缺项的正式版本来源。核对 value.exhausted 的超预算事项并将原编号、失败与所需决定交接。未有充分的二十项真实证据禁止宣告关闭。仅在全部满足时在原台账内写最终总结、逐项验收和停机交接，使用 <!-- iteration:final --> 到 <!-- /iteration:final --> 独立段落，按行列 01 至 20，每行格式为两位编号、空格、#原台账证据锚点、空格、具体结论与证据。独立复核和最终三端回读由控制器负责。")
        else:
            prompt += "\n" + member_prompt(state)
            if key == "01-02-02-03":
                prompt += (" 直授业务已有独立验证候选 artifacts/appworks-implementation-takeover/01-02-02-03-direct.patch，"
                           "SHA256 为 8067d0d92d3d4f766fada3c7114cc7b8b17528895c122d4b5752abaa91c49431。"
                           "仅在本令基线核对指纹、原文件、范围和已有差异后接续。禁止重复应用。"
                           "重键及撤权要零派发，拒绝后保留后来的编辑和未知原次，申请审批前置不变。")
        if state.get("localFix") and state.get("writeRoots") is None:
            # The signed intake enumerates exact existing files. Grant only their immediate directories.
            roots = sorted({Path(path).parent.as_posix() for path in verified_fixes.selected(state)["files"]})
            session.checkpoint("local-fix-roots", "implement", writeRoots=roots)
            work_roots(session)
        if key not in (COVERAGE, REVIEW) and state.get("writeRoots") is None:
            from commands import reviewed_roots
            prior = reviewed_roots(state, snapshot, table()[key])
            if prior and workspace() == snapshot:
                session.checkpoint("verified-read-scope", "implement", status="RUNNING", writeRoots=prior,
                                   scopeProof=dict(order=key, head=snapshot["head"], generation=state["generation"],
                                                   contract=state["orderContract"], roots=prior, reviewed=True,
                                                   candidate=snapshot["fingerprint"]))
                work_roots(session)
        if state.get("localCorrection"):
            if state["localCorrection"] != key or not (state.get("scopeProof") or {}).get("reviewed"):
                raise Unsafe("local-correction-scope")
            prompt += ("仅按授权新反例修复原令本地业务。必须保留原外部项、全部正式缺口及待验范围，禁止推定服务已验。"
                       "除工程失败或交接外本令结果须为 external、blocked 和 inputs 均非空，矩阵保持外部。")
        if key not in (COVERAGE, REVIEW) and state.get("writeRoots") is None:
            session.checkpoint("select-write-roots", "implement", status="RUNNING")
            rows = table()
            scope = ask(session, "仅只读核必要目录。按两份规约的目录边界和本令成员 " + "、".join(rows[key]["ids"]) +
                        " 在主责节点按成员锚点定位真实入口和测试，不遍历计划树、总台账或历史，不重复实施审阅。"
                        + node_context(rows[key], rows) + action_notice(rows[key], rows, state.get("exhausted", {})) +
                        "主责文件 " + "、".join(rows[key]["files"]) + "。" + STATE_FIELDS +
                        "按 schema 返回 run、order、roots。逐字核对当次 value.run 和 value.order，run 必须是 " +
                        state["run"] + "，order 必须是 " + key + "。当前只读，无需列出 notes。只列必要的最小现有相对目录，"
                        "限 src 或 packages 的子目录、tests、docs、backend-api-contracts、config 及其子目录。"
                        "路径用 /，禁止根目录、工具及其他目录。", "scope.json")
            if scope["run"] != state["run"]:
                raise Unsafe("scope-run-mismatch")
            if scope["order"] != key:
                raise Unsafe("scope-order-mismatch")
            if not state["commandCount"]:
                raise Unsafe("scope-no-commands")
            if workspace() != snapshot:
                raise Unsafe("scope-workspace-drift")
            roots = list(dict.fromkeys(scope["roots"]))
            from commands import verified_roots
            verified_roots(roots)
            session.update(writeRoots=roots, scopeProof=dict(order=key, head=snapshot["head"],
                           generation=state["generation"], contract=state["orderContract"],
                           candidate=state["baseline"]["fingerprint"], roots=roots))
        scope = state.get("scopeProof")
        if scope and scope["order"] == key:
            if (scope["head"] != state["baseline"]["head"] or scope["contract"] != state["orderContract"]
                    or scope["roots"] != state.get("writeRoots")
                    or scope["candidate"] != state["baseline"]["fingerprint"]):
                raise Unsafe("scope-proof-drift")
            if scope.get("reviewed"):
                from commands import reviewed_evidence
                review = reviewed_evidence(state)["inspected"][key]
                items = review["targets"]
                prompt += ("已按真实调用固定以下必验目标。交接前保留对照和业务审阅。交接后由调度统一运行定稿测试和编译，"
                           "聚焦新增反例，不重复已有整套烟测。needed 只需补额外影响，不含已列项。"
                           + "、".join(reviewed_checks(state)) + "。")
                anchor = review.get("anchor", "appworks-intake-receipt-consistency-20261231")
                if review.get("checks"):
                    prompt += "按真实调用补包内、跨层和另一消费端验证，另核 " + "、".join(review["checks"]) + "。"
                prompt += ("\n先核原台账 #" + anchor + " 中本令的隔离反例。"
                           "已核主文件 " + items[0] + " 和正式测试入口 " + items[1] +
                           "。输入指纹与已复现的本地缺陷一致。优先将原反例固化为正式测试，先跑修前失败，再修源码并跑同例和真实消费者。"
                           "记录修前、修后实测文件及结果，把额外测试入口列入 focused 或 cross。测试文件已满可在同目录新增。"
                           "只改文档或只跑原绿例无法接收。反例若被上游拦截，按 handoff 交出新增的可复核反证，不能制造无意义差异。"
                           "按原令核全体成员，隔离试改未入仓，不能替代正式回归或签收。")
            prompt += ("\n只读选目录已核本令、基线与范围。直接按所列目录检查真实实现、调用方、测试和缺口。"
                       "规约及合同按要求读一次，原令已有证据按当次输入复核。无需另做全仓盘点或重选目录。")
        prompt += verified_fixes.apply_once(session, snapshot)
        if state.get("localFix") and not state.get("repairInFlight") and state["work"] == "implement":
            prompt += verified_fixes.review_scope(state)
        prompt += ("\n本次返回 run 必须逐字等于 " + state["run"] + "，order 必须等于 " + key +
                   "。generation 返回本次执行代次整数 " + str(state["generation"]) + "。禁止修改总计划的 iteration:plan 区、授权正文或预算。涉及后端先只读核对授权第十一节指定的后端全景手册中相关接口及其调用。以本轮 baseline 和主仓根目录的 git status 核文件，"
                   "files 列出全部本批差异，含 notes/ 路径前缀。receipt 只填本轮新增锚点 id，不含 #。")
        repairing = state["work"] == "repair"
        session.checkpoint("implementing", "inspect-changes", status="RUNNING", work="implement",
                           repairInFlight=repairing or state.get("repairInFlight", False))
        result = ask(session, prompt, "result.json", write=True)
        after = workspace()
        if state.get("version") == 2:
            from policy import check as check_policy
            check_policy(state, table())
            if result.get("generation") != state["generation"]:
                raise Unsafe("result-generation-mismatch")
        check_report_identity(state, result)
        if state.get("plannedRepair"):
            item = state["plannedRepair"]
            group = state.get("failureGroup")
            groups = dict(state.get("failureGroups", {}))
            if group in groups:
                groups[group] = {**groups[group], "remedies": groups[group]["remedies"] + [item]}
            session.update(fixes=state.get("fixes", []) + [item], failureGroups=groups, plannedRepair=None)
        if result["result"] == "handoff" and after != snapshot:
            checked_changes(session, result, after)
            session.checkpoint("handoff", "implement", status="RECOVERING", candidate=after, work="implement")
            return
        if result["result"] == "repair" and result["failed"]:
            checked_changes(session, result, after)
            session.update(failure=dict(exit="reported", candidate=after["fingerprint"],
                                        details=digest(repr(result["failed"]).encode())),
                           files=changed(state["baseline"], after))
            engineering_block(session, "focused-smoke")
            return
        if repairing and after == snapshot:
            # Metadata corrections can be verified against an existing, uncommitted candidate.
            previous = state["failure"].get("issues", [])
            if not previous or not set(previous) <= {"missing-evidence", "missing-increment"}:
                raise Unsafe("no-repair-increment")
        sources = watch(result.get("inputs", []))
        verified_fixes.review_checkpoint(session, result, after)
        try:
            files, gates = validate_result(session, result, after)
        except (MissingMember, ReceiptGap) as gap:
            corrected = verified_fixes.reconcile_receipt(session, result, after, gap)
            if corrected:
                after = corrected
                files, gates = validate_result(session, result, after)
            else:
                issues = gap.issues if isinstance(gap, ReceiptGap) else ["member-evidence-" + str(gap)]
                if workspace() != after:
                    raise Unsafe("repair-drift")
                session.update(failure=dict(exit="missing-evidence", candidate=after["fingerprint"], issues=issues),
                               files=changed(state["baseline"], after))
                engineering_block(session, issues[0])
                return
        # Only after the original order, evidence, coverage and matrix have all passed.
        if key not in (COVERAGE, REVIEW):
            after, files, gates = verified_fixes.align_references(session, result, after, (files, gates))
        # Capture missing evidence as well as existing files before the gates.
        # A sample delivered during verification must be visible on resumption.
        external = {}
        if key in (COVERAGE, REVIEW):
            external = {order: external_inputs(row, sources) for order, row in table().items()
                        if row["status"] == "外部" and order not in state["blockers"]}
        elif result["result"] == "external":
            sources = external_inputs(table()[key], sources)
        from inputs import baseline
        rows = table()
        scopes = {k: baseline(k, rows[k], saved) for k, saved in external.items()}
        if key in rows and result["result"] == "external":
            scopes[key] = baseline(key, rows[key], sources)
        session.checkpoint("changes", "verify", candidate=after, files=files, gates=gates, watchScopes=scopes,
                           work="verify", outcome=result["result"], message=result["message"],
                           watch=sources, externalWatches=external)
    if state["work"] == "verify":
        if workspace() != state["candidate"]:
            raise Unsafe("verification-drift")
        for name in state["gates"]:
            if not check(session, name):
                if name in ("verify", "test:run"):
                    session.update(phaseFailure=dict(gate=name, current=key, files=state["files"],
                                                    earlier=state.get("phaseFiles", {}), evidence=state["failure"]))
                engineering_block(session, name)
                return
        session.checkpoint("verified", "stage", work="stage")
    if state["work"] == "stage" and key != "00-maintenance":
        require_compilers(state)
    if workspace() != state["candidate"]:
        raise Unsafe("delivery-drift")
    shared = original_notes(state, state["candidate"])
    head = stage(session, state["baseline"], state["candidate"], state["files"], shared)
    completed(session, head)


INSTRUCTIONS = """仅接续本仓本次排定的一份工作令。授权正文位于 notes/plan-tree/00-appworks-plan.md 的 appworks-goal 区，调度逐令核全本版本。遵守 AGENTS.md，改码前读 ai-coding-kit/AGENTS.md，已提供的规约只补缺段。按计划树取本令各成员的目标、约束、交付与验收，父级只核直属边界。notes/data-space-retirement-ledger.md 只定位本令行和原批证据锚点。只沿直接前置、实际调用、失败证据取相关合同。禁止向上下文输出整份总方案、全表、整份运行状态或完整测试日志。遇证据缺口只扩读关联条款，授权不明停相关动作。只处理 value.order，按该令正常、拒绝、反例、已验范围、接收人及恢复条件工作。先运行 git --no-optional-locks status --short --branch。先核实当前差异和上次证据，禁止重写中断现场。每次写前核 value.run 和 generation、epoch.json、control.json 仍健康且允许。不得操作调度、身份、任务、锁、运行状态、Git 索引或历史。绝不另开代理、启动监听、改 Java、操作生产、真实写入、审批、授权、对外发送、触发业务命令、接触凭据或绕开沙箱。禁止编辑 tools/appworks-iteration、其他工作所有的改动和不相关文件。禁止暂存、提交及推送。遇未知只查原次，不自动派发。禁止更改或跳过门禁。你只能在批准范围实施，一次交出一个可验证增量，无新证据不重做。
控制器负责改前基线、按优先级合并阶段门禁、提交与推送。日常只做本批定向和实际影响范围验证，涉及按阶段合验的失败先看 value.phaseFailure 对照原批归属。你负责研读、按原主责节点明确工作令、定位并成组修复，先做反例、即时定向烟测和必要整改，记录实际调用、失败恢复、实服和待验状态。把主责、接收方及证据写入原节点和原台账。修改原有未提交文档时只能在不重叠的上下文加入本批独立段落。既有未提交源码、合同或配置不可改动。代码变更还须在 notes/ai-code-metrics.md 留真实度量。不得编造控制器尚未跑的验证或签收。不要运行全量。遇到接近上下文限制时先交接，在原记录写明未做项再退出。
按照 schema 回应。run、order 使用实际值。result 用 candidate（全部成员工程已验，普通工作令的矩阵本行须为已验），external（仅外部条件），decision（须决定），repair（有新反例和明确修法）或 handoff（中断待续）。increment 说明实际交付差额，receipt 指向台账中本轮唯一新增的 HTML 锚点 id，message 用 fix: 中文说明 或 docs: 中文说明，用一个半角空格分隔冒号与说明。例如 fix: 核对原应用授权关系。只取标题，不带句号、引号或反引号，说明仅用汉字、字母和数字，4 到 115 字。files 为相对本批初始状态实际改动的所有仓内相对路径，使用 /。verified 列实际通过项。failed 只列尚未解决的工程失败，此时返回 repair，禁止删除失败记录。已修复的失败在原台账写初次错误、整改和复验证据。blocked 只填阻断本令的事项，不得省略。不可用模拟通过替代服务验收。没有正式来源和实际调用方时，不增加孤立的产品适配器。evidence 列真实证据路径。blocked、reason、rootCause、fix、recommendation 为受阻事项和已确认根因、修复建议及下一步。external 和 decision 须按成员说明明确外部或待决，inputs 填可检测的正式依据，限 backend-api-contracts、docs、notes、config、artifacts/acceptance 下的仓内文件相对路径。needed 列控制器须运行的适用命令，定向填 "focused tests/实际文件.test.ts"，公共重构填 "cross packages/实际包内.test.ts tests/实际消费.test.ts"，包内填 "@spark-appworks/实际包名 typecheck" 和 "@spark-appworks/实际包名 test:run"，按需填 generate:class-model-surface、verify:class-model、verify:lowcode-contracts、build、verify:dist。仅正式构建交付时成对填写 build 和 verify:dist。不得为普通批次申请构建或根门禁。不用填 verify、test:run、tree、verify:docs。各项只能列实际存在且已核实的路径。"""

AUDIT = """本次只实施总目标第十二、十三节首次全项目对账与一次排令，禁止业务实施。按原编号、现行工作包、原批和证据逐项判断。tools/appworks-iteration/orders.py 的 plan_leaves() 提供从现行计划读取的所有末级编号和文件。查 20 包矩阵、追踪、各项前置及接收，已有结论只复用有效证据。矩阵发生实质失配只交付只读差距和所需决定。请将核查结论和唯一工作令表加入 notes/data-space-retirement-ledger.md 的 G2 本地工作令队列下，按下列格式以独立段落插入，表首尾不放其他正文。表中不得出现例行占位项。
<!-- iteration:orders -->
| 主责 | 末级项 | 业务包 | 预期结果及接收方 | 必要前置 | 优先级 | 工程状态 |
| --- | --- | --- | --- | --- | --- | --- |
（数据行）
<!-- /iteration:orders -->
每个业务结果一行，主责是原末级项编号，末级项是以该编号开头、空格分隔的同一结果的全部原末级编号。全表无遗漏无重复。业务包为 01 至 20 的适用编号，多个空格分隔。前置为 - 或必须已验的其他行的主责编号，空格分隔，不把协作误作前置。优先级按授权第十三节 1 至 8，维度研究最后。状态限 待办、已验、外部、待决，已验仅指本令工程交付，业务签收分开记录，外部和待决须有原责任及恢复条件。继承各原节点输入、范围、合同、业务接收、反例、失败处置与退出条件。已验未变不安排重做，未解断点应有具体交付内容。以命令 python -B -X utf8 -c "import sys;sys.path.insert(0,'tools/appworks-iteration');import orders;print(len(orders.table()))" 核对完整性。注意当前仓内目录名为 tools/appworks-iteration，未安装 Python 时直接按表格交付，由控制器复核。只交增量，不改调度，禁止生产写入。对每个外部或待决根因，按原编号明确责任方、受影响对象、最少输入和恢复动作，在结果 inputs 中列出可检测变化的依据文件。结果 files 必须列出实际改动，message 用 docs: 中文说明，receipt 填不含 # 的英文锚点名。如核验发现漏项，请在本轮内先纠正。"""
