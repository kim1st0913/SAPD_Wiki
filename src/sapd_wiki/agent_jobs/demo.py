"""Local API for independent loopback acceptance. The session is generated per launch."""

import argparse
from contextlib import nullcontext
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import secrets
import signal
import tempfile

from .api import build_isolated_agent_api, handle_agent_request


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path)
    parser.add_argument("--acp-scenario", default="normal")
    parser.add_argument("--a2a-scenario", default="normal")
    options = parser.parse_args()

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            if not handle_agent_request(self, api):
                self.send_error(404)

        do_POST = do_GET

        def log_message(self, *args):
            pass

    root = nullcontext(options.root) if options.root else tempfile.TemporaryDirectory(prefix="agent-lab-")
    with root as path, ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
        host = "127.0.0.1:" + str(server.server_port)
        token = secrets.token_urlsafe(32)
        api = build_isolated_agent_api(Path(path), expected_host=host, session_token=token,
                                       acp_scenario=options.acp_scenario, a2a_scenario=options.a2a_scenario)
        try:
            print(json.dumps({"origin": "http://" + host, "session_token": token, **api.fixture_info}), flush=True)
            signal.signal(signal.SIGTERM, signal.default_int_handler)
            server.serve_forever(poll_interval=.1)
        except KeyboardInterrupt:
            pass
        finally:
            api.close()


if __name__ == "__main__":
    main()
