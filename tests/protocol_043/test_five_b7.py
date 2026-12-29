"""Synthetic negative cases for the five-call receipt and SDK rollback rehearsal."""

from argparse import Namespace
from copy import deepcopy
from pathlib import Path
import sys
import unittest
from unittest.mock import AsyncMock, Mock, patch

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / "src"), str(ROOT / "scripts")]
from sapd_wiki.local_mcp.sdk2_demo import _observation
from list_isolated_mcp import LEGACY, NAMES, checked_five, rehearse


VERSIONS = {"knowledge_version": "base-" + "a" * 16,
            "policy_version": "base-all-business-content-v1",
            "identity_version": "base-stable-ref-v1",
            "grant_version": "local-loopback-v1"}


def example():
    ref = "fixture://objects/public-a"
    obj = dict(canonical_ref=ref, display_name="Synthetic common Alpha", code="STD-A")
    digest = "sha256:" + "a" * 64
    data = [
        dict(items=[obj], total_count=3),
        dict(obj, definition="Synthetic complete standard content Alpha."),
        dict(anchor=dict(canonical_ref=ref), total_count=2, returned_count=2, coverage="full_match_set",
             items=[dict(relation_ref=f"fixture://relations/a-to-{suffix}",
                         related_object=dict(canonical_ref=f"fixture://objects/public-{suffix}"))
                    for suffix in "bc"]),
        dict(items=[dict(canonical_ref=ref, source_sheet="Controls", source_cell="C2",
                         evidence_ref="base:evidence:evidence-a", excerpt_included=False,
                         source_hash="sha256:" + "e" * 64)]),
        dict(knowledge_version=VERSIONS["knowledge_version"], policy_version=VERSIONS["policy_version"],
             identity_version=VERSIONS["identity_version"], manifest_digest=digest, base_manifest_digest=digest),
    ]
    replies, events = {}, []
    for i, (name, result, count) in enumerate(zip(NAMES, data, (1, 1, 2, 1, 1))):
        shared = dict(correlation_id=f"call-{i}", **VERSIONS)
        page = dict(has_more=i == 0, next_cursor="cursor" if i == 0 else None)
        replies[name] = dict(structuredContent=dict(shared, data=result, page=page, warnings=[],
                                                   content_trust="untrusted_reference", source_channel="sapd_wiki",
                                                   contract_version="sapd-mcp-tools-v1"))
        events.append(dict(shared, duration_ms=0, returned_count=count, tool_name=name))
    return replies, dict(initializations=2, bridge_probes=1, protocols=[LEGACY, LEGACY], calls=events)


