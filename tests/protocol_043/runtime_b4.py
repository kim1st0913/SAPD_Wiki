"""SDK 2-only runtime and image pair tests. Never open a listening socket."""

from contextlib import closing
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "src"))
from sapd_wiki.content_asset_service import ContentAssetService
from sapd_wiki.local_mcp.core_adapter import CoreAdapterError
from sapd_wiki.local_mcp.errors import PolicyBlockedError
from sapd_wiki.local_mcp.isolated_runtime import isolated_application
from sapd_wiki.local_mcp.preview_fixture import create_preview_fixture
from sapd_wiki.local_mcp.sdk2_adapter import IsolatedQueryPool, _Definitions, _output_schema


class RuntimeTests(unittest.IsolatedAsyncioTestCase):
    def test_wrong_profile_rejected_before_launch_and_reserved_ports_forbidden(self):
        for arguments, reason in ((["--profile", "legacy"], "SDK_PROFILE_MISMATCH"),
                                  (["--host", "0.0.0.0"], "unrecognized arguments"),
                                  (["--base", "any.db"], "unrecognized arguments")):
            child = subprocess.run([sys.executable, "-IB", ROOT / "scripts/run_isolated_mcp.py", *arguments],
                                   capture_output=True, text=True, timeout=10)
            self.assertEqual((child.returncode, child.stdout), (2, ""))
            self.assertIn(reason, child.stderr)
        for port in (0, 5173, 28774, 28775, 28776, 65536):
            with self.assertRaisesRegex(ValueError, "ISOLATED_LOOPBACK_PORT_REQUIRED"):
                with isolated_application(profile="candidate", port=port, base=Path("unused")):
                    self.fail("reserved endpoint")

    def test_only_static_schemas_reused_with_fresh_bound_models(self):
        _output_schema.cache_clear()
        app = _Definitions(object(), None)
        self.assertEqual(_output_schema.cache_info().misses, 1)
        app.tools["get_related_knowledge"]().tool.output_schema.clear()
        self.assertEqual(_output_schema.cache_info().misses, 2)
        other = _Definitions(object(), None)
        self.assertTrue(other.tools["get_related_knowledge"]().tool.output_schema["properties"])
        self.assertEqual(_output_schema.cache_info().hits, 2)
        self.assertIsNot(other.tools["search_knowledge"]().handler, app.tools["search_knowledge"]().handler)

    def fixtures(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        base, media, entries = create_preview_fixture(Path(tmp.name) / "pair")
        return base, media, [r["canonical_ref"] for r in entries]

    def pool(self, base, media):
        pool = IsolatedQueryPool(base, content_asset_db=media)
        self.addCleanup(pool.close)
        return pool

    async def lookup(self, pool, ref, visual=True):
        return await pool.run("get_knowledge_object", {"canonical_ref": ref, "include_visual": visual}, None)

    async def test_no_image_read_on_opt_out_or_oversize_and_snapshot_change_requires_restart(self):
        base, media, refs = self.fixtures()
        pool = self.pool(base, media)
        with patch.object(ContentAssetService, "stream_asset", side_effect=AssertionError()) as reader:
            await self.lookup(pool, refs[0], False)
            oversize = await self.lookup(pool, refs[-1])
            self.assertEqual(len(oversize.content), 1)
            reader.assert_not_called()
        self.assertEqual(len((await self.lookup(pool, refs[-2])).content), 2)
        st = media.stat()
        os.utime(media, ns=(st.st_atime_ns, st.st_mtime_ns + 1000000000))
        with self.assertRaises(PolicyBlockedError):
            await self.lookup(pool, refs[1])
        pool.close()
        fresh = self.pool(base, media)
        self.assertEqual(len((await self.lookup(fresh, refs[1])).content), 2)

    async def test_changed_while_streaming_or_corrupt_payload_never_returns_an_image(self):
        base, media, refs = self.fixtures()
        pool = self.pool(base, media)
        stream = ContentAssetService.stream_asset

        def changing(*args, **kwargs):
            stream(*args, **kwargs)
            st = media.stat()
            os.utime(media, ns=(st.st_atime_ns, st.st_mtime_ns + 1000000000))

        with patch.object(ContentAssetService, "stream_asset", changing):
            with self.assertRaises(PolicyBlockedError):
                await self.lookup(pool, refs[0])
        pool.close()
        with closing(sqlite3.connect(media)) as db, db:
            db.execute("UPDATE content_assets SET content_bytes=zeroblob(byte_count)")
        fresh = self.pool(base, media)
        with self.assertRaises(CoreAdapterError) as blocked:
            await self.lookup(fresh, refs[0])
        self.assertEqual(blocked.exception.code, "POLICY_BLOCKED")


if __name__ == "__main__":
    unittest.main()
