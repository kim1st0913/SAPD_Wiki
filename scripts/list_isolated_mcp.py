"""List SAPD's synthetic tools via an installed mcp-remote stdio bridge. No external URL option."""
from __future__ import annotations

import argparse
import asyncio
from contextlib import asynccontextmanager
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

ROOT = Path(__file__).resolve().parents[1]
LAUNCH = ROOT / "scripts" / "run_isolated_mcp.py"
GUARD = ROOT / "tests" / "protocol_043" / "loopback_only.cjs"
NAMES = ["search_knowledge", "get_knowledge_object", "get_related_knowledge",
         "get_source_evidence", "get_knowledge_version"]
LEGACY = "2025-11-25"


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
async def serve(interpreter, profile, signum=signal.SIGINT, *, with_previews=True):
    with tempfile.TemporaryDirectory(prefix="sapd-server-") as home:
        options = ["--with-previews"] if with_previews else []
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


async def run(args):
    start = perf_counter()
    async with serve(sys.executable, args.profile, with_previews=False) as ready:
        started = perf_counter()
        async with bridge_session(ready, args.bridge.absolute(), args.timeout) as proxy:
            result, handshake, listed = await proxy.list_tools()
    receipt = {"profile": args.profile, "sdk": ready["sdk"], "client": "mcp-remote 0.1.38 stdio",
               "negotiated": LEGACY, "tools": [t["name"] for t in result["tools"]],
               "server_ready_ms": round((started - start) * 1000, 3),
               "client_to_handshake_ms": round((handshake - started) * 1000, 3),
               "list_ms": round((listed - handshake) * 1000, 3)}
    if args.full:
        receipt["result"] = result
    return receipt


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("--profile", choices=["candidate", "legacy"], required=True)
    parser.add_argument("--bridge", type=Path, required=True, help="Local mcp-remote 0.1.38 package directory")
    parser.add_argument("--timeout", type=float, default=12, help="Per-request deadline in seconds (0 to 30)")
    parser.add_argument("--full", action="store_true", help="Include the unmodified tools/list result")
    args = parser.parse_args()
    if not 0 < args.timeout <= 30:
        parser.error("Expected 0 < timeout <= 30")
    try:
        receipt = asyncio.run(run(args))
    except TimeoutError:
        sys.exit("Isolated MCP request or cleanup timed out")
    except (ValueError, KeyError, TypeError, AttributeError, RuntimeError, OSError) as exc:
        sys.exit(f"Isolated MCP listing failed: {exc}")
    print(json.dumps(receipt, ensure_ascii=False))
