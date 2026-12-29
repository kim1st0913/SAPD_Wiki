"""No network or external client is required to exercise the SDK command's failure paths."""

import asyncio
from pathlib import Path
import sys
import unittest
from unittest.mock import AsyncMock, Mock

sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_five_b7 import example
from list_isolated_mcp import LEGACY, NAMES, Standalone, checked_five, sdk_lifetime


class StandaloneTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.client = Mock()
        self.direct = Standalone(self.client, "1.28.1", LEGACY, 0, 1, .01)

    async def test_timeout_waiting_for_directory_or_tool_is_not_success(self):
        async def stalled(*args, **kwargs):
            await asyncio.Event().wait()

        self.client.list_tools = self.client.call_tool = stalled
        with self.assertRaises(TimeoutError):
            await self.direct.list_tools()
        with self.assertRaises(TimeoutError):
            await self.direct.rpc("tools/call", name=NAMES[0], arguments={})

    async def test_hanging_or_failed_sdk_cleanup_invalidates_completed_session(self):
        for failure in ("late", "failed", "swallowed"):
            async def finish():
                if failure == "failed":
                    raise RuntimeError("client close")
                try:
                    await asyncio.Event().wait()
                except asyncio.CancelledError:
                    if failure != "swallowed":
                        raise
            with self.subTest(failure=failure), self.assertRaises(RuntimeError if failure == "failed" else TimeoutError):
                async with sdk_lifetime(.01) as stack:
                    stack.push_async_callback(finish)

    async def test_no_fallback_to_a_partial_directory_or_foreign_method(self):
        result = Mock()
        result.model_dump.return_value = {"tools": []}
        self.client.list_tools = AsyncMock(return_value=result)
        with self.assertRaises(ValueError):
            await self.direct.list_tools()
        self.client.call_tool = AsyncMock()
        for method, name in (("resources/list", NAMES[0]), ("tools/call", "other")):
            with self.assertRaises(ValueError):
                await self.direct.rpc(method, name=name, arguments={})
        self.client.call_tool.assert_not_awaited()

    def test_discovery_initialization_and_bridge_cannot_claim_each_others_audit(self):
        replies, audit = example()
        for mode, count, probes in (("discover", 0, 0), ("initialize", 1, 0), ("bridge", 2, 1)):
            current = dict(audit, initializations=count, bridge_probes=probes, protocols=[LEGACY] * count)
            self.assertEqual(len(checked_five(replies, current, mode=mode)), 64)
            for wrong in {"initialize", "discover", "bridge"} - {mode}:
                with self.assertRaises(ValueError):
                    checked_five(replies, current, mode=wrong)


if __name__ == "__main__":
    unittest.main()
