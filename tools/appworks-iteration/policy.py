"""A version change is admitted only during the approved, quiescent maintenance order."""
import json
from runtime import ROOT, HERE, PLAN, LEDGER, Unsafe, digest, goal

TWO_ORDER = "1493d0c77e9a16b4e291c2698dc03e891fe6a07d16513c44fc8bd0ebaea2c084"
CONTINUOUS = "66a795cd1c5aa4b31393418c90b58028cca939221a281c27be9b36a7820a97f7"
TYPED_SOURCE = "a261ffb698b7683cc6f2225f266fb09198ec3fb408342e5e9f1e367391199004"
APPROVED = "203d56618d86fdec77762e7ccf5559071a0e249d7da33b3fd027c9fc41ed7869"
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


APPROVED_ACTIONS = {
    "01-01-01-03": {
        "01-01-01-01": "正式开通与停用恢复"
    },
    "01-01-05-02-03": {
        "01-01-05-02-01": "正式部署与启用"
    },
    "01-02-01-03": {
        "01-02-01-01": "正式委派维护与目标切换"
    },
    "01-03-01-03": {
        "01-03-01-01": "正式建设与发布"
    },
    "03-04-06-02-03": {
        "03-04-06-02-01": "实服条件提交与原次查证"
    }
}


def prior_orders(rows):
    """Only the five approved whole-order dependencies may become action-specific."""
    original = {key: dict(row) for key, row in rows.items()}
    for key, rule in APPROVED_ACTIONS.items():
        row = original.get(key, {})
        if (row.get("dependencies") != list(rule) or row.get("status") != "待办"
                or row.pop("actionDependencies", None) != rule):
            raise Unsafe("typed-migration-incompatible")
    return original


def admit_types(state, archive, rows):
    """Admit the new text only from a sealed, idle, fully delivered predecessor."""
    prior = archive["value"]
    item = state.get("maintenance") or {}
    original = prior_orders(rows)
    carry = ("version project root coverage accepted proofs attempts failureGroups exhausted blockers screened "
             "phasePending phaseFiles phaseProof phaseFailure phaseChecks localHead lastDelivery deliveryReceipts outbox "
             "remoteIntent remoteWait remotes reviewInputs appliedFixes fixes receiptPreflight queueVersion "
             "typeBaseline priorValidation authorization controllerVersion goal").split()
    if (state["order"] != "00-maintenance" or prior["order"] != "00" or prior["version"] != 2
            or prior["status"] != "READY" or prior["step"] != "next-scheduled" or prior["candidate"]["changes"]
            or prior["goal"] != CONTINUOUS or item.get("oldGoal") != CONTINUOUS or item.get("newGoal") != APPROVED
            or item.get("source") != TYPED_SOURCE or item.get("queue") != queue(original)
            or prior["queueVersion"] != queue(original) or item.get("approvedQueue") != queue(rows)
            or not prior["accepted"] or not prior["coverage"] or prior["candidate"] != state["baseline"]
            or item.get("head") != prior["localHead"] or prior["candidate"]["head"] != prior["localHead"]
            or prior["lastDelivery"]["head"] != prior["localHead"] or item.get("generation") != prior["generation"]
            or item.get("checkpoint") != prior["checkpoint"] or item.get("controller") != prior["controllerVersion"]
            or item.get("prior") != signature(prior) or archive["hash"] != item["prior"]
            or item.get("previousAuthorization") != prior["authorization"] or item.get("authorization") != authorization()
            or item.get("rows") != signature(original) or any(state.get(k) != prior.get(k) for k in carry)
            or any(prior.get(k) for k in ("lease", "maintenance", "work", "pending", "staging", "closing", "completed", "outbox"))
            or any(state.get(k) for k in ("pending", "staging", "completed", "closing", "typedUpgrade"))
            or state["step"] != "maintenance-verified" or state.get("maintenanceVersion") != controller()
            or state.get("maintenancePriorProof") != prior["verified"]
            or state["candidate"]["head"] != item["head"] or state["candidate"]["changes"] != state["typedScope"]
            or sorted(item["files"]) != sorted(state["typedScope"])):
        raise Unsafe("typed-migration-incompatible")
    return dict(goal=APPROVED, controllerVersion=controller(), authorization=authorization(), queueVersion=queue(rows))


