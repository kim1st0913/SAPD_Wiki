"""Real local journal, interrupted process and synthetic protocol peers only."""

import json
from pathlib import Path
import subprocess
import sys
import unittest

from sapd_wiki.agent_jobs.loopback_peer import LoopbackPeer
from sapd_wiki.agent_jobs.models import A2A, ACP, JobError, ROOT
from tests.agent_jobs import test_jobs


def proof(job):
    return {k: job["pending"][k] for k in ("attempt_id", "pending_id", "pending_digest")}


class ResumeTests(unittest.TestCase):
    setUp = test_jobs.JobTests.setUp
    boot = test_jobs.JobTests.boot
    call = test_jobs.JobTests.call
    payload = test_jobs.JobTests.payload
    prepare = test_jobs.JobTests.prepare
    change = test_jobs.JobTests.change
    approve = test_jobs.JobTests.approve
    wait = test_jobs.JobTests.wait

    def restart(self, scenario, state):
        self.peer = LoopbackPeer(scenario)
        self.addCleanup(self.peer.close)
        self.boot(peer=self.peer)
        before = self.wait(self.approve(self.prepare(A2A)), state)
        self.boot(peer=self.peer)
        after = self.wait(before, state)
        self.assertIn("PEER_REATTACHED", [e["reason_code"] for e in after["events"]["items"]])
        self.assertEqual(self.peer.counts["send"], 1)
        return before, after

    def test_reattach_only_new_choice_resumes_same_task(self):
        before, current = self.restart("input", "waiting_input")
        self.assertEqual(proof(current)["attempt_id"], proof(before)["attempt_id"])
        self.assertNotEqual(proof(current)["pending_id"], proof(before)["pending_id"])
        self.change(current, "input", status=409, **proof(before), choice="provide", input_id="E1")
        self.change(current, "input", status=403, **proof(current), choice="provide", input_id="E2")
        self.change(current, "input", status=400, **proof(current), choice="provide", input_id="E1",
                    text="outside scope")
        self.assertEqual(self.peer.counts["send"], 1)
        self.change(current, "input", status=202, **proof(current), choice="provide", input_id="E1")
        draft = self.wait(current, "pending_review")
        self.assertEqual((len(self.peer.tasks), self.peer.counts["send"]), (1, 2))
        child = self.prepare(ACP, operation="review", parent_job_id=draft["job_id"])
        self.assertEqual(child["preview"]["draft"], draft["result"])
        self.assertEqual(self.api.acp.launches, 0)
        self.wait(self.approve(child), "pending_review")
        self.assertEqual(self.api.acp.launches, 1)

    def test_working_and_auth_allow_cancel_not_credential_handoff(self):
        for scenario, state in (("hold", "running"), ("auth", "waiting_auth")):
            with self.subTest(scenario=scenario):
                _, job = self.restart(scenario, state)
                if scenario == "auth":
                    self.assertEqual(job["allowed_actions"], ["cancel"])
                    self.change(job, "input", status=403, **proof(job),
                                choice="authenticated", host_receipt_id="forged")
                self.wait(self.change(job, "cancel", status=202), "cancelled")
                self.assertEqual((self.peer.counts["send"], self.peer.counts["cancel"]), (1, 1))

    def test_corrupt_pending_choice_cannot_extend_evidence(self):
        _, job = self.restart("input", "waiting_input")
        with self.api.service.store.transaction() as db:
            db.execute("UPDATE jobs SET doc=json_set(doc, '$.pending.options[0].input_id', 'E2') WHERE id=?",
                       (job["job_id"],))
        self.change(job, "input", status=409, **proof(job), choice="provide", input_id="E2")
        self.assertEqual(self.peer.counts["send"], 1)

    def test_reconcile_ticket_expires_on_reattach(self):
        peer = LoopbackPeer("hold")
        self.addCleanup(peer.close)
        api = self.boot(peer=peer, start_runner=False)
        self.approve(self.prepare(A2A))
        attempt = api.service.claim(A2A)
        adapter = api.runner.adapters[A2A]
        reply = adapter._send(attempt["message_id"], attempt["manifest"]["preview"])
        remote = adapter._identity(reply["task"])
        api.service.bind(attempt, remote)
        ticket, = api.service.recover()
        api.service.reattach(ticket, remote, needs_input=False)
        for stale in (attempt, ticket):
            with self.assertRaises(JobError):
                api.service.finish(stale, "failed", "STALE")
        self.assertEqual(peer.counts["send"], 1)

    def test_corrupt_parent_or_receipt_cannot_authorize_review_or_acceptance(self):
        self.boot()
        for stmt in ("UPDATE jobs SET doc=json_set(doc, '$.result.claims[0].text', 'changed') WHERE id=?",
                     "UPDATE dispatch SET message='changed' WHERE id=?"):
            job = self.wait(self.approve(self.prepare()), "pending_review")
            with self.api.service.store.transaction() as db:
                db.execute(stmt, (job["job_id"],))
            self.call(self.payload(A2A, operation="review", parent_job_id=job["job_id"]), status=409)
            self.change(job, "review", result_sha256=job["result_sha256"], decision="accept_draft", status=409)
        self.assertEqual(self.api.peer.counts["send"], 0)

    def test_owner_scoped_recent_page_is_bounded_read_only_and_content_free(self):
        api = self.boot(start_runner=False)
        jobs = [self.prepare()["job_id"] for _ in range(26)]
        _, foreign = api.service.change("other", "prepare", None, self.payload())
        first = self.call(path="/recent")
        self.assertEqual([r["job_id"] for r in first["items"]], jobs[:0:-1])
        self.assertEqual(first["next_before"], jobs[1])
        self.assertTrue(all(set(r) == {"job_id", "operation", "target_profile_id", "state", "revision"}
                            for r in first["items"]))
        self.prepare()
        second = self.call(path="/recent?before=" + first["next_before"])
        self.assertEqual([r["job_id"] for r in second["items"]], jobs[:1])
        self.assertIsNone(second["next_before"])
        self.call(path="/recent?before=" + foreign["job_id"], status=404)
        for query in ("?owner=other", "?before=invalid", "?before=" + jobs[0] + "&limit=100"):
            self.call(path="/recent" + query, status=400)
        self.call(path="/recent", headers={"Host": test_jobs.HOST}, status=401)
        self.call(path="/recent", headers={**test_jobs.HEADERS, "Origin": "http://other.invalid"}, status=403)
        self.call({}, "/recent", status=405)
        self.assertEqual(api.dispatch("GET", ROOT + "/recent", test_jobs.HEADERS, b"{}")[0], 400)
        self.assertFalse(api.acp.launches or sum(api.peer.counts.values()))

    def test_abrupt_host_exit_preserves_queue_and_never_replays_reserved_acp(self):
        # The child dies without closing its host lock or running shutdown hooks.
        code = """
import sys, os, json
from pathlib import Path
sys.path[:0] = [str(Path.cwd()), str(Path.cwd() / 'src')]
from tests.agent_jobs.test_jobs import ACP, JobTests
host = JobTests()
host.api, host.root = None, Path(sys.argv[1])
host.boot(start_runner=False)
first = host.approve(host.prepare())
host.api.service.claim(ACP)
second = host.approve(host.prepare())
print(json.dumps([first['job_id'], second['job_id']]), flush=True)
os._exit(23)
"""
        run = subprocess.run([sys.executable, "-IB", "-c", code, str(self.root)], timeout=12,
                             cwd=Path(__file__).resolve().parents[2], text=True, capture_output=True)
        self.assertEqual(run.returncode, 23, run.stderr)
        first, second = json.loads(run.stdout)
        api = self.boot()
        jobs = {j["job_id"]: j for j in self.call(path="/recent")["items"]}
        self.wait(jobs[first], "unknown")
        self.wait(jobs[second], "pending_review")
        self.assertEqual(api.acp.launches, 1)
