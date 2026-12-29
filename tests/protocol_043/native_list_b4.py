"""Observe the installed list-only CLI to completion or a bounded diagnostic deadline. No client edits."""

from __future__ import annotations

import argparse
import asyncio
import json
from pathlib import Path
import shutil
import sys
import tempfile
from time import monotonic

sys.path.insert(0, str(Path(__file__).resolve().parent))
from clients_050 import NAMES, endpoint, isolated_env, serve, stock_result, stop, version


async def probe(python, profile, package, deadline):
    node = shutil.which("node")
    if not node:
        raise RuntimeError("Node is required")
    async with serve(python, profile) as ready:
        url = endpoint(ready)
        with tempfile.TemporaryDirectory(prefix="sapd-list-only-") as home:
            env = {**isolated_env(home), "SAPD_TEST_PORT": str(url.port)}
            started = monotonic()
            client = await asyncio.create_subprocess_exec(
                node, "--require", Path(__file__).with_name("loopback_only.cjs").resolve(),
                package / "dist/client.js", ready["url"], "--transport", "http-only", "--host", "127.0.0.1",
                cwd=home, env=env, stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.STDOUT)
            marks = ("Connected successfully!", "Requesting tools list...", "Received message:",
                     "Tools:", "Error requesting tools list:", "Requesting resource list...",
                     "Error requesting resources list:", "Request timed out", "Resources:", "Exiting OK...")
            log, timed_out = [], False
            try:
                async with asyncio.timeout(deadline):
                    async for data in client.stdout:
                        line = data.decode()
                        log.append(line)
                        events = [m for m in marks if m in line]
                        if events:
                            entry = [round(monotonic() - started, 3), events]
                            print(json.dumps({"profile": profile, "event": entry}), flush=True)
                    await client.wait()
            except TimeoutError:
                timed_out = True
            finally:
                await stop(client)
            raw = "".join(log)
            frames = []
            for section in raw.split("Received message:")[1:]:
                msg, _ = json.JSONDecoder().raw_decode(section.lstrip())
                frames.append({"id": msg.get("id"), "error": msg.get("error", {}).get("code"),
                               "tools": [t["name"] for t in msg.get("result", {}).get("tools", [])]})
            passed = stock_result(raw, client.returncode, timed_out)
            print(json.dumps({"profile": profile, "exit": client.returncode,
                              "deadline_seconds": deadline, "diagnostic_timeout": timed_out,
                              "response_contains_five": any(f["tools"] == NAMES for f in frames),
                              "frames": frames, "list_cli_completed": passed,
                              "duration_seconds": round(monotonic() - started, 3)}), flush=True)
            return passed


async def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--candidate", type=Path, required=True)
    parser.add_argument("--bridge", type=Path, required=True)
    parser.add_argument("--deadline", type=float, default=140, help="Per-client diagnostic deadline, in seconds")
    opts = parser.parse_args()
    if not 0 < opts.deadline <= 140:
        parser.error("Expected 0 < deadline <= 140")
    package = opts.bridge.absolute()
    meta = json.loads((package / "package.json").read_text())
    if (meta["name"], meta["version"]) != ("mcp-remote", "0.1.38") or version("mcp") != "1.28.1":
        parser.error("Expected the installed mcp-remote 0.1.38 and MCP 1.28.1")
    passed = await asyncio.gather(probe(opts.candidate.absolute(), "candidate", package, opts.deadline),
                                  probe(Path(sys.executable), "legacy", package, opts.deadline))
    if not all(passed):
        raise SystemExit("CLI tools/list did not complete on both profiles. Inspect the timeline above.")


if __name__ == "__main__":
    asyncio.run(main())
