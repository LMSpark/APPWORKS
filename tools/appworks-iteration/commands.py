"""Only bounded local commands and the installed CLI. Never persist raw model or Git output."""
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import timedelta
from threading import Thread
from time import monotonic
import json
import os
import sys
from pathlib import Path
import re
import subprocess as sp
from runtime import ROOT, HERE, DATA, PLAN, LEDGER, Unsafe, control, digest, now, read, child_activity

REFS = {"origin": "main", "gitlab": "1031", "github": "master"}
SHELL = str(Path(os.environ["SystemRoot"]) / "System32/WindowsPowerShell/v1.0/powershell.exe")


class Temporary(Exception):
    def __init__(self, reason, delay=None):
        self.reason = reason
        self.delay = delay


def failure(raw):
    msg = raw.decode("utf-8", errors="ignore").lower().replace('\\"', '"')
    if "model_not_in_accessible_catalog" in msg or "model_not_found" in msg:
        return Temporary("model-access")
    retry = re.search(r'retry[-_ ]after[" :=]+(\d+)', msg)
    delay = int(retry[1]) if retry else None
    if re.search("usage.limit|quota|out of credits|rate.limit|too many requests", msg):
        reset = re.search(r'resets?_at[" :=]+(\d{10})\b', msg)
        if reset:
            delay = max(1, int(reset[1]) - int(now().timestamp()))
        return Temporary("quota", delay)
    if re.search("not logged in|log in again|401 unauthorized|authentication failed|refresh token", msg):
        return Temporary("authentication", delay)
    if re.search("connection|timeout|resolve host|network|unreachable|stream disconnected", msg):
        return Temporary("network", delay)
    if re.search("sandbox.*(fail|denied|error)", msg):
        return Temporary("sandbox", delay)
    return Temporary("tool", delay)


def backoff(previous, error):
    seconds = min(21600, 900 * 2 ** min(previous, 5))
    if error.reason == "quota":
        seconds = max(3600, seconds)
    return (now() + timedelta(seconds=error.delay or seconds)).isoformat()


def desktop_tools():
    """Resolve the installed user package after Store upgrades, without changing global settings."""
    tools = read(DATA / "paths.json")
    home = brief([SHELL, "-NoProfile", "-NonInteractive", "-Command",
                  "(Get-AppxPackage -Name OpenAI.Codex | Sort-Object Version -Descending | "
                  "Select-Object -First 1).InstallLocation"])
    binary = Path(home) / "app/resources/codex.exe"
    if not binary.is_absolute() or not binary.is_file():
        raise Temporary("missing-desktop-codex")
    return dict(tools, codex=str(binary))


def configure():
    tools = desktop_tools()
    for name in ("node", "codex", "git", "pnpm"):
        if not Path(tools[name]).is_file():
            raise Temporary("missing-" + name)
    # The scheduled logon may expose only the per-user WindowsApps execution alias.
    # Resolve the installed shell again after Store package updates.
    runtime = brief([SHELL, "-NoProfile", "-NonInteractive", "-Command",
                     "(Get-AppxPackage OpenAI.CodexPrimaryRuntime.* | Sort-Object Version -Descending | "
                     "Select-Object -First 1).InstallLocation"])
    location = str(Path(runtime) / "dependencies/native/powershell")
    if not location or not (Path(location) / "pwsh.exe").is_file():
        raise Temporary("missing-powershell")
    os.environ.update(GIT_TERMINAL_PROMPT="0", GCM_INTERACTIVE="never", GIT_OPTIONAL_LOCKS="0",
                      PATH=os.pathsep.join([location, str(Path(sys.executable).parent)] + [str(Path(tools[name]).parent) for name in ("node", "git", "codex")]
                                           + [os.environ["PATH"]]))
    return tools


