"""Windows local execution ownership. Only the controller may advance checkpoints."""
import ctypes as c
from ctypes import wintypes as w
from datetime import datetime, timezone, timedelta
from hashlib import sha256
import json
import msvcrt
import os
from pathlib import Path
import tempfile
from time import sleep
import uuid

# A fresh process marks a new wake. Each order still acquires a separate lease and run.
WAKE = uuid.uuid4().hex

ROOT = Path("D:/SPARK_AppWorks")
HERE = Path(__file__).resolve().parent
DATA = ROOT / "artifacts/appworks-iteration"
TASK = "SPARK-AppWorks-Continuous-Delivery"
PLAN = ROOT / "notes/plan-tree/00-appworks-plan.md"
LEDGER = ROOT / "notes/data-space-retirement-ledger.md"
LEASE = timedelta(minutes=120)
kernel = c.WinDLL("kernel32", use_last_error=True)


class Unsafe(RuntimeError):
    """Uncertain ownership, candidate or non-idempotent result. No automatic replay."""


class CheckpointBusy(Exception):
    """The local checkpoint file could not be replaced within the bounded retry window."""


class Busy(Exception):
    """Another invocation owns the writer lock."""


def now():
    return datetime.now(timezone.utc).replace(microsecond=0)


def digest(raw):
    return sha256(raw).hexdigest()


def goal():
    text = PLAN.read_text("utf-8")
    if text.count("<!-- appworks-goal:end -->") != 1:
        raise Unsafe("goal-section")
    section = text.split("<!-- appworks-goal:start -->")
    if len(section) != 2 or section[1].count("<!-- appworks-goal:end -->") != 1:
        raise Unsafe("goal-section")
    return section[1].split("<!-- appworks-goal:end -->")[0].strip().replace("<br>\n", "\n")


def replace_file(source, target):
    """Retry only the same local rename while a Windows reader denies replacement."""
    for delay in (.025, .05, .1, .2, .4, .5, .5, None):
        try:
            os.replace(source, target)
            return
        except OSError as exc:
            if getattr(exc, "winerror", None) not in (5, 32, 33):
                raise
            if delay is None:
                raise CheckpointBusy from exc
            sleep(delay)


def atomic(path, value):
    """Flush sibling first. Never unlink the destination, even on a sharing violation."""
    with tempfile.NamedTemporaryFile(dir=path.parent, mode="wb", delete=False) as out:
        out.write(json.dumps(value, ensure_ascii=False, sort_keys=True).encode())
        out.flush()
        os.fsync(out.fileno())
    try:
        replace_file(out.name, path)
    finally:
        Path(out.name).unlink(missing_ok=True)


def read(path):
    return json.loads(path.read_bytes())


def windows_api(name, result, *args):
    fn = getattr(kernel, name)
    fn.argtypes = args
    fn.restype = result
    return fn


def alive(pid):
    # A recycled PID is ambiguous. Never seize a lease based only on its deadline.
    handle = windows_api("OpenProcess", w.HANDLE, w.DWORD, w.BOOL, w.DWORD)(0x100000, False, pid)
    if not handle:
        if c.get_last_error() == 87:
            return False
        raise Unsafe("process-access")
    try:
        outcome = windows_api("WaitForSingleObject", w.DWORD, w.HANDLE, w.DWORD)(handle, 0)
        if outcome not in (0, 258):
            raise Unsafe("process-state")
        return outcome == 258
    finally:
        kernel.CloseHandle(w.HANDLE(handle))


def process_sample(pid):
    """Query one handle so that a recycled PID cannot supply another process's creation time."""
    handle = windows_api("OpenProcess", w.HANDLE, w.DWORD, w.BOOL, w.DWORD)(0x101000, False, pid)
    if not handle:
        if c.get_last_error() == 87:
            return None
        raise Unsafe("process-access")
    try:
        times = (c.c_uint64 * 4)()
        get = windows_api("GetProcessTimes", w.BOOL, w.HANDLE, *([w.LPVOID] * 4))
        if not get(handle, *(c.byref(times, i * 8) for i in range(4))):
            raise Unsafe("process-clock")
        if times[1]:
            return None
        io = (c.c_uint64 * 6)()
        if not windows_api("GetProcessIoCounters", w.BOOL, w.HANDLE, w.LPVOID)(handle, io):
            raise Unsafe("process-counters")
        return (times[0], times[2] + times[3], io[3] + io[4])
    finally:
        kernel.CloseHandle(w.HANDLE(handle))


def still_owned(epoch, pid):
    """Legacy PID-only epochs remain ambiguous until the process has actually exited."""
    expected = epoch.get("created", {}).get(str(pid))
    if expected is None:
        return alive(pid)
    current = process_sample(pid)
    return current is not None and current[0] == expected


_JOB = None


