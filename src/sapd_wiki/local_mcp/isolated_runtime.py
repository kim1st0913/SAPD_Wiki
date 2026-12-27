"""Version-checked, explicitly injected loopback applications for protocol acceptance."""

from contextlib import contextmanager
from importlib.metadata import PackageNotFoundError, version
from pathlib import Path
import secrets


def checked_sdk(profile: str) -> str:
    required = {"candidate": "2.3.0", "legacy": "1.28.1"}
    try:
        if (profile in required and version("mcp") == required[profile]
                and (profile != "candidate" or version("mcp-types") == required[profile])):
            return required[profile]
    except PackageNotFoundError:
        pass
    raise ValueError("SDK_PROFILE_MISMATCH")


@contextmanager
def isolated_application(*, profile: str, port: int, base: Path, assets: Path | None = None,
                         observation_store=None):
    """Run one selected SDK in its own interpreter. No implicit downgrade or database discovery."""
    checked_sdk(profile)
    if type(port) is not int or not 1024 <= port <= 65535 or port in (5173, 28774, 28775, 28776):
        raise ValueError("ISOLATED_LOOPBACK_PORT_REQUIRED")
    host = f"127.0.0.1:{port}"
    settings = {"canonical_host": host, "canonical_origin": "http://" + host}
    if observation_store is not None:
        from .audit import AuditLogger
        settings.update(connection_store=observation_store,
                        audit=AuditLogger(observation_store, period_key=secrets.token_bytes(32)))
    if profile == "legacy":
        from .base_query_service import BaseKnowledgeQueryService
        from .core_adapter import CoreKnowledgeServiceAdapter
        from .transport import build_transport_app

        with BaseKnowledgeQueryService.create(base_database=base, content_asset_db=assets,
                                              cursor_key=secrets.token_bytes(32)) as core:
            yield build_transport_app(service=CoreKnowledgeServiceAdapter(core), **settings)
    else:
        from .sdk2_adapter import IsolatedQueryPool, build_candidate_app

        pool = IsolatedQueryPool(base, content_asset_db=assets)
        try:
            yield build_candidate_app(service=pool, **settings)
        finally:
            pool.close()
