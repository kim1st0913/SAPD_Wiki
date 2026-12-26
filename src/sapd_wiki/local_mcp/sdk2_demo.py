"""Standalone SDK 2.x demo. Only a new synthetic fixture and a random loopback socket."""

import json
import os
from pathlib import Path
import socket
import tempfile


def main():
    for key in tuple(os.environ):
        if key.startswith("OTEL_"):
            os.environ.pop(key)
    import uvicorn
    from .dev_fixture import create_dev_formal_base
    from .sdk2_adapter import IsolatedQueryPool, build_candidate_app

    with tempfile.TemporaryDirectory(prefix="sapd-sdk2-") as folder, socket.socket() as sock:
        base = create_dev_formal_base(Path(folder) / "base")
        sock.bind(("127.0.0.1", 0))
        host = "127.0.0.1:" + str(sock.getsockname()[1])
        origin = "http://" + host
        pool = IsolatedQueryPool(base)
        app = build_candidate_app(service=pool, canonical_host=host, canonical_origin=origin)

        class DemoServer(uvicorn.Server):
            async def startup(self, sockets=None):
                await super().startup(sockets=sockets)
                if self.started:
                    print(json.dumps({"origin": origin, "url": origin + "/mcp"}), flush=True)

        try:
            config = uvicorn.Config(app, access_log=False, log_level="warning", proxy_headers=False)
            DemoServer(config).run(sockets=[sock])
        except KeyboardInterrupt:
            pass
        finally:
            pool.close()


if __name__ == "__main__":
    main()
