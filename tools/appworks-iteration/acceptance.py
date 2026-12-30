"""Commission the installed task only against an independently verified main commit."""
from runtime import TASK, ROOT, DATA, HERE, PLAN, LEDGER, Unsafe, read, digest, now, control
from commands import SHELL, REFS, brief, git, workspace, remote, configure, execute
import json
import re
import xml.etree.ElementTree as ET


def task_contract():
    xml = brief([SHELL, "-NoProfile", "-NonInteractive", "-Command",
                 "$s=New-Object -ComObject Schedule.Service;$s.Connect();"
                 "$s.GetFolder('\\').GetTask('" + TASK + "').Xml"])
    doc = ET.fromstring(xml)
    for node in doc.iter():
        node.tag = node.tag.split("}")[-1]
    repetition = doc.findall("./Triggers/TimeTrigger/Repetition/Interval")
    actions = doc.findall("./Actions/Exec")
    checks = {
        "frequency": len(repetition) == 1 and repetition[0].text == "PT15M",
        "oneAction": len(actions) == 1 and doc.findtext("./Actions/Exec/WorkingDirectory") == str(ROOT)
                     and doc.findtext("./Actions/Exec/Arguments").endswith('"' + str(HERE / "run.py") + '" tick'),
        "principal": doc.findtext("./Principals/Principal/LogonType") == "InteractiveToken"
                     and doc.findtext("./Principals/Principal/RunLevel", "LeastPrivilege") == "LeastPrivilege",
        "login": len(doc.findall("./Triggers/LogonTrigger/UserId")) == 1,
        "missed": doc.findtext("./Settings/StartWhenAvailable") == "true",
        "duplicate": doc.findtext("./Settings/MultipleInstancesPolicy", "IgnoreNew") == "IgnoreNew",
        "timeLimit": doc.findtext("./Settings/ExecutionTimeLimit") not in (None, "PT0S"),
    }
    if not all(checks.values()):
        raise Unsafe("schedule-" + "-".join(k for k, v in checks.items() if not v))
    return checks


def attest(state):
    proofs = state["proofs"]
    if len(proofs) != 2:
        raise Unsafe("two-automatic-runs-required")
    a, b = proofs
    if (a["previous"] != "none" or b["previous"] != a["run"] or a["run"] == b["run"]
            or a["generation"] >= b["generation"] or a["scheduler"]["last"] == b["scheduler"]["last"]
            or a["head"] != b["head"] or a["witness"] == b["witness"]
            or not all(p["exit"] == 0 and p["commands"] > 0 and p["scheduler"]["instances"] == 1
                       and p["scheduler"]["enabled"] and p["scheduler"]["running"] for p in proofs)):
        raise Unsafe("unverified-scheduled-read")
    return a["head"]


def commission(session):
    configure()
    approved = attest(session.state)
    checks = task_contract()
    snapshot = workspace()
    target = snapshot["head"]
    if (control() != "READY" or git("show", "-s", "--format=%P", target) != approved
            or any(path.startswith("tools/appworks-iteration/") for path in snapshot["changes"])):
        raise Unsafe("unverified-controller")
    proof = read(DATA / "infrastructure-verify.json")
    handoff = read(DATA / "handoff-delivered.json")
    originals = read(DATA / "handoff.json")
    if (approved != handoff["head"] or set(handoff["refs"]) != set(REFS)
            or set(handoff["refs"].values()) != {approved}
            or git("show", "-s", "--format=%P %T", approved).split() != [handoff["parent"], handoff["tree"]]
            or originals["head"] != handoff["parent"]
            or set(git("diff", "--name-only", originals["head"], approved).splitlines()) != set(originals["protected"])):
        raise Unsafe("handoff-drift")
    if proof["code"] or proof["head"] != originals["head"] or not proof["output"]:
        raise Unsafe("missing-engineering-gates")
    if snapshot["changes"] or "appworks-iteration" not in git("show", "HEAD:notes/data-space-retirement-ledger.md"):
        raise Unsafe("missing-ledger-or-dirty-workspace")
    checks_done = read(DATA / "controller-tests.json")
    if (checks_done["tree"] != git("rev-parse", "HEAD:tools/appworks-iteration")
            or checks_done["exit"] != 0 or checks_done["tests"] < 17 or checks_done["base"] != approved):
        raise Unsafe("controller-not-verified")
    for item in session.state["proofs"]:
        if not item["witness"] or item["witness"] not in LEDGER.read_text("utf-8"):
            raise Unsafe("evidence-drift")
    refs = {name: remote(name) for name in REFS}
    if set(refs.values()) != {target}:
        raise Unsafe("missing-delivery")
    session.checkpoint("commissioned", "select-ready", accepted=True, status="READY", retry=None,
                       failures=0, error=None, order="00", candidate=snapshot, commit=target, remotes=refs,
                       scheduleChecks=checks, lastDelivery=dict(head=target, order="00", at=now().isoformat()))
    session.alert("持续运行机制已完成两轮自动取证，开始全项目核查")
