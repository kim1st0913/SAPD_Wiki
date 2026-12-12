"""Composition root for the fixed loopback HTTP MCP sidecar."""

from __future__ import annotations

from dataclasses import dataclass

from starlette.applications import Starlette

from .lifecycle import fixed_profile_port, require_fixed_profile_port
from .mcp_tools import KnowledgeService
from .transport import build_transport_app
from .audit import AuditLogger
from .control_store import ControlStore


MCP_PORT = 28775


@dataclass(frozen=True)
class SidecarConfig:
    """The public sidecar identity and its one supported network endpoint."""

    profile: str
    configured_port: int
    instance_id: str
    runtime_id: str
    policy_version: str
    allow_configurable_dev_port: bool = False

    def __post_init__(self) -> None:
        if self.allow_configurable_dev_port:
            if self.profile != "dev" or not 1024 <= self.configured_port <= 65535:
                raise ValueError("configurable ports are restricted to isolated tests")
        else:
            require_fixed_profile_port(self.profile, self.configured_port)

    @classmethod
    def for_profile(
        cls,
        profile: str,
        *,
        instance_id: str,
        runtime_id: str,
        policy_version: str,
    ) -> "SidecarConfig":
        return cls(
            profile=profile,
            configured_port=fixed_profile_port(profile),
            instance_id=instance_id,
            runtime_id=runtime_id,
            policy_version=policy_version,
        )

    @classmethod
    def for_web_dev(
        cls,
        *,
        configured_port: int,
        instance_id: str = "sapd-web-dev",
        runtime_id: str = "sapd-web-dev",
        policy_version: str,
    ) -> "SidecarConfig":
        return cls(
            profile="dev",
            configured_port=configured_port,
            instance_id=instance_id,
            runtime_id=runtime_id,
            policy_version=policy_version,
            allow_configurable_dev_port=configured_port != MCP_PORT,
        )

    @property
    def canonical_host(self) -> str:
        return f"127.0.0.1:{self.configured_port}"

    @property
    def canonical_origin(self) -> str:
        return f"http://{self.canonical_host}"

    @property
    def resource_url(self) -> str:
        return f"{self.canonical_origin}/mcp"

    @property
    def auth_mode(self) -> str:
        return "none"


@dataclass
class Sidecar:
    config: SidecarConfig
    app: Starlette

    @classmethod
    def build(
        cls,
        *,
        config: SidecarConfig,
        service: KnowledgeService,
        audit: AuditLogger | None = None,
        connection_store: ControlStore | None = None,
        **_legacy_options: object,
    ) -> "Sidecar":
        """Build an SDK-backed Streamable HTTP application.

        The active composition is anonymous loopback HTTP.  The optional
        control-store objects record only connection/tool metadata; they do not
        enable registration, tokens, authorization, or certificate handling.
        """

        app = build_transport_app(
            service=service,
            canonical_host=config.canonical_host,
            canonical_origin=config.canonical_origin,
            audit=audit,
            connection_store=connection_store,
        )
        return cls(config=config, app=app)

    def close(self) -> None:
        """Keep the lifecycle hook for callers that own the sidecar object."""

    def run(self) -> None:
        """Run plain HTTP on the configured loopback port; never fall back."""

        import uvicorn

        uvicorn.run(
            self.app,
            host="127.0.0.1",
            port=self.config.configured_port,
            log_config=None,
            access_log=False,
            proxy_headers=False,
        )


def main() -> int:
    raise RuntimeError(
        "SAPD MCP Sidecar requires Supervisor composition with an explicit "
        "read-only KnowledgeService"
    )
