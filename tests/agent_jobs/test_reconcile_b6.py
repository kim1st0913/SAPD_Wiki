"""Local peer failures and human review. Never submit an existing task twice."""

from concurrent.futures import ThreadPoolExecutor
import time
import unittest

from sapd_wiki.agent_jobs.models import A2A, ACP, JobError, uid
from tests.agent_jobs import test_jobs


class ReconcileTests(unittest.TestCase):
    setUp = test_jobs.JobTests.setUp
    boot = test_jobs.JobTests.boot
    call = test_jobs.JobTests.call
    payload = test_jobs.JobTests.payload
    prepare = test_jobs.JobTests.prepare
    change = test_jobs.JobTests.change
    approve = test_jobs.JobTests.approve
    wait = test_jobs.JobTests.wait

    def interrupted(self):
        self.boot(a2a_scenario="read_drop")
        job = self.wait(self.approve(self.prepare(A2A)), "unknown")
        self.assertEqual(job["allowed_actions"], ["reconcile"])
        self.assertEqual((self.api.peer.counts["send"], self.api.peer.counts["get"]), (1, 3))
        return job

    def test_lookup_idempotent_and_still_requires_human_review(self):
        job = self.interrupted()
        self.change(job, "reconcile", status=400, task_id="foreign")
        self.api.peer.complete()
        request = {"request_id": uid(), "expected_revision": job["revision"]}
        path = "/" + job["job_id"] + "/reconcile"
        with ThreadPoolExecutor(4) as pool:
            replies = list(pool.map(lambda _: self.call(request, path, status=202), range(4)))
        self.assertTrue(all(row == replies[0] for row in replies))
        self.assertEqual(replies[0]["state"], "reconcile_queued")
        self.change(job, "reconcile", status=409)
        draft = self.wait(job, "pending_review")
        self.assertEqual((self.api.peer.counts["send"], self.api.peer.counts["get"]), (1, 4))
        self.assertEqual(len(self.api.peer.tasks), 1)
        reasons = [event["reason_code"] for event in draft["events"]["items"]]
        for reason in ("LOOKUP_REQUESTED", "LOOKUP_STARTED"):
            self.assertEqual(reasons.count(reason), 1)
        self.assertIn("review", draft["allowed_actions"])
        self.change(draft, "reconcile", status=409)
        self.change(draft, "review", decision="accept_draft", result_sha256="old", status=409)
        kept = self.change(draft, "review", decision="accept_draft", result_sha256=draft["result_sha256"])
        self.assertEqual(kept["state"], "accepted_draft")
        self.assertFalse(self.api.runner.errors)

    def test_unbound_delivery_is_not_a_lookup_handle(self):
        self.boot(a2a_scenario="drop")
        job = self.wait(self.approve(self.prepare(A2A)), "unknown")
        self.assertEqual(job["allowed_actions"], [])
        self.change(job, "reconcile", status=409)
        self.assertEqual((self.api.peer.counts["send"], self.api.peer.counts["get"]), (1, 0))
        self.change(self.prepare(ACP), "reconcile", status=409)
        self.assertEqual(self.api.acp.launches, 0)

    def test_expired_or_damaged_lookup_never_contacts_the_peer(self):
        job = self.interrupted()
        counts = dict(self.api.peer.counts)
        self.api.service.clock = lambda: time.time() + 700
        self.change(job, "reconcile", status=409)
        self.assertEqual(self.call(path="/" + job["job_id"])["blocked_reason"], "EXPIRED")
        self.api.service.clock = time.time
        with self.api.service.store.transaction() as db:
            db.execute("UPDATE dispatch SET context='changed' WHERE id=?", (job["job_id"],))
        self.change(job, "reconcile", status=409)
        self.assertFalse(self.call(path="/" + job["job_id"])["allowed_actions"])
        self.assertEqual(self.api.peer.counts, counts)

    def test_restart_fences_lookup_without_a_second_delivery(self):
        job = self.interrupted()
        # Stop the dispatch thread only. The same peer still holds the task.
        self.api.runner.close()
        service = self.api.service
        self.change(job, "reconcile", status=202)
        stale = service.claim(A2A)
        self.assertIn("_reconcile_revision", stale)
        new, = service.recover()
        with self.assertRaises(JobError):
            service.reconciliation_target(stale)
        self.assertEqual(service.reconciliation_target(new), new["remote"])
        self.assertIsNone(service.claim(A2A))
        self.assertEqual(self.api.peer.counts["send"], 1)

    def test_new_recipient_cannot_extend_origin_authorization(self):
        self.boot()
        draft = self.wait(self.approve(self.prepare(ACP)), "pending_review")
        review = dict(operation="review", parent_job_id=draft["job_id"])
        preview = self.prepare(A2A, **review)
        profile = self.api.service.profiles[ACP]
        original = profile["version"]
        profile["version"] = "changed"
        self.call(self.payload(A2A, **review), status=409)
        self.change(preview, "approve", status=409, manifest_sha256=preview["manifest_sha256"])
        self.assertEqual(self.call(path="/" + preview["job_id"])["blocked_reason"], "PARENT_CHANGED")
        profile["version"] = original
        self.api.service.clock = lambda: time.time() + 700
        self.call(self.payload(A2A, **review), status=409)
        self.assertEqual(self.api.peer.counts["send"], 0)
