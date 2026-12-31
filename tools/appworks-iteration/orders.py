"""Read formal work orders from the ledger. Never infer 'complete' from an empty queue."""
from pathlib import Path
import re
from runtime import ROOT, PLAN, LEDGER, Unsafe, digest
from collections import Counter


def node_context(row, rows):
    """Use only the owning nodes, their immediate parent boundaries and direct blockers."""
    parents = {}
    for source in row["files"]:
        number = re.match(r"^(\d+(?:-\d+)*)-", Path(source).name)
        if not number:
            continue
        parent = number[1].rpartition("-")[0]
        if not parent or parent == "00" or parent in parents:
            continue
        choices = [p for p in PLAN.parent.glob(parent + "-*.md")
                   if not re.match(r"\d+(?:-|\.md$)", p.name[len(parent)+1:])]
        if len(choices) != 1 or choices[0].resolve() != choices[0] or choices[0] == PLAN:
            raise Unsafe("plan-parent-identity")
        path = choices[0]
        title, _, body = path.read_text("utf8").partition("\n## 目标与边界\n")
        if not body or title.split()[:2] != ["#", parent]:
            raise Unsafe("plan-parent-boundary")
        goal = body.strip().split("\n", 1)[0].strip()
        link = Path(source).with_name(path.name).as_posix()
        parents[parent] = link + ("（" + goal + "）" if 0 < len(goal) <= 180 else "#目标与边界")
    deps = [key + " " + rows[key]["status"] for key in row.get("dependencies", ())]
    return ("直属父级仅取边界和对应交接 " + "、".join(parents.values()) + "。" if parents else "") + (
        "直接前置 " + "、".join(deps) + "。" if deps else "")


def plan_leaves():
    """An inline row is a leaf only when its numbered child document does not exist."""
    documents = {}
    inline = {}
    for path in PLAN.parent.glob("*.md"):
        text = path.read_text("utf-8")
        key = text.split(maxsplit=2)[1]
        if key in documents:
            raise Unsafe("duplicate-node")
        documents[key] = path
        body = text.split("\n## 工作内容\n")[1].split("\n## ")[0]
        for line in body.splitlines():
            cells = [col.strip() for col in line.strip("|").split("|")]
            matched = re.search(r'<a id="(\d{2,}(?:-\d{2,})+)">', cells[0])
            if not matched or len(cells) != 6:
                continue
            item = matched[1]
            if item in inline or not item.startswith(key + "-"):
                raise Unsafe("invalid-leaf")
            inline[item] = path.relative_to(ROOT).as_posix()
    return {key: inline[key] for key in sorted(inline) if key not in documents}


def prerequisites(cell):
    """A plain key gates the order. A key@action gates only that action and full acceptance."""
    dependencies, actions = [], {}
    if cell == "-":
        return dependencies, actions
    for token in cell.split():
        key, suffix, action = token.partition("@")
        if not re.fullmatch(r"\d{2,}(?:-\d{2,})+", key) or key in dependencies:
            raise Unsafe("invalid-prerequisite")
        if suffix:
            if not re.fullmatch(r"[一-龥]{2,40}", action):
                raise Unsafe("invalid-action-prerequisite")
            actions[key] = action
        dependencies.append(key)
    if not dependencies:
        raise Unsafe("missing-prerequisite")
    return dependencies, actions


