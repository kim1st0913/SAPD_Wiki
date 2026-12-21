"""Check exact source identity and HTTP errors through both local entry points."""
from __future__ import annotations

import json
import shutil
import sqlite3
import tempfile
import unittest
from contextlib import closing
from pathlib import Path
from urllib.parse import urlencode

from scripts import verify_note_context_rehearsal as fixture
from scripts.create_user_db import initialize_user_db
from sapd_wiki.local_mcp.dev_fixture import create_dev_formal_base
from sapd_wiki.projection_contract import knowledge_version_for_artifact_sha256


REF = "base:standard_control:opaque-id"
TABLE = "crf-safeguards-core-2026"
TARGET = f"standard_control:crf:{TABLE}:crf:{TABLE}:1"
FRAMEWORK = "CRF-SAFEGUARDS-CORE-2026"


class MaintenanceEvidenceHTTPTests(unittest.TestCase):
    def check_service(self, port):
        status, version = fixture.request(port, "/api/v1/knowledge/version")
        self.assertEqual(status, 200)
        self.assertTrue(version.get("knowledge_version"))
        for query, expected in (
            ({"target_ref": TARGET}, 200),
            ({"canonical_ref": REF}, 200),
            ({"target_ref": TARGET + "00"}, 404),
            ({"target_ref": TARGET, "canonical_ref": REF}, 400),
            ({"target_ref": [TARGET, TARGET]}, 400),
            ({"canonical_ref": [REF, REF]}, 400),
        ):
            with self.subTest(port=port, query=query):
                path = "/api/v1/knowledge/evidence?" + urlencode(query, doseq=True)
                status, data = fixture.request(port, path)
                self.assertEqual(status, expected)
                if expected == 200:
                    if "target_ref" in query:
                        self.assertEqual(data["canonical_ref"], REF)
                    self.assertEqual([row["canonical_ref"] for row in data["items"]], [REF])
                    self.assertFalse(data["items"][0].get("excerpt"))
                else:
                    self.assertEqual(data["error"], "object_not_available" if expected == 404 else "bad_request")
        return version["knowledge_version"]

    def test_selected_row_and_failure_semantics_match_on_web_and_bundle(self):
        temp = tempfile.TemporaryDirectory(prefix="sapd-evidence-http-")
        self.addCleanup(temp.cleanup)
        root = Path(temp.name).resolve() / "package"
        port = fixture.free_port()
        user_db = fixture.fixture_bundle(root, port)
        initialize_user_db(user_db, fixture.SCHEMA)
        base = root / "data/base" / fixture.BASE_NAME
        shutil.copyfile(create_dev_formal_base(root.parent / "seed"), base)
        metadata = dict(framework_code=FRAMEWORK, original_control_id="SDO-23", standard_section="safeguards_core")
        with closing(sqlite3.connect(base)) as conn, conn:
            conn.execute("CREATE TABLE IF NOT EXISTS content_schema_meta(key TEXT PRIMARY KEY, value TEXT)")
            conn.execute("INSERT OR REPLACE INTO content_schema_meta VALUES (?,?)", ("base_database_sha256", "b" * 64))
            conn.execute(
                "UPDATE knowledge_items SET type='standard_control',stable_ref=?,metadata_json=? WHERE id='object-a'",
                (REF, json.dumps(metadata)),
            )
        manifest = base.parent / "base-manifest.json"
        config = json.loads(manifest.read_text(encoding="utf-8"))
        digest = fixture.file_hash(base)
        config["base_database"]["sha256"] = digest
        config["knowledge_version"] = knowledge_version_for_artifact_sha256(digest)
        fixture.write_json(manifest, config)
        frontend = root / "app/frontend-dist"
        # The Web fixture takes a data root. Bundle resolves its own public/data.
        for directory in (frontend, frontend / "public/data"):
            directory.mkdir(exist_ok=True, parents=True)
            tab = {"id": TABLE, "dataPath": "public/data/rows.json"}
            framework = {"id": "crf", "frameworkCode": FRAMEWORK, "tabs": [tab]}
            fixture.write_json(directory / "standards-index.json", {"generated_at": "now", "frameworks": [framework]})
            fixture.write_json(directory / "rows.json", {
                "id": TABLE, "frameworkId": "crf", "generated_at": "now",
                "rows": [{"Safeguard ID": "SDO-24"}, {"Safeguard ID": "SDO-23"}],
            })
        with fixture.run_api(fixture.ROOT, root, user_db, port, "bundle"):
            bundle = self.check_service(port)
        web_port = fixture.free_port()
        with fixture.run_api(fixture.ROOT, root, user_db, web_port, "dev-note-context-e2e"):
            self.assertEqual(self.check_service(web_port), bundle)
        self.assertEqual(fixture.file_hash(base), digest)
