"""Real installed MCP clients against owned, disposable loopback fixture servers only."""
from __future__ import annotations

import argparse
import asyncio
import base64
from contextlib import AsyncExitStack
from hashlib import sha256
from importlib.metadata import version
import json
import re
from pathlib import Path
import signal
import sys
import tempfile
from time import perf_counter

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
from list_isolated_mcp import (
    LEGACY, NAMES, bridge_command, bridge_session, checked_directory, checked_first_query, endpoint, isolated_env,
    invalid_constant, serve, stop, unique_fields, verify_observation,
)

REF = "fixture://objects/public-a"
MODERN = "2026-07-28"


def timings(started, loaded, handshake, listed, first):
    boundaries = (started, loaded, handshake, listed, first)
    if list(boundaries) != sorted(boundaries):
        raise ValueError("Invalid phase order")
    keys = ("imports_ms", "connect_and_negotiate_ms", "list_ms", "first_query_ms")
    parts = {k: round(1000 * (b - a), 3) for k, a, b in zip(keys, boundaries, boundaries[1:])}
    parts["client_to_first_ms"] = round(1000 * (first - started), 3)
    return parts


def stock_result(log, status, timed_out=False):
    # "Received message" logs and process.exit(0) do not resolve client.request().
    matches = list(re.finditer(r"^\[\d+\] Tools: ", log, re.M))
    if (timed_out or status != 0 or len(matches) != 1
            or any(marker in log for marker in ("Request timed out", "Error requesting ",
                                                 "Fatal error:", "Transport error:"))):
        return False
    try:
        value, _ = json.JSONDecoder(object_pairs_hook=unique_fields, parse_constant=invalid_constant
                                    ).raw_decode(log[matches[0].end():].lstrip())
        checked_directory(value)
    except (ValueError, AttributeError, TypeError):
        return False
    return True


async def exercise(ready, listing, call):
    assert [t["name"] for t in listing] == NAMES
    assert all(t["annotations"]["readOnlyHint"] for t in listing)
    responses = []
    for name, args in zip(NAMES, [{"query": "common", "limit": 1}, *[{"canonical_ref": REF}] * 3, {}]):
        reply = await call(name, args)
        assert not reply.get("isError") and reply["structuredContent"]["content_trust"] == "untrusted_reference"
        responses.append(reply["structuredContent"])
    assert len({r["correlation_id"] for r in responses}) == 5
    assert len({r["knowledge_version"] for r in responses}) == 1
    assert responses[0]["data"]["items"][0]["canonical_ref"] == responses[1]["data"]["canonical_ref"] == REF
    assert responses[2]["data"]["items"] and responses[3]["data"]["items"]
    images = []
    for preview in ready["previews"]:
        ref, size = preview["canonical_ref"], preview["byte_count"]
        default = await call(NAMES[1], {"canonical_ref": ref})
        assert [block["type"] for block in default["content"]] == ["text"]
        result = await call(NAMES[1], {"canonical_ref": ref, "include_visual": True})
        detail = result["structuredContent"]["data"]
        assert detail == default["structuredContent"]["data"]
        visual = detail["content_asset_links"]["visual"]
        assert detail["canonical_ref"] == visual["owner_ref"] == ref
        assert visual["asset_hash"] == preview["asset_hash"] and visual["byte_count"] == size
        if size > 1048576:
            assert len(result["content"]) == 1 and "超过原生预览预算" in result["content"][0]["text"]
            continue
        assert [item["type"] for item in result["content"]] == ["text", "image"]
        image = result["content"][1]
        raw = base64.b64decode(image["data"], validate=True)
        assert len(raw) == size and image["mimeType"] == "image/png"
        assert sha256(raw).hexdigest() == preview["asset_hash"]
        images.append(size)
    denied = await call(NAMES[4], {"unregistered": "refuse"})
    assert denied["isError"] and not denied.get("structuredContent")
    return {"five_tools": True, "image_bytes": images, "oversize_text_only": True, "extra_arg_rejected": True}


async def first_search(call, started, listed):
    response = await call(NAMES[0], {"query": "common", "limit": 1})
    received = perf_counter()
    first = checked_first_query(response)
    verified = perf_counter()
    return {"first_query": first, "validate_ms": round((verified - received) * 1000, 3),
            "query_roundtrip_ms": round((received - listed) * 1000, 3),
            "client_to_verified_ms": round((verified - started) * 1000, 3)}


