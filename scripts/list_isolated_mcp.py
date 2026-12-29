"""List SAPD synthetic tools via a standalone MCP SDK client or an installed stdio bridge."""
from __future__ import annotations

import argparse
import asyncio
from contextlib import AsyncExitStack, asynccontextmanager
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import shutil
import signal
import socket
import sys
import tempfile
from time import perf_counter
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
LAUNCH = ROOT / "scripts" / "run_isolated_mcp.py"
GUARD = ROOT / "tests" / "protocol_043" / "loopback_only.cjs"
NAMES = ["search_knowledge", "get_knowledge_object", "get_related_knowledge",
         "get_source_evidence", "get_knowledge_version"]
LEGACY = "2025-11-25"
MODERN = "2026-07-28"
VERSION_FIELDS = ("knowledge_version", "policy_version", "identity_version", "grant_version")
OUTPUT_FIELDS = {"contract_version", "source_channel", "content_trust", "data", "page",
                 "warnings", "correlation_id", *VERSION_FIELDS}
# Fixed synthetic base and local-loopback grant. A simultaneous drift in the
# service and audit writer must also fail this compatibility check.
FIXTURE_POLICY = {"policy_version": "base-all-business-content-v1",
                  "identity_version": "base-stable-ref-v1", "grant_version": "local-loopback-v1"}


def endpoint(receipt):
    url = urlsplit(receipt["url"])
    if (not url.port or url.port < 1024 or url.port in (5173, 28774, 28775, 28776)
            or receipt["url"] != f"http://127.0.0.1:{url.port}/mcp"):
        raise ValueError("Unexpected test listener")
    return url


def isolated_env(tmp):
    # No inherited auth, proxy, model, telemetry or persistent client settings.
    return {"HOME": tmp, "TMPDIR": tmp, "XDG_CONFIG_HOME": tmp, "LANG": "en_US.UTF-8",
            "MCP_REMOTE_CONFIG_DIR": str(Path(tmp) / "bridge"), "NO_PROXY": "*",
            "PATH": os.defpath, **({"SYSTEMROOT": os.environ["SYSTEMROOT"]} if os.name == "nt" else {})}


async def stop(process, signum=signal.SIGINT):
    if process.returncode is None:
        try:
            process.send_signal(signum)
        except ProcessLookupError:
            pass
        try:
            await asyncio.wait_for(process.wait(), 8)
        except TimeoutError:
            process.kill()
            await process.wait()
            raise


@asynccontextmanager
async def serve(interpreter, profile, signum=signal.SIGINT, *, with_previews=True, observation=None, verify_five=False):
    with tempfile.TemporaryDirectory(prefix="sapd-server-") as home:
        options = ["--with-previews"] if with_previews else []
        if observation is not None:
            options.append("--observe-five" if verify_five else "--observe-first")
        proc = await asyncio.create_subprocess_exec(
            interpreter, "-IB", LAUNCH, "--profile", profile, *options, cwd=home,
            env=isolated_env(home), stdin=asyncio.subprocess.DEVNULL, stdout=asyncio.subprocess.PIPE)
        try:
            line = await asyncio.wait_for(proc.stdout.readline(), 20)
            if not line:
                raise RuntimeError("Fixture server did not start. Check the selected SDK profile.")
            ready = json.loads(line)
            url = endpoint(ready)
            sizes = [786432, 1012167, 1048576, 1048577] if with_previews else []
            if (ready["profile"] != profile or ready["sdk"] != {"legacy": "1.28.1", "candidate": "2.3.0"}[profile]
                    or [p["byte_count"] for p in ready["previews"]] != sizes
                    or len(list(Path(home).glob("sapd-isolated-mcp-*"))) != 1):
                raise RuntimeError("Unexpected fixture identity")
            yield ready
        finally:
            await stop(proc, signum)
        if proc.returncode != 0 or list(Path(home).glob("sapd-isolated-mcp-*")):
            raise RuntimeError("Fixture shutdown failed")
        if observation is not None:
            raw = await asyncio.wait_for(proc.stdout.read(), 2)
            observation.update(json.loads(raw, object_pairs_hook=unique_fields, parse_constant=invalid_constant))
        with socket.socket() as check:
            check.settimeout(.5)
            if check.connect_ex(("127.0.0.1", url.port)) == 0:
                raise RuntimeError("Listener survived shutdown")


