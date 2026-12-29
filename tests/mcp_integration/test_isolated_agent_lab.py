"""Check opt-in lifecycle and same-origin dispatch via both real HTTP handlers."""
from __future__ import annotations

import http.client
import json
import os
from pathlib import Path
from contextlib import closing, contextmanager
from types import SimpleNamespace
import secrets
import sys
import tempfile
import threading
import unittest
import uuid
from unittest.mock import Mock, patch

from sapd_wiki import api_server
from sapd_wiki.agent_lab import attach_isolated_lab

ROOT = Path(__file__).resolve().parents[2]
sys.path.append(str(ROOT / "scripts"))
from scripts import run_local_server as bundle  # noqa: E402
from scripts.create_user_db import DEFAULT_SCHEMA_VERSION, initialize_user_db  # noqa: E402


@contextmanager
def listener(local_bundle):
    # Both the agent lab and the maturity profile tests exercise the real
    # bundle handler, including any delivery-specific workspace projection.
    with tempfile.TemporaryDirectory(prefix="sapd-http-fixture-") as temp:
        runtime = None
        if local_bundle:
            root = Path(temp).resolve() / "Runtime"
            (root / "data/base").mkdir(parents=True)
            (root / "config").mkdir()
            (root / "config/app-config.json").write_text("{}")
            (root / "data/base/base-manifest.json").write_text(json.dumps({
                "app_version": "0.5.0", "platform": "mac-arm64",
                "base_database": {}, "user_database": {},
            }))
            initialize_user_db(root / "data/user/sapd_wiki_user.sqlite3", DEFAULT_SCHEMA_VERSION)
            runtime = bundle.BundleRuntime(root, Mock())
        with _serve(runtime) as session:
            yield session


@contextmanager
def _serve(runtime):
    token = secrets.token_urlsafe(32)
    state = {"host": "127.0.0.1"}
    handler = api_server.SapdWikiRequestHandler
    if runtime is not None:
        handler = bundle.build_handler(runtime, state, token)
    with api_server.LocalWebServer(("127.0.0.1", 0), handler) as server:
        server.sapd_session_token = token
        state["port"] = server.server_port
        worker = threading.Thread(target=server.serve_forever, kwargs={"poll_interval": 0.02})
        worker.start()
        try:
            yield server, token
        finally:
            server.shutdown()
            worker.join(timeout=3)


def request(server, path, token=None, payload=None, **headers):
    if token is not None:
        headers["X-SAPD-Session-Token"] = token
    body = None
    if payload is not None:
        body = json.dumps(payload).encode()
        headers["Content-Type"] = "application/json"
        headers.setdefault("Origin", "http://127.0.0.1:" + str(server.server_port))
    with closing(http.client.HTTPConnection(*server.server_address, timeout=8)) as connection:
        connection.request("GET" if body is None else "POST", path, body, headers)
        response = connection.getresponse()
        return response.status, response.read(), response.headers


class AgentLabTests(unittest.TestCase):
    def test_no_stable_listener_or_non_test_state(self):
        for host, port in (("127.0.0.1", 5173), ("0.0.0.0", 18569), ("127.0.0.1", 28775)):
            with self.subTest(host=host, port=port), self.assertRaises(ValueError):
                with attach_isolated_lab(SimpleNamespace(server_address=(host, port)), "token"):
                    self.fail("unexpected lab")
        with patch.dict(os.environ, {"SAPD_AGENT_JOB_LAB":"1"}):
            for memory, platform in ((False, False), (True, True)):
                args = SimpleNamespace(host="127.0.0.1", port=18569, ephemeral_user_state=memory,
                                       mcp_platform_integration=platform)
                with self.assertRaisesRegex(ValueError, "ephemeral loopback"):
                    api_server.serve(args)

    def test_web_and_local_handlers_only_route_while_attached(self):
        endpoint = "/api/v1/agent-jobs"
        for local_bundle in (False, True):
            with self.subTest(bundle=local_bundle), listener(local_bundle) as (server, token):
                self.assertEqual(request(server, endpoint, token, {})[0], 404)
                with attach_isolated_lab(server, token) as lab:
                    status, html, headers = request(server, "/agent-lab/")
                    self.assertEqual(status, 200)
                    self.assertIn(b"lab.js", html)
                    self.assertIn("frame-ancestors 'none'", headers["Content-Security-Policy"])
                    self.assertNotIn(token.encode(), html)
                    for asset in ("lab.js", "lab.css"):
                        self.assertEqual(request(server, "/agent-lab/" + asset)[0], 200)
                    self.assertEqual(request(server, "/agent-lab/sample.json")[0], 403)
                    self.assertEqual(request(server, "/agent-lab/sample.json", token, Host="invalid")[0], 403)
                    self.assertEqual(request(server, "/agent-lab/sample.json", token,
                                             Origin="http://other.invalid")[0], 403)
                    self.assertEqual(request(server, "/agent-lab/other")[0], 404)
                    status, sample, _ = request(server, "/agent-lab/sample.json", token)
                    self.assertEqual(status, 200)
                    seed = json.loads(sample)
                    self.assertEqual(seed, lab.fixture_info)
                    obj = dict(request_id=uuid.uuid4().hex, operation="draft", target_profile_id="acp-local",
                               knowledge_version=seed["knowledge_version"], refs=seed["refs"])
                    self.assertIn(request(server, endpoint, "bad", obj)[0], {401, 403})
                    self.assertEqual(request(server, endpoint, token, obj, Origin="https://invalid.example")[0], 403)
                    status, body, _ = request(server, endpoint, token, obj)
                    self.assertEqual(status, 201, body)
                    job = json.loads(body)["data"]
                    self.assertEqual(job["state"], "awaiting_approval")
                    status, page, _ = request(server, endpoint + "/recent", token)
                    self.assertEqual(status, 200)
                    self.assertEqual(json.loads(page)["data"]["items"][0]["job_id"], job["job_id"])
                    self.assertNotIn(b"preview", page)
                    path = endpoint + "/" + job["job_id"]
                    self.assertEqual(request(server, path + "?after_seq=0", token)[0], 200)
                    cancel = dict(request_id=uuid.uuid4().hex, expected_revision=job["revision"])
                    self.assertIn(request(server, path + "/cancel", token, cancel)[0], {200, 202})
                self.assertEqual(request(server, endpoint, token, {})[0], 404)
                self.assertFalse(hasattr(server, "sapd_agent_lab"))
