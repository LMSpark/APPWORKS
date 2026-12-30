"""A version change is admitted only during the approved, quiescent maintenance order."""
import json
from runtime import ROOT, HERE, PLAN, LEDGER, Unsafe, digest, goal

APPROVED = "791c206f110beb6c556508440f162fc09428864b05ca7325c02d5ab62dc13ab6"
PRIOR = "e6b80f3b90da499d26c0f5df6267038afeac2e968c960e766e8c0bd612d742a8"
SOURCE = "92537051c887cdef3e323e1096ce3aa38af3b9d18c86d82b1170f6e392cb8add"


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
    if (state["version"] != 1 or prior["version"] != 1 or state["order"] != "00-maintenance"
            or change.get("prior") != signature(prior) or saved["hash"] != change["prior"]
            or state["goal"] != PRIOR or prior["goal"] != PRIOR or change.get("oldGoal") != PRIOR
            or change.get("source") != SOURCE or change.get("newGoal") != APPROVED
            or change.get("queue") != queue(rows) or prior["generation"] != change["generation"]
            or prior["checkpoint"] != change["checkpoint"] or prior["candidate"] != state["baseline"]
            or prior["candidate"]["head"] != change["head"] or prior["order"] != "00"
            or prior.get("lease") or prior["status"] != "READY" or not prior["coverage"]
            or not prior["accepted"] or any(prior.get(k) or state.get(k) for k in ("pending", "staging", "completed"))
            or any(state.get(k) != prior.get(k) for k in ("proofs", "root", "accepted", "coverage", "attempts",
                    "exhausted", "fixes", "lastDelivery", "priorValidation", "project"))
            or any(state["blockers"].get(k) != v for k, v in prior["blockers"].items())
            or set(state["blockers"]) != {k for k, v in rows.items() if v["status"] == "外部"}):
        raise Unsafe("migration-incompatible")
    return dict(version=2, goal=APPROVED, controllerVersion=controller(), queueVersion=queue(rows),
                authorization=authorization(), upgrade=change)


def check(state, rows=None):
    if (state["version"] != 2 or state["root"] != str(ROOT) or state["goal"] != APPROVED
            or state.get("controllerVersion") != controller() or state.get("authorization") != authorization()):
        raise Unsafe("unauthorized-version")
    if rows is not None and state.get("queueVersion") != queue(rows):
        raise Unsafe("queue-changed")