def checked_directory(result):
    tools = result.get("tools")
    # SDK 2 fills in these fields even when reading an older server response.
    if (not isinstance(tools, list) or set(result) - {"tools", "_meta", "ttlMs", "cacheScope", "resultType"}
            or result.get("resultType", "complete") != "complete"
            or [tool.get("name") for tool in tools] != NAMES
            or any(tool.get("annotations", {}).get("readOnlyHint") is not True
                   or tool.get("inputSchema", {}).get("type") != "object" for tool in tools)):
        raise ValueError("Incomplete or invalid tool directory")
    return tools


def unique_fields(pairs):
    obj = dict(pairs)
    if len(obj) != len(pairs):
        raise ValueError("Duplicate JSON field")
    return obj


def invalid_constant(value):
    raise ValueError("Invalid JSON constant")


def read_result(raw, request_id):
    if not raw.endswith(b"\n"):
        raise ValueError("Missing or incomplete response")
    frame = json.loads(raw.decode("utf-8"), object_pairs_hook=unique_fields, parse_constant=invalid_constant)
    if (not isinstance(frame, dict) or set(frame) != {"jsonrpc", "id", "result"}
            or frame["jsonrpc"] != "2.0" or type(frame["id"]) is not int
            or frame["id"] != request_id or not isinstance(frame["result"], dict)):
        raise ValueError("Unexpected JSON-RPC reply or RPC error")
    return frame["result"]


class Bridge:
    def __init__(self, process, timeout):
        self.process, self.timeout, self.sequence = process, timeout, 0

    async def rpc(self, method, **params):
        frame = {"jsonrpc": "2.0", "method": method, "params": params}
        if method != "notifications/initialized":
            self.sequence += 1
            frame["id"] = self.sequence
        async with asyncio.timeout(self.timeout):
            self.process.stdin.write(json.dumps(frame).encode() + b"\n")
            await self.process.stdin.drain()
            if "id" in frame:
                return read_result(await self.process.stdout.readline(), frame["id"])

    async def list_tools(self):
        init = await self.rpc("initialize", clientInfo={"name": "sapd-isolated-list", "version": "1"},
                              capabilities={}, protocolVersion=LEGACY)
        if init.get("protocolVersion") != LEGACY or not isinstance(init.get("capabilities", {}).get("tools"), dict):
            raise ValueError("Unexpected MCP handshake")
        await self.rpc("notifications/initialized")
        handshake = perf_counter()
        result = await self.rpc("tools/list")
        checked_directory(result)
        return result, handshake, perf_counter()


def bridge_command(package):
    meta = json.loads((package / "package.json").read_text())
    if (meta["name"], meta["version"]) != ("mcp-remote", "0.1.38"):
        raise ValueError("Expected a local mcp-remote 0.1.38 installation")
    node = shutil.which("node")
    if not node:
        raise RuntimeError("Node is required for this bridge")
    return [node, "--require", GUARD]


@asynccontextmanager
async def bridge_session(ready, package, timeout=12):
    url = endpoint(ready)
    command = bridge_command(package)
    with tempfile.TemporaryDirectory(prefix="sapd-bridge-") as home:
        env = {**isolated_env(home), "SAPD_TEST_PORT": str(url.port)}
        proxy = await asyncio.create_subprocess_exec(
            *command, package / "dist/proxy.js", ready["url"], "--transport", "http-only", "--host", "127.0.0.1",
            cwd=home, env=env, limit=2**21, stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE)
        try:
            yield Bridge(proxy, timeout)
            # Require a clean EOF, never a second unsolicited frame or a late failure.
            proxy.stdin.close()
            async with asyncio.timeout(5):
                if await proxy.stdout.read(1) or await proxy.wait() != 0:
                    raise RuntimeError("Unexpected bridge output or exit status")
        finally:
            await stop(proxy)


