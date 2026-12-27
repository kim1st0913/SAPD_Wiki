"""Opt-in SDK 2.3 adapter. No runtime switch, CLI, or database discovery on import."""

from __future__ import annotations

import asyncio
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from dataclasses import dataclass
from functools import cache, lru_cache
from hashlib import sha256
from importlib.metadata import version
import inspect
import json
from pathlib import Path
import secrets
import threading
from typing import Any, Callable, get_type_hints, is_typeddict

import anyio
from jsonschema import Draft202012Validator
from mcp.server import Server
from mcp.server.transport_security import TransportSecuritySettings
from mcp.shared.inbound import decode_header_value
import mcp_types as types
from mcp_types.version import HANDSHAKE_PROTOCOL_VERSIONS
from pydantic import ConfigDict, TypeAdapter, create_model
from pydantic_core import to_json

from .base_query_service import BaseKnowledgeQueryService
from .core_adapter import CoreKnowledgeServiceAdapter
from .errors import PolicyBlockedError
from .mcp_tools import SERVER_INSTRUCTIONS, ToolRegistrar
from .transport import (
    MAX_CONCURRENT_REQUESTS, MAX_REQUEST_BYTES, TransportContractMiddleware, _json_response,
)

MODERN = "2026-07-28"
_ROUTING = {"mcp-method", "mcp-name", "mcp-protocol-version"}
_META = {types.PROTOCOL_VERSION_META_KEY, types.CLIENT_CAPABILITIES_META_KEY,
         types.CLIENT_INFO_META_KEY}


class InvalidEnvelope(ValueError):
    pass


def _unique(pairs):
    value = dict(pairs)
    if len(value) != len(pairs):
        raise InvalidEnvelope()
    return value


def _bad_constant(_value):
    raise InvalidEnvelope()


class DualProtocolTransport(TransportContractMiddleware):
    """Common M1 guards first. Reject mixed-era envelopes before SDK routing."""

    _measure_image_wire_bytes = True

    def _accept_version_header(self, version: str) -> bool:
        return True  # Check against the bounded body, including unknown modern versions.

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await super().__call__(scope, receive, send)
        if scope["path"] != "/mcp":
            return await _json_response(scope, receive, send, 404, {"error": "NOT_FOUND"})
        if scope["method"] != "POST":
            return await _json_response(scope, receive, send, 405, {"error": "METHOD_NOT_ALLOWED"},
                                        headers=[(b"allow", b"POST")])
        with anyio.CancelScope() as request_scope:
            await super().__call__({**scope, "sapd.cancel": request_scope}, receive, send)

    async def _dispatch(self, scope, replay, send, source):
        body = bytearray()
        while True:
            msg = await replay()
            if msg["type"] != "http.request":
                scope["sapd.cancel"].cancel()
                return
            body.extend(msg.get("body", b""))
            if not msg.get("more_body"):
                break
        rid = None

        async def reject(code, message):
            await _json_response(scope, replay, send, 400, {
                "jsonrpc": "2.0", "id": rid, "error": {"code": code, "message": message}
            })

        try:
            request = json.loads(body.decode("utf-8"), object_pairs_hook=_unique,
                                 parse_constant=_bad_constant)
            # A JSON escape may contain an unpaired surrogate. Never echo it as
            # an id or let it reach a UTF-8 query, even on the error path.
            if b"\\u" in body:
                json.dumps(request, ensure_ascii=False).encode()
        except InvalidEnvelope:
            return await reject(-32600, "Ambiguous or invalid JSON-RPC request")
        except (ValueError, RecursionError):
            return await reject(-32700, "Invalid JSON")
        if (not isinstance(request, dict) or request.get("jsonrpc") != "2.0"
                or not isinstance(request.get("method"), str)
                or "result" in request or "error" in request
                or ("id" in request and type(request["id"]) not in (str, int))):
            return await reject(-32600, "Invalid JSON-RPC request")
        rid = request.get("id")
        method = request["method"]
        params = request.get("params", {})
        if not isinstance(params, dict):
            return await reject(-32602, "Invalid request parameters")
        meta = params.get("_meta", {})
        headers = self._headers(scope)
        names = [k.decode("latin-1").lower() for k, _ in scope["headers"]]
        if any(names.count(name) > 1 for name in _ROUTING | {"host", "origin", "content-type"}):
            return await reject(-32020, "Duplicate routing header")
        header_version = headers.get("mcp-protocol-version")
        if (method == "initialize" and header_version in HANDSHAKE_PROTOCOL_VERSIONS
                and "protocolVersion" in params and params["protocolVersion"] != header_version):
            return await reject(-32020, "Routing headers and request do not match")
        modern = (header_version is not None and header_version not in HANDSHAKE_PROTOCOL_VERSIONS
                  or method == "server/discover" or "mcp-method" in headers or "mcp-name" in headers
                  or isinstance(meta, dict) and bool(_META.intersection(meta)))
        if modern:
            if (not header_version or header_version in HANDSHAKE_PROTOCOL_VERSIONS
                    or headers.get("mcp-method") != method
                    or (method == "tools/call" and (
                        "mcp-name" not in headers
                        or not isinstance(params.get("name"), str)
                        or decode_header_value(headers["mcp-name"]) != params.get("name")))
                    or (method != "tools/call" and "mcp-name" in headers)
                    or (isinstance(meta, dict) and types.PROTOCOL_VERSION_META_KEY in meta
                        and meta[types.PROTOCOL_VERSION_META_KEY] != header_version)):
                return await reject(-32020, "Routing headers and request do not match")
            if (not isinstance(meta, dict) or types.PROTOCOL_VERSION_META_KEY not in meta
                    or not isinstance(meta.get(types.CLIENT_CAPABILITIES_META_KEY), dict)):
                return await reject(-32602, "Missing or invalid request metadata")
        if method == "tools/call" and (
                params.keys() - {"name", "arguments", "_meta"}
                or not isinstance(params.get("arguments", {}), dict)):
            return await reject(-32602, "Invalid tool parameters")
        sent = False
        disconnected = anyio.Event()

        async def read():
            nonlocal sent
            if not sent:
                sent = True
                return {"type": "http.request", "body": bytes(body), "more_body": False}
            if not modern:
                return await source()
            await disconnected.wait()
            return {"type": "http.disconnect"}

        async def watch():
            while True:
                event = await source()
                if event["type"] == "http.disconnect":
                    disconnected.set()
                    scope["sapd.cancel"].cancel()
                    return

        if not modern:
            return await self.app(scope, read, send)
        async with anyio.create_task_group() as group:
            group.start_soon(watch)
            try:
                await self.app(scope, read, send)
            finally:
                group.cancel_scope.cancel()