def child_activity():
    """Measure the whole job except the controller's own checkpoint and heartbeat traffic."""
    if not _JOB:
        return None
    ids = (c.c_size_t * 1025)()
    query = windows_api("QueryInformationJobObject", w.BOOL, w.HANDLE, c.c_int, w.LPVOID, w.DWORD, w.LPVOID)
    if not query(_JOB, 3, ids, c.sizeof(ids), None):
        return None
    count = c.cast(ids, c.POINTER(w.DWORD))[1]
    if count >= len(ids) or c.sizeof(c.c_size_t) != 8:
        return None
    try:
        samples = {pid: process_sample(pid) for pid in ids[1:count + 1] if pid != os.getpid()}
    except Unsafe:
        return None
    if not samples or not all(samples.values()):
        return None
    return dict(count=len(samples), cpu=sum(t[1] for t in samples.values()),
                io=sum(t[2] for t in samples.values()), tree=digest(repr(sorted(samples.items())).encode()))


class JobLimits(c.Structure):
    _fields_ = [("times", c.c_int64 * 2), ("flags", w.DWORD),
                ("minimum", c.c_size_t), ("maximum", c.c_size_t),
                ("count", w.DWORD), ("affinity", c.c_size_t),
                ("priority", w.DWORD), ("scheduling", w.DWORD),
                ("io", c.c_uint64 * 6), ("memory", c.c_size_t * 4)]


def own_process_tree():
    """Bind this one-shot controller before starting work. On controller death Windows
    closes its non-inherited job handle and stops descendants, including test workers.
    The handle deliberately lives until process exit, never close it while running.
    """
    handle = windows_api("CreateJobObjectW", w.HANDLE, w.LPVOID, w.LPCWSTR)(None, None)
    limits = JobLimits(flags=0x2000)  # JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
    configure = windows_api("SetInformationJobObject", w.BOOL, w.HANDLE, c.c_int, w.LPVOID, w.DWORD)
    assign = windows_api("AssignProcessToJobObject", w.BOOL, w.HANDLE, w.HANDLE)
    if not handle or not configure(handle, 9, c.byref(limits), c.sizeof(limits)) or not assign(handle, -1):
        raise Unsafe("job-containment")
    global _JOB
    _JOB = handle
    return handle


def control(folder=DATA):
    path = folder / "control.json"
    if not path.exists():
        raise Unsafe("control-missing")
    mode = read(path)["mode"]
    if mode not in ("READY", "PAUSED", "STOPPED"):
        raise Unsafe("control-corrupt")
    return mode


def latest(folder=DATA):
    for name in ["state", "previous"]:
        try:
            record = read(folder / (name + ".json"))
            state = record["value"]
            if record["hash"] == digest(json.dumps(state, sort_keys=True).encode()) and state["project"] == TASK:
                return state, name
        except (OSError, ValueError, TypeError, KeyError):
            continue
    raise Unsafe("no-valid-checkpoint")


class Lock:
    def __init__(self, folder):
        self.file = (folder / "writer.lock").open("a+b")
        self.file.seek(0)
        try:
            msvcrt.locking(self.file.fileno(), msvcrt.LK_NBLCK, 1)
        except OSError as exc:
            self.file.close()
            raise Busy from exc

    def __enter__(self):
        return self

    def __exit__(self, *args):
        self.file.close()


def save(folder, state):
    payload = {"hash": digest(json.dumps(state, sort_keys=True).encode()), "value": state}
    atomic(folder / "state.json", payload)
    atomic(folder / "previous.json", payload)


def initial(folder, version):
    if any((folder / name).exists() for name in ("state.json", "previous.json", "epoch.json", "control.json")):
        raise Unsafe("already-initialized")
    atomic(folder / "epoch.json", {"generation": 0, "run": None, "pids": []})
    atomic(folder / "control.json", {"mode": "READY"})
    save(folder, dict(project=TASK, root=str(ROOT), version=1, goal=version,
                      status="READY", order="00", step="initialized", next="read-baseline",
                      generation=0, run=None, lease=None, health=None, checkpoint=None,
                      remotes={}, proofs=[], failures=0, retry=None, error=None, verified={},
                      blockers={}, inputs=[], accepted=False, completed=False, commit=None))