class Standalone:
    """Public SDK calls only. The SDK owns the transport, callbacks and request IDs."""

    def __init__(self, client, version, negotiated, loaded, handshake, timeout):
        self.client, self.version, self.negotiated = client, version, negotiated
        self.loaded, self.handshake, self.timeout = loaded, handshake, timeout

    async def list_tools(self):
        async with asyncio.timeout(self.timeout):
            result = (await self.client.list_tools()).model_dump(by_alias=True, exclude_none=True)
        checked_directory(result)
        return result, self.handshake, perf_counter()

    async def rpc(self, method, *, name, arguments):
        if method != "tools/call" or name not in NAMES:
            raise ValueError("Unexpected standalone operation")
        async with asyncio.timeout(self.timeout):
            reply = await self.client.call_tool(name, arguments=arguments)
        return reply.model_dump(by_alias=True, exclude_none=True)


@asynccontextmanager
async def sdk_lifetime(close_timeout=5):
    # Enter the timeout outside the SDK's own async contexts so cancellation
    # unwinds on the original task, including when opening the session fails.
    async with asyncio.timeout(None) as deadline, AsyncExitStack() as stack:
        try:
            yield stack
        finally:
            deadline.reschedule(asyncio.get_running_loop().time() + close_timeout)
    if deadline.expired():
        raise TimeoutError("Standalone client shutdown timed out")


@asynccontextmanager
async def standalone_session(ready, timeout):
    endpoint(ready)
    from importlib.metadata import version
    sdk = version("mcp")
    async with sdk_lifetime() as stack:
        if sdk == "2.3.0" and version("mcp-types") == sdk:
            from mcp.client import Client
            loaded = perf_counter()
            async with asyncio.timeout(timeout):
                instance = Client(ready["url"], mode="auto", read_timeout_seconds=timeout)
                client = await stack.enter_async_context(instance)
                negotiated = client.protocol_version
        elif sdk == "1.28.1":
            import httpx
            from mcp import ClientSession
            from mcp.client.streamable_http import streamable_http_client
            loaded = perf_counter()
            async with asyncio.timeout(timeout):
                http = await stack.enter_async_context(httpx.AsyncClient(trust_env=False))
                read, write, _ = await stack.enter_async_context(
                    streamable_http_client(ready["url"], http_client=http, terminate_on_close=False))
                client = await stack.enter_async_context(ClientSession(read, write))
                negotiated = (await client.initialize()).protocolVersion
        else:
            raise ValueError("Unsupported standalone SDK")
        expected = MODERN if sdk == "2.3.0" and ready["profile"] == "candidate" else LEGACY
        if negotiated != expected:
            raise ValueError("Unexpected standalone protocol version")
        yield Standalone(client, sdk, negotiated, loaded, perf_counter(), timeout)


def checked_first_query(result):
    """Require the exact business object for the fixed common/limit=1 fixture query."""
    if (result.get("isError", False) is not False or "error" in result
            or result.get("resultType", "complete") != "complete"):
        raise ValueError("First query failed")
    payload = result["structuredContent"]
    rows = payload["data"]["items"]
    if (payload["contract_version"] != "sapd-mcp-tools-v1" or payload["content_trust"] != "untrusted_reference"
            or not isinstance(rows, list) or len(rows) != 1
            or rows[0]["canonical_ref"] != "fixture://objects/public-a"
            or rows[0]["display_name"] != "Synthetic common Alpha" or rows[0]["code"] != "STD-A"
            or not all(isinstance(payload.get(k), str) and payload[k] for k in ("knowledge_version", "correlation_id"))):
        raise ValueError("First query returned an unexpected object")
    return {**{k: rows[0][k] for k in ("canonical_ref", "display_name", "code")},
            **{k: payload[k] for k in ("knowledge_version", "correlation_id")}}


