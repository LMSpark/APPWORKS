"""Read formal work orders from the ledger. Never infer 'complete' from an empty queue."""
from pathlib import Path
import re
from runtime import ROOT, PLAN, LEDGER, Unsafe, digest
from collections import Counter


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
        work[key] = dict(ids=ids, group=group, dependencies=[] if dependencies == "-" else dependencies.split(),
                         rank=int(rank), status=status, outcome=outcome)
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


def choose(orders, blocked):
    def ready(item):
        key, row = item
        return (key not in blocked and row["status"] == "待办"
                and all(orders[dep]["status"] == "已验" for dep in row["dependencies"]))
    ranked = sorted(filter(ready, orders.items()), key=lambda item: (item[1]["rank"], item[0]))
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