SDK_PLANNING = frozenset(f"01-01-04-{n:02d}" for n in range(4, 9))


SDK_AUTHORITY = signature(["v1", sorted(SDK_PLANNING), 1, 2, "findLowcodeApplicationById",
                           "150668365c76214802f6709e64c269a596cb132d829d8e5cfe56e68054b2252b"])


def guard_sdk(rows, key=None, activation=None):
    """Planning approval alone cannot dispatch, resume, or certify product work."""
    if activation == SDK_AUTHORITY:
        return
    if key in SDK_PLANNING or any(k in rows and rows[k]["status"] != "待决" for k in SDK_PLANNING):
        raise Unsafe("sdk-implementation-unapproved")


def check(state, rows=None):
    guard_sdk(rows or {}, state.get("order"), state.get("sdkActivation"))
    if (state["version"] != 2 or state["root"] != str(ROOT) or state["goal"] != APPROVED
            or state.get("controllerVersion") != controller() or state.get("authorization") != authorization()):
        raise Unsafe("unauthorized-version")
    if rows is not None and state.get("queueVersion") != queue(rows):
        raise Unsafe("queue-changed")

SDK_BASELINE = "5d9aeed2b59bf71e7422bc640bdf6a18123c5607e5e450f77d11777f9951a42f"


def preserved_research(state, changes):
    """Continue only on the sealed, byte-identical pre-existing research files."""
    return (changes == state.get("baseline", {}).get("changes") and signature(changes) == SDK_BASELINE
            and state.get("sdkActivation") == SDK_AUTHORITY)

def admit_sdk(state, archive, rows):
    """Preserve the prior ledger, budget, sealed research and per-remote outbox."""
    prior = archive["value"]
    proof = state.get("maintenance") or {}
    original = {k: v for k, v in rows.items() if k not in SDK_PLANNING}
    keep = ("attempts exhausted blockers failureGroups phasePending phaseChecks phaseFiles phaseFailure "
            "phaseProof proofs verified screened localHead outbox remoteIntent remoteWait remotes lastDelivery "
            "appliedFixes accepted coverage authorization controllerVersion queueVersion goal").split()
    if (archive["hash"] != signature(prior) or proof.get("prior") != archive["hash"]
            or proof.get("source") != "8b0816e5d76fbeaa56746656648e68372da4ead32f61bd49f06e5bd676938069"
            or prior["maintenance"] != dict(handoff=prior["localHead"], name="sdk-v1", source=proof["source"])
            or prior["order"] != "00" or prior["status"] != "READY" or prior["step"] != "next-scheduled"
            or prior["goal"] != "4dfa1b9be2b9f3ce3a64520ca614de072350a7173c764cea28b72e09da4ce54a"
            or prior["controllerVersion"] != "7f75112e2b50346c0fe04fb6d30d283ca40bd8ca538d1017aba3a878e8d04ac5"
            or not prior["accepted"] or not prior["coverage"] or prior["candidate"] != state["baseline"]
            or prior["candidate"]["head"] != prior["localHead"]
            or signature(prior["candidate"]["changes"]) != SDK_BASELINE
            or any(prior.get(k) for k in ("work", "lease", "pending", "staging", "closing", "completed"))
            or state["order"] != "00-maintenance" or state["step"] != "maintenance-verified"
            or state["candidate"]["head"] != prior["localHead"]
            or proof.get("candidate") != signature(state["candidate"])
            or proof.get("controller") != controller() or proof.get("approval") != SDK_AUTHORITY
            or any(state.get(k) != prior.get(k) for k in keep)
            or proof.get("rows") != signature(original) or queue(original) != prior["queueVersion"]
            or queue(rows) != "150668365c76214802f6709e64c269a596cb132d829d8e5cfe56e68054b2252b"
            or any(rows[k]["status"] != "待办" for k in SDK_PLANNING)
            or not all(state.get("sdkChecks", {}).get(k, {}).get("exit") == 0
                       for k in ("controller", "tree", "verify:docs"))):
        raise Unsafe("sdk-migration-incompatible")
    return dict(goal=APPROVED, controllerVersion=controller(), authorization=authorization(),
                queueVersion=queue(rows), sdkActivation=SDK_AUTHORITY)