def verify_observation(first, observation, *, mode="bridge"):
    calls = {"bridge": 2, "discover": 0, "initialize": 1}[mode]
    duration = observation.get("duration_ms")
    if (type(duration) is not int or duration < 0 or type(observation.get("returned_count")) is not int
            or type(observation.get("initializations")) is not int
            or type(observation.get("bridge_probes")) is not int
            or observation != {"protocols": [LEGACY] * calls, "initializations": calls,
                               "bridge_probes": int(mode == "bridge"),
                               "tool_name": NAMES[0], "returned_count": 1,
                               "duration_ms": duration, "knowledge_version": first["knowledge_version"],
                               "correlation_id": first["correlation_id"]}):
        raise ValueError("Connection or audit did not match the first query")


def checked_five(results, observation, *, mode="bridge"):
    """Tie every fixture result to its own successful, anonymous audit record."""
    if list(results) != NAMES:
        raise ValueError("Incomplete call sequence")
    for name, result in results.items():
        content = result.get("structuredContent")
        if not isinstance(content, dict) or set(content) != OUTPUT_FIELDS:
            raise ValueError(f"Unexpected structured output fields for {name}")
    first = checked_first_query(results[NAMES[0]])
    versions = {"knowledge_version": first["knowledge_version"], **FIXTURE_POLICY}
    ref = first["canonical_ref"]
    calls = observation["calls"]
    if not isinstance(calls, list) or len(calls) != 5:
        raise ValueError("Expected five audited calls")
    connections = {k: v for k, v in observation.items() if k != "calls"}
    n = {"bridge": 2, "discover": 0, "initialize": 1}[mode]
    if (type(connections.get("initializations")) is not int or type(connections.get("bridge_probes")) is not int
            or connections != {"initializations": n, "bridge_probes": int(mode == "bridge"),
                               "protocols": [LEGACY] * n}):
        raise ValueError("Unexpected client connection records")
    identities, data = set(), []
    for name, count, event in zip(NAMES, (1, 1, 2, 1, 1), calls):
        reply = results[name]
        content = reply["structuredContent"]
        token = content["correlation_id"]
        duration = event["duration_ms"]
        page = content["page"]
        cursor = page["next_cursor"]
        first_page = name == NAMES[0]
        if (reply.get("isError", False) is not False or "error" in reply
                or reply.get("resultType", "complete") != "complete"
                or content["contract_version"] != "sapd-mcp-tools-v1"
                or content["content_trust"] != "untrusted_reference" or content["source_channel"] != "sapd_wiki"
                or page["has_more"] is not first_page
                or (first_page and (not isinstance(cursor, str) or not cursor))
                or (not first_page and cursor is not None) or content["warnings"] != []
                or any(content[key] != versions[key] for key in VERSION_FIELDS)
                or not isinstance(token, str) or not token.strip() or token in identities
                or type(duration) is not int or duration < 0 or type(event["returned_count"]) is not int
                or event != {"tool_name": name, "returned_count": count, "correlation_id": token,
                             "duration_ms": duration, **versions}):
            raise ValueError(f"Response and audit do not agree for {name}")
        identities.add(token)
        data.append(content["data"])
    search, detail, related, sources, version = data
    evidence, = sources["items"]
    if (search["total_count"] != 3 or detail["canonical_ref"] != ref
            or detail["code"] != first["code"] or detail["display_name"] != first["display_name"]
            or detail["definition"] != "Synthetic complete standard content Alpha."
            or related["anchor"]["canonical_ref"] != ref or related["total_count"] != 2
            or related["returned_count"] != 2 or related["coverage"] != "full_match_set"
            or [(row["relation_ref"], row["related_object"]["canonical_ref"]) for row in related["items"]]
            != [("fixture://relations/a-to-b", "fixture://objects/public-b"),
                ("fixture://relations/a-to-c", "fixture://objects/public-c")]
            or evidence["canonical_ref"] != ref or evidence["source_sheet"] != "Controls"
            or evidence["source_cell"] != "C2" or evidence["evidence_ref"] != "base:evidence:evidence-a"
            or evidence["source_hash"] != "sha256:" + "e" * 64 or evidence["excerpt_included"] is not False
            or any(version.get(key) != versions[key]
                   for key in ("knowledge_version", "policy_version", "identity_version"))
            or not re.fullmatch("sha256:[0-9a-f]{64}", version["manifest_digest"])
            or version["manifest_digest"] != version["base_manifest_digest"]
            or "base-" + version["manifest_digest"].removeprefix("sha256:")[:16] != first["knowledge_version"]):
        raise ValueError("Fixture detail, relations, source or version did not match")
    return sha256(json.dumps(data, sort_keys=True, ensure_ascii=False, allow_nan=False).encode()).hexdigest()


