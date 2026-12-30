"""One Windows Task Scheduler action. No daemon, listener or recursive invocation."""
from datetime import datetime
import json
import sys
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
        "instances=$t.GetInstances(0).Count}|ConvertTo-Json -Compress"])
    return json.loads(result)


def available(state):
    if state["completed"] or control() != "READY":
        return False
    if state["retry"] and datetime.fromisoformat(state["retry"]) > now():
        return False
    if state["status"] in ("WAIT_DECISION", "WAIT_EXTERNAL"):
        return any(source_changed(item) for item in state["inputs"])
    if not state["accepted"] and len(state["proofs"]) >= 2:
        return False
    return True


def source_changed(item):
    file = ROOT / item["path"]
    return (digest(file.read_bytes()) if file.is_file() else None) != item["hash"]


def run(session):
    state = session.state
    session.update(commandCount=None, modelExit=None, mismatch=[], commandErrors=[], turnCompleted=False,
                    previousError=state.get("error") or state.get("previousError"), error=None)
    tools = configure()
    status = schedule()
    if not status["running"] or status["instances"] != 1 or not status["enabled"]:
        raise Unsafe("not-task-scheduler")
    if digest(goal().encode()) != state["goal"]:
        raise Unsafe("goal-version")
    # A verified pre-commit checkpoint may own the index. The recovery path
    # compares the complete tree and parent before taking any further step.
    snapshot = None if state.get("pending") or state.get("staging") else workspace()
    session.update(scheduler=status, environment=environment(tools), lastExecution=now().isoformat())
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


def stop_completed():
    # A crash after the final checkpoint can only retry disabling this task.
    brief([SHELL, "-NoProfile", "-NonInteractive", "-Command",
           "$ErrorActionPreference='Stop';$s=New-Object -ComObject Schedule.Service;$s.Connect();"
           "$t=$s.GetFolder('\\').GetTask('" + TASK + "');"
           "if($t.GetInstances(0).Count -gt 1){throw 'duplicate'};"
           "$t.Enabled=$false;if($t.Enabled){throw 'still active'}"])


def tick(*, contained=False):
    with Lock(DATA) as lock:
        state, _ = latest()
        if state["completed"]:
            stop_completed()
            return
        if not available(state):
            return
        if not contained:
            own_process_tree()
        session = Session(lock)
        try:
            run(session)
        except (Temporary, CheckpointBusy) as error:
            if isinstance(error, CheckpointBusy):
                error = Temporary("checkpoint-busy")
            failures = session.state["failures"]
            session.update(status="WAIT_ENVIRONMENT", error=error.reason, failures=failures+1,
                           retry=backoff(failures, error))
            if error.reason == "authentication":
                session.alert("authentication")
        except Unsafe as error:
            mode = control()
            if mode in ("STOPPED", "PAUSED") and str(error) in ("manual-control", "stop-in-flight", "write-not-current"):
                session.update(status=mode, error=None, retry=None)
            else:
                session.update(status="WAIT_DECISION", error=str(error), retry=None, inputs=[])
                session.alert(str(error))
        except Exception as error:
            source = traceback.extract_tb(error.__traceback__)[-1]
            session.update(status="WAIT_DECISION", error=f"{type(error).__name__}:{Path(source.filename).name}:{source.lineno}")
            session.alert("controller-failure")
            raise
        finally:
            session.finish()
        if session.state["completed"]:
            stop_completed()
            return False
        return delivered_cleanly(session.state)


def delivered_cleanly(state):
    """A second lease requires a clean delivery, never an attempt, repair or idle tick."""
    candidate = state.get("candidate", {})
    return (state["status"] == "READY" and state["step"] == "next-scheduled"
            and state["order"] == "00" and not state.get("work") and not state.get("retry")
            and not state.get("pending") and not state.get("staging")
            and candidate.get("changes") == {} and bool(candidate.get("head"))
            and state.get("lastDelivery", {}).get("head") == candidate["head"]
            and state["remotes"] == dict.fromkeys(REFS, candidate["head"]))


def main(command):
    if Path.cwd() != ROOT or HERE != ROOT / "tools/appworks-iteration" or DATA.resolve() != DATA:
        raise Unsafe("not-main-workspace")
    if command == "tick":
        # Bound each Windows wake to two distinct orders. Reacquire the OS lock
        # and check pause, credentials, workspace, remotes and queue each time.
        if tick():
            tick(contained=True)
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
        detail = {k: v for k, v in state.items() if k not in ("challenge", "candidate", "baseline", "baselineLines")}
        detail["control"] = control()
        detail["source"] = source
        detail["remaining"] = "待完成首次全项目对账" if not state.get("coverage") else None
        detail["candidate"] = state.get("candidate", {}).get("fingerprint")
        detail["owner"] = read(DATA / "epoch.json")
        if (DATA / "incident.json").is_file():
            detail["lastIncident"] = read(DATA / "incident.json")
        if state.get("coverage"):
            from collections import Counter
            from orders import table
            try:
                detail["orders"] = dict(Counter(row["status"] for row in table().values()))
                detail["remaining"] = sum(n for key, n in detail["orders"].items() if key != "已验")
            except (ValueError, Unsafe, IndexError):
                detail["remaining"] = "工作令表正在变更或需核对"
        try:
            detail["scheduler"] = schedule()
            if detail["control"] != "READY" and not detail["owner"]["pids"]:
                detail["status"] = detail["control"]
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
