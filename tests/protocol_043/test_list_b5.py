"""Failure boundaries of the local list command. Only in-memory, synthetic frames."""
from __future__ import annotations

import asyncio
from copy import deepcopy
import json
from pathlib import Path
import sys
import unittest
from unittest.mock import AsyncMock, Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parent))
from clients_050 import stock_result, timings
from list_isolated_mcp import (
    Bridge, LEGACY, NAMES, bridge_session, checked_directory, checked_first_query, endpoint, read_result,
    verify_observation,
)

DIRECTORY = {"tools": [{"name": name, "annotations": {"readOnlyHint": True},
                        "inputSchema": {"type": "object"}} for name in NAMES]}


class ListingTests(unittest.TestCase):
    def test_response_id_status_and_closed_envelope(self):
        valid = dict(jsonrpc="2.0", id=1, result=DIRECTORY)

        def frame(obj):
            return json.dumps(obj).encode() + b"\n"

        self.assertEqual(read_result(frame(valid), 1), DIRECTORY)
        for row in ({**valid, "id": True}, {**valid, "id": 2}, {**valid, "id": "1"},
                    {**valid, "error": None}, {**valid, "method": "tools/list"},
                    {"jsonrpc": "2.0", "id": 1, "error": {"code": -32601}}):
            with self.subTest(row=row), self.assertRaises(ValueError):
                read_result(frame(row), 1)
        for raw in (b"", frame(valid).rstrip(), frame(valid) + frame(valid),
                    b'{"jsonrpc":"2.0","id":2,"id":1,"result":{}}\n',
                    b'{"jsonrpc":"2.0","id":1,"result":{"a":NaN}}\n'):
            with self.assertRaises(ValueError):
                read_result(raw, 1)

    def test_directory_requires_five_read_only_objects_without_continuation_or_error(self):
        self.assertEqual(checked_directory(DIRECTORY), DIRECTORY["tools"])
        defaults = dict(ttlMs=0, cacheScope="private", resultType="complete")
        self.assertEqual(checked_directory({**DIRECTORY, **defaults}), DIRECTORY["tools"])
        bad = deepcopy(DIRECTORY)
        bad["tools"][0]["annotations"]["readOnlyHint"] = 1
        for wrong in (bad, {"tools": DIRECTORY["tools"][:4]}, {**DIRECTORY, "nextCursor": "abc"},
                      {**DIRECTORY, "resultType": "input_required"},
                      {**DIRECTORY, "error": {}}, {**DIRECTORY, "isError": True},
                      {"tools": [DIRECTORY["tools"][0]] * 5}):
            with self.assertRaises(ValueError):
                checked_directory(wrong)

    def test_first_success_needs_exact_structured_hit(self):
        hit = {"canonical_ref": "fixture://objects/public-a", "display_name": "Synthetic common Alpha",
               "code": "STD-A"}
        identity = {"knowledge_version": "base-test", "correlation_id": "first"}
        payload = dict(identity, contract_version="sapd-mcp-tools-v1", content_trust="untrusted_reference",
                       data={"items": [hit]})
        valid = {"structuredContent": payload}
        self.assertEqual(checked_first_query(valid), {**hit, **identity})
        for field in hit:
            with self.subTest(field=field), self.assertRaises(ValueError):
                checked_first_query({"structuredContent": dict(payload, data={"items": [{**hit, field: "wrong"}]})})
        for change in ({"knowledge_version": ""}, {"correlation_id": False}, {"contract_version": "old"},
                       {"content_trust": "trusted"}, {"data": {"items": []}}, {"data": {"items": [hit, hit]}}):
            with self.assertRaises(ValueError):
                checked_first_query({"structuredContent": {**payload, **change}})
        for change in ({"isError": True}, {"isError": 0}, {"error": {}}, {"resultType": "input_required"}):
            with self.assertRaises(ValueError):
                checked_first_query({**valid, **change})

    def test_first_success_needs_matching_connection_and_audit(self):
        first = {"knowledge_version": "base-test", "correlation_id": "first"}
        event = dict(first, duration_ms=0, tool_name=NAMES[0], returned_count=1)
        for mode, n, probes in (("discover", 0, 0), ("initialize", 1, 0), ("bridge", 2, 1)):
            record = dict(event, protocols=[LEGACY] * n, initializations=n, bridge_probes=probes)
            verify_observation(first, record, mode=mode)
            for delta in ({"duration_ms": False}, {"duration_ms": -1}, {"tool_name": NAMES[1]},
                          {"returned_count": True}, {"returned_count": 0}, {"correlation_id": "another"},
                          {"knowledge_version": "stale"}, {"initializations": False}, {"protocols": ["other"]},
                          {"bridge_probes": True}, {"bridge_probes": 1 - probes}, {"extra": 0}):
                with self.subTest(mode=mode, delta=delta), self.assertRaises(ValueError):
                    verify_observation(first, {**record, **delta}, mode=mode)
            with self.assertRaises(ValueError):
                verify_observation(first, {}, mode=mode)

    def test_printed_log_and_exit_zero_are_insufficient(self):
        message = "[123] Received message: " + json.dumps({"result": DIRECTORY}) + "\n"
        done = message + "[123] Tools: " + json.dumps(DIRECTORY) + "\n"
        self.assertFalse(stock_result(message, 0))
        self.assertTrue(stock_result(done, 0))
        self.assertFalse(stock_result(done, 0, timed_out=True))
        self.assertFalse(stock_result(done, 1))
        for symptom in ("Error requesting tools list:", "Request timed out", "Error requesting resources list:",
                        "Fatal error:", "Transport error:", "[123] Tools: {}"):
            self.assertFalse(stock_result(done + symptom, 0))

    def test_only_explicit_nonreserved_loopback_and_ordered_phase_times(self):
        for host in ("localhost:40000", "127.0.0.1:5173", "127.0.0.1:28774", "127.0.0.1:28775",
                     "127.0.0.1:28776", "127.0.0.1:80", "user@127.0.0.1:40000", "other.invalid:40000"):
            with self.assertRaises(ValueError):
                endpoint({"url": f"http://{host}/mcp"})
        measured = timings(0, 1, 2, 4, 8)
        self.assertEqual(measured["client_to_first_ms"], sum(list(measured.values())[:-1]))
        with self.assertRaises(ValueError):
            timings(0, 3, 1, 4, 8)


class DeadlineTests(unittest.IsolatedAsyncioTestCase):
    async def test_no_reply_before_deadline_or_silent_close(self):
        process = Mock(stdin=Mock(drain=AsyncMock()), stdout=asyncio.StreamReader())
        with self.assertRaises(TimeoutError):
            await Bridge(process, .01).rpc("tools/list")
        process.stdout.feed_eof()
        with self.assertRaises(ValueError):
            await Bridge(process, .1).rpc("tools/list")

    async def test_late_output_or_error_exit_disqualifies_completed_list(self):
        for code, trailing in ((5, b""), (0, b"error")):
            process = Mock(stdin=Mock(), stdout=Mock(read=AsyncMock(return_value=trailing)),
                           wait=AsyncMock(return_value=code), returncode=code)
            with patch("list_isolated_mcp.bridge_command", return_value=["fixture"]), \
                    patch("asyncio.create_subprocess_exec", return_value=process), self.assertRaises(RuntimeError):
                async with bridge_session({"url": "http://127.0.0.1:53123/mcp"}, Path("fixture")):
                    pass


if __name__ == "__main__":
    unittest.main()
