"""Real installed MCP clients against owned, disposable loopback fixture servers only."""
from __future__ import annotations

import argparse
import asyncio
import base64
from contextlib import AsyncExitStack, asynccontextmanager
from hashlib import sha256
from importlib.metadata import version
import json
import os
from pathlib import Path
import shutil
import signal
import socket
import sys
import tempfile
from time import perf_counter
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[2]
LAUNCH = ROOT / "scripts" / "run_isolated_mcp.py"
REF = "fixture://objects/public-a"
NAMES = ["search_knowledge", "get_knowledge_object", "get_related_knowledge",
         "get_source_evidence", "get_knowledge_version"]
LEGACY, MODERN = "2025-11-25", "2026-07-28"


def endpoint(receipt):
    url = urlsplit(receipt["url"])
    if (not url.port or url.port < 1024 or url.port in (5173, 28774, 28775, 28776)
            or url.geturl() != f"http://127.0.0.1:{url.port}/mcp"):
        raise ValueError("Unexpected test listener")
    return url


def isolated_env(tmp):
    # No inherited auth, proxy, model, telemetry or persistent client settings.
    return {"HOME": tmp, "TMPDIR": tmp, "XDG_CONFIG_HOME": tmp, "LANG": "en_US.UTF-8",
            "MCP_REMOTE_CONFIG_DIR": str(Path(tmp) / "bridge"), "NO_PROXY": "*",
            "PATH": os.defpath, **({"SYSTEMROOT": os.environ["SYSTEMROOT"]} if os.name == "nt" else {})}


async def stop(process, signum=signal.SIGINT):
    if process.returncode is None:
        process.send_signal(signum)
        try:
            await asyncio.wait_for(process.wait(), 8)
        except TimeoutError:
            process.kill()
            await process.wait()
            raise


@asynccontextmanager
async def serve(interpreter, profile, signum=signal.SIGINT):
    with tempfile.TemporaryDirectory(prefix="sapd-server-") as home:
        proc = await asyncio.create_subprocess_exec(
            interpreter, "-IB", LAUNCH, "--profile", profile, "--with-previews", cwd=home,
            env=isolated_env(home), stdin=asyncio.subprocess.DEVNULL, stdout=asyncio.subprocess.PIPE)
        try:
            ready = json.loads(await asyncio.wait_for(proc.stdout.readline(), 20))
            url = endpoint(ready)
            assert ready["profile"] == profile
            assert ready["sdk"] == ("1.28.1" if profile == "legacy" else "2.3.0")
            assert [p["byte_count"] for p in ready["previews"]] == [786432, 1012167, 1048576, 1048577]
            assert len(list(Path(home).glob("sapd-isolated-mcp-*"))) == 1
            yield ready
        finally:
            await stop(proc, signum)
        assert proc.returncode == 0
        assert not list(Path(home).glob("sapd-isolated-mcp-*")), "Leaked fixture after shutdown"
        with socket.socket() as check:
            check.settimeout(.5)
            assert check.connect_ex(("127.0.0.1", url.port)) != 0, "Listener survived process shutdown"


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


async def sdk_client(ready):
    endpoint(ready)
    sdk = version("mcp")
    started = perf_counter()
    async with AsyncExitStack() as stack:
        if sdk == "2.3.0":
            from mcp.client import Client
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
            http = await stack.enter_async_context(httpx.AsyncClient(trust_env=False))
            reader, writer, _ = await stack.enter_async_context(
                streamable_http_client(ready["url"], http_client=http, terminate_on_close=False))
            client = await stack.enter_async_context(ClientSession(reader, writer))
            negotiated, discovered = (await client.initialize()).protocolVersion, False
        assert negotiated == (MODERN if discovered else LEGACY)
        tools = [v.model_dump(by_alias=True, exclude_none=True) for v in (await client.list_tools()).tools]
        first = None

        async def call(name, args):
            nonlocal first
            result = await client.call_tool(name, arguments=args)
            if first is None:
                first = round(1000 * (perf_counter() - started), 1)
            return result.model_dump(by_alias=True, exclude_none=True)

        result = await exercise(ready, tools, call)
        return {"server": ready["profile"], "client": sdk, "negotiated": negotiated,
                "discovered": discovered, "import_to_first_ms": first, **result}