@dataclass(frozen=True)
class ToolSpec:
    tool: types.Tool
    handler: Any
    inputs: Draft202012Validator
    outputs: Draft202012Validator


class _CheckedService:
    """Apply candidate-only checks also to explicitly injected fixture readers."""

    def __init__(self, service):
        self._service = service

    def __getattr__(self, name):
        return getattr(self._service, name)

    async def get_knowledge_object(self, **identifiers):
        result = self._service.get_knowledge_object(**identifiers)
        if inspect.isawaitable(result):
            result = await result
        selected = identifiers.get("canonical_ref")
        if selected and result["data"].get("canonical_ref") != selected.strip():
            raise PolicyBlockedError("Selected object does not match the response")
        return result

    def read_visual_asset(self, *, owner_ref, asset_role, asset_hash):
        mime, raw = self._service.read_visual_asset(
            owner_ref=owner_ref, asset_role=asset_role, asset_hash=asset_hash)
        matches = (
            mime == "image/png" and raw.startswith(b"\x89PNG\r\n\x1a\n")
            or mime == "image/jpeg" and raw.startswith(b"\xff\xd8\xff")
            or mime == "image/webp" and raw.startswith(b"RIFF") and raw[8:12] == b"WEBP"
        )
        if not matches or sha256(raw).hexdigest() != asset_hash:
            raise PolicyBlockedError("Invalid linked image")
        return mime, raw


@lru_cache(maxsize=2)
def _output_schema(output: type) -> bytes:
    """Only the two static TypedDict schemas are shared. Never retain handlers or data."""
    return to_json(TypeAdapter(output).json_schema())


