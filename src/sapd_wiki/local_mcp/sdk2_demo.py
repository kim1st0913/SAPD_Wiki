"""Launch a disposable MCP endpoint using only synthetic fixtures and a random loopback port."""

import argparse
from contextlib import contextmanager
import json
import os
from pathlib import Path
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


def main():
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("--profile", choices=("candidate", "legacy"), default="candidate")
    parser.add_argument("--with-previews", action="store_true")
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

    with (_graceful_termination(), tempfile.TemporaryDirectory(prefix="sapd-isolated-mcp-") as folder,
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

        with isolated_application(profile=options.profile, port=port, base=base, assets=assets) as app:
            config = uvicorn.Config(app, access_log=False, log_level="warning", proxy_headers=False)
            DemoServer(config).run(sockets=[sock])


if __name__ == "__main__":
    main()