async def native_listing(ready, command, options, package, home, env):
    # The stock list-only client also probes resources/list. SAPD advertises
    # tools only. Check the tool result itself, independently of its exit code.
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
    passed = not timed_out and client.returncode == 0 and listed == NAMES
    print(json.dumps({"server": ready["profile"], "client": "mcp-remote-client 0.1.38",
                      "list_only": True, "passed": passed, "timeout_12s": timed_out,
                      "printed_names": listed, "received_names": received}), flush=True)
    return passed


async def bridge_client(ready, package, *, check_listing=False):
    url = endpoint(ready)
    meta = json.loads((package / "package.json").read_text())
    assert (meta["name"], meta["version"]) == ("mcp-remote", "0.1.38")
    node = shutil.which("node")
    if not node:
        raise RuntimeError("node is required for the selected bridge")
    with tempfile.TemporaryDirectory(prefix="sapd-bridge-") as home:
        env = {**isolated_env(home), "SAPD_TEST_PORT": str(url.port)}
        command = [node, "--require", Path(__file__).with_name("loopback_only.cjs").resolve()]
        options = [ready["url"], "--transport", "http-only", "--host", "127.0.0.1"]
        listed = not check_listing or await native_listing(ready, command, options, package, home, env)
        proxy = await asyncio.create_subprocess_exec(
            *command, package / "dist/proxy.js", *options, cwd=home, env=env, limit=2**21,
            stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE)
        try:
            seq = 0

            async def rpc(method, **params):
                nonlocal seq
                seq += 1
                frame = {"jsonrpc": "2.0", "method": method, "params": params}
                if method != "notifications/initialized":
                    frame["id"] = seq
                proxy.stdin.write(json.dumps(frame).encode() + b"\n")
                await proxy.stdin.drain()
                if "id" in frame:
                    reply = json.loads(await asyncio.wait_for(proxy.stdout.readline(), 12))
                    assert reply.get("id") == seq and "error" not in reply, method
                    return reply["result"]

            init = await rpc("initialize", clientInfo={"name": "local-test", "version": "1"},
                             capabilities={}, protocolVersion=LEGACY)
            assert init["protocolVersion"] == LEGACY
            await rpc("notifications/initialized")
            listing = (await rpc("tools/list"))["tools"]
            result = await exercise(ready, listing, lambda name, args: rpc("tools/call", name=name, arguments=args))
        finally:
            await stop(proxy)
        return {"server": ready["profile"], "client": "mcp-remote 0.1.38 stdio",
                "negotiated": LEGACY, **result}, listed


async def matrix(options):
    legacy = Path(sys.executable)
    assert version("mcp") == "1.28.1"
    candidate = options.candidate.absolute()
    listing_passed = True
    # Candidate followed by old interpreter on an independent socket. Run the
    # same installed clients again, including the SDK 2 auto-negotiation path.
    for profile, interpreter in (("candidate", candidate), ("legacy", legacy)):
        async with serve(interpreter, profile) as ready:
            for python in (candidate, legacy):
                with tempfile.TemporaryDirectory(prefix="sapd-client-") as home:
                    process = await asyncio.create_subprocess_exec(
                        python, "-IB", Path(__file__).resolve(), "--worker", cwd=home,
                        env=isolated_env(home), stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE)
                    try:
                        output, _ = await asyncio.wait_for(process.communicate(json.dumps(ready).encode()), 40)
                        assert process.returncode == 0
                        print(json.dumps(json.loads(output)), flush=True)
                    finally:
                        await stop(process)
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
    parser.add_argument("--worker", action="store_true", help=argparse.SUPPRESS)
    args = parser.parse_args()
    if not __debug__:
        parser.error("Assertions must be enabled")
    if args.native_list and not args.bridge:
        parser.error("--native-list requires --bridge")
    if args.worker:
        print(json.dumps(asyncio.run(sdk_client(json.load(sys.stdin)))))
    elif args.candidate:
        asyncio.run(matrix(args))
    else:
        parser.error("--candidate is required")
