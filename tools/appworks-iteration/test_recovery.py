"""Run with Python in the main workspace. All state and owned workers are disposable."""
import os
from pathlib import Path
import subprocess as sp
import sys
import tempfile
import time
import unittest
from datetime import datetime, timedelta
from unittest.mock import patch

import commands
import acceptance
import delivery
import gates
import orders
import transport
import run
import runtime as rt


def contender(folder):
    # Barrier before attempting the non-blocking lock. Hold the winner until all losers exit.
    (folder / f"{os.getpid()}.ready").touch()
    while not (folder / "start").is_file():
        time.sleep(.01)
    try:
        with rt.Lock(folder) as lock:
            session = rt.Session(lock, folder)
            session.checkpoint("one", "two")
            (folder / "acquired").touch()
            for _ in range(300):
                if (folder / "release").exists():
                    break
                time.sleep(.05)
            session.finish()
    except rt.Busy:
        sys.exit(3)


def crash(folder):
    rt.own_process_tree()
    with rt.Lock(folder) as lock:
        session = rt.Session(lock, folder)
        session.checkpoint("verified", "prepare-commit", verified={"focused": 0})
        proc = sp.Popen([sys.executable, "-c", "import time; time.sleep(90)"])
        session.track(proc)
        os._exit(7)


class Recovery(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory(dir=rt.DATA, prefix="simulation-")
        self.addCleanup(temp.cleanup)
        self.dir = Path(temp.name)
        rt.initial(self.dir, "goal")

    def worker(self, name):
        return sp.Popen([sys.executable, "-B", __file__, name, str(self.dir)])

    def test_six_claims_and_live_lock(self):
        procs = [self.worker("contend") for _ in range(6)]
        try:
            for _ in range(200):
                if len(list(self.dir.glob("*.ready"))) == 6:
                    break
                time.sleep(.05)
            self.assertEqual(len(list(self.dir.glob("*.ready"))), 6)
            (self.dir / "start").touch()
            for _ in range(200):
                if sum(p.poll() is not None for p in procs) == 5:
                    break
                time.sleep(.05)
            self.assertEqual(sum(p.poll() == 3 for p in procs), 5)
            self.assertTrue((self.dir / "acquired").exists())
            self.assertRaises(rt.Busy, rt.Lock, self.dir)
        finally:
            (self.dir / "release").touch()
            codes = sorted(p.wait(20) for p in procs)
        self.assertEqual(codes, [0, 3, 3, 3, 3, 3])
        self.assertEqual(rt.latest(self.dir)[0]["generation"], 1)

    def test_crash_and_child_cleanup(self):
        self.assertEqual(self.worker("crash").wait(15), 7)
        pids = rt.read(self.dir / "epoch.json")["pids"]
        for _ in range(100):
            if not any(map(rt.alive, pids)):
                break
            time.sleep(.05)
        self.assertEqual(len(pids), 2)
        self.assertFalse(any(map(rt.alive, pids)))
        with rt.Lock(self.dir) as lock:
            session = rt.Session(lock, self.dir)
            self.assertTrue(session.recover)
            self.assertEqual(session.state["generation"], 2)
            self.assertEqual(session.state["verified"], {"focused": 0})
            self.assertEqual(session.state["next"], "prepare-commit")
            session.finish()

    def test_no_takeover_with_live_pid(self):
        rt.atomic(self.dir / "epoch.json", dict(pids=[os.getpid()], generation=4, run="old"))
        with rt.Lock(self.dir) as lock:
            self.assertRaisesRegex(rt.Unsafe, "old-process-alive", rt.Session, lock, self.dir)

    def test_expiry_renewal_and_fencing(self):
        with rt.Lock(self.dir) as lock:
            session = rt.Session(lock, self.dir)
            start = rt.now()
            with patch.object(rt, "now", return_value=start + timedelta(minutes=90)):
                session.update()
                self.assertEqual(datetime.fromisoformat(session.state["lease"]), start + timedelta(minutes=210))
            with patch.object(rt, "now", return_value=start + timedelta(minutes=135)):
                session.guard()
            with patch.object(rt, "now", return_value=start + timedelta(minutes=211)):
                self.assertRaises(rt.Unsafe, session.update)
            rt.atomic(self.dir / "epoch.json", dict(pids=[os.getpid()], generation=2, run="new"))
            self.assertRaises(rt.Unsafe, session.checkpoint, "overwrite", "write")
            self.assertNotEqual(rt.latest(self.dir)[0]["step"], "overwrite")
        self.assertRaises(rt.Unsafe, session.guard)

    def test_reader_releases_during_checkpoint(self):
        with rt.Lock(self.dir) as lock:
            session = rt.Session(lock, self.dir)
            path = self.dir / "state.json"
            with path.open("rb") as reader:
                # Release only after the real Windows sharing failure, without a timer race.
                def release(delay):
                    self.assertGreater(delay, 0)
                    self.assertEqual(rt.latest(self.dir)[0]["step"], "claimed")
                    reader.close()
                with patch.object(rt, "sleep", side_effect=release) as wait:
                    session.checkpoint("verified", "stage")
                    wait.assert_called_once()
            self.assertEqual(rt.latest(self.dir)[0]["step"], "verified")
            self.assertEqual(rt.read(path), rt.read(self.dir / "previous.json"))
            session.finish()

    def test_persistent_reader_keeps_prior_checkpoint_and_no_temp_file(self):
        path = self.dir / "state.json"
        before = {file.name: file.read_bytes() for file in self.dir.iterdir()}
        with path.open("rb"), patch.object(rt, "sleep") as wait:
            self.assertRaises(rt.CheckpointBusy, rt.atomic, path, {"invalid": True})
            self.assertGreater(wait.call_count, 0)
            self.assertLessEqual(sum(call.args[0] for call in wait.call_args_list), 2)
        self.assertEqual(before, {file.name: file.read_bytes() for file in self.dir.iterdir()})
        self.assertEqual(rt.latest(self.dir)[1], "state")

    def test_unrelated_error_is_not_retried(self):
        with (patch.object(rt.os, "replace", side_effect=PermissionError("different error")) as replace,
              patch.object(rt, "sleep") as wait):
            self.assertRaises(PermissionError, rt.atomic, self.dir / "state.json", {})
            replace.assert_called_once()
            wait.assert_not_called()

    def test_busy_checkpoint_backs_off_without_replaying_pending_commit(self):
        def interrupted(session):
            session.checkpoint("before-commit", "reconcile-head", pending={"tree": "verified"})
            raise rt.CheckpointBusy()
        with (patch.object(run, "DATA", self.dir), patch.object(run, "own_process_tree"),
              patch.object(run, "latest", lambda: rt.latest(self.dir)),
              patch.object(run, "Session", lambda lock: rt.Session(lock, self.dir)),
              patch.object(run, "control", lambda: rt.control(self.dir)),
              patch.object(run, "run", side_effect=interrupted) as dispatch):
            run.tick()
            state = rt.latest(self.dir)[0]
            self.assertEqual(state["status"], "WAIT_ENVIRONMENT")
            self.assertEqual(state["error"], "checkpoint-busy")
            self.assertEqual(state["failures"], 1)
            self.assertEqual(state["pending"]["tree"], "verified")
            self.assertEqual(state["next"], "reconcile-head")
            self.assertFalse(run.available(state))
            run.tick()
            dispatch.assert_called_once()

    def test_damaged_state(self):
        with rt.Lock(self.dir) as lock:
            session = rt.Session(lock, self.dir)
            session.checkpoint("saved", "reconcile")
            session.finish()
        (self.dir / "state.json").write_bytes(b"{")
        self.assertEqual(rt.latest(self.dir)[1], "previous")
        with rt.Lock(self.dir) as lock:
            resumed = rt.Session(lock, self.dir)
            self.assertTrue(resumed.recover)
            self.assertEqual(resumed.state["checkpoint"]["step"], "saved")
            resumed.finish()
        for name in ["state.json", "previous.json"]:
            (self.dir / name).write_bytes(b"{}")
        self.assertRaises(rt.Unsafe, rt.latest, self.dir)
        self.assertRaises(rt.Unsafe, rt.initial, self.dir, "goal")

    def test_environment(self):
        for raw, failure in [(b"connection failed", "network"), (b"not logged in", "authentication"),
                             (b"usage_limit_reached", "quota"), (b"unknown", "tool"),
                             (b"model_not_found", "model-access")]:
            self.assertEqual(commands.failure(raw).reason, failure)
        with patch.object(commands, "now", return_value=rt.now()) as clock:
            delays = [datetime.fromisoformat(commands.backoff(i, commands.Temporary("network"))) - clock()
                      for i in range(7)]
            self.assertEqual([d.seconds//60 for d in delays], [15, 30, 60, 120, 240, 360, 360])
            explicit = commands.failure(b"quota Retry-After: 7421")
            self.assertEqual(datetime.fromisoformat(commands.backoff(6, explicit)) - clock(), timedelta(seconds=7421))

    def test_manual_controls_and_unchanged_inputs(self):
        state = rt.latest(self.dir)[0]
        with patch.object(run, "control", lambda: rt.control(self.dir)):
            for mode in ["PAUSED", "READY", "STOPPED", "READY"]:
                rt.atomic(self.dir / "control.json", {"mode": mode})
                self.assertEqual(run.available(state), mode == "READY")
            watched = self.dir / "input"
            state.update(status="WAIT_EXTERNAL", inputs=[dict(path=str(watched.relative_to(rt.ROOT)), hash=None)])
            self.assertFalse(run.available(state))
            watched.write_text("changed")
            self.assertTrue(run.available(state))
            state["completed"] = True
            self.assertFalse(run.available(state))



    def test_current_and_partial_delivery(self):
        head = "b"*40
        old = "a"*40
        refs = {key: head for key in transport.REFS}
        with patch.object(transport, "git", return_value=old + " tree"):
            self.assertEqual(transport.revision(old, head, "tree"), head)
            self.assertIsNone(transport.revision(old, old, "tree"))
            self.assertRaises(rt.Unsafe, transport.revision, old, head, "different")
        with patch.object(transport.sp, "run") as process:
            process.return_value.returncode = 0
            self.assertEqual(transport.missing_refs(head, refs), [])
            refs["github"] = old
            self.assertEqual(transport.missing_refs(head, refs), ["github"])
            process.return_value.returncode = 1
            self.assertRaises(rt.Unsafe, transport.missing_refs, head, refs)

    def test_partial_interruption_never_resends(self):
        head = "a"*40
        refs = dict(origin=head, gitlab="b"*40, github=head)
        def pushed(session, argv):
            self.assertEqual(argv[2], "gitlab")
            refs["gitlab"] = head
            raise commands.Temporary("network")
        with (rt.Lock(self.dir) as lock,
              patch.object(transport, "git", return_value=head),
              patch.object(transport, "permission"),
              patch.object(transport, "remote", side_effect=lambda name: refs[name]),
              patch.object(transport.sp, "run") as process,
              patch.object(transport, "execute", side_effect=pushed) as push):
            process.return_value.returncode = 0
            session = rt.Session(lock, self.dir)
            self.assertRaises(commands.Temporary, transport.publish, session, head)
            transport.publish(session, head)
            self.assertEqual(push.call_count, 1)
            self.assertEqual(session.state["lastDelivery"]["head"], head)
            session.finish()

    def test_verification_reuses_only_same_candidate(self):
        snapshot = dict(head="prior", fingerprint="first")
        with (rt.Lock(self.dir) as lock, patch.object(gates, "workspace", return_value=snapshot),
              patch.object(gates, "command", return_value=(["vitest"], b"")),
              patch.object(gates, "execute", return_value=(0, b"Tests 20 passed", b"")) as execute):
            session = rt.Session(lock, self.dir)
            session.update(environment={"node": "v24"})
            self.assertTrue(gates.check(session, "test:run"))
            session.checkpoint("interrupted", "check-active")
            session.finish()
            next_session = rt.Session(lock, self.dir)
            self.assertTrue(gates.check(next_session, "test:run"))
            self.assertEqual(execute.call_count, 1)
            snapshot["fingerprint"] = "second"
            execute.return_value = (0, b"No test files found", b"")
            self.assertFalse(gates.check(next_session, "test:run"))
            self.assertEqual(execute.call_count, 2)
            next_session.finish()

    def test_candidate_must_cover_every_assigned_member_in_the_new_receipt(self):
        ledger = self.dir / "receipt.md"
        files = [delivery.LOG, "notes/node.md"]
        rows = {"01": dict(ids=["01", "02"], status="已验", files=["notes/node.md"])}
        (self.dir / "proof.md").write_text("proof", encoding="utf8")
        report = dict(order="01", result="candidate", files=files, increment="scope", failed=[],
                      evidence=files, receipt="receipt", message="docs: 核对入口范围", needed=[])
        before = dict(head="base", changes={})
        after = dict(head="base", changes=dict.fromkeys(files, "version"))
        with (rt.Lock(self.dir) as lock, patch.object(delivery, "LEDGER", ledger),
              patch.object(delivery, "table", return_value=rows), patch.object(delivery, "git", return_value="")):
            session = rt.Session(lock, self.dir)
            session.update(order="01", commandCount=1, baseline=before, writeRoots=[])
            report["run"] = session.state["run"]
            session.update(orderContract=delivery.order_contract(rows, "01"))
            first = '<a id="receipt"></a>\n#### 交接\n- 01 认证范围 [验证](proof.md)\n'
            ledger.write_text(first, encoding="utf8")
            with self.assertRaisesRegex(delivery.MissingMember, "02"):
                delivery.validate_result(session, report, after)
            ledger.write_text(first + "- 02 个人入口 [验证](proof.md)\n", encoding="utf8")
            self.assertEqual(delivery.validate_result(session, report, after), (sorted(files), ["tree", "verify:docs"]))
            self.assertRaisesRegex(rt.Unsafe, "result-files-mismatch", delivery.validate_result, session,
                                   dict(report, files=files[:1]), after)
            session.finish()

    def test_result_identity_is_required_before_any_handoff(self):
        state = dict(run="current", order="01", commandCount=1)
        report = dict(run="current", order="01")
        delivery.check_report_identity(state, report)
        for field in ("run", "order"):
            self.assertRaisesRegex(rt.Unsafe, "result-" + field + "-mismatch",
                                   delivery.check_report_identity, state, {**report, field: "other"})
        self.assertRaisesRegex(rt.Unsafe, "result-no-commands", delivery.check_report_identity,
                               dict(state, commandCount=0), report)

    def test_order_contract_only_allows_current_status(self):
        rows = {"01": dict(ids=["01", "02"], status="待办"), "03": dict(ids=["03"], status="待办")}
        expected = delivery.order_contract(rows, "01")
        rows["01"]["status"] = "已验"
        self.assertEqual(delivery.order_contract(rows, "01"), expected)
        rows["03"]["status"] = "已验"
        self.assertNotEqual(delivery.order_contract(rows, "01"), expected)
        rows["03"]["status"] = "待办"
        rows["01"]["ids"] = ["01"]
        self.assertNotEqual(delivery.order_contract(rows, "01"), expected)

    def test_grouped_order_cannot_use_one_member_or_a_previous_receipt(self):
        ledger = self.dir / "ledger.md"
        anchor = '<a id="current-proof"></a>'
        prior = '<a id="older"></a>'
        state = {"baseline": {"head": "base"}}
        order = {"ids": ["01-01", "01-02"]}
        (self.dir / "evidence.md").write_text("fixture", encoding="utf8")
        first = "- 01-01 会话范围 [正常](evidence.md)\n"
        second = "- 01-02 入口拒绝 [失败](evidence.md#scope)\n"
        with patch.object(delivery, "LEDGER", ledger), patch.object(delivery, "git", return_value=prior):
            for missing in ("", prior + "\n" + second, second.replace("01-02", "01-02-01"),
                            second.replace("evidence.md", "missing.md"), second * 2,
                            second.replace("入口拒绝 ", ""), "#### 相邻旧批\n" + second):
                ledger.write_text(anchor + "\n#### 本轮\n" + first + missing, encoding="utf8")
                self.assertRaisesRegex(delivery.MissingMember, "01-02", delivery.check_members,
                                       state, anchor, order)
            for title in ("", "### 本轮\n", "#### 本轮\n"):
                ledger.write_text(anchor + "\n" + title + first + second, encoding="utf8")
                delivery.check_members(state, anchor, order)
            self.assertRaisesRegex(rt.Unsafe, "reused-receipt", delivery.check_members, state, prior, order)
            self.assertFalse(delivery.valid_reference("ledger.md"))
            self.assertFalse(delivery.valid_reference("https://example.invalid/file"))
            self.assertFalse(delivery.valid_reference("C:/Windows/notepad.exe"))

    def test_partial_order_goes_to_original_repair_budget_without_staging(self):
        with rt.Lock(self.dir) as lock:
            session = rt.Session(lock, self.dir)
            base = {"head": "base", "changes": {}}
            after = dict(base, changes={delivery.LOG: "digest"}, fingerprint="next")
            row = dict(status="待办", ids=["01","02"], outcome="目录和入口", files=["notes/node.md"])
            session.update(order="01", orderContract=delivery.order_contract({"01": row}, "01"),
                           work="implement", writeRoots=[], baseline=base, commandCount=1)
            result = dict(run=session.state["run"], order="01", result="candidate", files=[delivery.LOG])
            with (patch.object(delivery, "table", return_value={"01": row}),
                  patch.object(delivery, "workspace", return_value=after),
                  patch.object(delivery, "ask", return_value=result) as ask,
                  patch.object(delivery, "validate_result", side_effect=delivery.MissingMember("02")),
                  patch.object(delivery, "stage") as stage):
                delivery.advance(session, base)
                self.assertIn("01、02", ask.call_args.args[1])
                self.assertEqual(session.state["failedGate"], "member-evidence-02")
                self.assertEqual(session.state["work"], "repair")
                self.assertEqual(session.state["attempts"], {"01": 1})
                stage.assert_not_called()
            session.finish()

    def test_independent_order_not_starved(self):
        entries = {key: dict(rank=priority, status="待办", dependencies=[]) for key,priority in
                   [("01",1), ("02",3), ("03",8)]}
        self.assertEqual(orders.choose(entries, {"01": "no sample"}), "02")
        entries["02"]["dependencies"] = ["01"]
        self.assertEqual(orders.choose(entries, {"01": "no sample"}), "03")
        entries["01"]["status"] = "已验"
        self.assertEqual(orders.choose(entries, {}), "02")

    def test_original_uncommitted_lines_survive_handoff(self):
        path = self.dir / "test.md"
        file = path.relative_to(rt.ROOT).as_posix()
        path.write_bytes(b"head\nprotected\nowned\n")
        before = b"head\nprotected\n"
        state = dict(baseline={"changes": {file: rt.digest(before)}},
                     baselineLines={file: [rt.digest(line) for line in before.splitlines(True)]})
        with patch.object(delivery, "git", return_value="head"):
            shared = delivery.original_notes(state, {"changes": {file: "different"}})
            self.assertEqual(shared[file], before)
            path.write_bytes(b"head\nowned\n")
            self.assertRaises(rt.Unsafe, delivery.original_notes, state, {"changes": {file: "different"}})

    def test_real_prior_commit_reconciliation_without_writes(self):
        head = commands.git("rev-parse", "HEAD")
        old = commands.git("rev-parse", "HEAD^")
        tree = commands.git("rev-parse", "HEAD^{tree}")
        self.assertEqual(transport.revision(old, head, tree), head)
        self.assertEqual(transport.missing_refs(head, dict(origin=head, gitlab=old, github=head)), ["gitlab"])
        self.assertRaises(rt.Unsafe, transport.missing_refs, old, dict.fromkeys(commands.REFS, head))

    def test_same_wake_or_no_reads_never_commissions(self):
        first = dict(previous="none", run="first", generation=1, head="main", witness="title",
                     commands=2, exit=0, scheduler=dict(last="A", enabled=True, instances=1, running=True))
        other = dict(first, previous="first", run="second", generation=2, witness="different")
        state = {"proofs": [first, other]}
        self.assertRaises(rt.Unsafe, acceptance.attest, state)
        other["scheduler"] = dict(first["scheduler"], last="B")
        other["commands"] = 0
        self.assertRaises(rt.Unsafe, acceptance.attest, state)
        other["commands"] = 1
        self.assertEqual(acceptance.attest(state), "main")

    def test_real_process_pipe_and_status(self):
        with rt.Lock(self.dir) as lock, patch.object(commands, "control", lambda: rt.control(self.dir)):
            session = rt.Session(lock, self.dir)
            args = [sys.executable, "-c", "import sys;print(len(sys.stdin.buffer.read()))"]
            code, out, _ = commands.execute(session, args, b"z"*260000)
            self.assertEqual((code, out.strip()), (0, b"260000"))
            self.assertIsNone(session.state["child"])
            rt.atomic(self.dir / "control.json", {"mode": "PAUSED"})
            self.assertRaises(rt.Unsafe, commands.execute, session, args)
            session.finish()

    def test_old_owner_cannot_publish(self):
        with rt.Lock(self.dir) as lock:
            session = rt.Session(lock, self.dir)
            session.finish()
            with patch.object(transport, "execute") as side_effect:
                self.assertRaises(rt.Unsafe, transport.permission, session)
                side_effect.assert_not_called()

    def test_notification_deduplication(self):
        with rt.Lock(self.dir) as lock:
            session = rt.Session(lock, self.dir)
            for reason in ("network-login", "other", "network-login"):
                session.alert(reason)
            self.assertEqual(session.state["notices"], ["network-login", "other"])
            self.assertEqual(rt.read(self.dir / "notice.json")["reason"], "other")
            session.finish()

    def test_changed_external_input_does_not_lose_its_queue_position(self):
        with (rt.Lock(self.dir) as lock, patch.object(delivery, "table") as read_table,
              patch.object(run, "source_changed", return_value=True)):
            session = rt.Session(lock, self.dir)
            session.update(coverage=True, blockers={"03": [{"path": "sample", "hash": None}]})
            read_table.return_value = {"02": dict(rank=2, status="待办", dependencies=[]),
                                       "03": dict(rank=3, status="外部", dependencies=["02"])}
            self.assertEqual(delivery.dispatch(session, {}), "02")
            self.assertIn("03", session.state["blockers"])
            read_table.return_value["02"]["status"] = "已验"
            self.assertEqual(delivery.dispatch(session, {}), "03")
            session.finish()

    def test_stage_recovery_only_adds_missing_verified_files(self):
        examples = [self.dir / "a.md", self.dir / "b.md"]
        for file in examples:
            file.write_bytes(b"content")
        a, b = [file.relative_to(rt.ROOT).as_posix() for file in examples]
        def fake_git(*args):
            if args[0] == "rev-parse":
                return "base"
            if args[0] == "hash-object":
                return "known"
            if "--cached" in args:
                return a + chr(0)
            return ""
        with (rt.Lock(self.dir) as lock, patch.object(transport, "git", side_effect=fake_git),
              patch.object(transport, "permission"), patch.object(transport, "finish_stage") as finish,
              patch.object(transport, "execute", return_value=(0,b"",b"")) as add):
            session = rt.Session(lock, self.dir)
            session.update(staging={a: "known", b: "known"}, baseline={"head":"base"}, files=[a,b])
            transport.resume_stage(session)
            add.assert_called_once_with(session, ["git","--literal-pathspecs","add","--", b])
            finish.assert_called_once()
            session.update(staging={b:"known"})
            self.assertRaisesRegex(rt.Unsafe,"ambiguous-index",transport.resume_stage,session)
            session.update(staging={a:"changed", b:"known"})
            self.assertRaisesRegex(rt.Unsafe,"staging-content-drift",transport.resume_stage,session)
            self.assertEqual(add.call_count, 1)
            session.finish()

    def test_third_failure_blocks_only_this_order_and_its_dependents(self):
        entries = {"01": dict(rank=1, status="已验", dependencies=[]),
                   "02": dict(rank=2, status="待办", dependencies=["01"]),
                   "03": dict(rank=3, status="待办", dependencies=[])}
        with (rt.Lock(self.dir) as lock, patch.object(delivery, "table", return_value=entries),
              patch.object(delivery,"workspace",return_value={"head":"same"})):
            session = rt.Session(lock, self.dir)
            session.update(coverage=True, order="01", failure={"exit":1})
            for i in (1, 2, 3):
                delivery.engineering_block(session, "focused test")
                self.assertEqual(session.state["attempts"]["01"], i)
            self.assertEqual(session.state["status"], "READY")
            self.assertEqual(delivery.dispatch(session, {}), "03")
            self.assertEqual(session.state["exhausted"]["01"]["evidence"]["exit"], 1)
            session.finish()

    def test_closure_never_follows_an_empty_queue_alone(self):
        ledger = self.dir / "closure.md"
        state = dict(accepted=True, review="version", coverage=True, outcome="candidate")
        snapshot = dict(head="version", changes={})
        with (patch.object(delivery, "LEDGER", ledger),
              patch.object(delivery, "table", return_value={"01": {"status": "已验"}})):
            ledger.write_text("no evidence", encoding="utf8")
            self.assertIsNone(delivery.closure_evidence(state, snapshot))
            rows = [f"{n:02} #prior evidence-{n}" for n in range(1,21)]
            ledger.write_text(chr(10).join(['<a id="prior"></a>', "<!-- iteration:final -->",
                              *rows, "<!-- /iteration:final -->"]), encoding="utf8")
            self.assertTrue(delivery.closure_evidence(state, snapshot))
            self.assertIsNone(delivery.closure_evidence({**state, "blockers":{"01":[]}}, snapshot))
            self.assertIsNone(delivery.closure_evidence(state, {**snapshot,"head":"another"}))

    def test_only_current_work_order_directories_are_writable(self):
        with rt.Lock(self.dir) as lock:
            session = rt.Session(lock, self.dir)
            session.update(order="00-coverage", writeRoots=["tests"])
            self.assertEqual(commands.work_roots(session), [rt.ROOT / "notes"])
            session.update(order="01", writeRoots=["src/services", "tests"])
            self.assertEqual(commands.work_roots(session), [rt.ROOT / "notes", rt.ROOT / "src/services", rt.ROOT / "tests"])
            for path in ("src", "packages", ".", "tools", "tests/../.git", "tests/node_modules", "C:/Users", "tests/.secrets"):
                session.update(writeRoots=[path])
                self.assertRaises(rt.Unsafe, commands.work_roots, session)
            session.finish()

    def test_live_renewal(self):
        with rt.Lock(self.dir) as lock, patch.object(commands, "control", lambda: rt.control(self.dir)):
            session = rt.Session(lock, self.dir)
            initial = datetime.fromisoformat(session.state["lease"])
            session.checkpoint("long-verification", "collect", status="VERIFYING")
            code, out, _ = commands.execute(session, [sys.executable, "-c",
                "import time;time.sleep(62);print('verified')"])
            self.assertEqual((code, out.strip()), (0, b"verified"))
            self.assertGreaterEqual(datetime.fromisoformat(session.state["lease"]) - initial, timedelta(seconds=60))
            self.assertEqual(session.state["generation"], 1)
            self.assertEqual(session.state["checkpoint"]["step"], "long-verification")
            session.finish()

if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] in ("contend", "crash"):
        (contender if sys.argv[1] == "contend" else crash)(Path(sys.argv[2]))
    else:
        unittest.main()
