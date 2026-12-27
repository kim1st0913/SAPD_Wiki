"""Serve only the synthetic browser lab on an ephemeral IPv4 loopback listener."""
from __future__ import annotations

import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import secrets
import signal
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src"))
from sapd_wiki.agent_lab import _reply, attach_isolated_lab


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, help="Private, disposable lab directory for restart tests")
    parser.add_argument("--acp-scenario", default="normal")
    parser.add_argument("--a2a-scenario", default="normal")
    args = parser.parse_args()
    token = secrets.token_urlsafe(32)

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_GET(self):
            if (self.headers.get_all("Host") != [host]
                    or self.headers.get_all("Origin", []) not in ([], [origin])
                    or self.headers.get_all("Sec-Fetch-Site", []) not in ([], ["same-origin"], ["none"])):
                _reply(self, 403, b"invalid origin", "text/plain")
            elif self.path == "/api/v1/health" and self.command == "GET":
                payload = {"auth": {"header": "X-SAPD-Session-Token", "session_token": token}}
                _reply(self, 200, json.dumps(payload).encode(), "application/json")
            elif self.path == "/" and self.command == "GET":
                self.send_response(302)
                self.send_header("Location", "/agent-lab/")
                self.end_headers()
            elif not self.server.sapd_agent_lab(self):
                self.send_error(404)

        do_POST = do_GET

    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
        host = f"127.0.0.1:{server.server_port}"
        origin = "http://" + host
        with attach_isolated_lab(server, token, root=args.root, acp_scenario=args.acp_scenario,
                                 a2a_scenario=args.a2a_scenario):
            signal.signal(signal.SIGTERM, signal.default_int_handler)
            print(json.dumps({"url": origin + "/agent-lab/", "retained": args.root is not None}), flush=True)
            try:
                server.serve_forever(poll_interval=.1)
            except KeyboardInterrupt:
                pass


if __name__ == "__main__":
    main()
