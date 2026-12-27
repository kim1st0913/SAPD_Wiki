"""Exercise the browser lab's real HTTP entry and journal across abrupt host exit."""
from __future__ import annotations

from contextlib import closing
from http.client import HTTPConnection
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import unittest
from urllib.parse import urlsplit
from uuid import uuid4

from sapd_wiki.agent_jobs.models import A2A, ACP, ROOT


class BrowserHostTests(unittest.TestCase):
    def setUp(self):
        home = tempfile.TemporaryDirectory(prefix="sapd-journal-")
        self.addCleanup(home.cleanup)
        script = Path(__file__).resolve().parents[2] / "scripts" / "agent_lab" / "serve.py"
        self.command = [sys.executable, "-IB", script, "--root", Path(home.name) / "journal",
                        "--acp-scenario", "permission", "--a2a-scenario", "input"]
        env = {"HOME": home.name, "TMPDIR": home.name, "PATH": os.defpath, "LANG": "C"}
        if os.name == "nt":
            env["SYSTEMROOT"] = os.environ["SYSTEMROOT"]
        self.options = dict(cwd=home.name, env=env, stdin=subprocess.DEVNULL, text=True)
        self.boot()

    @staticmethod
    def stop(proc):
        if proc.poll() is None:
            proc.terminate()
            proc.wait(timeout=10)
        proc.stdout.close()

    def boot(self):
        self.proc = subprocess.Popen(self.command, stdout=subprocess.PIPE, **self.options)
        self.addCleanup(self.stop, self.proc)
        receipt = json.loads(self.proc.stdout.readline())
        self.assertEqual(set(receipt), {"url", "retained"})
        self.assertTrue(receipt["retained"])
        self.endpoint = urlsplit(receipt["url"])
        self.assertEqual((self.endpoint.hostname, self.endpoint.path), ("127.0.0.1", "/agent-lab/"))
        self.assertNotIn(self.endpoint.port, [5173, 28774, 28775, 28776])
        self.token = ""
        auth = self.http("/api/v1/health")["auth"]
        self.assertEqual(auth["header"], "X-SAPD-Session-Token")
        self.token = auth["session_token"]
        self.sample = self.http("/agent-lab/sample.json")

    def http(self, path, body=None, status=200, **headers):
        headers.setdefault("X-SAPD-Session-Token", self.token)
        if body is not None:
            headers.setdefault("Origin", "http://" + self.endpoint.netloc)
            headers["Content-Type"] = "application/json"
        with closing(HTTPConnection(self.endpoint.hostname, self.endpoint.port, timeout=4)) as conn:
            conn.request("GET" if body is None else "POST", path,
                         json.dumps(body) if body is not None else None, headers)
            reply = conn.getresponse()
            raw = reply.read()
            self.assertEqual(reply.status, status, raw)
            if reply.getheader("Content-Type", "").startswith("application/json"):
                return json.loads(raw)
            return raw

    def preview(self, target):
        return self.http(ROOT, dict(request_id=uuid4().hex, target_profile_id=target, operation="draft",
                                    knowledge_version=self.sample["knowledge_version"], refs=self.sample["refs"]),
                         201)["data"]

    def mutate(self, job, action, status, **extra):
        result = self.http(ROOT + "/" + job["job_id"] + "/" + action,
                           dict(request_id=uuid4().hex, expected_revision=job["revision"], **extra), status)
        return result.get("data", result.get("error"))

    def approve(self, job, status=202):
        return self.mutate(job, "approve", status, manifest_sha256=job["manifest_sha256"])

    def wait(self, reference, state):
        end = time.monotonic() + 8
        while time.monotonic() < end:
            job = self.http(ROOT + "/" + reference["job_id"])["data"]
            if job["state"] == state:
                return job
            time.sleep(.05)
        self.fail((state, job["state"], job["events"]))

    def test_browser_entry_is_scoped_and_host_cannot_be_replaced(self):
        self.assertNotIn(self.token.encode(), self.http("/agent-lab/"))
        for headers in ({"Origin": "https://invalid.example"}, {"Host": "other.invalid"},
                        {"Sec-Fetch-Site": "cross-site"}):
            self.http("/api/v1/health", status=403, **headers)
        self.http("/api/v1/unknown", status=404)
        blocked = subprocess.run(self.command, **self.options, timeout=10, capture_output=True)
        self.assertNotEqual(blocked.returncode, 0)
        self.assertIn("already in use", blocked.stderr)
        self.assertFalse(blocked.stdout)
        first = self.preview(ACP)
        self.mutate(first, "cancel", 200)
        self.assertEqual(self.approve(first, 409)["code"], "REVISION_CONFLICT")
        self.assertEqual(self.wait(first, "cancelled")["allowed_actions"], [])

    def test_crash_recovers_queue_but_fences_sent_jobs_and_new_peer(self):
        acp, a2a = [self.wait(self.approve(self.preview(target)), "waiting_input") for target in (ACP, A2A)]
        queued = self.approve(self.preview(ACP))
        stale = self.preview(A2A)
        previous = self.token
        self.proc.kill()
        self.proc.wait(timeout=5)
        self.boot()
        self.assertNotEqual(previous, self.token)
        self.http(ROOT + "/recent", status=401, **{"X-SAPD-Session-Token": previous})
        self.assertEqual(len(self.http(ROOT + "/recent")["data"]["items"]), 4)
        for original in (acp, a2a):
            current = self.wait(original, "unknown")
            self.assertFalse(current["allowed_actions"] or current["pending"])
            self.assertEqual(sum(e["reason_code"] == "ATTEMPT_RESERVED" for e in current["events"]["items"]), 1)
            self.assertEqual(self.mutate(original, "cancel", 409)["code"], "REVISION_CONFLICT")
        blocked = self.wait(stale, "awaiting_approval")
        self.assertEqual((blocked["allowed_actions"], blocked["blocked_reason"]), (["cancel"], "MANIFEST_CHANGED"))
        self.assertEqual(self.approve(stale, 409)["code"], "MANIFEST_CHANGED")
        new = self.wait(queued, "waiting_input")
        self.assertEqual(sum(e["reason_code"] == "ATTEMPT_RESERVED" for e in new["events"]["items"]), 1)
        proof = {k: new["pending"][k] for k in ("attempt_id", "pending_id", "pending_digest")}
        self.mutate(new, "input", 202, **proof, choice="reject_once", option_id="no-1")
        self.assertEqual(self.mutate(new, "input", 409, **proof, choice="reject_once", option_id="no-1")["code"],
                         "REVISION_CONFLICT")
        self.wait(new, "pending_review")


if __name__ == "__main__":
    unittest.main()
