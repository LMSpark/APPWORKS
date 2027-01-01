"""One Windows Task Scheduler action. No daemon, listener or recursive invocation."""
from datetime import datetime
import json
import sys
import os
from pathlib import Path
import traceback

from runtime import (ROOT, HERE, TASK, DATA, Unsafe, Busy, CheckpointBusy, Lock, Session, initial, latest, atomic,
                     goal, digest, now, own_process_tree, control, read)
from commands import (SHELL, REFS, Temporary, brief, environment, workspace, configure,
                      backoff, prove, remote, read_refs)


def schedule():
    result = brief([SHELL, "-NoProfile", "-NonInteractive", "-Command",
        "$ErrorActionPreference='Stop';$s=New-Object -ComObject Schedule.Service;$s.Connect();"
        "$t=$s.GetFolder('\\').GetTask('" + TASK + "');"
        "[ordered]@{enabled=$t.Enabled;running=($t.State -eq 4);last=$t.LastRunTime.ToString('o');"
        "next=$t.NextRunTime.ToString('o');result=$t.LastTaskResult;"
        "instances=$t.GetInstances(0).Count;enginePid=($t.GetInstances(0)|Select-Object -First 1).EnginePID}"
        "|ConvertTo-Json -Compress"])
    return json.loads(result)


def available(state):
    if state.get("maintenance") or state["completed"] or control() != "READY":
        return False
    if state["retry"] and datetime.fromisoformat(state["retry"]) > now():
        return False
    if state.get("closing"):
        return True
    if state["status"] in ("WAIT_DECISION", "WAIT_EXTERNAL"):
        return any(source_changed(item) for item in state["inputs"])
    if not state["accepted"] and len(state["proofs"]) >= 2:
        return False
    return True


def source_changed(item):
    file = ROOT / item["path"]
    if not file.resolve().is_relative_to(ROOT):
        raise Unsafe("invalid-watch-path")
    return (digest(file.read_bytes()) if file.is_file() else None) != item["hash"]


def run(session, *, remote_only=False):
    state = session.state
    session.update(commandCount=None, modelExit=None, mismatch=[], commandErrors=[], turnCompleted=False,
                    previousError=state.get("error") or state.get("previousError"), error=None)
    tools = configure()
    status = schedule()
    if not status["running"] or status["instances"] != 1 or not status["enabled"]:
        raise Unsafe("not-task-scheduler")
    if state.get("accepted"):
        from policy import check
        from orders import table
        check(state, table())
    if digest(goal().encode()) != state["goal"]:
        raise Unsafe("goal-version")
    # A verified pre-commit checkpoint may own the index. The recovery path
    # compares the complete tree and parent before taking any further step.
    snapshot = None if state.get("pending") or state.get("staging") is not None else workspace()
    session.update(scheduler=status, environment=environment(tools), lastExecution=now().isoformat())
    session.resolved("authentication", "controller-failure")
    if state.get("upgrade") and not state.get("scheduledUpgradeCheck"):
        session.checkpoint("scheduled-upgrade-check", "select-ready",
                           scheduledUpgradeCheck=dict(session.identity, at=now().isoformat(), task=status,
                                                      version=state["controllerVersion"], priorHead=state["upgrade"]["head"],
                                                      head=(snapshot or state["candidate"])["head"]))
    if "localHead" in state and state["accepted"]:
        from transport import flush
        from delivery import advance
        if not remote_only:
            advance(session, snapshot)
        flush(session)
        return
    session.update(checking="remote-refs")
    refs = read_refs(remote, lambda done: session.update(remotes=done))
    session.update(checking=None)
    if not state["accepted"]:
        if any(head != snapshot["head"] for head in refs.values()):
            raise Unsafe("probe-head-drift")
        session.update(candidate=snapshot)
        prove(session)
        return
    from delivery import advance
    advance(session, snapshot)
    if session.state["status"] not in ("WAIT_ENVIRONMENT", "WAIT_DECISION"):
        session.resolved(*[n for n in session.state.get("notices", []) if n == state.get("previousError")])
        session.update(failures=0, retry=None)


def stop_completed():
    # A crash after the final checkpoint can only retry disabling this task.
    brief([SHELL, "-NoProfile", "-NonInteractive", "-Command",
           "$ErrorActionPreference='Stop';$s=New-Object -ComObject Schedule.Service;$s.Connect();"
           "$t=$s.GetFolder('\\').GetTask('" + TASK + "');"
           "if($t.GetInstances(0).Count -gt 1){throw 'duplicate'};"
           "$t.Enabled=$false;if($t.Enabled){throw 'still active'}"])


