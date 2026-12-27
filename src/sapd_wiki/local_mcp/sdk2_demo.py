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


def _observation(store):
    """Private child stdout only. Never add diagnostics to MCP replies or routes."""
    clients = store.list_client_summaries()
    events = store.read_audit(limit=4)
    if len(events) != len(clients) + 1 or len(clients) > 2:
        raise ValueError("Unexpected connection or audit count")
    query, *handshakes = events
    if (any(c["status"] != "observed" for c in clients)
            or any(h["event_type"] != "CONNECTION_INITIALIZED" or h["result_code"] != "OK" for h in handshakes)
            or {h["client_id"] for h in handshakes} != {c["client_id"] for c in clients}
            or query["event_type"] != "TOOL_CALL" or query["result_code"] != "OK"
            or query["client_id"] is not None or query["query_fingerprint"] is not None):
        raise ValueError("Unexpected connection or audit metadata")
    # The installed proxy opens its own probe before forwarding initialize.
    # Report both observations, never an inferred count of users or identities.
    return {"initializations": len(clients),
            "bridge_probes": sum(c["display_name"] == "mcp-remote-fallback-test" for c in clients),
            "protocols": sorted(c["protocol_version"] for c in clients), "tool_name": query["tool_name"],
            "returned_count": query["returned_count"], "duration_ms": query["duration_ms"],
            "knowledge_version": query["versions"]["knowledge_version"], "correlation_id": query["correlation_id"]}


def main():
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("--profile", choices=("candidate", "legacy"), default="candidate")
    parser.add_argument("--with-previews", action="store_true")
    parser.add_argument("--observe-first", action="store_true", help=argparse.SUPPRESS)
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
                                            auto_prune_audit=False)) if options.observe_first else nullcontext())
        with observation as store:
            with isolated_application(profile=options.profile, port=port, base=base, assets=assets,
                                      observation_store=store) as app, _graceful_termination():
                config = uvicorn.Config(app, access_log=False, log_level="warning", proxy_headers=False)
                DemoServer(config).run(sockets=[sock])
            if store is not None:
                try:
                    snapshot = _observation(store)
                except ValueError:
                    snapshot = {"error": "OBSERVATION_INCOMPLETE"}
                print(json.dumps(snapshot), flush=True)


if __name__ == "__main__":
    main()