def table():
    text = LEDGER.read_text("utf-8")
    packages = set(re.findall(r"^\| (\d+) [^|\n]+ \|", text.split("## 工作包矩阵")[1].split("### ")[0], re.M))
    if not packages or text.count("<!-- iteration:orders -->") != 1 or text.count("<!-- /iteration:orders -->") != 1:
        raise Unsafe("missing-matrix-or-orders")
    rows = text.split("<!-- iteration:orders -->")[1].split("<!-- /iteration:orders -->")[0].strip().splitlines()
    leaves = plan_leaves()
    assignments = []
    work = {}
    for row in rows[2:]:
        key, members, group, outcome, dependencies, rank, status = [c.strip() for c in row.strip("|").split("|")]
        ids = members.split()
        if (not ids or ids[0] != key or key in work or not set(group.split()) <= packages or not group
                or rank not in set("12345678") or not outcome or status not in ("待办", "已验", "外部", "待决")):
            raise Unsafe("order-fields")
        assignments.extend(ids)
        required, actions = prerequisites(dependencies)
        work[key] = dict(ids=ids, group=group, dependencies=required,
                         rank=int(rank), status=status, outcome=outcome)
        if actions:
            work[key]["actionDependencies"] = actions
    if Counter(assignments) != Counter(leaves.keys()):
        raise Unsafe("order-coverage")
    for key, order in work.items():
        if not set(order["dependencies"]) <= work.keys():
            raise Unsafe("unknown-dependency")
        order["files"] = sorted({leaves[item] for item in order["ids"]})
    # Do not confuse an impossible circular dependency with an external wait.
    from graphlib import CycleError, TopologicalSorter
    try:
        tuple(TopologicalSorter({k: v["dependencies"] for k, v in work.items()}).static_order())
    except CycleError as error:
        raise Unsafe("cyclic-dependency") from error
    return work


def can_begin(row, done):
    """An annotated dependency never waives a different, whole-order prerequisite."""
    return set(row["dependencies"]) - row.get("actionDependencies", {}).keys() <= done


def waiting_actions(row, rows, exhausted=()):
    return {key: action for key, action in row.get("actionDependencies", {}).items()
            if key in exhausted or rows[key]["status"] != "已验"}


def action_notice(row, rows, exhausted=()):
    if not row.get("actionDependencies"):
        return ""
    waiting = waiting_actions(row, rows, exhausted)
    detail = "、".join(f"{action}（等待 {key}）" for key, action in waiting.items())
    restriction = ("未就绪的动作须停用，包括" + detail +
                   "。只核独立路径及拒绝反例，逐成员交接缺口，整令不得标已验。") if detail else ""
    return (restriction + "先读原节点“责任与前置”中允许独立办理的范围。逐动作核本人入口、正式来源、原回执和独立回读。"
            "工程前置通过不授予权限。受托仍核逐应用委派，申请来源仍核原申请和并发裁决。"
            "沿用原令及剩余预算，不重做已验独立动作。")


def priority_order(rows):
    """An unmet prerequisite inherits the urgency of its consumers, including scoped actions."""
    from graphlib import TopologicalSorter
    ranks = {key: row["rank"] for key, row in rows.items()}
    dependencies = {k: [p for p in row["dependencies"] if p in rows and rows[p]["status"] != "已验"]
                    for k, row in rows.items() if row["status"] in ("待办", "外部")}
    suppliers = set()
    for child in reversed(tuple(TopologicalSorter(dependencies).static_order())):
        for parent in dependencies.get(child, []):
            ranks[parent] = min(ranks[parent], ranks[child])
            suppliers.add(parent)
    return {key: (rank, key not in suppliers, key) for key, rank in ranks.items()}


def choose(orders, blocked):
    done = {key for key, row in orders.items() if row["status"] == "已验"}
    def ready(item):
        key, row = item
        return key not in blocked and row["status"] == "待办" and can_begin(row, done)
    priority = priority_order(orders)
    ranked = sorted(filter(ready, orders.items()), key=lambda item: priority[item[0]])
    return ranked[0][0] if ranked else None


def watch(paths):
    result = []
    for path in paths:
        file = ROOT / path
        if (not re.fullmatch(r"(?:backend-api-contracts|docs|notes|config|artifacts/acceptance)/[\w. /-]+", path)
                or not file.resolve().is_relative_to(ROOT) or ".." in file.parts):
            raise Unsafe("input-out-of-scope")
        result.append({"path": path, "hash": digest(file.read_bytes()) if file.is_file() else None})
    return result