class _Definitions:
    """Project the shared annotated functions into public SDK models, without FastMCP."""

    def __init__(self, service, audit):
        self.tools: dict[str, Callable[[], ToolSpec]] = {}
        ToolRegistrar(self, _CheckedService(service), audit=audit).register_definitions()
        if len(self.tools) != 5:
            raise ValueError("Unexpected SAPD tool count")

    def tool(self, *, name, description, annotations, structured_output):
        def register(handler):
            if name in self.tools or not structured_output:
                raise ValueError("Invalid SAPD tool")
            self.tools[name] = cache(lambda: compile_spec(handler))
            # The relation projection is much larger than the other four.
            # Its schema need not delay a direct search or object lookup.
            if name != "get_related_knowledge":
                self.tools[name]()
            return handler

        def compile_spec(handler):
            # Listing materializes all five. Keep bound functions local to this app.
            hints = get_type_hints(handler, include_extras=True)
            arguments = {
                key: (hints[key], ... if arg.default is inspect.Parameter.empty else arg.default)
                for key, arg in inspect.signature(handler).parameters.items()
            }
            inputs = create_model(name + "Arguments", __config__=ConfigDict(extra="forbid"),
                                  **arguments).model_json_schema()
            output = hints["return"]
            if is_typeddict(output):
                outputs = json.loads(_output_schema(output))
            else:
                outputs = TypeAdapter(output).json_schema()
                outputs["title"] = name + "DictOutput"
            tool = types.Tool(name=name, description=description, annotations=annotations,
                              input_schema=inputs, output_schema=outputs)
            return ToolSpec(tool, handler, Draft202012Validator(inputs), Draft202012Validator(outputs))
        return register


class _QueryWorker:
    """Own one SQLite connection on one thread, including its final close."""

    def __init__(self):
        self.executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="sapd-fixture")
        self.started = False
        self.core = self.registrar = None
        self.handlers = {}

    def tool(self, *, name, **_):
        def bind(handler):
            self.handlers[name] = handler
            return handler
        return bind

    def execute(self, pool, stop, name, args, audit):
        if stop.is_set():
            return
        pool.check_snapshot()
        if self.core is None:
            self.core = BaseKnowledgeQueryService.create(
                base_database=pool.base_database, content_asset_db=pool.content_asset_db,
                cursor_key=pool.cursor_key)
            service = _CheckedService(CoreKnowledgeServiceAdapter(self.core))
            self.registrar = ToolRegistrar(self, service)
            self.registrar.register_definitions()
        if name is None or stop.is_set():
            return
        connection = self.core.runtime.connection
        connection.set_progress_handler(lambda: int(stop.is_set()), 100)
        self.registrar.audit = audit
        try:
            result = asyncio.run(self.handlers[name](**args))
            pool.check_snapshot()
            return result
        finally:
            self.registrar.audit = None
            connection.set_progress_handler(None, 0)

    def close(self):
        if self.core is not None:
            self.core.close()
            self.core = self.registrar = None
            self.handlers.clear()


class IsolatedQueryPool:
    """One immutable fixture per app. Share cursor keys, never queries or results."""

    def __init__(self, base_database: Path, *, content_asset_db: Path | None = None):
        self.base_database = base_database
        self.content_asset_db = content_asset_db
        self.cursor_key = secrets.token_bytes(32)
        self._snapshot = self._identity()
        self._workers = [_QueryWorker() for _ in range(MAX_CONCURRENT_REQUESTS)]
        self._available = asyncio.LifoQueue()
        for worker in self._workers:
            self._available.put_nowait(worker)
        self._closed = False

    def _identity(self):
        def identity(path):
            st = path.lstat()
            return st.st_dev, st.st_ino, st.st_size, st.st_mtime_ns, st.st_ctime_ns

        return (identity(self.base_database),
                identity(self.content_asset_db) if self.content_asset_db is not None else None)

    def check_snapshot(self):
        if self._identity() != self._snapshot:
            raise PolicyBlockedError("Fixture changed. Restart the isolated service.")

    async def run(self, name, args, audit):
        if self._closed:
            raise RuntimeError("Closed query pool")
        worker = await self._available.get()
        stop = threading.Event()
        if self._closed:
            self._available.put_nowait(worker)
            raise RuntimeError("Closed query pool")
        worker.started = True
        future = asyncio.get_running_loop().run_in_executor(
            worker.executor, worker.execute, self, stop, name, args, audit)

        def release(done):
            # Disconnecting the HTTP request must not make a still-running
            # worker available. Consume any discarded exception on completion.
            if not done.cancelled():
                done.exception()
            self._available.put_nowait(worker)

        future.add_done_callback(release)
        try:
            return await asyncio.shield(future)
        finally:
            stop.set()

    def close(self):
        if self._closed:
            return
        self._closed = True
        for worker in self._workers:
            try:
                # A never-used executor has no connection or thread to close.
                if worker.started:
                    worker.executor.submit(worker.close).result()
            finally:
                worker.executor.shutdown(wait=True, cancel_futures=True)


