"""In-process synthetic ASGI timings. No installed client, network, model or user data."""

from __future__ import annotations

import argparse
import asyncio
from contextlib import AsyncExitStack
from hashlib import sha256
from importlib.metadata import version
import json
import logging
import math
from pathlib import Path
import secrets
import statistics
import subprocess
import sys
import tempfile
from time import perf_counter_ns

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src"))
from sapd_wiki.local_mcp.dev_fixture import create_dev_formal_base

HOST = "127.0.0.1:43851"  # ASGI scope only. No listener.
ORIGIN = "http://" + HOST
LEGACY, MODERN = "2025-11-25", "2026-07-28"
REF = "fixture://objects/public-a"


async def sample(db, sdk, era, direct):
    if sdk == "1.28.1":
        from sapd_wiki.local_mcp.base_query_service import BaseKnowledgeQueryService
        from sapd_wiki.local_mcp.core_adapter import CoreKnowledgeServiceAdapter
        from sapd_wiki.local_mcp.transport import build_transport_app as build
    else:
        from sapd_wiki.local_mcp.sdk2_adapter import IsolatedQueryPool, build_candidate_app as build

    async with AsyncExitStack() as stack:
        ident = 0

        async def rpc(method, **params):
            nonlocal ident
            ident += 1
            headers = {"MCP-Protocol-Version": era}
            if era == MODERN:
                headers["Mcp-Method"] = method
                if method == "tools/call":
                    headers["Mcp-Name"] = params["name"]
                params["_meta"] = {"io.modelcontextprotocol/protocolVersion": era,
                                   "io.modelcontextprotocol/clientCapabilities": {}}
            frame = {"jsonrpc": "2.0", "method": method, "params": params}
            if method != "notifications/initialized":
                frame["id"] = ident
            reply = await client.post("/mcp", headers=headers, json=frame)
            if method == "notifications/initialized":
                assert reply.status_code == 202
                return
            assert reply.status_code == 200, (method, reply.status_code)
            payload = reply.json()
            assert payload["id"] == ident and not payload["result"].get("isError")
            return payload["result"]

        async def query(name, **args):
            return (await rpc("tools/call", name=name, arguments=args))["structuredContent"]

        start = perf_counter_ns()
        if sdk == "1.28.1":
            core = stack.enter_context(BaseKnowledgeQueryService.create(
                base_database=db, cursor_key=secrets.token_bytes(32)))
            service = CoreKnowledgeServiceAdapter(core)
        else:
            service = IsolatedQueryPool(db)
            stack.callback(service.close)
        app = build(service=service, canonical_host=HOST, canonical_origin=ORIGIN)
        await stack.enter_async_context(app.router.lifespan_context(app))
        client = await stack.enter_async_context(httpx.AsyncClient(
            base_url=ORIGIN, trust_env=False, headers={"Accept": "application/json, text/event-stream"},
            transport=httpx.ASGITransport(app=app)))
        ready = perf_counter_ns()
        if not direct:
            if era == LEGACY:
                await rpc("initialize", protocolVersion=era, capabilities={},
                          clientInfo={"name": "fixture", "version": "1"})
                await rpc("notifications/initialized")
            else:
                await rpc("server/discover")
            assert len((await rpc("tools/list"))["tools"]) == 5
        search = perf_counter_ns()
        rows = await query("search_knowledge", query="common", limit=1)
        assert rows["data"]["items"][0]["canonical_ref"] == REF
        assert rows["page"]["has_more"] and rows["page"]["next_cursor"]
        first = perf_counter_ns()
        obj = await query("get_knowledge_object", canonical_ref=REF)
        related = await query("get_related_knowledge", canonical_ref=REF)
        source = await query("get_source_evidence", canonical_ref=REF)
        current = await query("get_knowledge_version")
        assert obj["data"]["canonical_ref"] == REF
        assert related["data"]["items"] and source["data"]["items"]
        values = (rows, obj, related, source, current)
        assert len({v["knowledge_version"] for v in values}) == 1
        assert len({v["correlation_id"] for v in values}) == len(values)
        end = perf_counter_ns()
        return dict(startup=ready-start, discovery=search-ready, first_query=first-search,
                    first_from_ready=first-ready, first_from_start=first-start,
                    five_from_ready=end-ready, five_from_start=end-start)


async def measure(count, *, cold_schemas=False):
    sdk = version("mcp")
    assert sdk in ("1.28.1", "2.3.0")
    with tempfile.TemporaryDirectory(prefix="sapd-050-timing-") as root:
        db = create_dev_formal_base(Path(root) / "fixture")
        fingerprint = sha256(db.read_bytes()).hexdigest()
        modes = [(LEGACY, False)]
        if sdk == "2.3.0":
            modes += [(MODERN, False), (MODERN, True)]
        for era, direct in modes:
            await sample(db, sdk, era, direct)  # import and interpreter warm-up
            runs = []
            for _ in range(count):
                if sdk == "2.3.0" and cold_schemas:
                    from sapd_wiki.local_mcp.sdk2_adapter import _output_schema
                    _output_schema.cache_clear()
                runs.append(await sample(db, sdk, era, direct))
            assert sha256(db.read_bytes()).hexdigest() == fingerprint
            def summary(key):
                values = sorted(v[key] / 1e6 for v in runs)
                return [round(statistics.median(values), 3), round(values[math.ceil(.95*count)-1], 3)]
            print(json.dumps({"sdk": sdk, "protocol": era, "direct": direct, "runs": count,
                              "cold_schemas": cold_schemas and sdk == "2.3.0",
                              "fixture_sha256": fingerprint, "median_p95_ms": {
                                  k: summary(k) for k in runs[0]}}), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--iterations", type=int, default=20)
    parser.add_argument("--cold-schemas", action="store_true",
                        help="Rebuild the candidate's TypedDict schemas on each run. Interpreter stays warm.")
    parser.add_argument("--candidate", type=Path, help="Optional isolated SDK 2 interpreter")
    opts = parser.parse_args()
    if not 1 <= opts.iterations <= 100 or (opts.candidate and version("mcp") != "1.28.1"):
        parser.error("Use 1–100 iterations and launch --candidate from the 1.28.1 interpreter")
    logging.disable(logging.CRITICAL)
    asyncio.run(measure(opts.iterations, cold_schemas=opts.cold_schemas))
    if opts.candidate:
        subprocess.run([str(opts.candidate), "-IB", str(Path(__file__).resolve()),
                        "--iterations", str(opts.iterations),
                        *(["--cold-schemas"] if opts.cold_schemas else [])], check=True, timeout=180)
