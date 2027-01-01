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
import inputs
import policy
import health
import verified_fixes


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

    def test_handoff_or_reported_failure_cannot_bypass_change_ownership(self):
        row = dict(ids=["01"], status="待办", files=["notes/owner.md"], outcome="目录")
        base = dict(head="h", changes={})
        after = dict(head="h", changes={"src/unsafe.ts": "new"}, fingerprint="f")
        with (rt.Lock(self.dir) as lock, patch.object(delivery, "table", return_value={"01": row}),
              patch.object(delivery, "workspace", return_value=after), patch.object(delivery, "ask") as ask,
              patch.object(delivery, "stage") as stage):
            session = rt.Session(lock, self.dir)
            session.update(order="01", orderContract=delivery.order_contract({"01": row}, "01"),
                           work="implement", writeRoots=[], baseline=base, commandCount=1)
            for kind in ("repair", "handoff"):
                ask.return_value = dict(run=session.state["run"], order="01", result=kind,
                                        files=["src/unsafe.ts"], failed=["test"])
                self.assertRaisesRegex(rt.Unsafe, "out-of-scope-change", delivery.advance, session, base)
            stage.assert_not_called()
            self.assertNotIn("attempts", session.state)
            session.finish()

    def test_corrected_metadata_requires_independent_verification_of_unchanged_candidate(self):
        base = dict(head="h", changes={})
        after = dict(base, changes={delivery.LOG: "new"}, fingerprint="changed")
        row = dict(ids=["01"], status="已验", files=[delivery.LOG], outcome="目录")
        with (rt.Lock(self.dir) as lock, patch.object(delivery, "table", return_value={"01": row}),
              patch.object(delivery, "workspace", return_value=after), patch.object(delivery, "ask") as ask,
              patch.object(delivery, "plan_repair", return_value=({"rootCause":"证据路径遗漏", "fix":"核对原文件"}, "p")),
              patch.object(delivery, "validate_result", return_value=([delivery.LOG], ["tree"])) as validate,
              patch.object(delivery, "check", return_value=False) as verify,
              patch.object(delivery, "stage") as stage):
            session = rt.Session(lock, self.dir)
            session.update(order="01", orderContract=delivery.order_contract({"01": row}, "01"),
                           work="repair", writeRoots=[], baseline=base, candidate=after, commandCount=1)
            ask.return_value = dict(run=session.state["run"], order="01", result="candidate", message="docs: 核对入口范围")
            session.update(failure={"issues": ["reported-failures"]})
            self.assertRaisesRegex(rt.Unsafe, "no-repair-increment", delivery.advance, session, after)
            validate.assert_not_called()
            session.update(failure={"issues": ["missing-evidence"]})
            delivery.advance(session, after)
            validate.assert_called_once()
            verify.assert_called_once_with(session, "tree")
            stage.assert_not_called()
            session.finish()

    def test_receipt_failure_is_repairable_only_after_scope_and_order_checks(self):
        ledger = self.dir / "ledger.md"
        files = [delivery.LOG, "notes/node.md"]
        row = dict(status="待办", ids=["01"], outcome="目录", files=files[1:])
        rows = {"01": row}
        base = dict(head="base", changes={})
        after = dict(base, changes=dict.fromkeys(files, "new"), fingerprint="changed")
        ledger.write_text('<a id="new-proof"></a>\n- 01 已核实 [证据](proof.md)\n', encoding="utf8")
        (self.dir / "proof.md").write_text("receipt", encoding="utf8")
        with (rt.Lock(self.dir) as lock, patch.object(delivery, "LEDGER", ledger),
              patch.object(delivery, "workspace", return_value=after),
              patch.object(delivery, "git", return_value=""), patch.object(delivery, "stage") as stage,
              patch.object(delivery, "table", return_value=rows)):
            session = rt.Session(lock, self.dir)
            session.update(order="01", orderContract=delivery.order_contract(rows, "01"),
                           work="implement", writeRoots=[], baseline=base, commandCount=1)
            report = dict(run=session.state["run"], order="01", result="external", files=files,
                          increment="核对入口", failed=["private text"], evidence=[], receipt="new-proof",
                          message="docs: 核对入口凭据", needed=[], inputs=["docs/contract.md"])
            with patch.object(delivery, "ask", return_value=report):
                delivery.advance(session, base)
            state = rt.latest(self.dir)[0]
            self.assertEqual((state["work"], state["attempts"]), ("repair", {"01": 1}))
            self.assertEqual(state["failure"]["issues"], ["missing-evidence", "reported-failures", "order-status"])
            self.assertNotIn("private text", str(state))
            self.assertEqual(state["candidate"], after)
            self.assertRaisesRegex(rt.Unsafe, "result-files-mismatch", delivery.validate_result, session,
                                   dict(report, files=files[:1]), after)
            outside = files + ["src/unsafe.ts"]
            self.assertRaisesRegex(rt.Unsafe, "out-of-scope-change", delivery.validate_result, session,
                                   dict(report, files=outside), dict(after, changes=dict.fromkeys(outside, "new")))
            row["ids"] = ["01", "02"]
            self.assertRaisesRegex(rt.Unsafe, "order-contract-drift", delivery.validate_result, session, report, after)
            row["ids"] = ["01"]
            row["status"] = "外部"
            fixed = dict(report, failed=[], evidence=files)
            self.assertEqual(delivery.validate_result(session, fixed, after), (sorted(files), ["tree", "verify:docs"]))
            stage.assert_not_called()
            session.finish()

    def test_receipt_cannot_reuse_prior_or_skip_a_required_node(self):
        ledger = self.dir / "ledger.md"
        row = dict(status="已验", ids=["01"], files=["notes/node.md"])
        rows = {"01": row}
        report = dict(order="01", result="candidate", files=[delivery.LOG], receipt="new-proof",
                      increment=" ", failed=[], evidence=[" "], message="docs: 核对入口凭据", needed=[])
        anchor = '<a id="new-proof"></a>'
        with (rt.Lock(self.dir) as lock, patch.object(delivery, "table", return_value=rows),
              patch.object(delivery, "LEDGER", ledger), patch.object(delivery, "git") as git):
            session = rt.Session(lock, self.dir)
            session.update(order="01", orderContract=delivery.order_contract(rows, "01"),
                           baseline=dict(head="base", changes={}), writeRoots=[])
            after = dict(head="base", changes={delivery.LOG: "new"})
            git.return_value = anchor
            ledger.write_text(anchor, encoding="utf8")
            self.assertRaisesRegex(rt.Unsafe, "reused-receipt", delivery.validate_result, session, report, after)
            git.return_value = ""
            for text in ["no anchor", anchor + "\n" + anchor]:
                ledger.write_text(text, encoding="utf8")
                with self.assertRaises(delivery.ReceiptGap) as gap:
                    delivery.validate_result(session, report, after)
                self.assertEqual(gap.exception.issues,
                                 ["receipt-count", "missing-increment", "missing-evidence", "missing-owner-node"])
            session.finish()

    def test_failed_vitest_keeps_location_and_totals_without_fixture_values(self):
        snapshot = dict(head="prior", fingerprint="first")
        output = b"Test Files  1 failed | 2 passed (3)\nTests  2 failed | 12 passed (14)"
        err = (b"FAIL  tests/example.test.ts > private test name\nError: Test timed out in 15000ms.\n"
               b"  tests/example.test.ts:66:9\nFAIL  ../private.test.ts > hide\n"
               b"  tests/../escape.test.ts:2:8\nFAIL  tests/another.test.ts > fixture text\n")
        with (rt.Lock(self.dir) as lock, patch.object(gates, "workspace", return_value=snapshot),
              patch.object(gates, "command", return_value=(["vitest"], b"")),
              patch.object(gates, "execute", return_value=(1, output, err))):
            session = rt.Session(lock, self.dir)
            session.update(environment={"node": "v24"})
            self.assertFalse(gates.check(session, "test:run"))
            proof = rt.latest(self.dir)[0]["failure"]
            self.assertEqual(proof["failedFiles"], ["tests/example.test.ts", "tests/another.test.ts"])
            self.assertEqual(proof["positions"], ["tests/example.test.ts:66:9"])
            self.assertEqual(proof["timeoutMs"], [15000])
            self.assertEqual(proof["totals"], {"files": [1, 2, 3], "tests": [2, 12, 14]})
            for phrase in ["private", "fixture", "escape"]:
                self.assertNotIn(phrase, str(proof))
            session.finish()

    def test_root_worker_limit_is_bound_to_the_gate_and_the_evidence(self):
        snapshot = dict(head="prior", fingerprint="first")
        with (rt.Lock(self.dir) as lock, patch.object(gates, "workspace", return_value=snapshot),
              patch.object(gates, "execute", return_value=(0, b"Tests 20 passed", b"")) as execute):
            session = rt.Session(lock, self.dir)
            session.update(environment={"node": "v24"})
            self.assertTrue(gates.check(session, "test:run"))
            self.assertEqual(execute.call_args.kwargs["env"]["VITEST_MAX_WORKERS"], "4")
            proof = session.state["verified"]["test:run"]
            self.assertEqual(proof["workerLimit"], 4)
            self.assertEqual(proof["candidate"], gates.fingerprint(snapshot, {"node": "v24", "VITEST_MAX_WORKERS": "4"}))
            self.assertTrue(gates.check(session, "test:run"))
            execute.assert_called_once()
            execute.return_value = (0, b"src/platform-adapters/data-space/runtime.ts\n", b"")
            self.assertTrue(gates.check(session, "verify"))
            self.assertIn("--listFilesOnly", execute.call_args.args[1])
            self.assertNotIn("env", execute.call_args.kwargs)
            self.assertNotIn("VITEST_MAX_WORKERS", session.state["environment"])
            session.finish()

    def test_refs_overlap_but_the_owner_records_all_progress(self):
        import threading
        owner = threading.get_ident()
        group = threading.Barrier(len(commands.REFS))
        progress = []

        def read(name):
            group.wait(timeout=5)
            return name + "-head"

        def recorded(values):
            self.assertEqual(threading.get_ident(), owner)
            progress.append(values)

        heads = commands.read_refs(read, recorded)
        self.assertEqual(heads, {name: name + "-head" for name in commands.REFS})
        self.assertEqual([len(row) for row in progress], [1, 2, 3])
        self.assertEqual(progress[-1], heads)

    def test_failed_parallel_read_never_pushes(self):
        def read(name):
            if name == "gitlab":
                raise commands.Temporary("network")
            return "head"
        with (rt.Lock(self.dir) as lock, patch.object(transport, "remote", side_effect=read),
              patch.object(transport, "execute") as push):
            session = rt.Session(lock, self.dir)
            self.assertRaises(commands.Temporary, transport.publish, session, "head")
            self.assertNotIn("lastDelivery", session.state)
            push.assert_not_called()
            session.finish()

    def test_followup_requires_clean_delivery(self):
        state = dict(status="READY", step="next-scheduled", order="00", candidate=dict(head="h", changes={}),
                     lastDelivery=dict(head="h"), remotes=dict.fromkeys(commands.REFS, "h"))
        self.assertTrue(run.delivered_cleanly(state))
        for change in (dict(status="WAIT_ENVIRONMENT"), dict(step="repair-required"), dict(remotes={}),
                       dict(order="01"), dict(pending={"head": "h"}), dict(candidate=dict(head="h", changes={"a":"b"})),
                       dict(work="repair"), dict(retry="later"), dict(lastDelivery=dict(head="prior"))):
            self.assertFalse(run.delivered_cleanly({**state, **change}))

    def test_urgency_local_counterexample_keeps_original_service_wait(self):
        key = "01"
        row = dict(status="外部", dependencies=[], ids=[key], rank=2, files=[])
        rows = {key:row, "02":dict(status="待办", dependencies=[key], ids=["02"], rank=1)}
        snapshot = dict(head="base", changes={})
        input_file = "src/platform-adapters/api/platform/lowcode-platform-api.ts"
        case = "src/platform-adapters/api/platform/resources/auth/tests/platform-auth-resource.test.ts"
        item = dict(owners=[key], targets=[input_file, case], localFailure=6,
                    inputs={p: rt.digest((rt.ROOT / p).read_bytes()) for p in [input_file, case]})
        record = dict(inspected={key:item}, inspectedHashes={key:policy.signature(item)}, newGoal="typed",
                      queue="queue", admittedVersion="controller", inspectedEnvironment=policy.signature({}))
        state = dict(typedUpgrade=record, candidate=snapshot, environment={}, queueVersion="queue", goal="typed",
                     controllerVersion="controller", coverage=True, blockers={key:[]}, screened={key:{"finding":"incomplete"}})
        self.assertEqual(list(commands.local_corrections(state, rows, snapshot)), [key])
        self.assertEqual(health.readiness(state, rows)["eligible"], [key])
        self.assertEqual(row["status"], "外部")
        self.assertFalse(orders.can_begin(rows["02"], set()))
        for delta in (dict(localCorrections={key:{}}), dict(exhausted={key:{}}), dict(attempts={key:3}),
                      dict(blockers={}), dict(goal="changed"), dict(queueVersion="drift"), dict(environment={"new":1})):
            self.assertEqual(commands.local_corrections(dict(state, **delta), rows, snapshot), {})
        self.assertEqual(commands.local_corrections(state, rows, dict(snapshot, changes={"file":"changed"})), {})
        item["inputs"][case] = "stale"
        record["inspectedHashes"][key] = policy.signature(item)
        self.assertEqual(commands.local_corrections(state, rows, snapshot), {})

    def test_urgency_reviewed_package_requires_matching_host_and_real_paths(self):
        host = "tests/app/lowcode/resources/application/lowcode-application-catalog.test.ts"
        source = "packages/spark-data/src/query/formal-owner/query/query-table.ts"
        case = "packages/spark-data/src/tests/query/pagination/complete-result.test.ts"
        proof = dict(targets=[source,host], checks=[case])
        state = dict(order="01", scopeProof=dict(reviewed=True, order="01"),
                     typedUpgrade=dict(inspected={"01":proof}))
        checks = delivery.reviewed_checks(state)
        self.assertIn(f"cross {case} {host}", checks)
        self.assertIn("@spark-appworks/spark-data typecheck", checks)
        self.assertIn("@spark-appworks/spark-data test:run", checks)
        proof["checks"] = ["--configLoader"]
        self.assertRaises(rt.Unsafe, delivery.reviewed_checks, state)

    def test_urgency_inherits_across_prerequisites_without_waiving_actual_conditions(self):
        rows = {"00": dict(rank=1, dependencies=[], status="待办"),
                "02": dict(rank=3, dependencies=[], status="待办"),
                "03": dict(rank=4, dependencies=["02"], status="待办"),
                "04": dict(rank=1, dependencies=["03"], actionDependencies={"03":"实服查证"}, status="待办")}
        self.assertEqual(orders.choose(rows, set()), "02")
        self.assertEqual(health.readiness({}, rows)["eligible"], ["02","00","04"])
        self.assertEqual(health.readiness({}, rows)["waitingActions"], {"04":{"03":"实服查证"}})
        self.assertEqual(orders.choose(rows, {"02"}), "00")
        rows["02"]["status"] = "外部"
        self.assertEqual(orders.choose(rows, set()), "00")
        rows["02"]["status"] = "已验"
        self.assertEqual(orders.choose(rows, set()), "03")
        self.assertEqual(rows["03"]["rank"], 4)

    def test_typed_migration_preserves_versions_members_budgets_and_progress(self):
        rows = {"01":dict(status="待办", ids=["01", "02"])}
        rows.update({k:dict(status="待办", ids=[k], dependencies=list(rule))
                     for k, rule in policy.APPROVED_ACTIONS.items()})
        approved = {k: dict(v, actionDependencies=policy.APPROVED_ACTIONS[k])
                    if k in policy.APPROVED_ACTIONS else v for k, v in rows.items()}
        snapshot = dict(head="local", changes={})
        prior = dict(accepted=True, coverage=True, version=2, order="00", step="next-scheduled", status="READY",
                     generation=11, checkpoint={"at": "before"}, controllerVersion="old", goal=policy.CONTINUOUS,
                     candidate=snapshot, localHead="local", lastDelivery=dict(head="local"), authorization="prior",
                     queueVersion=policy.queue(rows), attempts={"01":2}, verified={"typecheck":{"exit":0}},
                     phasePending=["01"], blockers={"03":["contract"]}, phaseFiles={"01":["consumer.ts"]})
        saved = dict(value=prior, hash=policy.signature(prior))
        item = dict(oldGoal=policy.CONTINUOUS, newGoal=policy.APPROVED, source=policy.TYPED_SOURCE,
                    queue=prior["queueVersion"], approvedQueue=policy.queue(approved), head="local", previousAuthorization="prior", generation=11,
                    checkpoint=prior["checkpoint"], controller="old", prior=saved["hash"], authorization="fresh",
                    rows=policy.signature(rows), files=["policy.py"])
        current = dict(prior, maintenance=item, baseline=snapshot, order="00-maintenance", step="maintenance-verified",
                       typedScope={"policy.py":"new"}, candidate=dict(head="local", changes={"policy.py":"new"}),
                       maintenanceVersion="version", maintenancePriorProof=prior["verified"])
        with patch.object(policy,"controller",return_value="version"), patch.object(policy,"authorization",return_value="fresh"):
            self.assertEqual(policy.admit_types(current, saved, approved), dict(queueVersion=policy.queue(approved),
                goal=policy.APPROVED, authorization="fresh", controllerVersion="version"))
            for changes in (dict(attempts={}), dict(blockers={}), dict(phasePending=[]), dict(phaseFiles={}),
                            dict(maintenance=dict(item, source="unknown")), dict(maintenanceVersion="other"),
                            dict(candidate=snapshot), dict(maintenancePriorProof={}), dict(goal="unknown")):
                self.assertRaisesRegex(rt.Unsafe, "typed-migration-incompatible", policy.admit_types,
                                       dict(current, **changes), saved, approved)
            first = next(iter(policy.APPROVED_ACTIONS))
            for changed in (rows, {**approved, "01": dict(rows["01"], status="已验")},
                            {**approved, "01": dict(rows["01"], ids=["01"])},
                            {**approved, first: dict(approved[first], dependencies=["other"])},
                            {**approved, first: dict(approved[first], actionDependencies={})}):
                self.assertRaisesRegex(rt.Unsafe, "typed-migration-incompatible", policy.admit_types, current, saved, changed)

    def test_continuation_reacquires_three_leases_in_one_wake_then_stops_on_idle(self):
        def commit_or_idle(session):
            n = session.state["generation"]
            if n == 4:
                session.update(status="WAIT_EXTERNAL", inputs=[])
                return
            head = f"h{n}"
            session.update(order="00", step="next-scheduled", status="READY", work=None,
                           localHead=head, candidate=dict(head=head, changes={}), commit=head,
                           outbox=[dict(head=head)], remoteWait=dict(gitlab=dict(retry="later")))

        with rt.Lock(self.dir) as lock:
            state = rt.latest(self.dir)[0]
            rt.save(self.dir, dict(state, localHead="h0", accepted=True))
        with (patch.object(run, "DATA", self.dir), patch.object(run, "own_process_tree") as contain,
              patch.object(run, "latest", lambda: rt.latest(self.dir)),
              patch.object(run, "Session", lambda lock: rt.Session(lock, self.dir)),
              patch.object(run, "control", lambda: rt.control(self.dir)),
              patch.object(run, "workspace", side_effect=lambda: rt.latest(self.dir)[0]['candidate']),
              patch.object(run, "run", side_effect=commit_or_idle) as dispatch):
            run.main("tick")
            self.assertEqual(dispatch.call_count, 4)
            contain.assert_called_once()
            last = rt.latest(self.dir)[0]
            self.assertEqual((last["generation"], last["localHead"], last["lease"]), (4, "h3", None))
            self.assertEqual(last["status"], "WAIT_EXTERNAL")

    def test_design_and_implementation_profiles(self):
        levels = [{"effort": "low"}, {"effort": "xhigh"}]
        light = dict(slug="gpt-6.2-sol", visibility="list", supported_reasoning_levels=levels)
        premium = dict(light, slug="gpt-6.3-astra")
        catalog = dict(models=[light, premium])
        self.assertEqual(commands.model_profile(catalog, "result.json", "01-01-04-04", True),
                         ("gpt-6.2-sol", "low"))
        self.assertEqual(commands.model_profile(catalog, "repair.json", "01", False),
                         ("gpt-6.3-astra", "xhigh"))
        self.assertEqual(commands.model_profile(dict(models=[light]), "closure.json", "00", False),
                         ("gpt-6.2-sol", "xhigh"))
        self.assertRaises(commands.Temporary, commands.model_profile, dict(models=[]), "result.json", "01", True)

    def test_only_sealed_research_can_survive_a_wake(self):
        files = {"notes/evidence/spark-data-sdk/contracts.ts": "original"}
        state = dict(baseline=dict(changes=files), sdkActivation=policy.SDK_AUTHORITY)
        with patch.object(policy, "SDK_BASELINE", policy.signature(files)):
            self.assertTrue(policy.preserved_research(state, files))
            self.assertFalse(policy.preserved_research(state, {**files, "src/extra.ts": "new"}))
            self.assertFalse(policy.preserved_research(state, dict.fromkeys(files, "changed")))
            self.assertFalse(policy.preserved_research(dict(state, sdkActivation=None), files))

    def test_sdk_root_registration_is_exact_and_order_bound(self):
        sealed = {'eslint.config.js': '1f90fe7ebc6f1d323fca8f59defa4134ff70e2faa1dec55c186fa8bdc5ce97b8', 'package.json': '9d0e9901d8b525003db6b36300a4477b564d9c4c13c5c5298211a2ba126704eb', 'pnpm-lock.yaml': 'abc2fb52a18f18cb65f6a563a080cf4debb3de09c6f97321b0871f83c7873854', 'tsconfig.json': '71f382005b128dec8d50d5475f3f5dd4744f7df8c7a270d4870cb74a328f018c', 'tsconfig.typecheck.json': 'a9c6ab867807669481c9c4aab35c070eab66685241e1dd2324e8400701983119', 'vite.config.ts': 'eb1e43d262ff83fa614a02eb0d7529b880d104bd0d23e0ba9c1439c896b3be3d', 'vitest.config.ts': 'bbbf9feff1c6794bb3a300c9d1556f97a25d6af55ca5f72c619b3576c1a2fd20'}
        state = dict(order="01-01-04-04", sdkActivation=policy.SDK_AUTHORITY, sdkRootFiles=sealed,
                     baseline=dict(changes={}))
        for p in sealed:
            self.assertTrue(delivery.registered_sdk_file(state, dict(changes=sealed), p))
            self.assertFalse(delivery.registered_sdk_file(state, dict(changes={**sealed, p:"changed"}), p))
            self.assertFalse(delivery.registered_sdk_file(dict(state, order="01-01-04-05"), dict(changes=sealed), p))
        self.assertFalse(delivery.registered_sdk_file(state, dict(changes=sealed), "other.json"))

    def test_sdk_planning_never_authorizes_implementation(self):
        rows = orders.table()
        self.assertEqual(len(policy.SDK_PLANNING), 5)
        policy.guard_sdk(rows, activation=policy.SDK_AUTHORITY)
        rows = {k: dict(v, status="待决") if k in policy.SDK_PLANNING else v for k, v in rows.items()}
        policy.guard_sdk(rows)
        for key in policy.SDK_PLANNING:
            policy.guard_sdk(rows, key, policy.SDK_AUTHORITY)
            self.assertRaises(rt.Unsafe, policy.guard_sdk, rows, key, "wrong")
            self.assertRaisesRegex(rt.Unsafe, "sdk-implementation", policy.guard_sdk, {}, key)
            for status in ("待办", "外部", "已验"):
                changed = {**rows, key: dict(rows[key], status=status)}
                self.assertEqual(policy.queue(changed), policy.queue(rows))
                self.assertRaisesRegex(rt.Unsafe, "sdk-implementation", policy.guard_sdk, changed)
        self.assertIsNone(orders.choose(rows, rows.keys() - policy.SDK_PLANNING))

    def test_continuation_stops_on_repeat_or_pause(self):
        first = dict(parent="a", head="b", owner="one")
        for stop in ("PAUSED", "STOPPED"):
            with patch.object(run, "tick", return_value=first) as tick, patch.object(run, "control", return_value=stop):
                run.continue_ready()
                tick.assert_called_once_with()
        for target in ("a", "b"):
            with (patch.object(run, "control", return_value="READY"),
                  patch.object(run, "tick", side_effect=[first, dict(parent="b", head=target, owner="two")]) as tick):
                run.continue_ready()
                self.assertEqual(tick.call_count, 2)
                tick.assert_called_with(contained=True, previous="one")
        with patch.object(run, "tick", return_value=None) as tick:
            run.continue_ready()
            tick.assert_called_once_with()

    def test_continuation_rechecks_owner_lock_goal_and_no_progress(self):
        initial = dict(rt.latest(self.dir)[0], accepted=True, localHead="h", commit="h",
                       candidate=dict(head="h", changes={}), order="00", status="READY", step="next-scheduled",
                       lastDelivery=dict(head="h"), remotes=dict.fromkeys(commands.REFS, "h"))
        rt.save(self.dir, initial)
        owner = run.continuation_owner(initial)
        with (patch.object(run, "DATA", self.dir), patch.object(run, "own_process_tree"),
              patch.object(run, "latest", lambda: rt.latest(self.dir)),
              patch.object(run, "Session", lambda lock: rt.Session(lock, self.dir)),
              patch.object(run, "control", lambda: rt.control(self.dir)), patch.object(run, "workspace", return_value=initial["candidate"]) as current,
              patch.object(run, "run") as dispatch):
            with rt.Lock(self.dir):
                self.assertRaises(rt.Busy, run.tick, contained=True, previous=owner)
            for field in ("run", "goal", "controllerVersion", "queueVersion", "authorization", "localHead"):
                rt.save(self.dir, {**initial, field: "changed"})
                self.assertIsNone(run.tick(contained=True, previous=owner))
            dispatch.assert_not_called()
            rt.save(self.dir, initial)
            current.return_value = dict(head="h", changes={"unowned":"file"})
            self.assertIsNone(run.tick(contained=True, previous=owner))
            dispatch.assert_not_called()
            current.return_value = initial["candidate"]
            dispatch.side_effect = lambda s: s.update(status="READY", step="next-scheduled")
            self.assertIsNone(run.tick(contained=True, previous=owner))
            dispatch.assert_called_once()

    def test_zero_passed_is_never_a_valid_or_reusable_test_receipt(self):
        snapshot = dict(head="prior", fingerprint="first")
        with (rt.Lock(self.dir) as lock, patch.object(gates, "workspace", return_value=snapshot),
              patch.object(gates, "command", return_value=(["vitest"], b"")),
              patch.object(gates, "execute", return_value=(0, b"Tests 0 passed", b"")) as execute):
            session = rt.Session(lock, self.dir)
            name = "focused tests/a.test.ts"
            session.update(environment={}, verified={name: dict(candidate=gates.fingerprint(snapshot, {}),
                                                                  exit=0, counts=[0])})
            self.assertFalse(gates.check(session, name))
            execute.return_value = (0, b"0/0 passed\n2/2 passed", b"")
            self.assertFalse(gates.check(session, "cross x y"))
            self.assertEqual(execute.call_count, 2)
            session.finish()

    def test_phase_exits_only_after_last_ready_order_or_release(self):
        rows = {"a": dict(status="已验", rank=2, dependencies=[]),
                "b": dict(status="待办", rank=2, dependencies=["a"]),
                "c": dict(status="待办", rank=3, dependencies=[])}
        state = dict(order="a", phasePending=[], blockers={})
        with patch.object(delivery, "table", return_value=rows):
            self.assertFalse(delivery.phase_exit(state, True, []))
            self.assertTrue(delivery.phase_exit(state, True, ["build", "verify:dist"]))
            state["blockers"] = {"b": []}
            self.assertTrue(delivery.phase_exit(state, True, []))
            self.assertFalse(delivery.phase_exit(state, False, []))
            state["phasePending"] = ["prior"]
            self.assertTrue(delivery.phase_exit(state, False, []))
            state.update(order=delivery.REVIEW)
            self.assertTrue(delivery.phase_exit(state, False, []))
            state["phasePending"] = []
            self.assertFalse(delivery.phase_exit(state, False, []))

    def test_daily_orders_keep_focused_checks_and_do_not_fold_specialists(self):
        files = ["backend-api-contracts/endpoints.ts", delivery.METRICS]
        focus = "focused tests/one.test.ts"
        needed = [focus, "verify", "test:run", "typecheck", "verify:dist", "cross tests/a.test.ts tests/b.test.ts",
                  "@spark-appworks/spark-data test:run", "verify:class-model"]
        with patch.object(delivery, "phase_exit", return_value=False):
            self.assertEqual(delivery.plan_checks({}, files, needed), [
                focus, needed[5], needed[6], "verify:class-model", "verify:lowcode-contracts", "tree", "verify:docs", "typecheck"])

    def test_compile_proof_keeps_only_typed_error_location(self):
        snap = dict(head="prior", fingerprint="new")
        output = b"src/One.vue(18,9): error TS2322: secret text\ntests/one.test.ts(2,1): error TS2345: hidden\n"
        with (rt.Lock(self.dir) as lock, patch.object(gates, "workspace", return_value=snap),
              patch.object(gates, "command", return_value=(["check"], b"")),
              patch.object(gates, "execute", return_value=(1, output, b""))):
            session = rt.Session(lock, self.dir)
            session.update(environment={})
            self.assertFalse(gates.check(session, "typecheck"))
            proof = session.state["failure"]
            self.assertEqual(proof["positions"], ["src/One.vue(18,9) TS2322", "tests/one.test.ts(2,1) TS2345"])
            self.assertNotIn("secret", str(proof))
            self.assertNotIn("hidden", str(proof))
            session.finish()

    def test_collection_rejects_omission_even_on_zero_exit_and_old_green_proof(self):
        src = "src/platform-adapters/data-space/runtime.ts"
        host = "tests/runtime/data-space/native-working-plan.test.ts"
        snap = dict(head="a", fingerprint="one", changes={src:"new"})
        old = dict(candidate=gates.fingerprint(snap, {}), exit=0)
        with (rt.Lock(self.dir) as lock, patch.object(gates, "workspace", return_value=snap),
              patch.object(gates, "execute", return_value=(0, (src + "\n").encode(), b"")) as execute):
            session = rt.Session(lock, self.dir)
            session.update(work="verify", environment={}, gates=["focused " + host, "typecheck"],
                           verified={"typecheck": old})
            self.assertFalse(gates.check(session, "typecheck"))
            failure = session.state["failure"]
            self.assertEqual(failure["exit"], "not-collected")
            self.assertEqual(failure["failedFiles"], [host])
            self.assertIn("--listFiles", execute.call_args.args[1])
            execute.return_value = (0, ("\n".join((src, str(rt.ROOT / host)))).encode(), b"")
            self.assertTrue(gates.check(session, "typecheck"))
            self.assertTrue(gates.check(session, "typecheck"))
            self.assertEqual(execute.call_count, 2)
            with patch.object(gates, "compiler_inputs", return_value="changed"):
                execute.return_value = (0, b"", b"")
                self.assertFalse(gates.check(session, "typecheck"))
            session.finish()

    def test_collection_package_and_consumer_need_independent_receipts(self):
        pkg = "packages/spark-component/src/components/component-version.ts"
        test = "packages/spark-component/src/tests/capability/vue-plugin.test.ts"
        host = "tests/app/services/page-design-ai-runner.test.ts"
        app = "src/platform-adapters/data-space/runtime.ts"
        check = "@spark-appworks/spark-component typecheck"
        snap = dict(head="a", fingerprint="one", changes={pkg:"new"})
        state = dict(gates=[check, "cross " + test + " " + host, "typecheck"],
                     files=[pkg], candidate=snap, verified={}, work="stage", environment={})
        def proof(name, content):
            scope = gates.compile_scope(state, name, snap)
            return dict(candidate=gates.fingerprint(snap, {}), exit=0,
                        collection=gates.collection(scope, content.encode(), 0))
        state["verified"][check] = proof(check, "\n".join((str(rt.ROOT / pkg), str(rt.ROOT / test))))
        self.assertEqual(state["verified"][check]["collection"]["targets"], [pkg, test])
        for output in (app, host, pkg + "\n" + host, app + "\n" + "other/" + host):
            state["verified"]["typecheck"] = proof("typecheck", output)
            self.assertRaisesRegex(rt.Unsafe, "compile-proof-drift", delivery.require_compilers, state)
        state["verified"]["typecheck"] = proof("typecheck", app + "\n" + host)
        delivery.require_compilers(state)
        state["gates"].remove(check)
        self.assertRaisesRegex(rt.Unsafe, "missing-compiler-project", delivery.require_compilers, state)

    def test_collection_stage_keeps_previous_project_and_exact_consumer_files(self):
        pkg = "packages/spark-component/src/components/component-version.ts"
        host = "tests/app/services/page-design-ai-runner.test.ts"
        cross = "cross packages/spark-component/src/tests/capability/vue-plugin.test.ts " + host
        state = delivery.phase_update(dict(order="original", files=[pkg], gates=[cross],
                                           verified={cross:dict(exit=0, counts=[1,1])}), "h")
        self.assertEqual(state["phaseChecks"]["original"]["head"], "h")
        state["order"] = "next"
        with patch.object(delivery, "phase_exit", return_value=True):
            state["gates"] = delivery.plan_checks(state, [delivery.LOG], [])
        check = "@spark-appworks/spark-component typecheck"
        self.assertEqual(state["gates"].count(check), 1)
        self.assertNotIn("typecheck", state["gates"])
        self.assertEqual(gates.compile_scope(state, check, {})["targets"], [pkg, cross.split()[1]])
        self.assertEqual(gates.compile_scope(state, "verify", {})["targets"], [host])
        with patch.object(delivery, "phase_exit", return_value=False):
            self.assertIn("typecheck", delivery.plan_checks({}, ["config/pages/page.json"], []))

    def test_compile_scope_preserves_changed_and_required_inputs_with_unrelated_sdk(self):
        path = "notes/research-spark-data-sdk/probe.ts"
        host = "src/application.ts"
        with tempfile.TemporaryDirectory() as folder, patch.object(gates, "ROOT", Path(folder)):
            probe = Path(folder) / path
            probe.parent.mkdir(parents=True)
            probe.write_bytes(b"export {}")
            source = Path(folder) / host
            source.parent.mkdir()
            source.write_bytes(b"export {}")
            value = rt.digest(probe.read_bytes())
            baseline = dict(head="original", changes={path: value, host: value})
            state = dict(work="verify", baseline=baseline, gates=[])
            def targets(snapshot=baseline):
                return gates.compile_scope(state, "typecheck", snapshot)["targets"]
            with patch.object(commands, "git", return_value=path + "\0"):
                self.assertEqual(targets(), [host])
                self.assertIn(path, targets(dict(baseline, head="changed")))
                self.assertIn(path, targets(dict(baseline, changes={path: "a" * 64})))
                state["files"] = [path]
                self.assertIn(path, targets())
                state["files"] = []
                for gate in ("focused " + path, "cross package.test.ts " + path):
                    state["gates"] = [gate]
                    self.assertIn(path, targets())
                state.update(gates=["test:run"], phaseFiles={"prior": [path]})
                self.assertIn(path, targets())
                state.update(phaseFiles={}, phaseChecks={"prior": {"consumers": [path]}})
                self.assertIn(path, targets())
                state.update(gates=[])
                probe.write_bytes(b"changed")
                self.assertIn(path, targets())
                probe.write_bytes(b"export {}")
            with patch.object(commands, "git", return_value=""):
                self.assertIn(path, targets())

    def test_moved_sdk_requires_exact_untracked_evidence_and_original_bytes(self):
        folder = "notes/evidence/spark-data-sdk/"
        path = folder + "local.ts"
        value = rt.digest(b"export {}")
        with tempfile.TemporaryDirectory() as root, patch.object(gates, "ROOT", Path(root)):
            probe = Path(root) / path
            probe.parent.mkdir(parents=True)
            probe.write_bytes(b"export {}")
            baseline = dict(head="original", changes={path: value})
            state = dict(work="verify", baseline=baseline, gates=[])
            with patch.object(commands, "git", return_value=path + "\0"):
                def targets():
                    return gates.compile_scope(state, "typecheck", baseline)["targets"]
                self.assertEqual(targets(), [path])
                state["researchMove"] = dict(source="notes/research-spark-data-sdk/", target=folder,
                                             hashes={"local.ts": value})
                self.assertEqual(targets(), [])
                state["gates"] = ["focused " + path]
                self.assertEqual(targets(), [path])
                state["gates"] = []
                state["researchMove"]["hashes"]["local.ts"] = "b" * 64
                self.assertEqual(targets(), [path])

    def test_frontend_candidate_must_compile_once_without_daily_full_run(self):
        with patch.object(delivery, "phase_exit", return_value=False):
            self.assertEqual(delivery.plan_checks({}, ["src/view.vue"], ["typecheck", "test:run"]), ["typecheck"])
            self.assertEqual(delivery.plan_checks({}, [delivery.LOG], []), ["tree", "verify:docs"])
        with patch.object(delivery, "phase_exit", return_value=True):
            plan = delivery.plan_checks({}, ["src/ui/page.ts"], [])
            self.assertIn("verify", plan)
            self.assertNotIn("typecheck", plan)
            optional = {"scripts": {"verify": "pnpm run typecheck && pnpm run lint || true"}}
            with patch.object(delivery, "read", return_value=optional):
                self.assertIn("typecheck", delivery.plan_checks({}, ["src/view.vue"], []))

    def test_compile_proof_never_transfers_to_changed_tree_inputs_or_environment(self):
        snapshot = dict(head="before", fingerprint="input", changes={"src/code.ts": "a"})
        proof = dict(exit=0, candidate=gates.fingerprint(snapshot, {}),
                     collection=self.compiled_root())
        state = dict(pending=dict(tree="tree", head="before"), localHead="after", commit="after",
                     candidate=snapshot, environment={}, verified={"typecheck": proof}, gates=["typecheck"],
                     baseline=dict(head="before", changes={}))
        with patch.object(delivery, "workspace", return_value=dict(changes={})), patch.object(delivery, "git", return_value="tree") as git:
            self.assertEqual(delivery.compiled_baseline(state, "after")["typeBaseline"]["proof"], proof)
            for edit in (dict(verified={}), dict(environment={"compiler": "new"}), dict(candidate=dict(snapshot, fingerprint="other"))):
                self.assertRaisesRegex(rt.Unsafe, "compile-proof-drift", delivery.compiled_baseline, dict(state, **edit), "after")
            self.assertEqual(delivery.compiled_baseline(dict(state, baseline=snapshot), "after"), {})
            git.return_value = "different"
            self.assertRaisesRegex(rt.Unsafe, "compile-tree-drift", delivery.compiled_baseline, state, "after")

    def test_phase_receipts_survive_documents_until_real_pass(self):
        state = dict(order="a", gates=["tree"], files=["src/a.ts", delivery.LOG])
        state.update(delivery.phase_update(state, "one"))
        self.assertEqual(state["phasePending"], ["a"])
        state.update(order="b", files=[delivery.LOG])
        state.update(delivery.phase_update(state, "two"))
        self.assertEqual(state["phaseFiles"], {"a": ["src/a.ts"]})
        state.update(gates=["verify", "test:run"], verified={"verify": {"exit": 0}})
        self.assertRaisesRegex(rt.Unsafe, "missing-phase-proof", delivery.phase_update, state, "three")
        state["verified"]["test:run"] = {"exit": 0, "counts": [0]}
        self.assertRaisesRegex(rt.Unsafe, "missing-phase-proof", delivery.phase_update, state, "three")
        state["verified"]["test:run"]["counts"] = [120]
        result = delivery.phase_update(state, "three")
        self.assertEqual(result["phasePending"], [])
        self.assertEqual(result["phaseProof"]["orders"], ["a"])
        self.assertEqual(result["phaseProof"]["head"], "three")

    @staticmethod
    def compiled_root():
        return dict(project="root", exit=0, compiler=gates.compiler_inputs(), production=1, missing=[])

    def test_type_baseline_reuse_requires_unchanged_inputs(self):
        env = {"node": "v24"}
        state = dict(environment=env, typeBaseline=dict(head="a", environment=env, proof=dict(exit=0, collection=self.compiled_root())))
        snapshot = dict(head="b", changes={})
        with patch.object(delivery, "git", return_value="notes/proof.md") as diff:
            self.assertTrue(delivery.can_reuse_typecheck(state, snapshot))
            diff.return_value = "notes/proof.md\0src/change.ts"
            self.assertFalse(delivery.can_reuse_typecheck(state, snapshot))
            diff.return_value = ""
            self.assertFalse(delivery.can_reuse_typecheck(state, dict(snapshot, changes={"src/a.ts":"edit"})))
            self.assertFalse(delivery.can_reuse_typecheck(dict(state, environment={}), snapshot))

    def test_automatic_docs_gate_is_folded_only_for_mandatory_verify_steps(self):
        ledger = self.dir / "ledger.md"
        row = dict(status="已验", ids=["01"], files=["notes/node.md"], rank=1, dependencies=[])
        rows = {"01": row}
        files = [delivery.LOG, delivery.METRICS, "notes/node.md", "tests/one.test.ts"]
        focus = "focused tests/one.test.ts"
        report = dict(order="01", result="candidate", files=files, receipt="new-proof", increment="修正",
                      failed=[], evidence=files, message="test: 核对入口凭据", needed=[focus])
        ledger.write_text('<a id="new-proof"></a>\n- 01 核实 [证据](proof.md)\n', encoding="utf8")
        (self.dir / "proof.md").write_text("proof", encoding="utf8")
        with (rt.Lock(self.dir) as lock, patch.object(delivery, "table", return_value=rows),
              patch.object(delivery, "LEDGER", ledger), patch.object(delivery, "git", return_value=""),
              patch.object(delivery, "command"), patch.object(delivery, "read") as read):
            session = rt.Session(lock, self.dir)
            session.update(order="01", orderContract=delivery.order_contract(rows, "01"),
                           baseline=dict(head="base", changes={}), writeRoots=["tests"])
            after = dict(head="base", changes=dict.fromkeys(files, "new"))
            for rules, folded in [("pnpm run verify:arch && pnpm run verify:docs", True),
                                  ("pnpm run verify:docs || true", False), ("pnpm run verify:arch", False)]:
                read.return_value = {"scripts": {"verify": "pnpm run verify:rules", "verify:rules": rules}}
                planned = delivery.validate_result(session, report, after)[1]
                # This fixture's verify chain runs only rules, so the frontend still needs a compiler.
                expected = [focus, "tree"] + ([] if folded else ["verify:docs"]) + ["typecheck", "verify", "test:run"]
                self.assertEqual(planned, expected)
            session.finish()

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

    def test_action_annotations_preserve_graph_and_hard_prerequisites(self):
        graph = orders.table()
        expected = {"01-01-01-03": {"01-01-01-01": "正式开通与停用恢复"},
                    "01-01-05-02-03": {"01-01-05-02-01": "正式部署与启用"},
                    "01-02-01-03": {"01-02-01-01": "正式委派维护与目标切换"},
                    "01-03-01-03": {"01-03-01-01": "正式建设与发布"},
                    "03-04-06-02-03": {"03-04-06-02-01": "实服条件提交与原次查证"},
                    "01-02-02-03": {"01-02-02-01": "申请审批路径"},
                    "01-02-03-01": {"01-02-01-01": "正式绑定与受托管理"},
                    "02-03-01": {"01-02-01-01": "受托管理"}}
        sdk_actions = {
            "01-01-04-06": {"01-01-04-05": "正式模型联接"},
            "01-01-04-07": {"01-01-04-04": "安装包消费", "01-01-04-06": "运行装配联验"},
            "01-01-04-08": {"01-01-04-04": "正式产物交付", "01-01-04-07": "兼容结论"},
        }
        self.assertEqual({k: v["actionDependencies"] for k, v in graph.items() if v.get("actionDependencies")},
                         {**expected, **sdk_actions})
        self.assertEqual((len(graph), sum(len(r["ids"]) for r in graph.values())), (178, 268))
        for raw in ("01-02@", "01-02@受托@重复", "01-02@受托 01-02", "01-02 01-02@受托", "@受托"):
            self.assertRaises(rt.Unsafe, orders.prerequisites, raw)
        deps, actions = orders.prerequisites("01-02 01-03@仅受托")
        mixed = dict(dependencies=deps, actionDependencies=actions)
        self.assertFalse(orders.can_begin(mixed, {"01-03"}))
        self.assertTrue(orders.can_begin(mixed, {"01-02"}))
        for key, mapping in expected.items():
            parent, action = next(iter(mapping.items()))
            self.assertEqual(graph[key]["dependencies"], [parent])
            rows = {key: dict(graph[key], status="待办"), parent: dict(graph[parent], status="外部")}
            rows["other"] = dict(rows[key], actionDependencies={}, status="待办")
            self.assertEqual(orders.choose(rows, {parent}), key)
            self.assertIsNone(orders.choose(rows, {parent, key}))
            state = dict(order="other", orderContract=delivery.order_contract(rows, key))
            self.assertEqual(health.readiness(state, rows)["waitingActions"], {key: mapping})
            with patch.object(delivery, "table", return_value=rows):
                self.assertFalse(delivery.phase_exit(state, True, []))
                state["order"] = key
                self.assertIn(action, delivery.member_prompt(state))
                rows[parent]["status"] = "已验"
                self.assertFalse(orders.waiting_actions(rows[key], rows))
                self.assertEqual(orders.waiting_actions(rows[key], rows, {parent}), mapping)
                self.assertNotIn("未就绪", orders.action_notice(rows[key], rows))
                self.assertIn("本人入口", orders.action_notice(rows[key], rows))

    def test_action_order_and_review_cannot_accept_unfinished_path(self):
        key, dep = "02-03-01", "01-02-01-01"
        row = dict(status="已验", actionDependencies={dep: "受托管理"}, files=["notes/node.md"])
        rows = {key: row, dep: dict(status="外部")}
        files = [delivery.LOG, *row["files"]]
        ledger = self.dir / "ledger.md"
        ledger.write_text('<a id="new-proof"></a>', encoding="utf8")
        report = dict(receipt="new-proof", result="candidate", increment="独立办理", failed=[],
                      evidence=["notes/node.md"], message="docs: 核对独立办理", needed=[])
        with (rt.Lock(self.dir) as lock, patch.object(delivery, "LEDGER", ledger),
              patch.object(delivery, "checked_changes", return_value=(files, row)) as changes,
              patch.object(delivery, "check_members"), patch.object(delivery, "plan_checks", return_value=[]),
              patch.object(delivery, "table", return_value=rows)):
            session = rt.Session(lock, self.dir)
            session.update(order=key)
            self.assertRaisesRegex(delivery.ReceiptGap, "missing-action-prerequisite",
                                   delivery.validate_result, session, report, {})
            row["status"] = "外部"
            delivery.validate_result(session, dict(report, result="external"), {})
            row["status"] = "已验"
            changes.return_value = (files, None)
            for special in (delivery.REVIEW, delivery.COVERAGE):
                session.update(order=special)
                self.assertRaisesRegex(rt.Unsafe, "review-missing-action-prerequisite",
                                       delivery.validate_result, session, report, {})
            changes.return_value = (files, row)
            rows[dep]["status"] = "已验"
            session.update(order=key, exhausted={dep: True})
            self.assertRaises(delivery.ReceiptGap, delivery.validate_result, session, report, {})
            session.update(exhausted={})
            self.assertEqual(delivery.validate_result(session, report, {}), (files, []))
            session.finish()

    def test_only_relevant_proof_can_resume_action_once(self):
        key, dep, other = "01-02-02-03", "01-02-02-01", "02-02-04"
        rows = {k: dict(ids=[k], rank=1, status=status, dependencies=[])
                for k, status in ((key, "外部"), (dep, "外部"), (other, "待办"))}
        rows[key].update(dependencies=[dep], actionDependencies={dep: "申请审批路径"})
        rows[dep]["ids"].append("01-02-02-02")
        parent = "artifacts/acceptance/01-02-02-02.json"
        own = "artifacts/acceptance/01-02-02-03.json"
        foreign = "artifacts/acceptance/02-02-04.json"
        with (rt.Lock(self.dir) as lock, patch.object(orders, "ROOT", self.dir),
              patch.object(run, "ROOT", self.dir), patch.object(delivery, "table", return_value=rows),
              patch.object(inputs, "confirm", return_value="unverified") as assess):
            session = rt.Session(lock, self.dir)
            (self.dir / parent).parent.mkdir(parents=True, exist_ok=True)
            saved = delivery.external_inputs(rows[key], orders.watch([foreign]))
            paths = [s["path"] for s in saved]
            self.assertIn(parent, paths)
            self.assertNotIn(foreign, paths)
            prior = dict(scope=inputs.baseline(key, rows[key], saved), waitingActions=rows[key]["actionDependencies"])
            session.update(coverage=True, blockers={key: saved}, screened={key: prior}, attempts={key: 1})
            (self.dir / parent).write_text('{"proof":"early"}')
            self.assertEqual(delivery.dispatch(session, {}), other)
            assess.assert_not_called()
            (self.dir / own).write_text('{"proof":"direct"}')
            assess.return_value = "satisfied"
            self.assertEqual(delivery.dispatch(session, {}), key)
            self.assertEqual(assess.call_args.args[2], [own])
            self.assertIn("申请审批路径", assess.call_args.args[4])
            (self.dir / own).write_text("{}")
            self.assertEqual(delivery.dispatch(session, {}), other)
            assess.assert_called_once()
            rows[dep]["status"] = "已验"
            assess.return_value = "unverified"
            self.assertEqual(delivery.dispatch(session, {}), other)
            self.assertEqual(assess.call_args.args[2], [parent])
            self.assertEqual(delivery.dispatch(session, {}), other)
            self.assertEqual(assess.call_count, 2)
            (self.dir / parent).write_text('{"proof":"confirmed"}')
            assess.return_value = "satisfied"
            self.assertEqual(delivery.dispatch(session, {}), key)
            self.assertEqual(session.state["attempts"], {key: 1})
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

    def test_external_receipt_ignores_shared_records_and_keeps_formal_hashes(self):
        row = dict(ids=["02-02-01", "02-02-03"], status="外部")
        formal = {"path": "docs/contract.md", "hash": "original"}
        explicit = {"path": "artifacts/acceptance/company-check.json", "hash": "sample"}
        foreign = {"path": "artifacts/acceptance/02-02-02.json", "hash": "unrelated"}
        sources = orders.watch([delivery.LOG, "notes/plan-tree/02-02-app-use.md"])
        result = delivery.external_inputs(row, sources + [formal, explicit, foreign, formal])
        self.assertEqual(result, [formal, explicit] + orders.watch([
            "artifacts/acceptance/02-02-01.json", "artifacts/acceptance/02-02-03.json"]))
        self.assertEqual(delivery.external_inputs(row, result), result)

    def test_external_recovery_does_not_reopen_after_another_order_edits_shared_notes(self):
        row = dict(ids=["02-02-01"], status="外部", rank=1, dependencies=[])
        rows = {"02-02-01": row, "02-02-02": dict(status="待办", rank=1, dependencies=[])}
        old = [{"path": path, "hash": "changed"} for path in
               (delivery.LOG, "notes/plan-tree/02-02-app-use.md")]
        with rt.Lock(self.dir) as lock, patch.object(delivery, "table", return_value=rows):
            session = rt.Session(lock, self.dir)
            session.update(coverage=True, blockers={"02-02-01": old})
            self.assertEqual(delivery.dispatch(session, {}), "02-02-02")
            watches = session.state["blockers"]["02-02-01"]
            self.assertEqual({item["path"] for item in watches}, {
                "docs/architecture/appworks-project-planning/project-governance-contracts.md",
                "backend-api-contracts/api-metadata.json", "artifacts/acceptance/02-02-01.json"})
            self.assertFalse(any(run.source_changed(item) for item in watches))
            with (patch.object(run, "source_changed", side_effect=lambda item: item["path"].endswith("02-02-01.json")),
                  patch.object(inputs, "scope", return_value="edition"),
                  patch.object(inputs, "confirm", return_value="satisfied")):
                self.assertEqual(delivery.dispatch(session, {}), "02-02-01")
            self.assertIn("02-02-01", session.state["blockers"])
            self.assertEqual(session.state["screened"]["02-02-01"]["finding"], "satisfied")
            session.finish()

    def test_external_review_separates_evidence_by_order_and_retains_decisions(self):
        shared = "notes/plan-tree/02-02-app-use.md"
        rows = {key: dict(ids=[key], status=status, files=[shared]) for key, status in
                [("02-02-01", "外部"), ("02-02-02", "外部"), ("02-02-03", "待决")]}
        with (rt.Lock(self.dir) as lock, patch.object(delivery, "table", return_value=rows),
              patch.object(delivery, "workspace", return_value={"head":"rev", "changes":{}})):
            session = rt.Session(lock, self.dir)
            sample = "artifacts/acceptance/02-02-01.json"
            session.update(order=delivery.REVIEW, watch=orders.watch([delivery.LOG, sample]))
            delivery.completed(session, "rev")
            block = session.state["blockers"]
            paths = lambda key: [item["path"] for item in block[key]]
            self.assertIn(sample, paths("02-02-01"))
            self.assertNotIn(sample, paths("02-02-02"))
            self.assertNotIn(delivery.LOG, paths("02-02-01"))
            self.assertNotIn(shared, paths("02-02-02"))
            self.assertIn(shared, paths("02-02-03"))
            session.finish()

    def test_external_sample_arriving_while_verifying_is_not_absorbed_by_delivery(self):
        key = "02-02-01"
        row = dict(ids=[key], status="外部", files=["notes/plan-tree/02-02-app-use.md"],
                   outcome="目录", rank=1, dependencies=[])
        rows = {key: row}
        baseline = {"head": "initial", "changes": {}}
        sample = f"artifacts/acceptance/{key}.json"
        root = self.dir / "data"
        receipt = root / sample
        receipt.parent.mkdir(parents=True)
        with (rt.Lock(self.dir) as lock, patch.object(delivery, "table", return_value=rows),
              patch.object(orders, "ROOT", root), patch.object(run, "ROOT", root),
              patch.object(delivery, "workspace", return_value=baseline),
              patch.object(delivery, "validate_result", return_value=([], ["tree"])),
              patch.object(delivery, "stage", return_value="delivered"),
              patch.object(delivery, "check") as verify, patch.object(delivery, "ask") as ask):
            session = rt.Session(lock, self.dir)
            session.update(coverage=True, order=key, orderContract=delivery.order_contract(rows, key),
                           work="implement", writeRoots=[], baseline=baseline, commandCount=1)
            ask.return_value = dict(run=session.state["run"], order=key, result="external",
                                    inputs=[delivery.LOG], message="docs: 记录入口的外部依赖")

            def receive(*_):
                receipt.write_text('{"order":"02-02-01","sample":"new proof"}', encoding="utf8")
                return True

            verify.side_effect = receive
            delivery.advance(session, baseline)
            with patch.object(inputs, "confirm", return_value="satisfied") as confirm:
                self.assertEqual(delivery.dispatch(session, baseline), key)
                confirm.assert_called_once()
            self.assertIn(key, session.state["blockers"])
            session.update(writeRoots=None)
            with patch.object(delivery, "check", side_effect=commands.Temporary("network")):
                self.assertRaises(commands.Temporary, delivery.advance, session, baseline)
            self.assertEqual(session.state["order"], key)
            self.assertNotIn(key, session.state["blockers"])
            session.finish()

    def test_external_single_order_uses_scoped_inputs_on_handoff(self):
        row = dict(ids=["02-02-01"], status="外部")
        with (rt.Lock(self.dir) as lock, patch.object(delivery, "table", return_value={"02-02-01":row}),
              patch.object(delivery, "workspace", return_value={"head":"rev", "changes":{}})):
            session = rt.Session(lock, self.dir)
            formal = {"path": "docs/proof.md", "hash": "recorded-before-delivery"}
            session.update(order="02-02-01", outcome="external", watch=orders.watch([delivery.LOG]) + [formal])
            delivery.completed(session, "rev")
            self.assertEqual(session.state["blockers"]["02-02-01"],
                             [formal] + orders.watch(["artifacts/acceptance/02-02-01.json"]))
            session.finish()

    def test_tree_adds_only_reviewed_order_files_in_an_isolated_index(self):
        paths = ["notes/doc.md", "tests/new.test.ts"]
        snapshot = dict(head="base", changes=dict.fromkeys(paths, "digest"), fingerprint="fp")
        with (rt.Lock(self.dir) as lock, patch.object(commands, "git", return_value=paths[1] + "\0") as pending,
              patch.object(gates, "execute") as execute, patch.object(gates, "workspace", return_value=snapshot)):
            session = rt.Session(lock, self.dir)
            session.update(baseline=dict(head="base", changes={}), candidate=snapshot, files=paths, work="verify")
            execute.side_effect = [(0, b"", b""), (0, b"", b""), (0, "\0".join(paths).encode() + b"\0", b""),
                                   (1, b"", b"tree rejected an actual error")]
            check = lambda: gates.check_tree(session, ["node"], b"unchanged-tree", snapshot)
            self.assertEqual(check()[0], 1)
            calls = execute.call_args_list
            self.assertEqual(calls[0].args[1], ["git", "read-tree", "base"])
            self.assertEqual(calls[1].args[1], ["git", "--literal-pathspecs", "add", "--", *paths])
            self.assertEqual(calls[-1].args[1:], (["node"], b"unchanged-tree"))
            index, = {call.kwargs["env"]["GIT_INDEX_FILE"] for call in calls}
            self.assertTrue(Path(index).is_relative_to(self.dir))
            self.assertFalse(Path(index).parent.exists())
            self.assertNotIn("GIT_INDEX_FILE", os.environ)
            execute.reset_mock()
            pending.return_value = "tests/unknown.test.ts\0"
            self.assertRaisesRegex(rt.Unsafe, "tree-index-scope", check)
            execute.assert_not_called()
            pending.return_value = paths[1] + "\0"
            execute.side_effect = [(0, b"", b"")] * 2 + [(0, b"tests/other.ts\0", b"")]
            self.assertRaisesRegex(rt.Unsafe, "tree-index-drift", check)
            self.assertEqual(execute.call_count, 3)
            session.finish()

    def test_tree_rejection_keeps_only_node_and_reason(self):
        snapshot = dict(head="prior", fingerprint="first")
        failure = "private\nAssertionError [ERR_ASSERTION]: 02-02 正文出现平行计划号\r\nprivate"
        with (rt.Lock(self.dir) as lock, patch.object(gates, "workspace", return_value=snapshot),
              patch.object(gates, "command", return_value=(["tree"], b"")),
              patch.object(gates, "execute", return_value=(1, b"", failure.encode()))):
            session = rt.Session(lock, self.dir)
            session.update(environment={})
            self.assertFalse(gates.check(session, "tree"))
            self.assertEqual(session.state["failure"]["planNode"], "02-02")
            self.assertEqual(session.state["failure"]["issues"], ["parallel-plan-number"])
            self.assertNotIn("private", str(session.state["failure"]))
            session.finish()

    def test_changed_external_input_does_not_lose_its_queue_position(self):
        with (rt.Lock(self.dir) as lock, patch.object(delivery, "table") as read_table,
              patch.object(run, "source_changed", return_value=True),
              patch.object(inputs, "scope", return_value="qualified"),
              patch.object(inputs, "confirm", return_value="satisfied") as assess):
            session = rt.Session(lock, self.dir)
            session.update(coverage=True, blockers={"03": [{"path": "artifacts/acceptance/03.json", "hash": None}]})
            read_table.return_value = {"02": dict(rank=2, status="待办", dependencies=[]),
                                       "03": dict(rank=3, ids=["03"], status="外部", dependencies=["02"])}
            self.assertEqual(delivery.dispatch(session, {}), "02")
            self.assertIn("03", session.state["blockers"])
            read_table.return_value["02"]["status"] = "已验"
            self.assertEqual(delivery.dispatch(session, {}), "03")
            assess.assert_called_once()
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
        state = dict(accepted=True, review="version", coverage=True, outcome="candidate", environment={},
                     typeBaseline=dict(head="version", environment={}, proof=dict(exit=0, collection=self.compiled_root())))
        snapshot = dict(head="version", changes={})
        with (patch.object(delivery, "LEDGER", ledger), patch.object(delivery, "git", return_value=""),
              patch.object(delivery, "table", return_value={"01": {"status": "已验"}})):
            ledger.write_text("no evidence", encoding="utf8")
            self.assertIsNone(delivery.closure_evidence(state, snapshot))
            rows = [f"{n:02} #prior evidence-{n}" for n in range(1,21)]
            ledger.write_text(chr(10).join(['<a id="prior"></a>', "<!-- iteration:final -->",
                              *rows, "<!-- /iteration:final -->"]), encoding="utf8")
            self.assertIsNone(delivery.closure_evidence(dict(state, typeBaseline=None), snapshot))
            self.assertIsNone(delivery.closure_evidence(dict(state, phaseFiles={"01": ["late.ts"]}), snapshot))
            self.assertIsNone(delivery.closure_evidence(dict(state, phaseFailure={"gate": "verify"}), snapshot))
            self.assertTrue(delivery.closure_evidence(state, snapshot))
            self.assertIsNone(delivery.closure_evidence(dict(state, phasePending=["a"]), snapshot))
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


    def test_changed_unrelated_public_clause_and_partial_input_do_not_dispatch(self):
        key = "02-02-03"
        other = "02-02-04"
        rows = {k: dict(ids=[k], rank=1, status=status, dependencies=[])
                for k, status in [(key, "外部"), (other, "待办"), ("02-02-05", "待决")]}
        with (rt.Lock(self.dir) as lock, patch.object(orders, "ROOT", self.dir),
              patch.object(run, "ROOT", self.dir), patch.object(delivery, "table", return_value=rows),
              patch.object(inputs, "confirm", return_value="unverified") as assess):
            session = rt.Session(lock, self.dir)
            contract, sample = "docs/contract.md", "artifacts/acceptance/" + key + ".json"
            for path in (contract, sample):
                (self.dir / path).parent.mkdir(parents=True, exist_ok=True)
            document = self.dir / contract
            document.write_text("C-05 version1\nC-04 v1")
            watched = orders.watch([contract, sample])
            session.update(coverage=True, blockers={key: watched, "02-02-05": watched},
                           screened={key: dict(scope=inputs.baseline(key, rows[key], watched))})
            document.write_text("C-05 version1\nC-04 version2")
            self.assertEqual(delivery.dispatch(session, {}), other)
            evidence = self.dir / sample
            evidence.write_text("new proof")
            self.assertEqual(delivery.dispatch(session, {}), other)
            assess.assert_not_called()
            evidence.write_text('{"proof":"partial"}')
            self.assertEqual(delivery.dispatch(session, {}), other)
            evidence.write_text(' { "proof" : "partial" }')
            self.assertEqual(delivery.dispatch(session, {}), other)
            assess.assert_called_once()
            self.assertIn("02-02-05", session.state["blockers"])
            assess.return_value = "satisfied"
            document.write_text("C-05 version2\nC-04 version2")
            self.assertEqual(delivery.dispatch(session, {}), key)
            self.assertEqual(assess.call_count, 2)
            session.finish()

    def test_lost_or_recycled_pid_and_legacy_owner(self):
        pid = os.getpid()
        birth = rt.process_sample(pid)[0]
        self.assertTrue(rt.still_owned({}, pid))
        self.assertFalse(rt.still_owned({"created": {str(pid): birth - 1}}, pid))
        with rt.Lock(self.dir) as lock:
            session = rt.Session(lock, self.dir)
            epoch = rt.read(session.epoch)
            self.assertEqual(epoch["created"][str(pid)], birth)
            epoch["created"][str(pid)] -= 1
            rt.atomic(session.epoch, epoch)
            self.assertRaises(rt.Unsafe, session.update)

    def test_stall_requires_timing_tree_and_no_progress(self):
        self.assertFalse(commands.stalled("model", 23000, 2, 1))
        self.assertFalse(commands.stalled("test", 3600, 3600, 60))
        self.assertFalse(commands.stalled("test", 24000, 12000, 0))
        self.assertTrue(commands.stalled("test", 24000, 12000, 200))
        with (rt.Lock(self.dir) as lock, patch.object(commands, "child_activity", return_value=None),
              patch.object(commands, "control", return_value="READY"), patch.object(commands.sp, "Popen") as popen):
            popen.side_effect = OSError("launch")
            session = rt.Session(lock, self.dir)
            self.assertRaises(commands.Temporary, commands.execute, session, ["git"])
            self.assertNotIn("attempts", session.state)
            session.finish()

    def test_two_orders_share_one_failure_event_and_respect_budget(self):
        state = dict(order="01", failure=dict(candidate="a", failedFiles=["tests/one.test.ts"], exit=1))
        for key, candidate, used in (("01", "a", 1), ("02", "a", 1), ("02", "b", 2), ("01", "c", 3)):
            state.update(order=key)
            state["failure"]["candidate"] = candidate
            attempts, groups, group = delivery.record_failure(state, "test:run")
            state.update(attempts=attempts, failureGroups=groups)
            self.assertEqual(attempts[key], used)
        self.assertEqual(groups[group]["owner"], "01")
        self.assertEqual(groups[group]["affected"], ["01", "02"])

    def test_evidence_only_change_reopens_review_once(self):
        with patch.object(orders, "ROOT", self.dir):
            path = "artifacts/acceptance/review.json"
            file = self.dir / path
            file.parent.mkdir(parents=True)
            state = dict(goal="approved", reviewInputs=orders.watch([path]))
            original = inputs.review_version(state, "head")
            file.write_text('{"deployment":"v2"}')
            changed = inputs.review_version(state, "head")
            self.assertNotEqual(original, changed)
            self.assertEqual(changed, inputs.review_version(state, "head"))

    def test_closing_interrupt_only_retries_disable(self):
        with (rt.Lock(self.dir) as lock, patch.object(run, "stop_completed") as disable,
              patch.object(run, "schedule", return_value=dict(enabled=False, instances=1))):
            session = rt.Session(lock, self.dir)
            session.update(closing=True)
            disable.side_effect = commands.Temporary("network")
            self.assertRaises(commands.Temporary, run.shutdown, session)
            self.assertTrue(session.state["closing"])
            self.assertFalse(session.state["completed"])
            disable.side_effect = None
            run.shutdown(session)
            self.assertFalse(session.state["closing"])
            self.assertTrue(session.state["completed"])
            session.finish()

    def test_health_is_independent_of_manual_control(self):
        state = rt.latest(self.dir)[0]
        epoch = rt.read(self.dir / "epoch.json")
        task = dict(enabled=False)
        for manual in ("STOPPED", "PAUSED"):
            self.assertEqual(health.inspect(state, epoch, task, manual)["issues"], [])
        self.assertIn("check-disabled-task", health.inspect(state, epoch, task, "READY")["issues"])
        with rt.Lock(self.dir) as lock:
            session = rt.Session(lock, self.dir)
            session.alert("incident")
            session.resolved("incident")
            session.alert("incident")
            self.assertEqual(session.state["notices"], ["incident"])
            session.finish()

    def test_authorized_upgrade_preserves_history_and_rejects_drift(self):
        rows = {"01": dict(ids=["01", "02"], status="外部")}
        prior = dict(version=2, goal=policy.PRIOR, order="00", status="READY", generation=12,
                     controllerVersion=policy.PREDECESSOR, phasePending=["01"], queueVersion=policy.queue(rows),
                     candidate=dict(head="base"), coverage=True, accepted=True, attempts={"01": 1},
                     blockers={"01": []}, checkpoint=dict(step="next"), proofs=[1, 2])
        saved = dict(value=prior, hash=policy.signature(prior))
        change = dict(source=policy.SOURCE, oldGoal=policy.PRIOR, newGoal=policy.TWO_ORDER, controller=policy.PREDECESSOR,
                      queue=policy.queue(rows), generation=12, head="base", checkpoint=prior["checkpoint"],
                      prior=saved["hash"])
        state = dict(prior, maintenance=change, order="00-maintenance", baseline=prior["candidate"])
        self.assertFalse(run.available(state))
        result = policy.upgrade(state, saved, rows)
        self.assertEqual(result["version"], 2)
        self.assertEqual(state["attempts"], {"01": 1})
        for diff in (dict(attempts={}), dict(phasePending=[]), dict(controllerVersion="other"),
                     dict(proofs=[]), dict(pending={"index":"pending"}),
                     dict(maintenance=dict(change, source="unapproved"))):
            self.assertRaises(rt.Unsafe, policy.upgrade, dict(state, **diff), saved, rows)
        rows["01"]["ids"].pop()
        self.assertRaises(rt.Unsafe, policy.upgrade, state, saved, rows)

    def test_staged_shared_blob_must_match_planned_index(self):
        with patch.object(transport, "git", return_value="expected"):
            transport.verify_index(["shared.md"], {"shared.md":"expected"})
            self.assertRaises(rt.Unsafe, transport.verify_index, ["shared.md"], {"shared.md":"other"})

    def test_public_controller_change_is_scoped_to_complete_record(self):
        with patch.object(orders, "ROOT", self.dir):
            path = "docs/index.json"
            file = self.dir / path
            file.parent.mkdir()
            file.write_text('[{"name":"FlowController","method":"GET"},{"name":"Other","method":"POST"}]')
            previous = inputs.scope(path, ["FlowController"])
            file.write_text('[{"name":"FlowController","method":"GET"},{"name":"Other","method":"GET"}]')
            self.assertEqual(previous, inputs.scope(path, ["FlowController"]))
            file.write_text('[{"name":"FlowController","method":"POST"},{"name":"Other","method":"GET"}]')
            self.assertNotEqual(previous, inputs.scope(path, ["FlowController"]))

    def test_arrival_after_screen_and_before_wait_is_detected(self):
        with (rt.Lock(self.dir) as lock, patch.object(orders, "ROOT", self.dir),
              patch.object(run, "ROOT", self.dir), patch.object(run, "control", return_value="READY"),
              patch.object(delivery, "table", return_value={"01":dict(ids=["01"], status="外部", rank=1, dependencies=[])})):
            root = self.dir / "artifacts/acceptance"
            root.mkdir(parents=True)
            session = rt.Session(lock, self.dir)
            session.update(coverage=True, accepted=True, blockers={"01":orders.watch(["artifacts/acceptance/01.json"])},
                           reviewVersion="current")
            def arrive(*args):
                (root / "01.json").write_text('{"changed":true}')
                return "current"
            with patch.object(inputs, "review_version", side_effect=arrive):
                self.assertIsNone(delivery.dispatch(session, {"head":"h"}))
                self.assertTrue(run.available(session.state))
            session.finish()

    def test_unrelated_missing_receipts_do_not_share_a_budget(self):
        a = dict(order="01", failure=dict(candidate="a", issues=["missing-evidence"], exit="failed"))
        _, _, first = delivery.record_failure(a, "missing-evidence")
        _, _, other = delivery.record_failure(dict(a, order="02"), "missing-evidence")
        self.assertNotEqual(first, other)

    def test_confirm_disabled_task_can_finish_without_another_trigger(self):
        with rt.Lock(self.dir) as lock:
            session = rt.Session(lock, self.dir)
            session.update(closing=True, closure=dict(head="final"), remotes=dict.fromkeys(commands.REFS, "final"))
            with patch.object(run, "stop_completed") as stop:
                run.confirm_disabled(session, dict(enabled=False, instances=0))
                self.assertTrue(session.state["completed"])
                stop.assert_not_called()
            session.finish()


    def test_local_fix_only_original_ready_owners(self):
        import verified_fixes as fixes
        rows = {k: dict(ids=[k], dependencies=[], status="待办") for k in "abcdefg"}
        rows["a"]["status"], rows["b"]["status"] = "外部", "已验"
        rows["c"]["dependencies"] = ["a"]
        state = dict(generation=100, approvedIntake=fixes.MANIFEST, blockers={"a": [], "d": []},
                     attempts={"e": 3}, exhausted={"f": 1}, coverage=True)
        groups = {k: dict(members=v["ids"]) for k, v in rows.items()}
        before = policy.signature([state, rows])
        with patch.object(fixes, "manifest", return_value=dict(groups=groups)), patch.object(delivery, "table", return_value=rows):
            from types import SimpleNamespace
            self.assertEqual(delivery.dispatch(SimpleNamespace(state=state), {}), "g")
            self.assertEqual(fixes.claim(state, rows, "g")["claimed"], 100)
            self.assertIsNone(fixes.claim(state, rows, "e"))
            self.assertIsNone(fixes.priority(dict(state, approvedIntake=None), rows))
            self.assertIsNone(fixes.priority(dict(state, appliedFixes={"g": {}}), rows))
            self.assertEqual(before, policy.signature([state, rows]))

    def test_local_fix_hash_scope_and_partial_write(self):
        import verified_fixes as fixes
        path = self.dir / "test.patch"
        path.write_bytes(b"test")
        with patch.object(fixes, "ASSETS", self.dir):
            self.assertEqual(fixes.asset("test.patch", rt.digest(b"test")), b"test")
            self.assertRaises(rt.Unsafe, fixes.asset, "../test.patch", rt.digest(b"test"))
            self.assertRaises(rt.Unsafe, fixes.asset, "test.patch", rt.digest(b"changed"))
        item = dict(files={"src/a.ts": ["1", "2"], "tests/b.test.ts": ["3", "4"]})
        actual = {"src/a.ts": "2", "tests/b.test.ts": "3"}
        self.assertRaises(rt.Unsafe, fixes.versions, item, [])
        self.assertRaises(rt.Unsafe, fixes.remaining, item, actual, False)
        self.assertEqual(fixes.remaining(item, actual, True), ["tests/b.test.ts"])
        actual["tests/b.test.ts"] = "4"
        self.assertFalse(fixes.remaining(item, actual, True))
        actual["src/a.ts"] = "unknown"
        self.assertRaises(rt.Unsafe, fixes.remaining, item, actual, True)

    def test_local_fix_baseline_and_once(self):
        import verified_fixes as fixes
        from unittest.mock import Mock
        key = "one"
        files = {"src/a.ts": ["1", "2"], "tests/b.test.ts": ["3", "4"]}
        entry = dict(members=[key], files=files, links=["ref"], sources={"x.patch": "sha"}, detail="test")
        rows = {key: dict(ids=[key], status="待办", dependencies=[])}
        base = dict(head="main", changes={})
        after = dict(head="main", changes={name: pair[1] for name, pair in files.items()})
        state = dict(approvedIntake=fixes.MANIFEST, generation=1, order=key, members=[key], work="implement",
                     baseline=base, orderContract=delivery.order_contract(rows, key), blockers={}, environment={},
                     typeBaseline=dict(head="main", proof=dict(exit=0), environment={}), baselineSource="main")
        session = Mock(state=state)
        session.checkpoint.side_effect = lambda *args, **kwargs: state.update(kwargs)
        with (patch.object(fixes, "manifest", return_value=dict(base="base", groups={key: entry})),
              patch.object(orders, "table", return_value=rows), patch.object(fixes, "permission"),
              patch.object(fixes, "git", side_effect=["base", "\n".join(files)]),
              patch.object(fixes, "asset", return_value=b"verified"), patch.object(fixes, "work_roots"),
              patch.object(fixes, "workspace", side_effect=[base, base, after]),
              patch.object(fixes, "versions", side_effect=[{k:v[0] for k,v in files.items()}, after["changes"]]),
              patch.object(fixes, "execute", return_value=(0, b"", b"")) as execute):
            state["localFix"] = fixes.claim(state, rows, key)
            state["pending"] = {"head": "other"}
            self.assertRaises(rt.Unsafe, fixes.apply_once, session, base)
            state["pending"] = None
            self.assertRaises(rt.Unsafe, fixes.apply_once, session, dict(base, head="other"))
            execute.assert_not_called()
            fixes.apply_once(session, base)
            self.assertEqual(state["localFix"]["step"], "applied")
            self.assertEqual(execute.call_count, 2)
            self.assertIn("--check", execute.call_args_list[0].args[1])
            self.assertNotIn("--check", execute.call_args_list[1].args[1])
            self.assertIn("x.patch", fixes.apply_once(session, after))
            self.assertEqual(execute.call_count, 2)
            self.assertRaises(rt.Unsafe, fixes.require_tests, state, ["src/a.ts"], [])
            needed = []
            with patch.object(gates, "command"):
                fixes.require_tests(state, list(files), needed)
            self.assertEqual(needed, ["focused tests/b.test.ts"])
            state.update(localHead="delivered", commit="delivered", pending=dict(tree="tree"),
                         outbox=[dict(head="delivered", tree="tree", order=key)])
            self.assertRaises(rt.Unsafe, fixes.recorded, state, "wrong")
            state.update(fixes.recorded(state, "delivered"))
            self.assertIsNone(fixes.priority(state, rows))
            self.assertIsNone(state["localFix"])


    def test_local_orders_continue_through_remote_timeout(self):
        """Document then two verified orders. Lose one push acknowledgement and restart twice."""
        tip = "doc"
        refs = dict.fromkeys(commands.REFS, "base")
        pushes = []
        lineage = ["doc base d", "excel doc x", "nodes excel n"]
        online = False

        def git(*args):
            if args[0] == "rev-parse":
                return tip
            if args[0] == "log":
                return "\n".join(lineage[:["doc", "excel", "nodes"].index(tip)+1])
            if args[0] == "show":
                return next(row.split(" ", 1)[1] for row in lineage if row.startswith(args[-1]+" "))
            self.fail(str(args))

        def remote(name):
            if name == "gitlab" and not online:
                raise commands.Temporary("tool-timeout")
            return refs[name]

        def send(session, argv):
            self.assertEqual(argv[:2], ["git", "push"])
            name, target = argv[2], argv[3].split(":")[0]
            self.assertEqual(argv[3], target+":refs/heads/"+commands.REFS[name])
            self.assertNotIn((name, target), pushes)
            pushes.append((name, target))
            refs[name] = target
            if (name, target) == ("github", "excel"):
                raise commands.Temporary("push-timeout")
            return 0

        pending = dict(head="base", tree="d", message="docs")
        snapshot = lambda: dict(head=tip, changes={})
        with (rt.Lock(self.dir) as lock, patch.object(transport, "git", side_effect=git),
              patch.object(transport, "permission"), patch.object(transport, "remote", side_effect=remote),
              patch.object(transport, "bounded_transfer", side_effect=send), patch.object(delivery, "workspace", side_effect=snapshot)):
            session = rt.Session(lock, self.dir)
            session.update(localHead="base", lastDelivery=dict(head="base"), outbox=[], pending=pending,
                           attempts={"untouched": 2}, files=[], gates=[], work="stage", accepted=True)
            delivery.advance(session, None)
            transport.flush(session)
            self.assertEqual(session.state["lastDelivery"]["head"], "base")
            self.assertTrue(session.state["remoteWait"]["gitlab"]["retry"])
            self.assertTrue(run.delivered_cleanly(session.state))
            for key, target, tree in [("one", "excel", "x"), ("two", "nodes", "n")]:
                session.finish()
                session = rt.Session(lock, self.dir)
                session.update(order=key, files=["tests/"+key+".test.ts"],
                               localFix=dict(order=key, version=verified_fixes.MANIFEST, step="applied"),
                               pending=dict(head=tip, tree=tree, message=key), work="stage")
                tip = target
                # Git already committed. Resume both before and after recording the exact tree.
                self.assertEqual(transport.commit(session), target)
                delivery.advance(session, None)
                self.assertEqual(session.state["appliedFixes"][key]["tree"], tree)
                transport.flush(session)
                self.assertTrue(run.delivered_cleanly(session.state))
                self.assertEqual(session.state["lastDelivery"]["head"], "base")
                self.assertIsNone(delivery.closure_evidence(session.state, snapshot()))
            self.assertEqual([i["head"] for i in session.state["outbox"]], ["doc", "excel", "nodes"])
            session.finish()
            session = rt.Session(lock, self.dir)
            online = True
            transport.flush(session)
            self.assertEqual(len(pushes), 5)
            self.assertEqual(session.state["attempts"], {"untouched": 2})
            for wait in session.state["remoteWait"].values():
                wait["retry"] = (rt.now()-timedelta(seconds=1)).isoformat()
            transport.flush(session)
            transport.flush(session)
            self.assertEqual(session.state["lastDelivery"]["head"], "nodes")
            self.assertEqual(session.state["outbox"], [])
            self.assertEqual(session.state["remoteWait"], {})
            self.assertEqual(session.state["remoteIntent"], {})
            for name in refs:
                self.assertEqual([h for n,h in pushes if n == name], ["doc", "excel", "nodes"])
            self.assertEqual(len(session.state["deliveryReceipts"]), 3)
            self.assertEqual(set(session.state["appliedFixes"]), {"one", "two"})
            session.finish()

    def test_local_transfer_bound_does_not_stall_other_work(self):
        with rt.Lock(self.dir) as lock:
            session = rt.Session(lock, self.dir)
            self.assertRaisesRegex(commands.Temporary, "push-timeout", transport.bounded_transfer,
                                   session, [sys.executable, "-c", "import time; time.sleep(20)"], .2)
            self.assertIsNone(session.state["retry"])
            self.assertIsNone(session.child)
            self.assertEqual(transport.bounded_transfer(session, [sys.executable,"-c","pass"]), 0)
            session.finish()

    def test_local_divergence_protects_only_that_ref_and_unowned_chain(self):
        with (rt.Lock(self.dir) as lock, patch.object(transport, "execute") as write,
              patch.object(transport, "remote", side_effect=lambda name: "foreign" if name=="gitlab" else "doc"),
              patch.object(transport, "git", side_effect=["doc", "doc base tree", "unknown"])):
            session = rt.Session(lock, self.dir)
            session.update(localHead="doc", lastDelivery=dict(head="base"),
                           outbox=[dict(head="doc", order="00", parent="base", tree="tree", confirmed={})])
            transport.flush(session)
            self.assertIsNone(session.state["remoteWait"]["gitlab"]["retry"])
            self.assertEqual(set(session.state["outbox"][0]["confirmed"]), {"origin","github"})
            self.assertRaisesRegex(rt.Unsafe, "unowned-local-head", transport.flush, session)
            write.assert_not_called()
            session.finish()


    def test_local_intake_requires_exact_tests_once(self):
        fixes = verified_fixes
        batch = "packages/spark-batch/src/tests/source-position.test.ts"
        host = "tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts"
        state = dict(localFix=dict(step="applied"))
        entry = dict(files={batch: [], host: [], "tests/runtime/page/runtime/business-file.fixture.ts": []})
        with patch.object(fixes, "selected", return_value=entry):
            targets = ["focused " + host, "cross " + batch + " " + host, "focused --configLoader runner " + host,
                       "@spark-appworks/spark-batch test:run -- --configLoader runner"]
            fixes.require_tests(state, list(entry["files"]), targets)
            self.assertEqual(targets, ["cross " + batch + " " + host, "@spark-appworks/spark-batch typecheck",
                                       "@spark-appworks/spark-batch test:run"])
            self.assertTrue(fixes.covers_consumer(state, targets))
            for unsafe in ["tests/missing.test.ts", "../../bad.test.ts", "tests/runtime/page/runtime/business-file.fixture.ts",
                           host + " --watch", host + " --configLoader unsafe"]:
                self.assertRaises(rt.Unsafe, fixes.require_tests, state, list(entry["files"]), ["focused " + unsafe])
        self.assertFalse(fixes.covers_consumer({}, targets))

    def test_local_intake_preserves_additional_consumers(self):
        approval = "tests/runtime/page/structured-config/workflow/flow-run-page/"
        hosts = [approval + "command/flow-run-command-binding.test.ts", approval + "flow-run-page-mount.test.ts"]
        extra = "tests/app/dev/dev-state-project-planning.test.ts"
        targets = ["focused " + hosts[0] + " " + extra]
        with patch.object(verified_fixes, "selected", return_value=dict(files=dict.fromkeys(hosts))):
            verified_fixes.require_tests(dict(localFix=dict(step="applied")), hosts, targets)
        self.assertEqual(targets, ["focused " + " ".join(hosts), "focused " + extra])
        project = "packages/spark-project-model/src/tests/io/blueprint-batch-readback.test.ts"
        page = "tests/app/services/project/blueprint-workspace-dataview.test.ts"
        files = [project, extra, page]
        plan = verified_fixes.confirmed_targets(dict(files=files), files)
        self.assertIn("cross " + project + " " + page, plan)
        self.assertEqual([t for t in plan if t.startswith("focused ")], ["focused " + extra])


    def test_node_context_keeps_only_the_immediate_parent_and_direct_prerequisites(self):
        leaf = dict(ids=["04-02-01-01"], dependencies=["dep"], files=["notes/plan-tree/04-02-01-runtime.md"])
        rows = {"dep": dict(status="外部", dependencies=["grand"], outcome="不要带入前置正文"),
                "grand": dict(status="待办"), "other": dict(status="已验")}
        plan = self.dir / "00-overview.md"
        parent = self.dir / "04-02-bindings.md"
        parent.write_text("# 04-02 绑定\n\n## 目标与边界\n\n只取个人权限。\n\n## 工作内容\n\n不展开其他成员", "utf8")
        (self.dir / "04-02-03-other.md").write_text("不读取兄弟", "utf8")
        with patch.object(orders, "PLAN", plan), patch.object(orders, "ROOT", self.dir):
            text = orders.node_context(leaf, rows)
            self.assertIn("04-02-bindings.md（只取个人权限。）", text)
            self.assertIn("dep 外部", text)
            for omit in ("grand", "待办", "已验", "其他成员", "兄弟", "前置正文", "00-overview"):
                self.assertNotIn(omit, text)
            self.assertEqual(orders.node_context(dict(files=["notes/plan-tree/04-app.md"]), {}), "")
            parent.write_text("# 04-02 绑定\n\n## 目标与边界\n\n" + "长" * 300, "utf8")
            self.assertIn("04-02-bindings.md#目标与边界", orders.node_context(leaf, rows))
            self.assertNotIn("长", orders.node_context(leaf, rows))
            (self.dir / "04-02-shadow.md").write_text("不猜测父级", "utf8")
            with self.assertRaisesRegex(rt.Unsafe, "plan-parent-identity"):
                orders.node_context(leaf, rows)

    def test_ordinary_order_does_not_request_full_plan_ledger_or_state(self):
        for wide in ("先读取完整授权", "唯一总计划", "的矩阵和对应原批"):
            self.assertNotIn(wide, delivery.INSTRUCTIONS)
        self.assertIn("本令行和原批证据锚点", delivery.INSTRUCTIONS)
        self.assertIn("Select-Object run,order,generation", delivery.STATE_FIELDS)
        self.assertIn("禁止暂存、提交及推送", delivery.INSTRUCTIONS)

    def test_member_handoff_matches_validator_without_promoting_local_candidates(self):
        row = dict(status="待办", ids=["01", "02"], outcome="验收", files=["notes/node.md"])
        rows = {"01": row}
        state = dict(order="01", orderContract=delivery.order_contract(rows, "01"))
        with patch.object(delivery, "table", return_value=rows):
            prompt = delivery.member_prompt(state)
        self.assertNotIn("candidate（已形成候选）", delivery.INSTRUCTIONS)
        self.assertNotIn("缺服务条件的事项列入 blocked", delivery.INSTRUCTIONS)
        self.assertIn("candidate 必须 blocked=[] 且 failed=[]", prompt)
        self.assertIn("不可为交出 candidate 删掉实际阻塞", prompt)
        self.assertIn("只属于后续阶段", prompt)
        self.assertIn("1500 行", prompt)
        for result, label in (("candidate", "已验"), ("external", "外部"), ("decision", "待决")):
            self.assertIn(f"{result} 对应{label}", prompt)
        self.assertIn("本批不要在回执写工程状态", prompt)
        self.assertIn("本行待办保持原样", prompt)
        self.assertIn("六个二级标题", prompt)
        self.assertIn("#L", prompt)
        self.assertEqual(row["status"], "待办")

    def test_scope_prompt_keeps_current_identity_mandatory_before_writes(self):
        base = dict(head="same", changes={})
        rows = {"01": dict(ids=["01", "02"], files=["notes/node.md"], outcome="授权", status="待办")}
        with (rt.Lock(self.dir) as lock, patch.object(delivery, "workspace", return_value=base),
              patch.object(delivery, "table", return_value=rows), patch.object(delivery, "ask") as ask):
            session = rt.Session(lock, self.dir)
            session.update(order="01", orderContract=delivery.order_contract(rows, "01"), baseline=base,
                           commandCount=1, work="implement", writeRoots=None)
            for result in (dict(run="stale", order="01"), dict(run=session.state["run"], order="02")):
                ask.return_value = dict(result, roots=["tests"])
                reason = "scope-run-mismatch" if result["run"] == "stale" else "scope-order-mismatch"
                self.assertRaisesRegex(rt.Unsafe, reason, delivery.advance, session, base)
                self.assertIn(session.state["run"], ask.call_args.args[1])
                self.assertIsNone(session.state["writeRoots"])
                self.assertIn("value.run 和 value.order", ask.call_args.args[1])
                self.assertIn(delivery.STATE_FIELDS, ask.call_args.args[1])
                self.assertIn("按成员锚点", ask.call_args.args[1])
                self.assertNotIn("现行总计划", ask.call_args.args[1])
                self.assertEqual(ask.call_args.args[2], "scope.json")
                ask.assert_called_once()
                ask.reset_mock()
            session.finish()

    def test_ordinary_lease_corrects_only_pending_explicit_blockers(self):
        files = [delivery.LOG, "notes/node.md"]
        key = "01-01"
        ledger = self.dir / "ledger.md"
        (self.dir / "proof.md").write_text("receipt", encoding="utf8")
        row = dict(status="待办", ids=[key, "01-02"], outcome="[核对授权](entry.md)", files=files[1:])
        rows = {key: row}
        base = dict(head="original", changes={})
        text = ('| 01-01 | 第一令 | 待办 |\n| 01-02 | 第二令 | 待办 |\n<a id="new-proof"></a>\n#### 实施\n'
                '- 01-01 核范围 [证据](proof.md)\n- 01-02 核入口 [证据](proof.md)\n工程状态：LABEL。\n')

        def snapshot():
            version = rt.digest(ledger.read_bytes())
            return dict(base, changes={delivery.LOG: version, files[1]: "node"}, fingerprint=version)

        with (rt.Lock(self.dir) as lock, patch.object(rt, "LEDGER", ledger),
              patch.object(delivery, "LEDGER", ledger), patch.object(delivery, "table", return_value=rows),
              patch.object(delivery, "git", return_value=""), patch.object(verified_fixes, "permission") as allowed,
              patch.object(verified_fixes, "workspace", side_effect=snapshot)):
            session = rt.Session(lock, self.dir)
            session.update(order=key, baseline=base, members=row["ids"], work="implement", writeRoots=[],
                           modelExit=0, commandCount=2, turnCompleted=True, environment={"node": "known"},
                           orderContract=delivery.order_contract(rows, key))
            for outcome, status in (("external", "外部"), ("decision", "待决")):
                draft = text.replace("工程状态：LABEL。\n", "")
                ledger.write_bytes(draft.replace("\n", "\r\n").encode())
                before = snapshot()
                row["status"] = "待办"
                result = dict(session.identity, order=key, result=outcome, files=files, needed=[], failed=[],
                              increment="核对授权", evidence=["proof.md"], message="bad: untrusted", receipt="new-proof",
                              blocked=["missing evidence"], inputs=["docs/decision.md"])
                verified_fixes.review_checkpoint(session, result, before)
                self.assertEqual(result["message"], "docs: 01-01 核对授权")
                self.assertTrue(session.state["localReview"]["subjectRepaired"])
                self.assertNotIn("untrusted", str(session.state["localReview"]))
                with self.assertRaises(delivery.ReceiptGap) as failure:
                    delivery.validate_result(session, result, before)
                self.assertEqual(failure.exception.issues, ["order-status"])
                reconcile = verified_fixes.reconcile_receipt
                for field, bad in (("run", "wrong"), ("order", "01-02"), ("generation", 0), ("blocked", []),
                                   ("failed", ["failure"]), ("inputs", []), ("evidence", []), ("needed", ["tree"]),
                                   ("result", "candidate"), ("receipt", "second")):
                    self.assertIsNone(reconcile(session, dict(result, **{field: bad}), before, failure.exception))
                for changed in (dict(before, head="other"), dict(before, fingerprint="different")):
                    self.assertIsNone(reconcile(session, result, changed, failure.exception))
                for key_name, value in (("members", ["01-01"]), ("orderContract", "other"),
                                        ("environment", {}), ("modelExit", 1), ("turnCompleted", False)):
                    with patch.dict(session.state, {key_name: value}):
                        self.assertIsNone(reconcile(session, result, before, failure.exception))
                self.assertEqual(snapshot(), before)
                corrected = reconcile(session, result, before, failure.exception)
                self.assertEqual(corrected, snapshot())
                target = text.replace("LABEL", status).replace("| 待办 |", "| " + status + " |", 1)
                self.assertEqual(ledger.read_bytes(), target.replace("\n", "\r\n").encode())
                row["status"] = status
                self.assertEqual(delivery.validate_result(session, result, corrected),
                                 (sorted(files), ["tree", "verify:docs"]))
                self.assertIsNone(reconcile(session, result, before, failure.exception))
            self.assertEqual(allowed.call_count, 2)
            self.assertNotIn(key, session.state.get("attempts", {}))
            session.finish()

    def test_ordinary_ambiguous_or_incomplete_receipt_cannot_be_accepted(self):
        ledger = self.dir / "ledger.md"
        key = "01-01"
        files = [delivery.LOG, "notes/node.md"]
        row = dict(status="已验", ids=[key, "01-02"], files=files[1:], outcome="[查看授权](node.md)")
        rows = {key: row}
        before = dict(head="base", changes={})
        after = dict(before, fingerprint="fp", changes=dict.fromkeys(files, "new"))
        (self.dir / "proof.md").write_text("body", encoding="utf8")
        with (rt.Lock(self.dir) as lock, patch.object(rt, "LEDGER", ledger), patch.object(delivery, "LEDGER", ledger),
              patch.object(delivery, "git", return_value=""), patch.object(delivery, "table", return_value=rows),
              patch.object(verified_fixes, "workspace", return_value=after)):
            session = rt.Session(lock, self.dir)
            session.update(order=key, baseline=before, members=row["ids"], modelExit=0, turnCompleted=True,
                           writeRoots=[], environment={}, commandCount=2, orderContract=delivery.order_contract(rows, key))
            report = dict(session.identity, order=key, receipt="new-proof", result="candidate", files=files,
                          increment="范围", needed=[], failed=[], evidence=["proof.md"], blocked=[], inputs=[],
                          message="bad subject")
            first = '<a id="new-proof"></a>\n- 01-01 查看入口 [依据](proof.md)\n'
            ledger.write_text(first, encoding="utf8")
            verified_fixes.review_checkpoint(session, report, after)
            self.assertEqual(report["message"], "bad subject")
            report["message"] = "docs: 逐人核准范围"
            self.assertRaises(delivery.MissingMember, delivery.validate_result, session, report, after)
            full = first + "- 01-02 查看权限 [依据](proof.md)\n"
            for suffix in ("候选。", "外部。", "已验。\n工程状态：待决。", "已验。缺少正式证据"):
                ledger.write_text(full + "工程状态：" + suffix, encoding="utf8")
                self.assertRaises(delivery.ReceiptGap, delivery.validate_result, session, report, after)
            ledger.write_text(full + "工程状态：已验。", encoding="utf8")
            self.assertRaises(delivery.ReceiptGap, delivery.validate_result, session, dict(report, blocked=["x"]), after)
            self.assertEqual(delivery.validate_result(session, report, after)[0], files)
            row["status"] = "待办"
            self.assertRaises(delivery.ReceiptGap, delivery.validate_result, session, report, after)
            self.assertEqual(row["status"], "待办")
            session.finish()

    def test_wake_events_preserve_two_independent_owners_and_exit_reason(self):
        import json
        for key in ("01-01", "01-02"):
            with rt.Lock(self.dir) as lock:
                session = rt.Session(lock, self.dir)
                session.checkpoint("order", "baseline", order=key)
                if key != "01-02":
                    session.checkpoint("next-scheduled", "select-ready", order="00")
                if key == "01-02":
                    session.update(status="WAIT_DECISION", error="scope-no-commands")
                session.finish()
        events = [json.loads(line) for line in (self.dir / "events.jsonl").read_text("utf8").splitlines()]
        entries = [event for event in events if event["step"] == "order"]
        self.assertEqual(len({e["wake"] for e in events}), 1)
        self.assertEqual(len({e["generation"] for e in entries}), 2)
        self.assertEqual(len({e["run"] for e in entries}), 2)
        self.assertEqual([e["order"] for e in entries], ["01-01", "01-02"])
        self.assertEqual((events[-1]["status"], events[-1]["reason"]), ("WAIT_DECISION", "scope-no-commands"))
        self.assertEqual([e["assigned"] for e in events if e["step"] == "lease-finished"],
                         ["01-01", "01-02"])

    def test_handoff_only_moves_unique_source_anchors_and_appended_section(self):
        old = "header\nold\nonce\nold\nsuffix"
        shifts = {"src/a.ts": verified_fixes.shifted_sources(old, "prefix\n" + old)}
        node = "# 节点\n" + "".join("## " + s + "\n\n" for s in ("一", "二", "三", "四", "交付与接收", "验收标准"))
        link = "[a.ts 3](../../src/a.ts#L3)"
        original = node + link + "\n[重复](../../src/a.ts#L4)\n"
        text = original + "\n## 2026-12-31 本批候选交接\n\n复核范围\n"
        revised = verified_fixes.reference_text(text, original, shifts, True)
        self.assertEqual(revised.count("\n## "), 6)
        self.assertIn("### 2026-12-31 本批候选交接", revised)
        self.assertIn("[a.ts 4](../../src/a.ts#L4)", revised)
        self.assertIn("[重复](../../src/a.ts#L4)", revised)
        self.assertLess(revised.index("复核范围"), revised.index("## 验收标准"))
        already = original.replace("#L3", "#L4")
        self.assertIn("[a.ts 4](../../src/a.ts#L4)", verified_fixes.reference_text(already, original, shifts, False))
        for more in (text, text + "\n## 额外章节\n内容"):
            self.assertEqual(verified_fixes.reference_text(more, original, {}, False), more)
        self.assertEqual(verified_fixes.reference_text(text + "\n## 二\n说明", original, {}, True),
                         text + "\n## 二\n说明")

    def test_verify_observations_only_report_known_rules(self):
        scripts = {"verify": "pnpm run typecheck && pnpm run verify:rules",
                   "verify:rules": "pnpm run verify:ai-codegen && pnpm run verify:file-size",
                   "typecheck": "tsc", "verify:ai-codegen": "node ai", "verify:file-size": "node size"}
        self.assertEqual(gates.failed_rule("> tsc\n$ node ai\n$ node private", scripts), "verify:ai-codegen")
        self.assertIsNone(gates.failed_rule("private\n$ pnpm run other:command", scripts))
        self.assertEqual(gates.failed_rule("$ tsc\n> pnpm run verify:file-size", scripts), "verify:file-size")

    def test_ordinary_scope_proof_is_bound_to_order_baseline_and_real_roots(self):
        base = dict(head="original", changes={}, fingerprint="base")
        rows = {"01": dict(ids=["01", "02"], files=["notes/node.md"], outcome="权限", status="待办")}
        with (rt.Lock(self.dir) as lock, patch.object(delivery, "workspace", return_value=base),
              patch.object(delivery, "table", return_value=rows), patch.object(delivery, "ask") as ask):
            session = rt.Session(lock, self.dir)
            session.update(order="01", orderContract=delivery.order_contract(rows, "01"), baseline=base,
                           commandCount=0, work="implement", writeRoots=None)
            scope = dict(run=session.identity["run"], order="01", roots=["tests"])
            ask.return_value = scope
            self.assertRaisesRegex(rt.Unsafe, "scope-no-commands", delivery.advance, session, base)
            session.update(commandCount=1)
            ask.return_value = dict(scope, roots=["tools", "tests"])
            self.assertRaisesRegex(rt.Unsafe, "invalid-order-root", delivery.advance, session, base)
            self.assertIsNone(session.state["writeRoots"])
            ask.return_value = scope
            with patch.object(delivery, "workspace", return_value=dict(base, fingerprint="other")):
                self.assertRaisesRegex(rt.Unsafe, "scope-workspace-drift", delivery.advance, session, base)
            self.assertIsNone(session.state["writeRoots"])
            ask.side_effect = [scope, commands.Temporary("model-access")]
            self.assertRaises(commands.Temporary, delivery.advance, session, base)
            self.assertEqual(session.state["scopeProof"]["roots"], ["tests"])
            self.assertEqual(session.state["scopeProof"]["head"], "original")
            ask.reset_mock()
            session.update(writeRoots=["docs"])
            self.assertRaisesRegex(rt.Unsafe, "scope-proof-drift", delivery.advance, session, base)
            ask.assert_not_called()
            session.finish()

    def test_ordinary_model_times_and_gate_times_do_not_retain_raw_output(self):
        import json
        events = [
            {"type": "item.completed", "item": {"type": "command_execution", "exit_code": 0}},
            {"type": "item.completed", "item": {"type": "agent_message", "text": '{"value": "not-stored"}'}},
            {"type": "turn.completed"},
        ]
        report = b"\n".join(json.dumps(e).encode() for e in events)
        catalog = json.dumps({"models": [{"slug": "gpt-6.2-sol", "visibility": "list", "supported_reasoning_levels": [{"effort": "low"}]}]})
        with (rt.Lock(self.dir) as lock, patch.object(commands, "brief", return_value=catalog),
              patch.object(commands, "desktop_tools", return_value={"codex": "model"}),
              patch.object(commands, "execute", return_value=(0, report, b"")),
              patch.object(gates, "command", return_value=(["check"], b"")),
              patch.object(gates, "workspace", return_value=dict(head="one", changes={}, fingerprint="fp")),
              patch.object(gates, "execute", return_value=(0, b"not-stored", b""))):
            session = rt.Session(lock, self.dir)
            session.update(order="01-01", environment={}, verified={})
            result = commands.ask(session, "scope", "scope.json")
            self.assertEqual(result, {"value": "not-stored"})
            timing = session.state["modelTimings"][-1]
            self.assertEqual((timing["step"], timing["commands"], timing["failedCommands"]), ("scope.json", 1, 0))
            self.assertGreaterEqual(timing["seconds"], 0)
            self.assertTrue(gates.check(session, "tree"))
            self.assertGreaterEqual(session.state["verified"]["tree"]["seconds"], 0)
            self.assertNotIn("not-stored", str(session.state))
            session.finish()

    def test_ordinary_reuse_needs_signed_members_scope_and_unchanged_inputs(self):
        key = "01-01"
        files = ["src/ui/page.ts", "tests/ui/page.test.ts", "notes/owner.md"]
        for name in files:
            file = self.dir / name
            file.parent.mkdir(parents=True, exist_ok=True)
            file.write_bytes(name.encode())
        row = dict(ids=[key, "01-02"], status="待办", files=files[2:])
        proof = dict(owners=row["ids"], targets=files[:2], inputs={p: rt.digest(p.encode()) for p in files})
        before = dict(head="new", changes={}, fingerprint="clean")
        record = dict(inspected={key: proof}, inspectedHashes={key: policy.signature(proof)}, inspectedEnvironment=policy.signature({}),
                      admittedVersion="version", queue="queue", newGoal="goal")
        state = dict(order=key, work="implement", baseline=before, intakeReceiptRepair=record, members=row["ids"], environment={},
                     controllerVersion="version", queueVersion="queue", goal="goal")
        with patch.object(commands, "ROOT", self.dir):
            self.assertEqual(commands.reviewed_roots(state, before, row), ["src/ui", "tests/ui"])
            for diff in (dict(goal="other"), dict(controllerVersion="other"), dict(order="01-02"),
                         dict(queueVersion="other"), dict(environment={"node": "other"}), dict(repairInFlight=True), dict(members=["01-01"])):
                self.assertIsNone(commands.reviewed_roots({**state, **diff}, before, row))
            self.assertIsNone(commands.reviewed_roots(state, dict(before, changes={"notes/owner.md": "s"}), row))
            with patch.dict(proof, targets=["src/other.ts", files[1]]):
                self.assertIsNone(commands.reviewed_roots(state, before, row))
            (self.dir / files[-1]).write_bytes(b"changed")
            self.assertIsNone(commands.reviewed_roots(state, before, row))

    def test_package_review_checks_inputs_and_both_consumers(self):
        key = "01-02"
        files = ["packages/pkg/src/groups/owner.ts", "tests/dev/manual.test.ts",
                 "packages/pkg/src/tests/group/owner.test.ts", "tests/ai/consumer.test.ts", "notes/order.md"]
        for f in files:
            path = self.dir / f
            path.parent.mkdir(exist_ok=True, parents=True)
            path.write_bytes(f.encode())
        row = dict(ids=[key], status="待办", files=files[-1:])
        item = dict(owners=[key], targets=files[:2], checks=files[2:4], inputs={f: rt.digest(f.encode()) for f in files})
        record = dict(inspected={key: item}, inspectedHashes={key: policy.signature(item)},
                      inspectedEnvironment=policy.signature({}), admittedVersion="v", queue="q", newGoal="g")
        base = dict(head="same", changes={})
        state = dict(order=key, members=[key], baseline=base, work="implement", environment={}, controllerVersion="v",
                     queueVersion="q", goal="g", scopeProof=dict(order=key, reviewed=True), receiptPreflight=record)
        checks = [f"cross {files[2]} {files[1]}", "focused " + files[3]]
        with patch.object(commands, "ROOT", self.dir), patch.object(verified_fixes, "ROOT", self.dir):
            self.assertEqual(commands.reviewed_roots(state, base, row), [Path(f).parent.as_posix() for f in files[:4]])
            self.assertTrue(verified_fixes.regression_covered(state, files, checks))
            self.assertFalse(verified_fixes.regression_covered(state, files, checks[:1]))
            self.assertFalse(verified_fixes.regression_covered(state, files[:2], checks))
            with patch.dict(item, checks=["packages/other/src/tests/wrong.test.ts"]):
                self.assertIsNone(commands.reviewed_roots(state, base, row))
            (self.dir / files[3]).write_bytes(b"changed")
            self.assertIsNone(commands.reviewed_roots(state, base, row))

    def test_ordinary_generated_conclusion_is_scoped_and_does_not_promote(self):
        start = '| 01 | 01 02 | 待办 |\n<a id="new-proof"></a>\n### 结果\n- 02 evidence\n- 01 proof\n'
        end = '附记\n<a id="different"></a>\n- 02 elsewhere\n工程状态：已验。\n'
        before = start + end
        generate = verified_fixes.external_status
        args = dict(key="01", receipt="new-proof", members=["01", "02"])
        after = generate(before, status="待决", **args)
        self.assertEqual(after, start.replace("待办", "待决") + "工程状态：待决。\n" + end)
        self.assertIsNone(generate(before, status="已验", **args))
        self.assertIsNone(generate(after, status="待决", **args))
        for wrong in (start.replace("待办", "已验"), start.replace("02 evidence", "03 evidence"),
                      start + "工程状态：已验。", start + "- 01 duplicate", start + "工程状态＝待决"):
            self.assertIsNone(generate(wrong, **args))

    def test_ordinary_unchanged_reviewed_failure_requires_real_source_and_focused_test(self):
        source, test, other = "src/app/owner.ts", "tests/app/old.test.ts", "tests/app/new.test.ts"
        for name in (source, test, other):
            path = self.dir / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(name, encoding="utf8")
        state = dict(order="01", members=["01"], scopeProof=dict(reviewed=True, order="01"),
                     receiptSingleResult=dict(inspected={"01": dict(owners=["01"], targets=[source, test])}))
        covered = verified_fixes.regression_covered
        with patch.object(verified_fixes, "ROOT", self.dir):
            self.assertTrue(covered({}, ["notes/info.md"], []))
            for changed in (["notes/info.md"], [source], [test], [source, other]):
                self.assertFalse(covered(state, changed, ["focused " + test]))
            self.assertTrue(covered(state, [source, test], ["focused " + test]))
            self.assertTrue(covered(state, [source, other], ["focused " + other]))
            self.assertFalse(covered(dict(state, members=["02"]), [source, test], ["focused " + test]))
            (self.dir / source).unlink()
            self.assertFalse(covered(state, [source, test], ["focused " + test]))

    def test_local_only_explicit_external_can_leave_pending(self):
        order = "| 01 | 01 02 | 01 | work | - | 2 | 待办 |"
        anchor = '<a id="new-receipt"></a>'
        text = "\n".join([order, anchor, "### evidence", "- 01 ok", "- 02 ok", "工程状态：外部。"])
        correct = verified_fixes.external_status
        self.assertEqual(correct(text, "new-receipt", "01"), text.replace("待办", "外部"))
        for change in (text.replace("外部", "候选"), text.replace("工程状态", "复验通过。工程状态"),
                       text.replace("外部", "已验"), text.replace("待办", "已验"), text + "\n工程状态：待决。",
                       text.replace("工程状态", "### another\n工程状态"), text + anchor, text + "\n" + order):
            self.assertIsNone(correct(change, "new-receipt", "01"))
        self.assertIsNone(correct(text, "new-receipt", "02"))

    def test_local_wrong_receipt_or_missing_member_cannot_change_status(self):
        from types import SimpleNamespace
        state = dict(localFix=dict(step="applied"), baseline=dict(changes={}), generation=4,
                     order="01", run="valid", modelExit=0, turnCompleted=True, commandCount=1)
        result = dict(result="external", receipt="new", run="valid", generation=4, order="01")
        error = delivery.ReceiptGap(["order-status"])
        sync = verified_fixes.reconcile_receipt
        session = SimpleNamespace(state=state)
        with patch.object(delivery, "checked_changes") as checked:
            for report in [dict(result, result="candidate"), dict(result, run="late"), dict(result, generation=3)]:
                self.assertIsNone(sync(session, report, {}, error))
            for failure in [delivery.ReceiptGap(["order-status", "member-evidence-02"]), delivery.MissingMember("02")]:
                self.assertIsNone(sync(session, result, {}, failure))
            checked.assert_not_called()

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