async def run(args, interpreter=None):
    start = perf_counter()
    observation = {} if args.first_query else None
    async with serve(interpreter or sys.executable, args.profile, with_previews=False,
                     observation=observation, verify_five=args.verify_five) as ready:
        started = perf_counter()
        standalone = args.client == "standalone"
        session = (standalone_session(ready, args.timeout) if standalone else
                   bridge_session(ready, args.bridge.absolute(), args.timeout))
        async with session as proxy:
            result, handshake, listed = await proxy.list_tools()
            protocol = proxy.negotiated if standalone else LEGACY
            mode = ("discover" if protocol == MODERN else "initialize") if standalone else "bridge"
            client_name = f"standalone MCP SDK {proxy.version}" if standalone else "mcp-remote 0.1.38 stdio"
            if args.first_query:
                reply = await proxy.rpc("tools/call", name=NAMES[0], arguments={"query": "common", "limit": 1})
                received = perf_counter()
                first = checked_first_query(reply)
                verified = perf_counter()
                if args.verify_five:
                    replies = {NAMES[0]: reply}
                    tool_ms = {NAMES[0]: round((received - listed) * 1000, 3)}
                    for name in NAMES[1:]:
                        params = {} if name == NAMES[-1] else {"canonical_ref": first["canonical_ref"]}
                        begin_call = perf_counter()
                        replies[name] = await proxy.rpc("tools/call", name=name, arguments=params)
                        tool_ms[name] = round((perf_counter() - begin_call) * 1000, 3)
                    received_all = perf_counter()
            finished = perf_counter()
        closed = perf_counter()
    stopped = perf_counter()
    receipt = {"profile": args.profile, "sdk": ready["sdk"], "client": client_name,
               "negotiated": protocol, "tools": [t["name"] for t in result["tools"]],
               "server_ready_ms": round((started - start) * 1000, 3),
               "client_to_handshake_ms": round((handshake - started) * 1000, 3),
               "list_ms": round((listed - handshake) * 1000, 3)}
    if standalone:
        receipt.update(imports_ms=round((proxy.loaded - started) * 1000, 3),
                       connect_and_negotiate_ms=round((handshake - proxy.loaded) * 1000, 3))
    if args.first_query:
        if args.verify_five:
            receipt.update(data_sha256=checked_five(replies, observation, mode=mode),
                           tool_roundtrip_ms=tool_ms,
                           versions={key: reply["structuredContent"][key] for key in VERSION_FIELDS},
                           client_to_five_ms=round((received_all - started) * 1000, 3))
            if args.full:
                receipt["tool_results"] = replies
        else:
            verify_observation(first, observation, mode=mode)
        receipt.update(first_query=first, observation=observation,
                       query_roundtrip_ms=round((received - listed) * 1000, 3),
                       validate_ms=round((verified - received) * 1000, 3),
                       client_to_verified_ms=round((verified - started) * 1000, 3),
                       startup_to_verified_ms=round((verified - start) * 1000, 3))
        if args.full and not args.verify_five:
            receipt["query_result"] = reply
    if args.full:
        receipt["result"] = result
    if standalone or args.verify_five:
        checked = perf_counter()
        receipt.update(client_close_ms=round((closed - finished) * 1000, 3),
                       server_close_and_observe_ms=round((stopped - closed) * 1000, 3),
                       receipt_check_ms=round((checked - stopped) * 1000, 3),
                       total_ms=round((checked - start) * 1000, 3))
    return receipt


