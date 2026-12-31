"""A version change is admitted only during the approved, quiescent maintenance order."""
import json
from runtime import ROOT, HERE, PLAN, LEDGER, Unsafe, digest, goal

TWO_ORDER = "1493d0c77e9a16b4e291c2698dc03e891fe6a07d16513c44fc8bd0ebaea2c084"
APPROVED = "66a795cd1c5aa4b31393418c90b58028cca939221a281c27be9b36a7820a97f7"
PRIOR = "791c206f110beb6c556508440f162fc09428864b05ca7325c02d5ab62dc13ab6"
PREDECESSOR = "f38ce0418bb7d2d8418cf5fe2fad19ac57a8cdc93afb6c84cb422a93608bcfad"
SOURCE = "ac88b2ccc0aae94fa8bce89a9d9108f1492f136d7ca80309963297319fe97d86"


def signature(value):
    return digest(json.dumps(value, sort_keys=True).encode())


def queue(rows):
    return signature({k: {j: v for j, v in row.items() if j != "status"} for k, row in rows.items()})


def controller():
    return signature({p.name: digest(p.read_bytes()) for p in HERE.iterdir()
                      if p.suffix in (".py", ".json", ".ps1") and p.is_file()})


def region(text, name):
    start, end = "<!-- iteration:" + name + " -->", "<!-- /iteration:" + name + " -->"
    if text.count(start) != 1 or text.count(end) != 1 or text.index(end) < text.index(start):
        raise Unsafe("invalid-" + name)
    return text.split(start)[1].split(end)[0]


def authorization():
    plan = region(PLAN.read_text("utf8"), "plan")
    ledger = LEDGER.read_text("utf8")
    headers = region(ledger, "orders").strip().splitlines()[:2]
    if ("<!-- appworks-goal:start -->" not in plan or "<!-- appworks-goal:end -->" not in plan
            or digest(goal().encode()) != APPROVED):
        raise Unsafe("goal-version")
    budget = [line for line in ledger.splitlines() if line.startswith("- **开令口径**")]
    if len(budget) != 1:
        raise Unsafe("order-budget")
    return signature([plan, headers, budget])


def upgrade(state, saved, rows):
    """Check against the sealed predecessor, including counters and every assigned leaf."""
    prior = saved["value"]
    change = state.get("maintenance", {})
    if (state["version"] != 2 or prior["version"] != 2 or state["order"] != "00-maintenance"
            or change.get("controller") != PREDECESSOR or prior.get("controllerVersion") != PREDECESSOR
            or prior.get("queueVersion") != queue(rows) or prior["candidate"].get("changes")
            or change.get("prior") != signature(prior) or saved["hash"] != change["prior"]
            or state["goal"] != PRIOR or prior["goal"] != PRIOR or change.get("oldGoal") != PRIOR
            or change.get("source") != SOURCE or change.get("newGoal") != TWO_ORDER
            or change.get("queue") != queue(rows) or prior["generation"] != change["generation"]
            or prior["checkpoint"] != change["checkpoint"] or prior["candidate"] != state["baseline"]
            or prior["candidate"]["head"] != change["head"] or prior["order"] != "00"
            or prior.get("lease") or prior["status"] != "READY" or not prior["coverage"]
            or not prior["accepted"] or any(prior.get(k) or state.get(k) for k in ("pending", "staging", "completed"))
            or any(state.get(k) != prior.get(k) for k in ("proofs", "root", "accepted", "coverage", "attempts",
                    "exhausted", "fixes", "lastDelivery", "priorValidation", "project", "phasePending",
                    "controllerVersion", "verified", "failureGroups", "screened", "queueVersion", "upgrade"))
            or any(state["blockers"].get(k) != v for k, v in prior["blockers"].items())
            or set(state["blockers"]) != {k for k, v in rows.items() if v["status"] == "外部"}):
        raise Unsafe("migration-incompatible")
    return dict(version=2, goal=TWO_ORDER, controllerVersion=controller(), queueVersion=queue(rows),
                authorization=authorization(), cadenceUpgrade=change)


def check(state, rows=None):
    if (state["version"] != 2 or state["root"] != str(ROOT) or state["goal"] != APPROVED
            or state.get("controllerVersion") != controller() or state.get("authorization") != authorization()):
        raise Unsafe("unauthorized-version")
    if rows is not None and state.get("queueVersion") != queue(rows):
        raise Unsafe("queue-changed")