def brief(args, timeout=40):
    try:
        p = sp.run(args, cwd=ROOT, capture_output=True, stdin=sp.DEVNULL,
                   creationflags=sp.CREATE_NO_WINDOW, timeout=timeout)
    except (sp.TimeoutExpired, OSError) as exc:
        raise Temporary("tool-timeout") from exc
    if p.returncode:
        raise failure(p.stderr + p.stdout)
    return p.stdout.decode("utf-8", "replace").rstrip("\r\n")


def git(*args):
    return brief(["git", "--no-optional-locks", *args])


def workspace():
    if (Path(git("rev-parse", "--show-toplevel")) != ROOT or git("branch", "--show-current") != "main"
            or not (ROOT / ".git").is_dir() or git("rev-parse", "--git-dir") != ".git"):
        raise Unsafe("wrong-workspace")
    if any((ROOT / ".git" / name).exists() for name in
           ["index.lock", "HEAD.lock", "MERGE_HEAD", "rebase-merge", "rebase-apply", "CHERRY_PICK_HEAD"]):
        raise Temporary("git-in-use")
    git("status", "--short", "--branch")
    rows = git("-c", "core.quotepath=false", "status", "--porcelain=v1", "--no-renames", "-z", "-uall")
    changes = {}
    for row in rows.split("\0"):
        if not row:
            continue
        path = ROOT / row[3:]
        if row[:2] != "??" and row[0] != " ":
            raise Unsafe("index-in-use")
        if path.is_symlink() or path.is_junction() or not path.resolve().is_relative_to(ROOT):
            raise Unsafe("unsafe-path")
        changes[row[3:]] = digest(path.read_bytes()) if path.is_file() else "removed"
    return dict(head=git("rev-parse", "HEAD"), changes=changes,
                fingerprint=digest(json.dumps(changes, sort_keys=True).encode()))


def remote(name):
    ref = "refs/heads/" + REFS[name]
    result = git("ls-remote", name, ref).split()
    if len(result) != 2 or result[1] != ref or not re.fullmatch("[0-9a-f]{40}", result[0]):
        raise Unsafe("remote-ref-" + name)
    return result[0]


def read_refs(resolve, progress=None):
    """Fetch independent refs concurrently. Only the controller records completed reads."""
    results = {}
    with ThreadPoolExecutor(max_workers=len(REFS)) as pool:
        futures = {pool.submit(resolve, name): name for name in REFS}
        for future in as_completed(futures):
            results[futures[future]] = future.result()
            if progress:
                progress(dict(results))
    return results


def environment(tools):
    who = brief(["whoami.exe"])
    if who.casefold() != tools["identity"].casefold():
        raise Unsafe("wrong-windows-user")
    if brief([tools["codex"], "--version"]).split()[0] != "codex-cli":
        raise Temporary("codex-version")
    try:
        brief([tools["codex"], "login", "status"])
    except Temporary as exc:
        raise Temporary("authentication") from exc
    versions = dict(git=git("--version"), node=brief([tools["node"], "-v"]),
                    pnpm=brief([tools["node"], tools["pnpm"], "-v"]),
                    codex=brief([tools["codex"], "--version"]),
                    manager=git("credential-manager", "--version").split("+")[0], identity="current-user")
    package = read(ROOT / "package.json")
    if "pnpm@" + versions["pnpm"] != package["packageManager"]:
        raise Temporary("pnpm-version")
    if git("config", "--get", "credential.helper") not in ("manager", "manager-core"):
        raise Temporary("credential-manager")
    return versions


class Output:
    """Bound the in-memory tail of verbose tests and CLI transcripts. No raw output on disk."""
    def __init__(self, pipe):
        self.tail = bytearray()
        self.lines = 0
        self.last = None
        self.thread = Thread(target=self.drain, args=(pipe,), daemon=True)
        self.thread.start()

    def drain(self, pipe):
        with pipe:
            for chunk in pipe:
                self.tail.extend(chunk)
                if len(self.tail) > 8 * 1024 * 1024:
                    del self.tail[:-4 * 1024 * 1024]
                self.lines += 1
                self.last = now().isoformat()

    def result(self):
        self.thread.join(10)
        if self.thread.is_alive():
            raise Unsafe("output-process-still-running")
        return bytes(self.tail)


