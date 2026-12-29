"""Exercise only synthetic jobs through the isolated API and its private journal."""

from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import sys
import time
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / "src"), str(ROOT)]
from sapd_wiki.agent_jobs.loopback_peer import LoopbackPeer
from sapd_wiki.agent_jobs.models import A2A, ACP, uid
from tests.agent_jobs import test_jobs
from tests.agent_jobs.test_resume_b4 import proof


class RetryTests(unittest.TestCase):
    setUp = test_jobs.JobTests.setUp
    boot = test_jobs.JobTests.boot
    call = test_jobs.JobTests.call
    payload = test_jobs.JobTests.payload
    prepare = test_jobs.JobTests.prepare
    change = test_jobs.JobTests.change
    approve = test_jobs.JobTests.approve
    wait = test_jobs.JobTests.wait

    def retry(self, job, status=201, **fields):
        return self.change(job, "retry", status=status, **{"manifest_sha256": job["manifest_sha256"], **fields})

    def test_expired_preview_needs_new_id_and_fresh_consent(self):
        api = self.boot(start_runner=False)
        api.service.clock = lambda: 1000
        job = self.prepare()
        api.service.clock = lambda: 1599.99
        self.retry(job, 409)
        api.service.clock = lambda: 1600
        self.retry(job, 409, manifest_sha256="wrong")
        self.retry(job, 400, target_profile_id=A2A)
        self.change(job, "approve", status=409, manifest_sha256=job["manifest_sha256"])
        self.assertIn("retry", self.wait(job, "awaiting_approval")["allowed_actions"])
        key = uid()
        with ThreadPoolExecutor(3) as pool:
            replies = list(pool.map(lambda _: self.retry(job, request_id=key), range(3)))
        current = replies[0]
        self.assertTrue(all(r == current for r in replies))
        self.assertEqual(len(self.call(path="/recent")["items"]), 2)
        self.assertEqual(current["state"], "awaiting_approval")
        self.assertEqual(current["preview"], job["preview"])
        self.assertNotEqual(current["manifest_sha256"], job["manifest_sha256"])
        self.assertEqual(current["retry_of_job_id"], job["job_id"])
        expired = self.wait(job, "expired")
        self.assertEqual(expired["retry_job_id"], current["job_id"])
        self.retry(job, 409)
        self.retry(expired, 409)
        self.assertIsNone(api.service.claim(ACP))
        self.change(current, "approve", status=409, manifest_sha256=job["manifest_sha256"])
        self.approve(current)
        self.assertEqual(api.service.claim(ACP)["job_id"], current["job_id"])
        self.assertEqual(api.acp.launches, 0)

    def test_queued_expiry_and_failure_before_dispatch_do_not_transfer_approval(self):
        api = self.boot(start_runner=False)
        api.service.clock = lambda: 1000
        first, second = [self.approve(self.prepare()) for _ in range(2)]
        api.service.clock = lambda: 1601
        self.assertIsNone(api.service.claim(ACP))
        failed = self.wait(first, "failed")
        self.assertEqual(failed["events"]["items"][-1]["reason_code"], "EXPIRED")
        for source in (failed, second):
            with self.subTest(state=source["state"]):
                child = self.retry(source)
                self.assertEqual(child["state"], "awaiting_approval")
                self.assertEqual(self.wait(source, "expired")["allowed_actions"], [])
        self.assertIsNone(api.service.claim(ACP))
        with api.service.store.transaction() as db:
            self.assertEqual(db.execute("SELECT count(*) FROM approvals").fetchone()[0], 2)
            self.assertFalse(db.execute("SELECT * FROM dispatch").fetchall())

    def test_claim_expiring_during_evidence_check_can_only_retry_with_fresh_approval(self):
        api = self.boot(start_runner=False)
        service = api.service
        service.clock = lambda: 1000
        queued = self.approve(self.prepare())
        service.clock = lambda: 1599.99
        resolve = service.evidence.resolve

        def finish_at_deadline(*args):
            sources = resolve(*args)
            service.clock = lambda: 1600
            return sources

        with patch.object(service.evidence, "resolve", side_effect=finish_at_deadline) as checked:
            self.assertIsNone(service.claim(ACP))
            checked.assert_called_once()
        failed = self.wait(queued, "failed")
        self.assertEqual(failed["events"]["items"][-1]["reason_code"], "EXPIRED")
        self.assertEqual(failed["allowed_actions"], ["retry"])
        replacement = self.retry(failed)
        self.assertEqual(replacement["state"], "awaiting_approval")
        self.assertIsNone(service.claim(ACP))
        with service.store.transaction() as db:
            row, = db.execute("SELECT id, consumed_by FROM approvals").fetchall()
            self.assertEqual(tuple(row), (queued["job_id"], None))
            self.assertFalse(db.execute("SELECT * FROM dispatch").fetchall())
        self.approve(replacement)
        self.assertEqual(service.claim(ACP)["job_id"], replacement["job_id"])

    def test_claim_rejects_mismatched_approval_deadline_without_reserving_dispatch(self):
        api = self.boot(start_runner=False)
        service = api.service
        service.clock = lambda: 1000
        queued = self.approve(self.prepare())
        with service.store.transaction() as db:
            db.execute("UPDATE approvals SET expires_at=1601 WHERE id=?", (queued["job_id"],))
        service.clock = lambda: 1599.99
        self.assertIsNone(service.claim(ACP))
        failed = self.wait(queued, "failed")
        self.assertEqual(failed["events"]["items"][-1]["reason_code"], "APPROVAL_MISSING")
        service.clock = lambda: 1600
        self.retry(failed, 409)
        with service.store.transaction() as db:
            self.assertIsNone(db.execute("SELECT consumed_by FROM approvals").fetchone()[0])
            self.assertFalse(db.execute("SELECT * FROM dispatch").fetchall())

    def test_retry_rejects_reserved_cancelled_stale_or_foreign_work(self):
        api = self.boot(start_runner=False)
        reserved = self.approve(self.prepare())
        api.service.claim(ACP)
        cancelled = self.change(self.prepare(), "cancel")
        other = self.prepare(A2A)
        stale = self.prepare()
        api.service.clock = lambda: time.time() + 700
        for old in (self.wait(reserved, "dispatching"), cancelled, other):
            self.retry(old, 409)
        api.service.profiles[ACP]["version"] = "changed"
        self.retry(stale, 409)
        self.assertEqual(len(self.call(path="/recent")["items"]), 4)
        self.assertFalse(api.acp.launches or sum(api.peer.counts.values()))

    def test_lost_supplement_ack_never_resends_even_with_stale_input_or_reopen(self):
        peer = LoopbackPeer("supplement_drop")
        self.addCleanup(peer.close)
        self.boot(peer=peer)
        waiting = self.wait(self.approve(self.prepare(A2A)), "waiting_input")
        choice = dict(request_id=uid(), **proof(waiting), choice="provide", input_id="E1")
        receipt = self.change(waiting, "input", status=202, **choice)
        lost = self.wait(waiting, "unknown")
        key = uid()
        queued = self.change(lost, "reconcile", status=202, request_id=key)
        stale = self.wait(lost, "unknown")
        self.assertEqual(stale["allowed_actions"], ["reconcile"])
        self.assertIsNone(stale["pending"])
        self.assertEqual(queued, self.change(lost, "reconcile", status=202, request_id=key))
        self.change(stale, "input", status=409, **{**choice, "request_id": uid()})
        self.assertEqual((peer.counts["send"], peer.counts["get"]), (2, 1))
        self.boot(peer=peer)
        done = self.wait(stale, "pending_review")
        self.assertEqual(self.change(waiting, "input", status=202, **choice), receipt)
        self.assertEqual(self.change(lost, "reconcile", status=202, request_id=key), queued)
        self.assertEqual((len(peer.tasks), peer.counts["send"], peer.counts["get"]), (1, 2, 2))
        self.assertEqual(self.wait(done, "pending_review")["revision"], done["revision"])
        with self.api.service.store.transaction() as db:
            self.assertEqual(db.execute("SELECT count(*) FROM dispatch").fetchone()[0], 1)

    def test_no_handle_repeated_recovery_has_one_terminal_observation(self):
        self.boot(a2a_scenario="drop")
        lost = self.wait(self.approve(self.prepare(A2A)), "unknown")
        self.boot()
        first = self.wait(lost, "unknown")
        self.boot()
        second = self.wait(lost, "unknown")
        self.assertEqual(first, second)
        self.assertEqual(sum(self.api.peer.counts.values()), 0)


if __name__ == "__main__":
    unittest.main()
