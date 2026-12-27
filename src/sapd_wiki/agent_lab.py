"""Opt-in synthetic Agent jobs for local acceptance, never a production transport."""
from __future__ import annotations

import json
import secrets
import tempfile
from contextlib import contextmanager, nullcontext
from pathlib import Path
from typing import Any, Iterator
from urllib.parse import urlsplit


_ASSETS = {
    "/agent-lab/": ("index.html", "text/html"),
    "/agent-lab/lab.css": ("lab.css", "text/css"),
    "/agent-lab/lab.js": ("lab.js", "text/javascript"),
}
_LAB_DIR = Path(__file__).resolve().parents[2] / "scripts" / "agent_lab"


def _reply(handler: Any, status: int, payload: bytes, content_type: str) -> None:
    handler.send_response(status)
    handler.send_header("Content-Type", f"{content_type}; charset=utf-8")
    handler.send_header("Content-Length", str(len(payload)))
    handler.send_header("Cache-Control", "no-store")
    handler.send_header("X-Content-Type-Options", "nosniff")
    handler.send_header("Referrer-Policy", "same-origin")
    handler.send_header(
        "Content-Security-Policy",
        "default-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'; frame-ancestors 'none'",
    )
    handler.end_headers()
    handler.wfile.write(payload)


@contextmanager
def attach_isolated_lab(server: Any, session_token: str, *, root: Path | None = None,
                        acp_scenario: str = "normal", a2a_scenario: str = "normal") -> Iterator[Any]:
    """Attach to one explicit test server; own its temporary job store and processes."""
    address, port = server.server_address[:2]
    if address != "127.0.0.1" or not port or port in (5173, 28774, 28775, 28776) or not session_token:
        raise ValueError("Agent lab requires an isolated IPv4 loopback listener and session")
    if getattr(server, "sapd_agent_lab", None) is not None:
        raise RuntimeError("Agent lab already attached")
    from .agent_jobs.api import build_isolated_agent_api, handle_agent_request

    host = f"{address}:{port}"
    storage = nullcontext(root) if root is not None else tempfile.TemporaryDirectory(prefix="sapd-agent-lab-")
    with storage as tmp:
        api = build_isolated_agent_api(Path(tmp), expected_host=host, session_token=session_token,
                                       acp_scenario=acp_scenario, a2a_scenario=a2a_scenario)
        if root is not None:
            api.fixture_info["retained"] = True

        def handle(handler: Any) -> bool:
            path = urlsplit(handler.path).path
            if path == "/api/v1/agent-jobs" or path.startswith("/api/v1/agent-jobs/"):
                return handle_agent_request(handler, api)
            if handler.command != "GET" or not path.startswith("/agent-lab/"):
                return False
            if handler.headers.get_all("Host") != [host]:
                _reply(handler, 403, b"invalid host", "text/plain")
            elif handler.headers.get_all("Origin", []) not in ([], ["http://" + host]):
                _reply(handler, 403, b"invalid origin", "text/plain")
            elif path == "/agent-lab/sample.json":
                tokens = handler.headers.get_all("X-SAPD-Session-Token", [])
                if len(tokens) != 1 or not secrets.compare_digest(tokens[0].encode(), session_token.encode()):
                    _reply(handler, 403, b"invalid session", "text/plain")
                else:
                    _reply(handler, 200, json.dumps(api.fixture_info).encode(), "application/json")
            elif path in _ASSETS:
                name, content_type = _ASSETS[path]
                _reply(handler, 200, (_LAB_DIR / name).read_bytes(), content_type)
            else:
                _reply(handler, 404, b"not found", "text/plain")
            return True

        server.sapd_agent_lab = handle
        try:
            yield api
        finally:
            del server.sapd_agent_lab
            api.close()