class FiveTests(unittest.TestCase):
    def test_correct_and_incomplete(self):
        replies, audit = example()
        self.assertEqual(len(checked_five(replies, audit)), 64)
        for bad in ([], audit["calls"][:4], audit["calls"][::-1], audit["calls"] * 2):
            with self.assertRaises(ValueError):
                checked_five(replies, dict(audit, calls=bad))
        del replies[NAMES[3]]
        with self.assertRaises(ValueError):
            checked_five(replies, audit)

    def test_every_tool_rejects_missing_or_extra_structured_fields(self):
        replies, audit = example()
        for name in NAMES:
            original = replies[name]["structuredContent"]
            for key in [*original, "unknown"]:
                bad = dict(original)
                if key == "unknown":
                    bad[key] = "unexpected"
                else:
                    del bad[key]
                with self.subTest(tool=name, key=key), self.assertRaises(ValueError):
                    checked_five({**replies, name: {"structuredContent": bad}}, audit)

    def test_version_drift_on_either_side_or_both_is_rejected(self):
        for index, name in enumerate(NAMES):
            for key in VERSIONS:
                for side in ("missing-audit", "audit", "tool", "both"):
                    replies, audit = example()
                    if side in ("both", "tool"):
                        replies[name]["structuredContent"][key] = "changed"
                    if side in ("both", "audit"):
                        audit["calls"][index][key] = "changed"
                    if side == "missing-audit":
                        del audit["calls"][index][key]
                    with self.subTest(index=index, key=key, side=side), self.assertRaises(ValueError):
                        checked_five(replies, audit)
        replies, audit = example()
        for result, event in zip(replies.values(), audit["calls"]):
            result["structuredContent"]["grant_version"] = event["grant_version"] = "foreign-grant"
        with self.assertRaises(ValueError):
            checked_five(replies, audit)
        for key in ("policy_version", "identity_version"):
            replies, audit = example()
            replies[NAMES[-1]]["structuredContent"]["data"][key] = "foreign-version"
            with self.assertRaises(ValueError):
                checked_five(replies, audit)

    def test_observation_preserves_closed_versions_only_for_five_call_mode(self):
        store = Mock()
        store.list_client_summaries.return_value = []
        event = dict(event_type="TOOL_CALL", client_id=None, query_fingerprint=None, result_code="OK",
                     versions=VERSIONS, duration_ms=1, correlation_id="id", tool_name=NAMES[0], returned_count=1)
        store.read_audit.return_value = [event]
        first = _observation(store)
        self.assertEqual(set(first), {"initializations", "bridge_probes", "protocols", "tool_name",
                                     "returned_count", "duration_ms", "knowledge_version", "correlation_id"})
        store.read_audit.return_value = [event] * 5
        for call in _observation(store, 5)["calls"]:
            self.assertEqual({key: call[key] for key in VERSIONS}, VERSIONS)
        for key in [*VERSIONS, "extra"]:
            fields = dict(VERSIONS)
            if key == "extra":
                fields[key] = "unregistered"
            else:
                del fields[key]
            store.read_audit.return_value = [event] * 4 + [dict(event, versions=fields)]
            with self.assertRaises(ValueError):
                _observation(store, 5)

    def test_audit_cannot_be_reordered_replayed_or_loosely_typed(self):
        for index in range(5):
            for change in ({"returned_count": True}, {"duration_ms": -1}, {"correlation_id": "unmatched"},
                           {"knowledge_version": "stale"}, {"tool_name": "other"}, {"extra": 1}):
                replies, audit = example()
                audit["calls"][index].update(change)
                with self.subTest(index=index, change=change), self.assertRaises(ValueError):
                    checked_five(replies, audit)
        replies, audit = example()
        replies[NAMES[-1]]["structuredContent"]["correlation_id"] = "call-0"
        audit["calls"][-1]["correlation_id"] = "call-0"
        with self.assertRaises(ValueError):
            checked_five(replies, audit)

    def test_business_mismatch_rejected_even_if_audit_matches(self):
        replies, audit = example()
        for index, path, value in ((0, ["total_count"], 0), (1, ["definition"], "wrong"),
                                   (2, ["items", 0, "related_object", "canonical_ref"], "wrong"),
                                   (2, ["coverage"], "partial"), (3, ["items", 0, "source_cell"], "D2"),
                                   (3, ["items", 0, "source_hash"], "short"),
                                   (4, ["manifest_digest"], "wrong")):
            invalid = deepcopy(replies)
            row = invalid[NAMES[index]]["structuredContent"]["data"]
            for key in path[:-1]:
                row = row[key]
            row[path[-1]] = value
            with self.subTest(index=index, path=path), self.assertRaises(ValueError):
                checked_five(invalid, audit)

    def test_failed_partial_or_foreign_payload_never_counts_as_success(self):
        for name in NAMES:
            for change in ({"source_channel": "other"}, {"warnings": ["missing"]},
                           {"page": {"has_more": True, "next_cursor": None}}):
                replies, audit = example()
                replies[name]["structuredContent"].update(change)
                with self.subTest(name=name, change=change), self.assertRaises(ValueError):
                    checked_five(replies, audit)
            replies, audit = example()
            replies[name]["isError"] = True
            with self.assertRaises(ValueError):
                checked_five(replies, audit)


def receipt(round_id):
    return dict(data_sha256="same", result={"tools": NAMES}, tool_results={}, versions=dict(VERSIONS),
                observation={"calls": [{"correlation_id": f"{round_id}-{i}"} for i in range(5)]})


class RehearsalTests(unittest.IsolatedAsyncioTestCase):
    args = Namespace(candidate=Path("synthetic-candidate"), full=False)

    async def test_candidate_failure_still_rechecks_legacy_and_raises(self):
        fake = AsyncMock(side_effect=[receipt(1), TimeoutError(), receipt(3)])
        with patch("list_isolated_mcp.run", fake), self.assertRaises(TimeoutError):
            await rehearse(self.args)
        self.assertEqual([call.args[0].profile for call in fake.await_args_list], ["legacy", "candidate", "legacy"])

    async def test_unchanged_data_digest_cannot_hide_version_drift_in_any_round(self):
        for index in range(3):
            for key in VERSIONS:
                rounds = [receipt(i) for i in (1, 2, 3)]
                rounds[index]["versions"][key] = "changed"
                with self.subTest(index=index, key=key), patch(
                        "list_isolated_mcp.run", AsyncMock(side_effect=rounds)), self.assertRaises(RuntimeError):
                    await rehearse(self.args)

    async def test_reused_records_directory_and_rollback_drift_are_hard_failures(self):
        for index, change in ((1, receipt(1)), (2, receipt(1)), (1, {"result": {}}),
                              (1, {"data_sha256": "other"}), (2, {"data_sha256": "other"})):
            rounds = [receipt(i) for i in (1, 2, 3)]
            rounds[index].update(change)
            with patch("list_isolated_mcp.run", AsyncMock(side_effect=rounds)), self.assertRaises(RuntimeError):
                await rehearse(self.args)


if __name__ == "__main__":
    unittest.main()
