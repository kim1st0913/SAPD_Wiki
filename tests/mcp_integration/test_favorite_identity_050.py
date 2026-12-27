"""Web and bundled handlers must preserve opaque favorite target references."""

from __future__ import annotations

import io
import json
import sqlite3
import sys
import tempfile
import unittest
from contextlib import closing
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from urllib.parse import quote

from sapd_wiki import api_server

sys.path.append(str(Path(__file__).resolve().parents[2] / "scripts"))
from scripts import create_user_db, run_local_server  # noqa: E402

ENCODED = "base:field_value:v2:%2Fstandards%2Fcrf:同名字段"
LITERAL = "base:field_value:v2:/standards/crf:同名字段"
TOKEN = "isolated-favorite-session"
PORT = 18765  # Header validation only. The HTTP requests stay in memory.


class FavoriteIdentityCases:
    def setUp(self):
        temp = tempfile.TemporaryDirectory(prefix="sapd-favorite-")
        self.addCleanup(temp.cleanup)
        self.user_db = Path(temp.name) / "user.sqlite3"

    def request(self, method, target=None, *, expected=200, token=TOKEN):
        # dataClient sends the original in JSON, and encodeURIComponent(target)
        # in a DELETE query. Exercise real request parsing without a listener.
        path = "/api/v1/user/favorites"
        if method == "DELETE" and target is not None:
            path += "?target_ref=" + quote(target, safe="")
        body = json.dumps({"target_ref": target} if method == "POST" else {}).encode()
        headers = (
            f"{method} {path} HTTP/1.0\r\nHost: 127.0.0.1:{PORT}\r\n"
            f"Content-Type: application/json\r\nContent-Length: {len(body)}\r\n"
            f"X-SAPD-Session-Token: {token}\r\n\r\n"
        )
        response = bytearray()
        transport = SimpleNamespace(
            makefile=lambda *_: io.BytesIO(headers.encode() + body), sendall=response.extend,
        )
        server = SimpleNamespace(server_address=("127.0.0.1", PORT), sapd_session_token=TOKEN)
        with patch.object(self.handler, "log_message"):
            self.handler(transport, ("127.0.0.1", PORT), server)
        head, payload = response.split(b"\r\n\r\n", 1)
        self.assertEqual(int(head.split()[1]), expected, payload)
        result = json.loads(payload)
        return result.get("data", result)

    def favorites(self):
        return {row["target_ref"]: row["id"] for row in self.request("GET")["favorites"]}

    def test_deleting_encoded_key_preserves_literal_twin(self):
        twins = {}
        for target in (ENCODED, LITERAL):
            favorite = self.request("POST", target)["favorite"]
            self.assertEqual(favorite["target_ref"], target)
            twins[target] = favorite["id"]
        self.assertEqual(self.favorites(), twins)
        self.assertEqual(self.request("DELETE", ENCODED)["deleted"], 1)
        self.assertEqual(self.favorites(), {LITERAL: twins[LITERAL]})
        self.assertEqual(self.request("DELETE", ENCODED)["deleted"], 0)
        self.assertEqual(self.favorites(), {LITERAL: twins[LITERAL]})
        self.assertEqual(self.request("DELETE", LITERAL)["deleted"], 1)
        self.assertEqual(self.favorites(), {})
        with closing(sqlite3.connect(self.user_db)) as db:
            rows = db.execute(
                "SELECT target_ref FROM user_change_logs WHERE action = 'delete_favorite' ORDER BY rowid"
            ).fetchall()
        self.assertEqual(rows, [(ENCODED,), (ENCODED,), (LITERAL,)])

    def test_exact_key_without_twin_and_ordinary_key(self):
        for target in (ENCODED, "base:field:%25+A&B=中文", "base:capability:example"):
            with self.subTest(target=target):
                before = self.favorites()
                self.request("POST", target)
                self.assertEqual(self.request("DELETE", target)["deleted"], 1)
                self.assertEqual(self.favorites(), before)

    def test_missing_blank_and_unauthorized_do_not_delete(self):
        self.request("POST", ENCODED)
        before = self.favorites()
        for target in (None, "", " "):
            self.request("DELETE", target, expected=400)
        self.request("DELETE", ENCODED, token="", expected=403)
        self.assertEqual(self.favorites(), before)


class WebFavoriteIdentityTests(FavoriteIdentityCases, unittest.TestCase):
    def setUp(self):
        super().setUp()
        settings = patch.multiple(api_server, USER_DB_PATH=self.user_db, USER_STATE_EPHEMERAL=False)
        settings.start()
        self.addCleanup(settings.stop)
        self.handler = api_server.SapdWikiRequestHandler


class BundleFavoriteIdentityTests(FavoriteIdentityCases, unittest.TestCase):
    def setUp(self):
        super().setUp()
        create_user_db.initialize_user_db(self.user_db, create_user_db.DEFAULT_SCHEMA_VERSION)
        runtime = object.__new__(run_local_server.BundleRuntime)
        runtime.user_db = self.user_db
        runtime.base_db = self.user_db.with_name("base.sqlite3")
        runtime.base_db.touch()
        runtime.logger = run_local_server.RuntimeLogger(self.user_db.with_name("run.log"))
        self.handler = run_local_server.build_handler(runtime, {"port": PORT}, TOKEN)
