"""Read-only health assessment. No task registration, implementation or changes to manual control."""
from datetime import datetime, timedelta
from collections import Counter
from runtime import now, still_owned, Unsafe, read
from orders import can_begin, waiting_actions, priority_order


def inspect(state, epoch, task, manual):
    issues = []
    owner = {str(pid): still_owned(epoch, pid) for pid in epoch["pids"]}
    active = any(owner.values())
    if state.get("maintenance"):
        issues.append("maintenance")
    if state.get("closing"):
        issues.append("finish-shutdown")
    if manual == "READY" and not (state.get("completed") or state.get("closing")):
        if not task.get("enabled"):
            issues.append("check-disabled-task")
        elif not task.get("running") and task.get("last"):
            last = datetime.fromisoformat(task["last"]).astimezone()
            if now() - last > timedelta(minutes=32):
                issues.append("missed-trigger")
    if epoch["generation"] != state["generation"] or epoch["run"] != state["run"]:
        issues.append("owner-transition")
    if epoch["pids"] and not active:
        issues.append("interrupted")
    if active:
        if state.get("health") and now() - datetime.fromisoformat(state["health"]) > timedelta(minutes=4):
            issues.append("heartbeat-late")
        if state.get("lease") and now() >= datetime.fromisoformat(state["lease"]):
            issues.append("lease-expired-live-owner")
        if state.get("child") and not owner.get(str(state["child"])):
            issues.append("inspect-child")
    if state.get("status") == "WAIT_DECISION" and not state.get("maintenance"):
        issues.append("decision-required")
    if state.get("completed") and task.get("enabled"):
        issues.append("unexpected-enabled")
    return dict(issues=issues, processes=owner, automaticReenable=False)


def readiness(state, rows):
    exhausted = state.get("exhausted", {})
    done = {k for k,v in rows.items() if v["status"] == "已验"} - exhausted.keys()
    restored = {k for k, result in state.get("screened", {}).items()
                if result.get("finding") == "satisfied" and k in state.get("blockers", {})}
    from commands import local_corrections
    local = local_corrections(state, rows, state.get("candidate"))
    ready = [k for k, row in rows.items()
             if k not in exhausted and k != state.get("order") and can_begin(row, done)
             and state.get("attempts", {}).get(k, 0) < 3
             and ((row["status"] == "待办" and k not in state.get("blockers", {}))
                  or (row["status"] == "外部" and (k in restored or k in local)))]
    priority = priority_order(rows)
    limited = {k: waiting for k in ready if (waiting := waiting_actions(rows[k], rows, exhausted))}
    return dict(counts=dict(Counter(row["status"] for row in rows.values())), readyCount=len(ready),
                waitingActions=limited,
                eligible=sorted(ready, key=lambda k: (k not in restored, k not in local, priority[k])),
                exhausted=list(exhausted), businessAcceptance="see iteration:final in the ledger")


def wait_info(state):
    status = state.get("status")
    if status not in ("WAIT_DECISION", "WAIT_EXTERNAL", "WAIT_ENVIRONMENT"):
        return None
    reason = state.get("error") or status
    return dict(reason=reason, since=state.get("waitingSince") or state.get("health"),
                affected=sorted(state["blockers"]) or [state["order"]],
                owner="controller" if status == "WAIT_ENVIRONMENT" else "ledger",
                automatic=bool(state.get("retry") or state.get("inputs")),
                sources=[item["path"] for item in state["inputs"]], retry=state.get("retry"),
                next=state["next"], notice=reason in state.get("notices", []))