def stalled(stage, elapsed, idle, samples):
    """Require a phase overrun AND multiple complete, unchanged process-tree samples."""
    limit = {"model": 6 * 3600, "build": 4 * 3600, "test": 6 * 3600,
             "verify": 3 * 3600, "git": 3600}.get(stage, 6 * 3600)
    return elapsed >= limit and idle >= max(1800, limit // 2) and samples >= 10


def observe(session, proc, stage, output, errors):
    start = progress = monotonic()
    last = None
    quiet = 0
    while proc.poll() is None:
        try:
            proc.wait(timeout=60)
        except sp.TimeoutExpired:
            activity = child_activity()
            current = (activity, output.lines, errors.lines, session.state.get("checkpoint"))
            if not activity or last != current:
                progress = monotonic()
                quiet = 0
            else:
                quiet += 1
            last = current
            elapsed, idle = int(monotonic() - start), int(monotonic() - progress)
            session.update(processAlive=proc.poll() is None, childSeconds=elapsed, activity=activity,
                           lastOutput=output.last, outputLines=output.lines, lastDiagnostic=errors.last,
                           silentSeconds=idle, stage=stage)
            if proc.poll() is not None:
                break
            if elapsed >= 6 * 3600 and (activity is None or not output.lines):
                session.alert("inspect-progress-" + stage)
            stopped = control() == "STOPPED"
            if stopped or stalled(stage, elapsed, idle, quiet):
                # Leave ownership intact until Windows has killed this job's descendants.
                # The next owner verifies birth times, index and previous operation first.
                reason = "stop-in-flight" if stopped else "stalled-" + stage
                session.update(status="RECOVERING" if stopped else "WAIT_ENVIRONMENT",
                               error=reason, retry=None if stopped else backoff(session.state["failures"], Temporary(reason)),
                               failures=session.state["failures"] + int(not stopped))
                if not stopped:
                    session.alert(reason)
                raise SystemExit(2)
    return int(monotonic() - start)


def execute(session, args, data=b"", *, cwd=ROOT, env=None):
    session.guard()
    if control() != "READY":
        raise Unsafe("manual-control")
    task = Path(args[0]).stem.lower()
    stage = ("git" if task == "git" else "model" if task == "codex" else
             "build" if "build" in args else "test" if "test:run" in args or "vitest" in args else "verify")
    session.update(stage=stage, commandAt=now().isoformat(), commandHash=digest(repr(args).encode()),
                   childSeconds=0, lastOutput=None, activity=None, silentSeconds=0)
    try:
        proc = sp.Popen(args, cwd=cwd, env=env, stdin=sp.PIPE, stdout=sp.PIPE, stderr=sp.PIPE,
                        creationflags=sp.CREATE_NO_WINDOW)
    except OSError as exc:
        raise Temporary("tool-start") from exc
    session.track(proc)
    output, errors = Output(proc.stdout), Output(proc.stderr)
    def supply():
        try:
            with proc.stdin:
                proc.stdin.write(data)
        except BrokenPipeError:
            return
    Thread(target=supply, daemon=True).start()
    # Windows denies replacement of the fenced epoch while a child can write.
    with session.epoch.open("rb"):
        session.guard()
        elapsed = observe(session, proc, stage, output, errors)
        stdout, stderr = output.result(), errors.result()
    session.track(None)
    session.update(processAlive=False, exitCode=proc.returncode, outputLines=output.lines,
                   lastOutput=output.last, childSeconds=elapsed)
    session.resolved("stalled-" + stage, "inspect-progress-" + stage)
    return proc.returncode, stdout, stderr


def work_roots(session):
    """Use the smallest existing writable roots. The repository root never needs a write ACL."""
    notes = ROOT / "notes"
    if notes.resolve() != notes or not notes.is_dir():
        raise Unsafe("missing-notes-root")
    if session.state["order"] in ("00-coverage", "00-review"):
        return [notes]
    requested = session.state.get("writeRoots")
    if requested is None:
        raise Unsafe("missing-order-roots")
    return [notes, *verified_roots(requested)]


def verified_roots(requested):
    """Validate an entire read-only scope response before persisting any directory."""
    paths = []
    for name in requested:
        if (not re.fullmatch(r"(?:(?:src|packages)/[\w@.-]+|tests|docs|backend-api-contracts|config)(?:/[\w@.-]+)*", name)
                or any(part in (".", "..", "node_modules", "dist", "generated") or part.startswith(".")
                       for part in name.split("/"))):
            raise Unsafe("invalid-order-root")
        path = ROOT / name
        if path.resolve() != path or not path.is_dir():
            raise Unsafe("unavailable-order-root")
        if path not in paths:
            paths.append(path)
    return paths


def reviewed_evidence(state):
    """Select the admitted read-only review. Earlier orders retain their own immutable proof."""
    return state.get("typedUpgrade") or state.get("receiptPreflight") or state.get("receiptSingleResult") or state.get("intakeReceiptRepair") or {}


def local_corrections(state, rows, snapshot):
    """Verified new local counterexamples cannot grant a remote acceptance or renew a spent correction."""
    if not state.get("typedUpgrade") or not snapshot or snapshot.get("changes"):
        return {}
    from orders import can_begin
    done = {k for k, row in rows.items() if row["status"] == "已验"} - state.get("exhausted", {}).keys()
    eligible = {}
    for key, review in state["typedUpgrade"].get("inspected", {}).items():
        row = rows.get(key)
        if (not row or row["status"] != "外部" or not review.get("localFailure")
                or key not in state.get("blockers", {}) or key in state.get("exhausted", {})
                or key in state.get("localCorrections", {}) or not can_begin(row, done)
                or state.get("attempts", {}).get(key, 0) >= 3):
            continue
        candidate = dict(state, order=key, members=row["ids"], work="implement", baseline=snapshot,
                         repairInFlight=False, localCorrection=key)
        if reviewed_roots(candidate, snapshot, row):
            eligible[key] = dict(row, status="待办")
    return eligible


def reviewed_roots(state, snapshot, row):
    """Reuse a prior read-only review only while every inspected input remains byte-identical."""
    from policy import signature
    record = reviewed_evidence(state)
    evidence = record.get("inspected", {}).get(state["order"])
    correction = state.get("localCorrection") == state["order"]
    if (not evidence or state.get("work") != "implement" or state.get("repairInFlight")
            or state.get("baseline") != snapshot or snapshot["changes"]
            or row["status"] != ("外部" if correction else "待办")
            or correction != bool(evidence.get("localFailure"))
            or record.get("inspectedEnvironment") != signature(state["environment"])
            or record.get("admittedVersion") != state["controllerVersion"]
            or record.get("queue") != state["queueVersion"] or record.get("newGoal") != state["goal"]
            or evidence.get("owners") != row["ids"] or evidence.get("owners") != state["members"]
            or record.get("inspectedHashes", {}).get(state["order"]) != signature(evidence)):
        return None
    source, test = evidence["targets"]
    checks = evidence.get("checks", [])
    package = re.fullmatch(r"(packages/[\w-]+/src)/[\w./-]+\.ts", source)
    if package:
        if not any(path.startswith(package[1] + "/tests/") for path in checks):
            return None
    elif not source.startswith("src/") or not source.endswith((".ts", ".vue")):
        return None
    related = evidence.get("related", [])
    if (any(not p.startswith("src/") or not p.endswith((".vue", ".ts", ".js")) for p in related)
            or not test.startswith(("tests/", "src/")) or not test.endswith(".test.ts")
            or any(not path.endswith(".test.ts") or not (path.startswith(("tests/", "src/"))
                    or package and path.startswith(package[1] + "/tests/")) for path in checks)
            or not {source, test, *checks, *related, *row["files"]} <= evidence["inputs"].keys()):
        return None
    for name, expected in evidence["inputs"].items():
        path = ROOT / name
        if (not path.is_relative_to(ROOT) or path.resolve() != path or not path.is_file()
                or digest(path.read_bytes()) != expected):
            return None
    roots = list(dict.fromkeys(Path(name).parent.as_posix() for name in (source, test, *checks, *related)))
    verified_roots(roots)
    return roots


def model_profile(catalog, schema, order, write):
    """Use the available premium model for design review, low effort for bounded edits."""
    design = schema in ("repair.json", "closure.json") or order in ("00-review", "00-coverage")
    choices = ("gpt-6.3-astra", "gpt-6.2-astra", "gpt-6.2-sol") if design else ("gpt-6.2-sol", "gpt-6.3-astra")
    effort = "xhigh" if design else "low" if write or schema == "scope.json" else "medium"
    for slug in choices:
        for item in catalog["models"]:
            if item["slug"] == slug and item["visibility"] == "list" and any(
                    level["effort"] == effort for level in item.get("supported_reasoning_levels", [])):
                return slug, effort
    raise Temporary("model-access")


def ask(session, prompt, schema, write=False):
    tools = desktop_tools()
    catalog = json.loads(brief([tools["codex"], "debug", "models"]))
    model, effort = model_profile(catalog, schema, session.state["order"], write)
    session.update(model=model, effort=effort, modelExit=None, commandCount=None, mismatch=[],
                   commandErrors=[], turnCompleted=False)
    roots = work_roots(session) if write else [ROOT]
    extra = [part for directory in roots[1:] for part in ("--add-dir", str(directory))]
    if write:
        prompt = (f"主仓绝对路径为 {ROOT}。本次沙箱起始目录是它的 notes 子目录。先执行 Set-Location -LiteralPath '{ROOT}'，"
                  "每个独立命令从 notes 开始，请显式定位主仓。所有文件路径和结果 files 都相对主仓，"
                  "只允许在以下已批准目录内按工作令修改，绝不请求提权、修改 ACL 或另开写入路径。"
                  + str([p.relative_to(ROOT).as_posix() for p in roots]) + "\n" + prompt)
    args = [tools["codex"], "-c", 'approval_policy="on-request"', "-m", model,
            "-c", "model_reasoning_effort=" + effort, "exec", "-C", str(roots[0]), *extra,
            "--ephemeral", "--sandbox", "workspace-write" if write else "read-only",
            "--json", "--output-schema", str(HERE / schema), "-"]
    start, clock = now().isoformat(), monotonic()
    code, out, err = execute(session, args, prompt.encode(), cwd=roots[0])
    timing = dict(order=session.state["order"], generation=session.state["generation"],
                  step=schema, model=model, effort=effort, started=start, finished=now().isoformat(), seconds=round(monotonic() - clock, 2),
                  exit=code)
    session.update(modelExit=code, modelTimings=[*session.state.get("modelTimings", [])[-23:], timing])
    if code != 0:
        raise failure(err + out)
    messages = []
    count = 0
    completed = False
    categories = set()
    errors = []
    for line in out.splitlines():
        try:
            event = json.loads(line)
        except ValueError:
            continue
        item = event.get("item", {})
        if event.get("type") == "turn.completed":
            completed = True
        if event.get("type") != "item.completed":
            continue
        if re.fullmatch("[a-z_]{1,40}", item.get("type", "")):
            categories.add(item["type"])
        if item.get("type") == "command_execution":
            if item.get("exit_code") == 0:
                count += 1
            else:
                output = item.get("aggregated_output", "") or ""
                errors.append(dict(exit=item.get("exit_code"),
                    codes=re.findall(r"(?i)(?:0x[0-9a-f]{8}|error \d{1,6}|CreateProcess\w*|denied|timeout|sandbox|not found|拒绝访问|找不到)", output)[:8]))
        if item.get("type") == "agent_message":
            messages.append(item["text"])
    timing = dict(timing, commands=count, failedCommands=len(errors))
    session.update(modelTimings=[*session.state["modelTimings"][:-1], timing],
                   modelExit=code, commandCount=count, turnCompleted=completed, kinds=sorted(categories),
                   commandErrors=errors[-5:])
    if count == 0 and errors and all(any(code.lower() == "sandbox" for code in e["codes"]) for e in errors):
        raise Temporary("sandbox")
    if not completed or not messages:
        raise Temporary("no-final-result")
    try:
        return json.loads(messages[-1])
    except ValueError as exc:
        raise Temporary("invalid-result") from exc


def prove(session):
    """Two distinct, side-effect-free leases. A response must reference evidence read from disk."""
    prior = session.state["proofs"]
    previous = prior[-1]["run"] if prior else "none"
    batch = LEDGER.read_text("utf-8").split("#### 第 1362 批 · ")[1].split("####")[0]
    target = re.search(r"04 的停发[^。]+。", batch)[0] if prior else batch.splitlines()[0].split(" ", 1)[1]
    session.checkpoint("reading-prior" if prior else "reading-root", "verify-witness",
                       challenge=os.urandom(12).hex())
    prompt = """只执行本次持续运行基建的只读取证，禁止改动、服务、业务请求或另开代理。用 shell 实际读取主仓
AGENTS.md 和 ai-coding-kit/AGENTS.md 的约束，notes/plan-tree/00-appworks-plan.md 内 appworks-goal:start 到
appworks-goal:end 的已批准目标、notes/data-space-retirement-ledger.md 的工作包 10 及第 1362 批、
artifacts/appworks-iteration/state.json 中 value 的本轮身份和检查点，核 git rev-parse HEAD。按输出结构返回：
run 和 challenge 取 value.run、value.challenge。previous 取 value.proofs 最后一条 run，无则填 none。
head 为实际完整哈希，goal 为目标正文首行纯文本（去掉末尾 <br>），order 为 value.order。
witness 字段只填下方指定的本次取证命令的原文结果，不作改写。
请用 PowerShell 的 Get-Content -Encoding UTF8、Select-String -Encoding UTF8 和 git 完成，
无需 Python，禁止整份输出大型台账。只传上述公开工程字段，不输出完整命令结果。"""
    prompt += "\n本轮 witness 命令为\n" + (
        "(Select-String -Path notes/data-space-retirement-ledger.md -Encoding utf8 "
        "-Pattern '04 的停发[^。]+。' | Select-Object -First 1).Matches[0].Value"
        if prior else
        "(Select-String -Path notes/data-space-retirement-ledger.md -Encoding utf8 "
        "-Pattern '^#### 第 1362 批 · [0-9-]+ (.+)$').Matches[0].Groups[1].Value")
    answer = ask(session, prompt, "probe.json")
    expected = {k: session.state[k] for k in ("run", "order", "challenge")}
    expected.update(head=git("rev-parse", "HEAD"), previous=previous,
                    goal=PLAN.read_text("utf-8").split("<!-- appworks-goal:start -->\n")[1].split("<br>")[0])
    witness = answer.pop("witness", "")
    valid = witness == target
    mismatch = [k for k, v in expected.items() if answer.get(k) != v]
    if not valid or mismatch or not session.state["commandCount"]:
        session.update(mismatch=mismatch + ([] if valid else ["witness"]))
        raise Temporary("read-proof-mismatch")
    if workspace() != session.state["candidate"]:
        raise Unsafe("read-only-drift")
    proof = dict(session.identity, previous=previous, at=now().isoformat(), head=expected["head"],
                 witness=witness, commands=session.state["commandCount"], exit=0,
                 scheduler=session.state["scheduler"])
    session.checkpoint("restored-proof" if prior else "baseline-proof",
                       "check-acceptance" if prior else "recover-prior", proofs=prior + [proof],
                       failures=0, retry=None, error=None, status="READY")