async def sdk_client(ready, *, first_only=False):
    endpoint(ready)
    sdk = version("mcp")
    started = perf_counter()
    async with AsyncExitStack() as stack:
        if sdk == "2.3.0":
            from mcp.client import Client
            loaded = perf_counter()
            client = await stack.enter_async_context(Client(ready["url"], mode="auto", read_timeout_seconds=8))
            negotiated = client.protocol_version
            discovered = client.session.discover_result is not None
            assert discovered == (ready["profile"] == "candidate")
            if discovered:
                assert MODERN in client.session.discover_result.supported_versions
        else:
            assert sdk == "1.28.1"
            import httpx
            from mcp import ClientSession
            from mcp.client.streamable_http import streamable_http_client
            loaded = perf_counter()
            http = await stack.enter_async_context(httpx.AsyncClient(trust_env=False))
            reader, writer, _ = await stack.enter_async_context(
                streamable_http_client(ready["url"], http_client=http, terminate_on_close=False))
            client = await stack.enter_async_context(ClientSession(reader, writer))
            negotiated, discovered = (await client.initialize()).protocolVersion, False
        assert negotiated == (MODERN if discovered else LEGACY)
        handshake = perf_counter()
        tools = checked_directory((await client.list_tools()).model_dump(by_alias=True, exclude_none=True))
        listed = perf_counter()
        first = None

        async def call(name, args):
            nonlocal first
            result = (await client.call_tool(name, arguments=args)).model_dump(by_alias=True, exclude_none=True)
            if first is None:
                first = perf_counter()
            return result

        result = (await first_search(call, started, listed) if first_only
                  else await exercise(ready, tools, call))
        return {"server": ready["profile"], "client": sdk, "negotiated": negotiated,
                "discovered": discovered, "import_to_first_ms": round((first - started) * 1000, 1),
                "phases": timings(started, loaded, handshake, listed, first), **result}


async def native_listing(ready, command, options, package, home, env):
    # The stock list-only client also probes resources/list. SAPD advertises
    # tools only. A CLI error or timeout still fails this separate check.
    client = await asyncio.create_subprocess_exec(
        *command, package / "dist/client.js", *options, cwd=home, env=env,
        stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.STDOUT)
    read = asyncio.create_task(client.stdout.read())
    timed_out = False
    try:
        await asyncio.wait_for(client.wait(), 12)
    except TimeoutError:
        timed_out = True
    finally:
        await stop(client)
    log = (await asyncio.wait_for(read, 2)).decode()
    listed, received = [], []
    if "Tools:" in log:
        listing, _ = json.JSONDecoder().raw_decode(log.split("Tools:", 1)[1].lstrip())
        listed = [tool["name"] for tool in listing["tools"]]
    for section in log.split("Received message:")[1:]:
        message, _ = json.JSONDecoder().raw_decode(section.lstrip())
        if "tools" in message.get("result", {}):
            received = [tool["name"] for tool in message["result"]["tools"]]
    passed = stock_result(log, client.returncode, timed_out)
    print(json.dumps({"server": ready["profile"], "client": "mcp-remote-client 0.1.38",
                      "list_only": True, "passed": passed, "timeout_12s": timed_out,
                      "printed_names": listed, "received_names": received}), flush=True)
    return passed


async def bridge_client(ready, package, *, check_listing=False, first_only=False):
    url = endpoint(ready)
    stock_ok = True
    if check_listing:
        with tempfile.TemporaryDirectory(prefix="sapd-stock-") as home:
            env = {**isolated_env(home), "SAPD_TEST_PORT": str(url.port)}
            options = [ready["url"], "--transport", "http-only", "--host", "127.0.0.1"]
            stock_ok = await native_listing(ready, bridge_command(package), options, package, home, env)
    started = perf_counter()
    async with bridge_session(ready, package) as proxy:
        listing, handshake, listed = await proxy.list_tools()
        first = None

        async def call(name, args):
            nonlocal first
            reply = await proxy.rpc("tools/call", name=name, arguments=args)
            if first is None:
                first = perf_counter()
            return reply

        result = (await first_search(call, started, listed) if first_only
                  else await exercise(ready, listing["tools"], call))
    phases = timings(started, started, handshake, listed, first)
    del phases["imports_ms"]  # Node process startup is part of connect_and_negotiate_ms.
    return {"server": ready["profile"], "client": "mcp-remote 0.1.38 stdio",
            "negotiated": LEGACY, "phases": phases, **result}, stock_ok