def shutdown(session):
    """Once the irreversible dispatch fence exists, retry only task shutdown and readback."""
    if not session.state.get("closing"):
        raise Unsafe("no-closure")
    session.checkpoint("disabling", "confirm-disabled", status="DELIVERING")
    stop_completed()
    confirm_disabled(session, schedule())


def confirm_disabled(session, task):
    if not session.state.get("closing"):
        raise Unsafe("no-closure")
    if task["enabled"] or task["instances"] > 1:
        raise Temporary("shutdown-pending")
    session.checkpoint("closed", "none", completed=True, closing=False, status="COMPLETED",
                       error=None, retry=None, scheduler=task, disabledAt=now().isoformat())
    session.alert("全项目验收与移交已完成")


def recover_disabled():
    """Health can finish a verified shutdown interrupted after Windows disabled the task."""
    if control() != "READY":
        return
    with Lock(DATA) as lock:
        state, _ = latest()
        task = schedule()
        if not state.get("closing") or task["enabled"] or task["instances"] or control() != "READY":
            return
        from policy import check
        from orders import table
        check(state, table())
        head = state["closure"]["head"]
        if (workspace() != state["candidate"] or state["candidate"]["head"] != head
                or state["remotes"] != dict.fromkeys(REFS, head)):
            raise Unsafe("shutdown-state-drift")
        session = Session(lock)
        try:
            confirm_disabled(session, task)
        finally:
            session.finish()


def tick(*, contained=False, previous=None):
    with Lock(DATA) as lock:
        state, _ = latest()
        if state.get("maintenance"):
            return
        if previous is not None and (continuation_owner(state) != previous or state.get("lease")
                                     or control() != "READY" or not delivered_cleanly(state)
                                     or workspace() != state["candidate"]):
            return
        if state["completed"]:
            if control() == "READY" and schedule()["enabled"]:
                stop_completed()
            return
        remote_only = not available(state)
        if remote_only:
            from transport import due
            if (control() != "READY" or state.get("closing") or state.get("pending")
                    or state.get("staging") is not None or not state.get("accepted") or not state.get("outbox")
                    or not (any(due(state)) or state["outbox"][0]["confirmed"].keys() == REFS.keys())):
                return
        if DATA == ROOT / "artifacts/appworks-iteration":
            from acceptance import task_contract
            task = schedule()
            if task.get("enginePid") != os.getpid() or task["instances"] != 1:
                from time import sleep
                sleep(.5)
                task = schedule()
                if task.get("enginePid") != os.getpid() or task["instances"] != 1:
                    raise Unsafe("unconfirmed-task-process")
            task_contract()
        if not contained:
            own_process_tree()
        session = Session(lock)
        try:
            if remote_only:
                run(session, remote_only=True)
                session.update(**{key: state.get(key) for key in
                                 ("step", "next", "status", "error", "waitingSince", "retry", "failures")})
            elif not state.get("closing"):
                run(session)
            if session.state.get("closing") and control() == "READY":
                shutdown(session)
        except (Temporary, CheckpointBusy) as error:
            if isinstance(error, CheckpointBusy):
                error = Temporary("checkpoint-busy")
            failures = session.state["failures"]
            session.update(status="WAIT_ENVIRONMENT", error=error.reason, failures=failures+1,
                           retry=backoff(failures, error))
            if error.reason == "authentication" or failures >= 3:
                session.alert(error.reason)
        except Unsafe as error:
            mode = control()
            if mode in ("STOPPED", "PAUSED") and str(error) in ("manual-control", "stop-in-flight", "write-not-current"):
                session.update(status="RECOVERING", error=None, retry=None)
            else:
                session.update(status="WAIT_DECISION", error=str(error), retry=None, inputs=[])
                session.alert(str(error))
        except Exception as error:
            source = traceback.extract_tb(error.__traceback__)[-1]
            session.update(status="WAIT_DECISION", error=f"{type(error).__name__}:{Path(source.filename).name}:{source.lineno}")
            session.alert("controller-failure")
            raise
        finally:
            if session.child is None or session.child.poll() is not None:
                session.finish()
        final = session.state
        if remote_only or final["completed"] or not delivered_cleanly(final):
            return None
        parent, current = state.get("localHead"), final.get("localHead")
        if (not parent or not current or current == parent or control() != "READY"
                or final.get("commit") != current or final["candidate"]["head"] != current
                or any(not wait.get("retry") for wait in final.get("remoteWait", {}).values())):
            return None
        return dict(parent=parent, head=current, owner=continuation_owner(final))


