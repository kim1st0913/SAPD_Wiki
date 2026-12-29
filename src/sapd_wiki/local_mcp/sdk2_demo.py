"""Launch a disposable MCP endpoint using only synthetic fixtures and a random loopback port."""

import argparse
from contextlib import closing, contextmanager, nullcontext
import json
import os
from pathlib import Path
import secrets
import signal
import socket
import tempfile


@contextmanager
def _graceful_termination():
    # Both pinned Uvicorn versions re-raise the original signal after ASGI
    # shutdown. Let Python unwind the temporary database and socket as on ^C.
    previous = signal.signal(signal.SIGTERM, signal.default_int_handler)
    try:
        yield
    except KeyboardInterrupt:
        pass
    finally:
        signal.signal(signal.SIGTERM, previous)


def _observation(store, query_count=1):
    """Private child stdout only. Never add diagnostics to MCP replies or routes."""
    clients = store.list_client_summaries()
    events = store.read_audit(limit=query_count + 3)
    if len(events) != len(clients) + query_count or len(clients) > 2:
        raise ValueError("Unexpected connection or audit count")
    calls, handshakes = events[:query_count][::-1], events[query_count:]
    if (any(c["status"] != "observed" for c in clients)
            or any(h["event_type"] != "CONNECTION_INITIALIZED" or h["result_code"] != "OK" for h in handshakes)
            or {h["client_id"] for h in handshakes} != {c["client_id"] for c in clients}
            or any(q["event_type"] != "TOOL_CALL" or q["result_code"] != "OK"
                   or q["client_id"] is not None or q["query_fingerprint"] is not None for q in calls)):
        raise ValueError("Unexpected connection or audit metadata")
    # The installed proxy opens its own probe before forwarding initialize.
    # Report both observations, never an inferred count of users or identities.
    connections = {"initializations": len(clients),
                   "bridge_probes": sum(c["display_name"] == "mcp-remote-fallback-test" for c in clients),
                   "protocols": sorted(c["protocol_version"] for c in clients)}
    rows = []
    for q in calls:
        versions = q["versions"]
        if query_count == 1:
            # Keep the original --first-query observation wire format.
            versions = {"knowledge_version": versions["knowledge_version"]}
        elif (not isinstance(versions, dict) or set(versions) != {
                "knowledge_version", "policy_version", "identity_version", "grant_version"}):
            raise ValueError("Unexpected audit version fields")
        rows.append({"tool_name": q["tool_name"], "returned_count": q["returned_count"],
                     "duration_ms": q["duration_ms"], "correlation_id": q["correlation_id"], **versions})
    return {**connections, **(rows[0] if query_count == 1 else {"calls": rows})}


def main():
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("--profile", choices=("candidate", "legacy"), default="candidate")
    parser.add_argument("--with-previews", action="store_true")
    observe = parser.add_mutually_exclusive_group()
    observe.add_argument("--observe-first", action="store_true", help=argparse.SUPPRESS)
    observe.add_argument("--observe-five", action="store_true", help=argparse.SUPPRESS)
    options = parser.parse_args()
    for key in tuple(os.environ):
        if key.startswith("OTEL_"):
            os.environ.pop(key)

    from .isolated_runtime import checked_sdk, isolated_application
    try:
        sdk = checked_sdk(options.profile)
    except ValueError as exc:
        parser.error(str(exc))

    import uvicorn
    from .dev_fixture import create_dev_formal_base
    from .control_store import ControlStore

    with (tempfile.TemporaryDirectory(prefix="sapd-isolated-mcp-") as folder,
          socket.socket() as sock):
        root = Path(folder) / "base"
        if options.with_previews:
            from .preview_fixture import create_preview_fixture
            base, assets, previews = create_preview_fixture(root)
        else:
            base, assets, previews = create_dev_formal_base(root), None, []
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
        origin = f"http://127.0.0.1:{port}"

        class DemoServer(uvicorn.Server):
            async def startup(self, sockets=None):
                await super().startup(sockets=sockets)
                if self.started:
                    print(json.dumps({"origin": origin, "url": origin + "/mcp",
                                      "profile": options.profile, "sdk": sdk, "previews": previews}), flush=True)

        observation = (closing(ControlStore(Path(folder) / "control.sqlite3", verifier_key=secrets.token_bytes(32),
                                            auto_prune_audit=False)) if options.observe_first or options.observe_five else nullcontext())
        with observation as store:
            with isolated_application(profile=options.profile, port=port, base=base, assets=assets,
                                      observation_store=store) as app, _graceful_termination():
                config = uvicorn.Config(app, access_log=False, log_level="warning", proxy_headers=False)
                DemoServer(config).run(sockets=[sock])
            if store is not None:
                try:
                    snapshot = _observation(store, 5 if options.observe_five else 1)
                except ValueError:
                    snapshot = {"error": "OBSERVATION_INCOMPLETE"}
                print(json.dumps(snapshot), flush=True)


if __name__ == "__main__":
    main()