def build_candidate_app(*, service, canonical_host: str, canonical_origin: str, audit=None,
                        connection_store=None):
    """Compose the isolated application on an explicitly allocated test port."""
    if version("mcp") != "2.3.0" or version("mcp-types") != "2.3.0":
        raise RuntimeError("Use the isolated 2.3.0 environment")
    host, _, port = canonical_host.partition(":")
    if (host != "127.0.0.1" or not port.isdecimal() or not 1024 <= int(port) <= 65535
            or int(port) in (5173, 28774, 28775, 28776) or canonical_origin != "http://" + canonical_host):
        raise ValueError("A dedicated IPv4 loopback test endpoint is required")
    entries = _Definitions(service, audit).tools

    async def listing(ctx, params):
        return types.ListToolsResult(tools=[resolve().tool for resolve in entries.values()])

    def failure(reason):
        return types.CallToolResult(content=[types.TextContent(text=reason)], is_error=True)

    async def call(ctx, params):
        resolve = entries.get(params.name)
        args = params.arguments if params.arguments is not None else {}
        if resolve is None:
            return failure("Unknown SAPD tool")
        spec = resolve()
        prefix = f"Error executing tool {params.name}: "
        if set(args) - spec.tool.input_schema["properties"].keys():
            return failure(prefix + "Extra inputs are not permitted")
        if not spec.inputs.is_valid(args):
            return failure(prefix + "Invalid arguments. Check the declared input schema.")
        if params.name in {"get_knowledge_object", "get_related_knowledge", "get_source_evidence"}:
            if sum(args.get(k) is not None for k in ("canonical_ref", "code", "name")) != 1:
                return failure(prefix + "provide exactly one of canonical_ref, code, or name")
        try:
            if isinstance(service, IsolatedQueryPool):
                result = await service.run(params.name, args, audit)
            else:
                result = await spec.handler(**args)
            if isinstance(result, dict):
                result = types.CallToolResult(
                    structured_content=result,
                    content=[types.TextContent(text=to_json(result, indent=2).decode())],
                )
            if not spec.outputs.is_valid(result.structured_content):
                return failure("POLICY_BLOCKED")
            return result
        except Exception as exc:
            code = getattr(exc, "code", "")
            message = {
                "OBJECT_NOT_AVAILABLE": "object is not available",
                "CURSOR_STALE": "cursor is stale",
                "RESPONSE_TOO_LARGE": "response exceeds the configured limit",
                "INVALID_INPUT": "Invalid arguments. Check the declared input schema.",
            }.get(code, "POLICY_BLOCKED")
            return failure(prefix + message)

    @asynccontextmanager
    async def lifespan(_server):
        try:
            if isinstance(service, IsolatedQueryPool):
                await service.run(None, {}, None)  # prepare one reader before declaring readiness
            yield {}
        finally:
            if isinstance(service, IsolatedQueryPool):
                service.close()

    server = Server("SAPD Wiki", version="2.3.0", instructions=SERVER_INSTRUCTIONS,
                    on_list_tools=listing, on_call_tool=call, lifespan=lifespan,
                    get_tool_input_schema=lambda name: (
                        entries[name]().tool.input_schema if name in entries else None))
    server.middleware = []  # No collection or forwarding of remote trace context.
    app = server.streamable_http_app(
        json_response=True, stateless_http=True, max_request_body_size=MAX_REQUEST_BYTES,
        transport_security=TransportSecuritySettings(enable_dns_rebinding_protection=True,
                                                    allowed_hosts=[canonical_host],
                                                    allowed_origins=[canonical_origin]))
    app.add_middleware(DualProtocolTransport, canonical_host=canonical_host,
                       canonical_origin=canonical_origin, audit=audit, connection_store=connection_store)
    return app