class Session:
    """File lock serializes owners. Durable epoch and active PIDs fence stale updates."""
    def __init__(self, lock, folder=DATA):
        self.lock = lock
        self.folder = folder
        self.epoch = folder / "epoch.json"
        self.state, source = latest(folder)
        epoch = read(self.epoch)
        if any(still_owned(epoch, pid) for pid in epoch["pids"]):
            raise Unsafe("old-process-alive")
        if epoch["generation"] < self.state["generation"]:
            raise Unsafe("epoch-regressed")
        self.recover = bool(epoch["pids"] or source != "state" or self.state["lease"]
                            or self.state["generation"] != epoch["generation"])
        self.identity = dict(run=uuid.uuid4().hex, generation=epoch["generation"] + 1)
        self.assigned = self.state["order"]
        self.child = None
        self.state.update(self.identity, previousStep=self.state["step"], lease=None, started=now().isoformat())
        self._stamp()
        self.update(status="RECOVERING" if self.recover else "RUNNING", step="claimed")

    def _stamp(self):
        pids = [os.getpid()] + ([self.child.pid] if self.child else [])
        created = {}
        for pid in pids:
            sample = process_sample(pid)
            if sample:
                created[str(pid)] = sample[0]
        atomic(self.epoch, dict(self.identity, pids=pids, created=created))

    def guard(self):
        if self.lock.file.closed:
            raise Unsafe("lock-released")
        owner = read(self.epoch)
        if os.getpid() not in owner["pids"] or any(owner[k] != v for k, v in self.identity.items()):
            raise Unsafe("ownership-lost")
        if not still_owned(owner, os.getpid()):
            raise Unsafe("ownership-lost")
        if self.state.get("lease"):
            if datetime.fromisoformat(self.state["lease"]) <= now():
                raise Unsafe("lease-lost")

    def update(self, **changes):
        self.guard()
        status = changes.get("status")
        if status and status != self.state["status"]:
            self.state["waitingSince"] = now().isoformat() if status.startswith("WAIT_") else None
        self.state.update(changes, health=now().isoformat(), lease=(now() + LEASE).isoformat())
        save(self.folder, self.state)

    def checkpoint(self, step, following, **changes):
        self.update(step=step, next=following, checkpoint=dict(step=step, at=now().isoformat(),
                    run=self.identity["run"]), **changes)
        if self.state["order"] != "00":
            self.assigned = self.state["order"]
        self._event(step)

    def _event(self, step, **detail):
        event = dict(self.identity, wake=WAKE, time=now().isoformat(), step=step,
                     order=self.state["order"], **detail)
        log = self.folder / "events.jsonl"
        if log.exists() and log.stat().st_size >= 512000:
            replace_file(log, log.with_suffix(".old"))
        with log.open("a", encoding="utf-8") as output:
            output.write(json.dumps(event) + "\n")

    def track(self, child):
        self.guard()
        self.child = child
        self._stamp()
        self.update(child=child.pid if child else None)

    def alert(self, reason):
        """Deduplicate incidents locally. Never use business contact or messaging channels."""
        sent = self.state.get("notices", [])
        if reason in sent:
            return
        self.update(notice=dict(reason=reason, at=now().isoformat(), order=self.state["order"]),
                    notices=(sent + [reason])[-64:])
        atomic(self.folder / "notice.json", self.state["notice"])
        if self.folder == DATA:
            # Only the current desktop gets a local notification, never a business channel.
            import subprocess
            exe = Path(os.environ["SystemRoot"]) / "System32/WindowsPowerShell/v1.0/powershell.exe"
            script = """$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Windows.Forms
$n=New-Object System.Windows.Forms.NotifyIcon
try {
 $n.Icon=[System.Drawing.SystemIcons]::Information
 $n.Visible=$true
 $n.ShowBalloonTip(5000,'SPARK AppWorks',$env:APPWORKS_NOTICE,[Windows.Forms.ToolTipIcon]::Info)
 Start-Sleep -Seconds 6
} finally {$n.Dispose()}"""
            try:
                reply = subprocess.run([str(exe), "-NoProfile", "-NonInteractive", "-Command", script],
                    env={**os.environ, "APPWORKS_NOTICE": reason + " · tools/appworks-iteration/run.py health"},
                    creationflags=subprocess.CREATE_NO_WINDOW, capture_output=True, timeout=15)
                self.update(localNoticeExit=reply.returncode)
            except (OSError, subprocess.TimeoutExpired):
                self.update(localNoticeExit=-1)

    def resolved(self, *reasons):
        active = self.state.get("notices", [])
        if any(reason in active for reason in reasons):
            self.update(notices=[v for v in active if v not in reasons])

    def finish(self):
        self.guard()
        if self.child and self.child.poll() is None:
            raise Unsafe("child-in-flight")
        self.state.update(lease=None, child=None, finished=now().isoformat())
        save(self.folder, self.state)
        atomic(self.epoch, dict(self.identity, pids=[]))
        # Exit metadata is diagnostic. The durable checkpoint always remains authoritative.
        status, last = self.state["status"], self.state["step"]
        error = self.state.get("error")
        if error not in ("scope-run-mismatch", "scope-order-mismatch", "scope-no-commands",
                         "scope-workspace-drift", "commit-subject", "candidate-changed-during-test"):
            error = None
        self._event("lease-finished", status=status, last=last, reason=error or last, assigned=self.assigned,
                    head=self.state.get("localHead"))