def continuation_owner(state):
    """Match the exact handoff, including the lease epoch and authorized versions."""
    return tuple(state.get(name) for name in
                 ("generation", "run", "localHead", "goal", "authorization", "controllerVersion", "queueVersion"))


def continue_ready():
    """Continue only along distinct committed tips. Every tick reacquires the lease."""
    progress = tick()
    seen = set()
    while progress:
        seen.add(progress["parent"])
        if progress["head"] in seen or control() != "READY":
            return
        seen.add(progress["head"])
        progress = tick(contained=True, previous=progress["owner"])


def delivered_cleanly(state):
    """Each subsequent lease requires a verified clean local commit, never an attempt, repair or idle tick."""
    from policy import preserved_research
    candidate = state.get("candidate", {})
    return (state["status"] == "READY" and state["step"] == "next-scheduled"
            and state["order"] == "00" and not state.get("work") and not state.get("retry")
            and not state.get("pending") and not state.get("staging")
            and (candidate.get("changes") == {} or preserved_research(state, candidate.get("changes")))
            and bool(candidate.get("head"))
            and ((state.get("localHead") == candidate["head"] and state.get("outbox")
                  and state["outbox"][-1]["head"] == candidate["head"])
                 or (state.get("lastDelivery", {}).get("head") == candidate["head"]
                     and state["remotes"] == dict.fromkeys(REFS, candidate["head"]))))


def main(command):
    if Path.cwd() != ROOT or HERE != ROOT / "tools/appworks-iteration" or DATA.resolve() != DATA:
        raise Unsafe("not-main-workspace")
    if command == "tick":
        continue_ready()
    elif command == "init":
        with Lock(DATA):
            configure()
            current = workspace()
            if current["head"] != read(DATA / "handoff.json")["head"]:
                raise Unsafe("handoff-version")
            initial(DATA, digest(goal().encode()))
    elif command == "commission":
        from acceptance import commission
        with Lock(DATA) as lock:
            if latest()[0]["accepted"]:
                raise Unsafe("already-commissioned")
            session = Session(lock)
            try:
                commission(session)
            except Exception:
                session.update(status="WAIT_DECISION", error="commissioning-failed")
                raise
            finally:
                session.finish()
    elif command in ("pause", "resume", "stop"):
        mode = {"pause": "PAUSED", "resume": "READY", "stop": "STOPPED"}[command]
        if latest()[0]["completed"]:
            raise Unsafe("already-completed")
        atomic(DATA / "control.json", {"mode": mode, "at": now().isoformat()})
        print(mode)
    elif command in ("status", "health"):
        state, source = latest()
        if command == "health" and state.get("closing"):
            try:
                recover_disabled()
            except Busy:
                pass
            state, source = latest()
        detail = {k: v for k, v in state.items() if k not in ("challenge", "candidate", "baseline", "baselineLines")}
        detail["control"] = control()
        detail["source"] = source
        detail["remaining"] = "待完成首次全项目对账" if not state.get("coverage") else None
        detail["candidate"] = state.get("candidate", {}).get("fingerprint")
        detail["owner"] = read(DATA / "epoch.json")
        if (DATA / "incident.json").is_file():
            event = read(DATA / "incident.json")
            current = event.get("time", "") > (state.get("lastExecution") or "")
            detail["currentIncident" if current else "priorIncident"] = event
        if state.get("coverage"):
            from orders import table
            try:
                from health import readiness
                detail["queue"] = readiness(state, table())
                detail["orders"] = detail["queue"]["counts"]
                detail["remaining"] = sum(n for key, n in detail["orders"].items() if key != "已验")
            except (ValueError, Unsafe, IndexError):
                detail["remaining"] = "工作令表正在变更或需核对"
        try:
            detail["scheduler"] = schedule()
            from health import inspect, wait_info
            detail["diagnostic"] = inspect(state, detail["owner"], detail["scheduler"], detail["control"])
            detail["waiting"] = wait_info(state)
            if command == "health":
                from acceptance import task_contract
                try:
                    detail["activeContract"] = task_contract()
                except Unsafe as error:
                    detail["diagnostic"]["issues"].append(str(error))
        except Temporary:
            detail["scheduler"] = "unavailable"
        print(json.dumps(detail, ensure_ascii=False, indent=2))
    else:
        raise ValueError("status | health | pause | stop | resume | commission")


if __name__ == "__main__":
    try:
        main(sys.argv[1])
    except Busy:
        pass
    except Exception as exc:
        if sys.argv[1:] == ["tick"] and DATA.resolve() == DATA and DATA.is_dir():
            atomic(DATA / "incident.json", dict(time=now().isoformat(),
                   error=str(exc) if isinstance(exc, Unsafe) else type(exc).__name__))
        raise
