"""Bind authenticated MCP requests to the transport-agnostic D1 query core."""

from __future__ import annotations

import hashlib
from io import BytesIO
import secrets
from typing import Any, Literal

from ..content_asset_service import AssetByteRange, ContentAssetError
from .models import RequestContext
from .query_service import KnowledgeQueryService
from .visual_limits import MAX_NATIVE_VISUAL_BYTES


_NATIVE_VISUAL_ROLES = frozenset({"page-preview", "region-preview"})
_NATIVE_VISUAL_MIME_TYPES = frozenset(
    {"image/jpeg", "image/png", "image/webp"}
)


class CoreAdapterError(RuntimeError):
    """Stable fail-closed error translated by the MCP Tool boundary."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


class CoreKnowledgeServiceAdapter:
    """Bind the read-only query core to the local anonymous MCP projection."""

    def __init__(self, core: KnowledgeQueryService) -> None:
        self._core = core

    def _request(self) -> RequestContext:
        core_scope = str(getattr(self._core, "scope", "sapd.base.knowledge.read"))
        return RequestContext(
            client_id="local-loopback",
            grant_version="local-loopback-v1",
            scope=core_scope,
            correlation_id=secrets.token_urlsafe(18),
        )

    async def search_knowledge(
        self,
        *,
        query: str,
        limit: int,
        cursor: str | None,
        object_types: list[str] | None = None,
        category_codes: list[str] | None = None,
        source_refs: list[str] | None = None,
        statuses: list[str] | None = None,
        edition_roles: list[str] | None = None,
    ) -> dict[str, Any]:
        arguments: dict[str, Any] = {
            "request": self._request(),
            "limit": limit,
            "cursor": cursor,
        }
        optional = {
            "object_types": object_types,
            "category_codes": category_codes,
            "source_refs": source_refs,
            "statuses": statuses,
            "edition_roles": edition_roles,
        }
        arguments.update(
            (name, value) for name, value in optional.items() if value is not None
        )
        return self._core.search_knowledge(query, **arguments).to_dict()

    async def get_knowledge_object(
        self,
        *,
        canonical_ref: str | None = None,
        code: str | None = None,
        name: str | None = None,
    ) -> dict[str, Any]:
        arguments: dict[str, Any] = {"request": self._request()}
        identifiers = {
            "canonical_ref": canonical_ref,
            "code": code,
            "name": name,
        }
        arguments.update(
            (field, value)
            for field, value in identifiers.items()
            if value is not None
        )
        return self._core.get_knowledge_object(**arguments).to_dict()

    def read_visual_asset(
        self,
        *,
        owner_ref: str,
        asset_role: str,
        asset_hash: str,
    ) -> tuple[str, bytes]:
        """Read one small image preview already linked to the selected object."""
        if asset_role not in _NATIVE_VISUAL_ROLES:
            raise CoreAdapterError("POLICY_BLOCKED", "linked visual is unavailable")
        repository = getattr(self._core, "repository", None)
        assets = getattr(repository, "content_assets", None)
        if assets is None:
            raise CoreAdapterError("POLICY_BLOCKED", "linked visual is unavailable")
        try:
            metadata = assets.asset_for_owner(
                owner_ref=owner_ref,
                asset_role=asset_role,
            )
            if (
                metadata.get("owner_ref") != owner_ref
                or metadata.get("asset_role") != asset_role
                or metadata.get("asset_hash") != asset_hash
            ):
                raise CoreAdapterError(
                    "POLICY_BLOCKED", "linked visual does not match its owner"
                )
            mime_type = str(metadata.get("mime_type", ""))
            byte_count = metadata.get("byte_count")
            if (
                mime_type not in _NATIVE_VISUAL_MIME_TYPES
                or type(byte_count) is not int
                or not 0 < byte_count <= MAX_NATIVE_VISUAL_BYTES
            ):
                raise CoreAdapterError(
                    "POLICY_BLOCKED", "linked visual is outside the image contract"
                )
            output = BytesIO()
            assets.stream_asset(
                asset_hash,
                output,
                AssetByteRange(0, byte_count - 1, byte_count),
            )
            image_bytes = output.getvalue()
        except CoreAdapterError:
            raise
        except ContentAssetError as exc:
            raise CoreAdapterError(
                "POLICY_BLOCKED", "linked visual is unavailable"
            ) from exc
        if (
            len(image_bytes) != byte_count
            or hashlib.sha256(image_bytes).hexdigest() != asset_hash
        ):
            raise CoreAdapterError(
                "POLICY_BLOCKED", "linked visual integrity check failed"
            )
        return mime_type, image_bytes

    async def get_related_knowledge(
        self,
        *,
        canonical_ref: str | None = None,
        direction: Literal["outgoing", "incoming", "both"],
        limit: int,
        cursor: str | None,
        relation_types: list[str] | None = None,
        include_bindings: bool = False,
        object_types: list[str] | None = None,
        code: str | None = None,
        name: str | None = None,
        view: Literal["relations", "business"] = "relations",
    ) -> dict[str, Any]:
        arguments: dict[str, Any] = {
            "request": self._request(),
            "limit": limit,
            "cursor": cursor,
        }
        if relation_types is not None:
            arguments["relation_types"] = relation_types
        if include_bindings:
            arguments["include_bindings"] = True
        if object_types is not None:
            arguments["object_types"] = object_types
        arguments.update(
            {
                field: value
                for field, value in {
                    "canonical_ref": canonical_ref,
                    "code": code,
                    "name": name,
                }.items()
                if value is not None
            }
        )
        if view == "business":
            arguments["view"] = view
        return self._core.get_related_knowledge(
            direction=direction,
            **arguments,
        ).to_dict()

    async def get_source_evidence(
        self,
        *,
        canonical_ref: str | None = None,
        include_excerpt: Literal[False],
        limit: int,
        cursor: str | None,
        code: str | None = None,
        name: str | None = None,
    ) -> dict[str, Any]:
        arguments: dict[str, Any] = {
            "include_excerpt": include_excerpt,
            "request": self._request(),
            "limit": limit,
            "cursor": cursor,
        }
        arguments.update(
            {
                field: value
                for field, value in {
                    "canonical_ref": canonical_ref,
                    "code": code,
                    "name": name,
                }.items()
                if value is not None
            }
        )
        return self._core.get_source_evidence(**arguments).to_dict()

    async def get_knowledge_version(self) -> dict[str, Any]:
        return self._core.get_knowledge_version(
            request=self._request(),
        ).to_dict()