async def sdk_process(python, ready, *, first_only=False):
    with tempfile.TemporaryDirectory(prefix="sapd-client-") as home:
        flags = ["--first-query"] if first_only else []
        process = await asyncio.create_subprocess_exec(
            python, "-IB", Path(__file__).resolve(), "--worker", *flags, cwd=home,
            env=isolated_env(home), stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE)
        try:
            output, _ = await asyncio.wait_for(process.communicate(json.dumps(ready).encode()), 40)
            assert process.returncode == 0
            return json.loads(output)
        finally:
            await stop(process)


async def observed_matrix(options):
    """A fresh service per client, so each audit can be checked independently."""
    assert version("mcp") == "1.28.1"
    old, new = Path(sys.executable), options.candidate.absolute()
    for profile, interpreter in (("candidate", new), ("legacy", old)):
        for client in (new, old, None):
            observation = {}
            start = perf_counter()
            async with serve(interpreter, profile, with_previews=False, observation=observation) as ready:
                started = perf_counter()
                if client:
                    receipt = await sdk_process(client, ready, first_only=True)
                else:
                    receipt, _ = await bridge_client(ready, options.bridge.absolute(), first_only=True)
                verified = perf_counter()
            mode = "bridge" if not client else "discover" if receipt["discovered"] else "initialize"
            verify_observation(receipt["first_query"], observation, mode=mode)
            receipt.update(observation=observation, server_ready_ms=round(1000 * (started - start), 3),
                           run_to_client_exit_ms=round(1000 * (verified - start), 3))
            print(json.dumps(receipt), flush=True)


async def matrix(options):
    legacy = Path(sys.executable)
    assert version("mcp") == "1.28.1"
    candidate = options.candidate.absolute()
    listing_passed = True
    # Candidate followed by old interpreter on an independent socket. Run the
    # same installed clients again, including the SDK 2 auto-negotiation path.
    for profile, interpreter in (("candidate", candidate), ("legacy", legacy)):
        server_start = perf_counter()
        async with serve(interpreter, profile) as ready:
            print(json.dumps({"server": profile, "server_ready_ms": round(1000 * (perf_counter() - server_start), 3)}),
                  flush=True)
            for python in (candidate, legacy):
                print(json.dumps(await sdk_process(python, ready)), flush=True)
            if options.bridge:
                result, listed = await bridge_client(ready, options.bridge.absolute(), check_listing=options.native_list)
                listing_passed &= listed
                print(json.dumps(result), flush=True)
        async with serve(interpreter, profile, signal.SIGTERM):
            pass
        print(json.dumps({"server": profile, "listener_released": True,
                          "fixture_removed": ["SIGINT", "SIGTERM"]}), flush=True)
    if not listing_passed:
        raise SystemExit("Standalone mcp-remote-client did not complete tools/list on every server")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--candidate", type=Path)
    parser.add_argument("--bridge", type=Path, help="Optional local mcp-remote 0.1.38 package directory")
    parser.add_argument("--native-list", action="store_true", help="Also run the installed list-only CLI")
    parser.add_argument("--first-query", action="store_true", help="Separate server and audit for each client")
    parser.add_argument("--worker", action="store_true", help=argparse.SUPPRESS)
    args = parser.parse_args()
    if not __debug__:
        parser.error("Assertions must be enabled")
    if args.native_list and not args.bridge:
        parser.error("--native-list requires --bridge")
    if args.worker:
        print(json.dumps(asyncio.run(sdk_client(json.load(sys.stdin), first_only=args.first_query))))
    elif args.first_query:
        if not args.bridge or not args.candidate or args.native_list:
            parser.error("--first-query requires --candidate and --bridge without --native-list")
        asyncio.run(observed_matrix(args))
    elif args.candidate:
        asyncio.run(matrix(args))
    else:
        parser.error("--candidate is required")
