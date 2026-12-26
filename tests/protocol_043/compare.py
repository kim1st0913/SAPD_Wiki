"""Execute both SDK applications independently against one synthetic, read-only snapshot."""

from __future__ import annotations

import argparse
import asyncio
from contextlib import closing
from hashlib import sha256
from importlib.metadata import version
import json
import logging
from pathlib import Path
import secrets
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / "src"), str(ROOT)]

HOST = "127.0.0.1:40183"
LEGACY, MODERN = "2025-11-25", "2026-07-28"
REF = "fixture://objects/public-a"


async def snapshot(base, era):
    import httpx

    from sapd_wiki.local_mcp.base_query_service import BaseKnowledgeQueryService
    from sapd_wiki.local_mcp.core_adapter import CoreKnowledgeServiceAdapter

    sdk = version("mcp")
    if sdk == "2.3.0":
        from sapd_wiki.local_mcp.sdk2_adapter import build_candidate_app as build
    else:
        assert sdk == "1.28.1" and era == LEGACY
        from sapd_wiki.local_mcp.transport import build_transport_app as build
    origin = "http://" + HOST
    with closing(BaseKnowledgeQueryService.create(base_database=base, cursor_key=secrets.token_bytes(32))) as core:
        app = build(service=CoreKnowledgeServiceAdapter(core), canonical_host=HOST, canonical_origin=origin)
        seen = set()
        async with app.router.lifespan_context(app), httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url=origin, trust_env=False,
        ) as client:
            async def post(method, **params):
                request_id = secrets.token_hex(15)
                headers = {"MCP-Protocol-Version": era, "Accept": "application/json, text/event-stream"}
                if era == MODERN:
                    headers["Mcp-Method"] = method
                    if method == "tools/call":
                        headers["Mcp-Name"] = params["name"]
                    params["_meta"] = {"io.modelcontextprotocol/protocolVersion": era,
                                       "io.modelcontextprotocol/clientCapabilities": {}}
                request = {"jsonrpc": "2.0", "id": request_id, "method": method, "params": params}
                response = await client.post("/mcp", headers=headers, json=request)
                assert response.status_code == 200, (method, response.status_code, response.text[:150])
                body = response.json()
                assert body["id"] == request_id and body["jsonrpc"] == "2.0" and "error" not in body
                result = body["result"]
                assert not result.get("isError", False), (params.get("name"), result["content"][0]["text"][:500])
                if era == MODERN:
                    assert result["resultType"] == "complete"
                return result

            async def pages(tool, **args):
                rows = []
                for _ in range(20):
                    result = await post("tools/call", name=tool, arguments=args)
                    assert not set(result) - {"_meta", "resultType", "isError", "content", "structuredContent"}
                    sc = result["structuredContent"]
                    corr = sc["correlation_id"]
                    assert corr and corr not in seen
                    seen.add(corr)
                    cursor = sc["page"]["next_cursor"]
                    assert bool(cursor) == sc["page"]["has_more"]
                    # Normalize only the local correlation id and opaque cursor, including their text mirror.
                    def normalize(s):
                        s = s.replace(corr, "<request>")
                        return s.replace(cursor, "<next>") if cursor else s
                    rows.append(json.loads(normalize(json.dumps([result["content"], sc], ensure_ascii=False))))
                    if not cursor:
                        return rows
                    args["cursor"] = cursor
                raise AssertionError("Non-terminating pagination")

            if era == LEGACY:
                await post("initialize", protocolVersion=LEGACY, capabilities={},
                           clientInfo={"name": "compare", "version": "1"})
            else:
                await post("server/discover")
            result = {
                "tools": (await post("tools/list"))["tools"],
                "search": await pages("search_knowledge", query="common", limit=1),
                "nothing": await pages("search_knowledge", query="unmatched-763653"),
                "object": await pages("get_knowledge_object", canonical_ref=REF),
                "relations": await pages("get_related_knowledge", canonical_ref=REF, limit=1),
                "business": await pages("get_related_knowledge", canonical_ref=REF, view="business", limit=1),
                "source": await pages("get_source_evidence", canonical_ref=REF),
                "version": await pages("get_knowledge_version"),
                "lifecycle": await pages("get_related_knowledge", code="LC-AP", direction="outgoing", limit=1),
                "method_search": await pages("search_knowledge", query="目标设计", object_types=["content_section"]),
            }
            units = [r for r in result["method_search"][0][1]["data"]["items"] if "method_unit" in r]
            assert len(units) == 1
            ref = units[0]["canonical_ref"]
            result["method_detail"] = await pages("get_knowledge_object", canonical_ref=ref)
            result["method_source"] = await pages("get_source_evidence", canonical_ref=ref)
            assert len(result["tools"]) == 5 and len(result["search"]) == 3
            assert len(result["relations"]) == len(result["business"]) == 2
            assert not result["nothing"][0][1]["data"]["items"]
            assert len(result["lifecycle"]) == 2
            assert result["object"][0][1]["data"]["canonical_ref"] == REF
            assert {row["content_location"] for row in result["method_source"][0][1]["data"]["items"]} == {
                "pdf-page:1", "pdf-page:2"}
            return result


def main():
    logging.disable(logging.CRITICAL)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--candidate", type=Path)
    parser.add_argument("--fixture", type=Path, help=argparse.SUPPRESS)
    parser.add_argument("--era", choices=[LEGACY, MODERN], help=argparse.SUPPRESS)
    opts = parser.parse_args()
    if opts.fixture:
        if opts.fixture.name != "base-knowledge.sqlite3" or not opts.fixture.parent.name.startswith("sapd-method-unit-"):
            raise ValueError("Only the comparison fixture is supported")
        print(json.dumps(asyncio.run(snapshot(opts.fixture, opts.era))))
        return
    if not opts.candidate or version("mcp") != "1.28.1":
        parser.error("Start this test in the 1.28.1 environment with --candidate <2.3.0 python>")

    from tests.mcp.test_lifecycle_query_projection import LifecycleQueryProjectionTests
    from tests.mcp.test_method_unit_content import MethodUnitContentTests

    fixture = MethodUnitContentTests()
    try:
        fixture.setUp()
        fixture.insert()
        lifecycle = LifecycleQueryProjectionTests()
        lifecycle.database = fixture.database
        lifecycle._seed_lifecycle_rows()
        before = sha256(fixture.database.read_bytes()).hexdigest()
        baseline = asyncio.run(snapshot(fixture.database, LEGACY))
        for era in (LEGACY, MODERN):
            output = subprocess.check_output([str(opts.candidate), "-IB", str(Path(__file__).resolve()),
                                              "--fixture", str(fixture.database), "--era", era], timeout=50)
            actual = json.loads(output)
            for key in baseline:
                if baseline[key] != actual.get(key):
                    raise AssertionError(f"{era} field mismatch in {key}")
            assert sha256(fixture.database.read_bytes()).hexdigest() == before
            print(json.dumps({"comparison": "pass", "baseline": version("mcp"), "candidate": "2.3.0",
                              "protocol": era, "fixture_sha256": before,
                              "groups": {k: len(v) for k, v in actual.items()}}))
    finally:
        fixture.doCleanups()


if __name__ == "__main__":
    main()