async def rehearse(args):
    """Always re-open the original runtime after the candidate, even when it fails."""
    async def check(profile, python):
        selected = argparse.Namespace(**{**vars(args), "profile": profile, "full": True})
        return await run(selected, python)

    before = await check("legacy", sys.executable)
    try:
        candidate = await check("candidate", args.candidate.absolute())
    finally:
        after = await check("legacy", sys.executable)
        if (after["result"] != before["result"] or after["data_sha256"] != before["data_sha256"]
                or after["versions"] != before["versions"]
                or len({row["correlation_id"] for r in (before, after)
                        for row in r["observation"]["calls"]}) != 10):
            raise RuntimeError("Legacy rollback mismatch")
        print("Legacy rollback verified on a fresh fixture", file=sys.stderr)
    receipts = [before, candidate, after]
    if (candidate["result"] != before["result"] or candidate["data_sha256"] != before["data_sha256"]
            or candidate["versions"] != before["versions"]):
        raise RuntimeError("Candidate directory, business data or versions mismatch")
    if len({row["correlation_id"] for r in receipts for row in r["observation"]["calls"]}) != 15:
        raise RuntimeError("Audit correlation reused across runtimes")
    if not args.full:
        for r in receipts:
            del r["tool_results"], r["result"]
    return {"profile": "rehearsal", "runs": receipts, "default_changed": False}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("--profile", choices=["candidate", "legacy", "rehearsal"], required=True)
    parser.add_argument("--client", choices=["standalone", "bridge"], default="bridge")
    parser.add_argument("--bridge", type=Path, help="Local mcp-remote 0.1.38 package directory")
    parser.add_argument("--timeout", type=float, default=12, help="Per-request deadline in seconds (0 to 30)")
    parser.add_argument("--candidate", type=Path, help="SDK 2 interpreter for an isolated legacy/candidate/legacy rehearsal")
    parser.add_argument("--verify-five", action="store_true", help="Check all five synthetic results and audit rows")
    parser.add_argument("--first-query", action="store_true", help="Verify one synthetic search and its local audit")
    parser.add_argument("--full", action="store_true", help="Include the unmodified tools/list result")
    args = parser.parse_args()
    if (args.client == "bridge") != bool(args.bridge):
        parser.error("Use --client standalone without a bridge, or provide --bridge for the stdio client")
    if args.profile == "rehearsal" and not (args.candidate and args.verify_five):
        parser.error("Rehearsal requires --candidate and --verify-five")
    if args.candidate and args.profile != "rehearsal":
        parser.error("--candidate is for --profile rehearsal only")
    args.first_query |= args.verify_five
    if not 0 < args.timeout <= 30:
        parser.error("Expected 0 < timeout <= 30")
    try:
        if args.client == "standalone":
            # This command owns its process. Isolate SDK imports as well as the transport.
            with tempfile.TemporaryDirectory(prefix="sapd-standalone-") as home:
                os.environ.clear()
                os.environ.update(isolated_env(home))
                receipt = asyncio.run(rehearse(args) if args.profile == "rehearsal" else run(args))
        else:
            receipt = asyncio.run(rehearse(args) if args.profile == "rehearsal" else run(args))
    except TimeoutError:
        sys.exit("Isolated MCP request or cleanup timed out")
    except ExceptionGroup:
        sys.exit("Isolated MCP operation failed or timed out during an SDK session")
    except (ValueError, KeyError, TypeError, AttributeError, RuntimeError, OSError, ImportError) as exc:
        sys.exit(f"Isolated MCP listing failed: {exc}")
    print(json.dumps(receipt, ensure_ascii=False))
