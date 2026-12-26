"""Run with the project's MCP environment. Tests use only owned loopback ports and fixtures."""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import tempfile
import time
import unittest

from sapd_wiki.agent_jobs.api import build_isolated_agent_api
from sapd_wiki.agent_jobs.loopback_peer import LoopbackPeer
from sapd_wiki.agent_jobs.models import ACP, A2A, JobError, ROOT, uid

HOST = "127.0.0.1:41002"
HEADERS = {"Host": HOST, "Origin": "http://" + HOST, "X-SAPD-Session-Token": "fixture-session",
           "Content-Type": "application/json"}


class JobTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.api = None

    def boot(self, **opts):
        if self.api:
            self.api.close()
        self.api = build_isolated_agent_api(self.root, expected_host=HOST, session_token="fixture-session", **opts)
        self.addCleanup(self.api.close)
        return self.api

    def call(self, data=None, path="", *, status=200, headers=HEADERS):
        body = json.dumps(data).encode() if data is not None else b""
        code, resp = self.api.dispatch("POST" if data is not None else "GET", ROOT + path, headers, body)
        self.assertEqual(code, status, resp)
        return resp.get("data", resp.get("error"))

    def payload(self, target=ACP, **extra):
        return {"request_id": uid(), "operation": "draft", "target_profile_id": target,
                "knowledge_version": self.api.knowledge_version, "refs": self.api.fixture_info["refs"], **extra}

    def prepare(self, target=ACP, **extra):
        return self.call(self.payload(target, **extra), status=201)

    def change(self, job, action, status=200, **extra):
        return self.call({"request_id": uid(), "expected_revision": job["revision"], **extra},
                         "/" + job["job_id"] + "/" + action, status=status)

    def approve(self, job):
        return self.change(job, "approve", status=202, manifest_sha256=job["manifest_sha256"])

    def wait(self, job, state, timeout=6):
        end = time.monotonic() + timeout
        while time.monotonic() < end:
            current = self.call(path="/" + job["job_id"])
            if current["state"] == state:
                return current
            time.sleep(.03)
        self.fail((state, current["state"], current["events"], self.api.runner.errors))

    def test_second_host_cannot_fence_an_active_worker(self):
        first = self.boot(start_runner=False)
        with self.assertRaisesRegex(RuntimeError, "already in use"):
            build_isolated_agent_api(self.root, expected_host=HOST, session_token="another-session")
        self.assertEqual(self.prepare()["state"], "awaiting_approval")
        first.close()
        self.boot()
        self.assertEqual(self.prepare()["state"], "awaiting_approval")

    def test_session_closed_fields_and_sources(self):
        api = self.boot()
        payload = self.payload()
        self.call(payload, headers={}, status=403)
        self.call(payload, headers={**HEADERS, "Origin": "http://example.invalid"}, status=403)
        self.call(payload, headers={**HEADERS, "X-SAPD-Session-Token": ""}, status=401)
        self.call(payload, headers={**HEADERS, "Content-Type": "text/plain"}, status=415)
        self.call({**payload, "owner": "other"}, status=400)
        self.call({**payload, "target_profile_id": "other"}, status=403)
        self.call({**payload, "knowledge_version": "stale"}, status=409)
        self.call({**payload, "refs": [{"canonical_ref": "fixture://missing"}]}, status=404)
        self.call({**payload, "refs": payload["refs"] * 2}, status=409)
        self.call({**payload, "refs": [{"canonical_ref": "fixture://objects/public-b"}]}, status=422)
        self.call({**payload, "refs": [{**payload["refs"][0], "source_ref": "x"}]}, status=404)
        self.assertEqual(api.dispatch("POST", ROOT, HEADERS, b'{"a":1,"a":2}')[0], 400)
        self.assertEqual(api.dispatch("POST", ROOT, HEADERS, b"x" * 32769)[0], 413)
        job = self.call(payload, status=201)
        self.assertEqual(job["sources"][0]["location"], "Controls!C2")
        for forbidden in ("fixture://", "/private/", "never expose", "fixture-session", "raw value"):
            self.assertNotIn(forbidden, json.dumps(job["preview"]))
        with self.assertRaises(JobError) as not_found:
            api.service.get("other", job["job_id"])
        self.assertEqual(not_found.exception.status, 404)
        self.call(path="/" + job["job_id"], status=401, headers={"Host": HOST})
        self.assertEqual(api.acp.launches, 0)
        self.assertEqual(sum(api.peer.counts.values()), 0)

    def test_approval_binding_idempotency_expiry_and_pre_dispatch_cancel(self):
        api = self.boot(start_runner=False)
        job = self.prepare()
        self.change(job, "approve", status=409, manifest_sha256="0" * 64)
        original = api.service.profiles[ACP]["version"]
        api.service.profiles[ACP]["version"] = "edited"
        self.change(job, "approve", status=409, manifest_sha256=job["manifest_sha256"])
        api.service.profiles[ACP]["version"] = original
        request = {"request_id": uid(), "expected_revision": 1, "manifest_sha256": job["manifest_sha256"]}
        path = "/" + job["job_id"] + "/approve"
        with ThreadPoolExecutor(4) as pool:
            receipts = list(pool.map(lambda _: self.call(request, path, status=202), range(4)))
        self.assertTrue(all(value == receipts[0] for value in receipts))
        self.call({**request, "expected_revision": 2}, path, status=409)
        self.change(job, "cancel", status=409)
        cancelled = self.change(receipts[0], "cancel")
        self.assertEqual(cancelled["state"], "cancelled")
        self.assertIsNone(api.service.claim(ACP))
        second = self.prepare()
        api.service.clock = lambda: time.time() + 620
        self.change(second, "approve", status=409, manifest_sha256=second["manifest_sha256"])
        self.assertEqual(api.acp.launches, 0)

    def test_acp_and_a2a_independent_authorization_and_human_review(self):
        api = self.boot()
        job = self.wait(self.approve(self.prepare()), "pending_review")
        self.assertEqual((api.acp.launches, api.acp.denials), (1, 1))
        self.assertNotIn("discard-this", json.dumps(job))
        self.assertIn(api.acp.isolation, ("seatbelt", "fixture"))
        child = self.prepare(A2A, operation="review", parent_job_id=job["job_id"])
        self.assertEqual(job["result"], child["preview"]["draft"])
        self.assertEqual(api.peer.counts["send"], 0)
        review = self.wait(self.approve(child), "pending_review")
        self.assertEqual(api.peer.counts["send"], 1)
        self.change(job, "review", result_sha256="bad", decision="accept_draft", status=409)
        self.change(review, "review", result_sha256=review["result_sha256"], decision="reject")
        accepted = self.change(job, "review", result_sha256=job["result_sha256"], decision="accept_draft")
        self.assertEqual(accepted["state"], "accepted_draft")
        self.assertFalse(accepted["allowed_actions"])
        page = self.call(path=f"/{job['job_id']}?after_seq=2")["events"]
        self.assertEqual([row["seq"] for row in page["items"]], list(range(3, page["next_after"] + 1)))
        self.assertFalse(api.runner.errors)

    def test_permission_requires_pending_binding_and_can_be_cancelled(self):
        api = self.boot(acp_scenario="permission")
        job = self.wait(self.approve(self.prepare()), "waiting_input")
        fields = {k: job["pending"][k] for k in ("attempt_id", "pending_id", "pending_digest")}
        self.change(job, "input", status=403, **fields, choice="allow_once", option_id="yes-1")
        self.change(job, "input", status=409, **{**fields, "pending_digest": "stale"},
                    choice="reject_once", option_id="no-1")
        self.wait(self.change(job, "cancel", status=202), "cancelled")
        self.assertEqual(api.acp.cancellations, 1)
        self.assertFalse(api.runner.errors)

    def test_normal_cancel_and_late_results(self):
        for scenario, final in (("hold", "cancelled"), ("late", "quarantined")):
            with self.subTest(scenario=scenario):
                self.boot(acp_scenario=scenario, a2a_scenario=scenario)
                for target in (ACP, A2A):
                    job = self.wait(self.approve(self.prepare(target)), "running")
                    self.wait(self.change(job, "cancel", status=202), final)
                self.assertEqual(self.api.peer.counts["cancel"], 1)
                self.assertGreater(self.api.peer.counts["get"], 0)

    def test_recovery_queued_and_unbound_dispatch_no_replay(self):
        api = self.boot(start_runner=False)
        first = self.approve(self.prepare())
        reserved = api.service.claim(ACP)
        second = self.approve(self.prepare())
        api = self.boot()
        self.wait(first, "unknown")
        self.wait(second, "pending_review")
        self.assertEqual(api.acp.launches, 1)
        with self.assertRaises(JobError):
            api.service.finish(reserved, "cancelled", "STALE")
        self.assertEqual(self.wait(first, "unknown")["events"]["items"][-1]["reason_code"],
                         "RECOVERY_READ_ONLY")

    def test_unknown_peer_held_across_restart_only_reads_known_task(self):
        peer = LoopbackPeer("hold")
        self.addCleanup(peer.close)
        api = self.boot(peer=peer)
        job = self.wait(self.approve(self.prepare(A2A)), "running")
        api.close()
        peer.complete()
        self.boot(peer=peer)
        self.wait(job, "pending_review")
        self.assertEqual(peer.counts["send"], 1)
        self.assertGreaterEqual(peer.counts["get"], 1)

    def test_unacknowledged_delivery_never_replays_or_changes_destination(self):
        api = self.boot(acp_scenario="drop", a2a_scenario="drop")
        jobs = [self.wait(self.approve(self.prepare(target)), "unknown") for target in (ACP, A2A)]
        self.assertEqual(api.peer.counts["send"], 1)
        self.assertEqual(api.acp.launches, 1)
        api = self.boot()
        for job in jobs:
            self.assertFalse(self.wait(job, "unknown")["allowed_actions"])
        self.assertEqual(api.acp.launches + api.peer.counts["send"], 0)

    def test_a2a_input_reuses_only_approved_alias_with_a_distinct_message(self):
        self.boot(a2a_scenario="input")
        job = self.wait(self.approve(self.prepare(A2A)), "waiting_input")
        fields = {k: job["pending"][k] for k in ("attempt_id", "pending_id", "pending_digest")}
        self.change(job, "input", status=403, **fields, choice="provide", input_id="E2")
        self.change(job, "input", status=202, **fields, choice="provide", input_id="E1")
        self.wait(job, "pending_review")
        self.assertEqual(self.api.peer.counts["send"], 2)

    def test_a2a_never_accepts_raw_auth_or_forged_receipts(self):
        self.boot(a2a_scenario="auth")
        job = self.wait(self.approve(self.prepare(A2A)), "waiting_auth")
        fields = {k: job["pending"][k] for k in ("attempt_id", "pending_id", "pending_digest")}
        self.change(job, "input", status=403, **fields, choice="authenticated", host_receipt_id="forged")
        self.change(job, "input", status=400, **fields, choice="authenticated", token="forbidden")
        self.wait(self.change(job, "cancel", status=202), "cancelled")

    def test_card_bad_results_and_direct_mode(self):
        for scenario in ("bad_card", "bad_context", "bad_state", "bad_ref", "attachment", "direct"):
            with self.subTest(scenario=scenario):
                api = self.boot(a2a_scenario=scenario)
                job = self.approve(self.prepare(A2A))
                self.wait(job, "pending_review" if scenario == "direct" else "quarantined")
                self.assertEqual(api.peer.counts["send"], int(scenario != "bad_card"))
                self.assertFalse(api.runner.errors)
