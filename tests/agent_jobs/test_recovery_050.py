"""Synthetic-only crash points, delivery receipts and cancellation races."""

import threading
import time
import unittest
from unittest.mock import Mock, patch

from sapd_wiki.agent_jobs.loopback_peer import LoopbackPeer
from sapd_wiki.agent_jobs.acp_client import _Wire
from sapd_wiki.agent_jobs.api import build_isolated_agent_api
from sapd_wiki.agent_jobs.models import A2A, ACP, JobError, ProtocolViolation, uid
from tests.agent_jobs import test_jobs


class RecoveryTests(unittest.TestCase):
    # Reuse the fixture HTTP facade without running the 0.4.3 suite twice.
    setUp = test_jobs.JobTests.setUp
    boot = test_jobs.JobTests.boot
    call = test_jobs.JobTests.call
    payload = test_jobs.JobTests.payload
    prepare = test_jobs.JobTests.prepare
    change = test_jobs.JobTests.change
    approve = test_jobs.JobTests.approve
    wait = test_jobs.JobTests.wait

    def reserved(self, scenario="hold", *, bind=True):
        self.peer = LoopbackPeer(scenario)
        self.addCleanup(self.peer.close)
        api = self.boot(peer=self.peer, start_runner=False)
        self.job = self.approve(self.prepare(A2A))
        attempt = api.service.claim(A2A)
        self.assertTrue(api.service.authorized(attempt))
        client = api.runner.adapters[A2A]
        client._verify_card()
        reply = client._send(attempt["message_id"], attempt["manifest"]["preview"])
        if bind:
            api.service.bind(attempt, client._identity(reply["task"]))
        self.attempt = attempt
        self.service = api.service

    def test_sent_but_unbound_never_discovers_or_sends_again(self):
        self.reserved(bind=False)
        self.peer.complete()
        before = self.peer.counts.copy()
        self.boot(peer=self.peer)
        job = self.wait(self.job, "unknown")
        self.assertEqual(self.peer.counts, before)
        self.assertEqual(job["allowed_actions"], [])
        with self.assertRaises(JobError):
            self.api.service.finish(self.attempt, "failed", "OLD")

    def test_received_not_persisted_reconciles_once_without_post(self):
        self.reserved()
        self.peer.complete()
        current = self.service.snapshot(self.attempt)
        # Simulate a completed GET followed by a crash before finish().
        remote = current["remote"]["id"]
        response = self.api.runner.adapters[A2A]._request(f"/fixture/tasks/{remote}?historyLength=0")
        self.assertEqual(response["status"]["state"], "TASK_STATE_COMPLETED")
        self.boot(peer=self.peer)
        job = self.wait(self.job, "pending_review")
        self.assertEqual((self.peer.counts["send"], self.peer.counts["get"]), (1, 2))
        self.assertEqual(job["result"]["claims"][0]["refs"], ["E1"])
        self.assertNotIn("accepted_draft", [v["state"] for v in job["events"]["items"]])
        self.boot(peer=self.peer)
        self.assertEqual(self.wait(job, "pending_review")["revision"], job["revision"])
        self.assertEqual(self.peer.counts["get"], 2)

    def test_cancel_before_crash_and_late_completion_retains_no_draft(self):
        self.reserved()
        running = self.wait(self.job, "running")
        self.change(running, "cancel", status=202)
        self.peer.complete()
        self.boot(peer=self.peer)
        job = self.wait(self.job, "quarantined")
        self.assertEqual(job["events"]["items"][-1]["reason_code"], "LATE_AFTER_CANCEL")
        self.assertFalse(job["result"] or job["result_sha256"] or job["allowed_actions"])
        self.assertEqual((self.peer.counts["send"], self.peer.counts["cancel"]), (1, 0))

    def test_unknown_attempt_cannot_reopen_or_reserve_another_send(self):
        self.reserved()
        self.service.finish(self.attempt, "unknown", "DELIVERY_UNCONFIRMED")
        with self.assertRaises(JobError):
            self.service.finish(self.attempt, "failed", "STALE")
        recovered, = self.service.recover()
        with self.assertRaises(JobError):
            self.service.bind(recovered, recovered["remote"])
        with self.assertRaises(JobError):
            self.service.waiting(recovered, "evidence", [])
        with self.assertRaises(JobError):
            self.service.reserve_supplement(recovered)
        self.assertEqual(self.wait(self.job, "unknown")["allowed_actions"], [])

    def test_corrupt_binding_or_consumed_approval_is_never_reconciled(self):
        for sql in ("UPDATE dispatch SET context='other' WHERE id=?",
                    "UPDATE approvals SET consumed_by=NULL WHERE id=?",
                    "DELETE FROM dispatch WHERE id=?"):
            with self.subTest(sql=sql):
                self.reserved()
                with self.service.store.transaction() as db:
                    db.execute(sql, (self.job["job_id"],))
                before = self.peer.counts.copy()
                self.peer.complete()
                self.assertEqual(self.service.recover(), [])
                job = self.wait(self.job, "quarantined", timeout=.2)
                self.assertEqual(job["events"]["items"][-1]["reason_code"], "DISPATCH_CONFLICT")
                self.assertEqual(self.peer.counts, before)

    def test_expired_or_changed_target_never_contacts_peer(self):
        self.reserved()
        self.service.clock = lambda: time.time() + 620
        self.assertEqual(self.service.recover(), [])
        self.assertEqual(self.wait(self.job, "unknown")["events"]["items"][-1]["reason_code"], "EXPIRED")
        self.service.clock = time.time
        self.service.profiles[A2A]["version"] = uid()
        self.assertEqual(self.service.recover(), [])
        self.assertEqual(self.wait(self.job, "unknown")["events"]["items"][-1]["reason_code"],
                         "MANIFEST_CHANGED")
        self.assertEqual((self.peer.counts["send"], self.peer.counts["get"]), (1, 0))

    def test_recovery_cannot_reuse_supplement_or_pending_choice(self):
        self.reserved("input")
        self.service.waiting(self.attempt, "evidence", [{"choice": "provide", "input_id": "E1"}])
        waiting = self.wait(self.job, "waiting_input")
        fields = {k: waiting["pending"][k] for k in ("attempt_id", "pending_id", "pending_digest")}
        self.change(waiting, "input", status=202, **fields, choice="provide", input_id="E1")
        self.assertTrue(self.service.reserve_supplement(self.attempt))
        self.boot(peer=self.peer)
        self.wait(self.job, "unknown")
        self.api.close()
        self.assertEqual(self.peer.counts["send"], 1)

    def test_no_adapter_can_approve_or_requeue_its_own_result(self):
        self.reserved()
        for state in ("accepted_draft", "queued", "running"):
            with self.assertRaises(ProtocolViolation):
                self.service.finish(self.attempt, state, "ADAPTER")
        self.assertEqual(self.wait(self.job, "running")["allowed_actions"], ["cancel"])
        self.api.runner._run(lambda *_: ("accepted_draft", "ADAPTER", None), self.attempt)
        self.wait(self.job, "quarantined")

    def test_acp_refuses_ambiguous_ids_and_permission_without_unique_rejection(self):
        api = self.boot(start_runner=False)
        wire = Mock()
        wire.read.return_value = {"id": True, "result": {}}
        with self.assertRaises(ProtocolViolation):
            _Wire.request(wire, 1, "initialize", {})
        self.approve(self.prepare(ACP))
        attempt = api.service.claim(ACP)
        api.service.bind(attempt, {"id": "fixture"})
        wire.reset_mock()
        wire.read.return_value = {"id": 4, "method": "session/request_permission", "params": {
            "sessionId": "fixture", "options": [{"kind": "reject_once", "optionId": "same"},
                                               {"kind": "allow_once", "optionId": "same"}]}}
        with self.assertRaises(ProtocolViolation):
            api.acp._turn(wire, "fixture", attempt, api.service, threading.Event())
        wire.send.assert_not_called()

    def test_adapter_cannot_dispatch_changed_preview_or_message_id(self):
        api = self.boot(start_runner=False)
        self.approve(self.prepare(A2A))
        attempt = api.service.claim(A2A)
        with self.assertRaises(ProtocolViolation):
            api.service.authorized({**attempt, "message_id": uid()})
        attempt["manifest"]["preview"]["instruction"] = "changed"
        with self.assertRaises(ProtocolViolation):
            api.service.authorized(attempt)
        self.assertEqual(sum(api.peer.counts.values()), 0)

    def test_reserved_addresses_are_rejected_without_a_listener(self):
        for port in ("5173", "05173", "28774", "28775", "28776"):
            with self.assertRaises(ValueError):
                build_isolated_agent_api(self.root, expected_host="127.0.0.1:" + port,
                                         session_token="synthetic")
        self.assertFalse(any(self.root.iterdir()))

    def test_shutdown_before_start_does_not_launch_or_send(self):
        self.boot(start_runner=False)
        stopping = threading.Event()
        stopping.set()
        for target in (ACP, A2A):
            self.approve(self.prepare(target))
            job = self.api.service.claim(target)
            outcome = self.api.runner.adapters[target].start(job, self.api.service, stopping)
            self.assertEqual(outcome, ("cancelled", "NOT_DISPATCHED", None))
            self.api.service.finish(job, *outcome)
        self.assertEqual(self.api.acp.launches + sum(self.api.peer.counts.values()), 0)

    def test_peer_reply_with_both_task_and_message_stops_before_review(self):
        api = self.boot(a2a_scenario="input")
        job = self.wait(self.approve(self.prepare(A2A)), "waiting_input")
        fields = {k: job["pending"][k] for k in ("attempt_id", "pending_id", "pending_digest")}
        original = api.peer.respond

        def ambiguous(path, data):
            reply = original(path, data)
            if path == "/fixture/message:send":
                reply.update(message={"role": "ROLE_AGENT"})
            return reply

        with patch.object(api.peer, "respond", ambiguous):
            self.change(job, "input", status=202, **fields, choice="provide", input_id="E1")
            final = self.wait(job, "quarantined", timeout=2)
        self.assertFalse(final["result"])
        self.assertEqual(api.peer.counts["send"], 2)
        self.assertFalse(api.runner.errors)

    def test_missing_fixture_fails_job_without_killing_worker(self):
        api = self.boot(start_runner=False)
        job = self.approve(self.prepare(ACP))
        original = api.service.evidence.path
        api.service.evidence.path = original.with_name("missing-fixture.sqlite3")
        self.assertIsNone(api.service.claim(ACP))
        self.assertEqual(self.wait(job, "failed")["events"]["items"][-1]["reason_code"], "KNOWLEDGE_CHANGED")
        api.service.evidence.path = original
        self.approve(self.prepare(ACP))
        self.assertTrue(api.service.claim(ACP))
        self.assertEqual(api.acp.launches, 0)
