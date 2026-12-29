"""A synthetic disconnect may open a new decision. It cannot reuse a decision."""

import threading
import time
import unittest
from unittest.mock import Mock, patch

from sapd_wiki.agent_jobs.loopback_peer import LoopbackPeer
from sapd_wiki.agent_jobs.models import A2A, ACP, JobError, ProtocolViolation
from tests.agent_jobs import test_jobs
from tests.agent_jobs.test_resume_b4 import proof


class ContinuationTests(unittest.TestCase):
    setUp = test_jobs.JobTests.setUp
    boot = test_jobs.JobTests.boot
    call = test_jobs.JobTests.call
    payload = test_jobs.JobTests.payload
    prepare = test_jobs.JobTests.prepare
    change = test_jobs.JobTests.change
    approve = test_jobs.JobTests.approve
    wait = test_jobs.JobTests.wait

    def test_reconnect_and_reopen_need_a_fresh_explicit_supplement(self):
        peer = LoopbackPeer("read_drop_input")
        self.addCleanup(peer.close)
        self.boot(peer=peer)
        lost = self.wait(self.approve(self.prepare(A2A)), "unknown")
        self.assertEqual(peer.counts["get"], 3)
        self.assertEqual(lost["allowed_actions"], ["reconcile"])
        self.change(lost, "reconcile", status=202)
        previous = self.wait(lost, "waiting_input")
        self.boot(peer=peer)
        current = self.wait(previous, "waiting_input")
        self.assertEqual(proof(previous)["attempt_id"], proof(current)["attempt_id"])
        self.assertNotEqual(proof(previous)["pending_id"], proof(current)["pending_id"])
        self.change(current, "input", status=409, **proof(previous), choice="provide", input_id="E1")
        self.change(current, "input", status=403, **proof(current), choice="provide", input_id="E2")
        self.assertEqual(peer.counts["send"], 1)
        self.change(current, "input", status=202, **proof(current), choice="provide", input_id="E1")
        draft = self.wait(current, "pending_review")
        self.assertEqual((len(peer.tasks), peer.counts["send"]), (1, 2))
        self.assertEqual(draft["result"]["claims"][0]["refs"], ["E1"])
        self.assertIn("review", draft["allowed_actions"])
        with self.api.service.store.transaction() as db:
            self.assertEqual(db.execute("SELECT count(*) FROM dispatch").fetchone()[0], 1)

    def test_retry_stops_if_authorization_changes_during_backoff(self):
        api = self.boot(a2a_scenario="read_drop", start_runner=False)
        job = self.approve(self.prepare(A2A))
        adapter = api.runner.adapters[A2A]
        original = adapter._request

        def invalidate(path, data=None):
            try:
                return original(path, data)
            finally:
                if path.startswith("/fixture/tasks/"):
                    api.service.profiles[A2A]["version"] = "replaced"

        with patch.object(adapter, "_request", invalidate):
            api.runner._run(adapter.start, api.service.claim(A2A))
        final = self.wait(job, "quarantined")
        self.assertEqual(final["events"]["items"][-1]["reason_code"], "MANIFEST_CHANGED")
        self.assertEqual((api.peer.counts["send"], api.peer.counts["get"]), (1, 1))

    def test_profile_change_after_rechecking_the_original_agent_card_blocks_get(self):
        api = self.boot(a2a_scenario="read_drop")
        job = self.wait(self.approve(self.prepare(A2A)), "unknown")
        api.runner.close()
        self.change(job, "reconcile", status=202)
        ticket = api.service.claim(A2A)
        adapter = api.runner.adapters[A2A]
        original = adapter._verify_card

        def invalidate():
            original()
            api.service.profiles[A2A]["version"] = "replaced"

        with patch.object(adapter, "_verify_card", invalidate):
            with self.assertRaisesRegex(JobError, "MANIFEST_CHANGED"):
                adapter.reconcile(ticket, api.service, threading.Event())
        self.assertEqual((api.peer.counts["send"], api.peer.counts["get"]), (1, 3))

    def _permission_turn(self, delay, action):
        # Use the real journal and API with a virtual peer clock. No sleep and
        # no patching the process-wide clock used by other worker threads.
        api = self.api
        elapsed = 0
        api.service.clock = lambda: 1000 + elapsed
        job = self.approve(self.prepare(ACP))
        attempt = api.service.claim(ACP)
        api.service.bind(attempt, {"id": "fixture"})
        wire = Mock()
        stopping = threading.Event()
        clock = Mock(monotonic=lambda: elapsed)
        selected = {"id": 3, "result": {"outcome": {"outcome": "selected", "optionId": "no-1"}}}
        cancel = {"method": "session/cancel", "params": {"sessionId": "fixture"}}
        choice = {"choice": "reject_once", "option_id": "no-1"}

        def frames():
            nonlocal elapsed
            yield {"id": 3, "method": "session/request_permission",
                   "params": {"sessionId": "fixture", "options": [{"kind": "reject_once", "optionId": "no-1"}]}}
            elapsed = delay
            waiting = self.call(path="/" + job["job_id"])
            self.assertEqual(waiting["state"], "waiting_input")
            if action == "stop":
                stopping.set()
            elif action == "cancel":
                self.change(waiting, "cancel", status=202)
            elif action == "expired":
                self.change(waiting, "input", status=409, **proof(waiting), **choice)
            else:
                self.change(waiting, "input", status=202, **proof(waiting), **choice)
            yield None
            if action in ("resume", "idle"):
                wire.send.assert_called_once_with(**selected)
                elapsed += 60 if action == "idle" else min(59, (600 - delay) / 2)
                yield None
            if action == "resume":
                yield {"method": "session/update", "params": {"sessionId": "fixture", "update": {
                    "sessionUpdate": "agent_message_chunk", "content": {"type": "text",
                    "text": '{"claims":[{"refs":["E1"],"text":"Synthetic"}],"limitations":[]}'}}}}
                yield {"id": 3, "result": {"stopReason": "end_turn"}}
            else:
                wire.send.assert_any_call(**cancel)
                if action != "idle":
                    wire.send.assert_any_call(id=3, result={"outcome": {"outcome": "cancelled"}})
                yield {"id": 3, "result": {"stopReason": "cancelled"}}

        wire.read.side_effect = frames()
        with patch("sapd_wiki.agent_jobs.acp_client.time", clock), patch.object(
                api.service, "check_continuation", wraps=api.service.check_continuation) as verify:
            result = api.acp._turn(wire, "fixture", attempt, api.service, stopping)
        if action in ("resume", "idle"):
            verify.assert_called_once_with(attempt, ACP, {"id": "fixture"})
        else:
            verify.assert_not_called()
        api.service.finish(attempt, *result)
        expected = "pending_review" if action == "resume" else "cancelled"
        self.assertEqual(self.call(path="/" + job["job_id"])["state"], expected)

    def test_acp_permission_pauses_only_the_idle_clock_and_restarts_it_after_answer(self):
        self.boot(acp_scenario="permission", start_runner=False)
        for delay in (45, 60, 65, 599):
            with self.subTest(delay=delay):
                self._permission_turn(delay, "resume")
        self._permission_turn(65, "idle")

    def test_acp_wait_cannot_extend_approval_or_ignore_cancel_or_shutdown(self):
        self.boot(acp_scenario="permission", start_runner=False)
        for delay, action in ((65, "cancel"), (65, "stop"), (600, "expired"), (601, "expired")):
            with self.subTest(delay=delay, action=action):
                self._permission_turn(delay, action)
        self.assertEqual(self.api.acp.denials, 0)

    def test_acp_expiry_after_decision_does_not_authorize_a_reply(self):
        api = self.boot(acp_scenario="permission", start_runner=False)
        job = self.approve(self.prepare(ACP))
        attempt = api.service.claim(ACP)
        remote = {"id": "fixture"}
        api.service.bind(attempt, remote)
        choice = {"choice": "reject_once", "option_id": "only"}
        api.service.waiting(attempt, "permission", [choice])
        waiting = self.wait(job, "waiting_input")
        self.change(waiting, "input", status=202, **proof(waiting), **choice)
        self.assertEqual(api.service.check_continuation(attempt, ACP, remote), choice)
        api.service.clock = lambda: time.time() + 700
        with self.assertRaisesRegex(JobError, "EXPIRED"):
            api.service.check_continuation(attempt, ACP, remote)
        self.assertEqual(api.acp.denials, 0)

    def test_changed_authorized_alias_cannot_reserve_a_supplement(self):
        api = self.boot(a2a_scenario="input", start_runner=False)
        job = self.approve(self.prepare(A2A))
        attempt = api.service.claim(A2A)
        api.service.bind(attempt, {"id": "fixture", "context": "bound"})
        option = {"choice": "provide", "input_id": "E1"}
        api.service.waiting(attempt, "evidence", [option])
        waiting = self.wait(job, "waiting_input")
        self.change(waiting, "input", status=202, **proof(waiting), **option)
        with api.service.store.transaction() as db:
            db.execute("UPDATE jobs SET doc=json_set(doc, '$.answer.input_id', 'E2') WHERE id=?",
                       (job["job_id"],))
        with self.assertRaises(ProtocolViolation):
            api.service.reserve_supplement(attempt)
        self.assertEqual(api.peer.counts["send"], 0)
