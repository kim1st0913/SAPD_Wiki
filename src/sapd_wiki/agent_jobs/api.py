"""Opt-in API shared by both local HTTP handlers. No state on import."""

from __future__ import annotations

from contextlib import ExitStack
import json
from pathlib import Path
import re
import secrets
from urllib.parse import parse_qs, urlsplit

from .a2a_client import A2AClient
from .acp_client import AcpClient
from .evidence import SyntheticEvidence
from .loopback_peer import LoopbackPeer
from .models import A2A, ACP, CONTRACT, MAX_REQUEST, ROOT, JobError, decode
from .runner import Runner
from .service import JobService
from .store import Store


def _error(exc):
    return exc.status, {"contract_version": CONTRACT, "error": {"code": exc.code}}


class AgentJobApi:
    def __init__(self, service, expected_host, session_verifier):
        self.service = service
        self.expected_host = expected_host
        self._session_verifier = session_verifier
        self.closed = False
        self.knowledge_version = service.evidence.version
        self.fixture_info = {
            "knowledge_version": self.knowledge_version, "targets": [ACP, A2A],
            "refs": [{"canonical_ref": "fixture://objects/public-a", "source_ref": "base:evidence:evidence-a"}],
        }

    def dispatch(self, method, path, headers, body=b""):
        try:
            if self.closed:
                raise JobError("LAB_CLOSED", 503)
            normalized = {}
            for key, value in headers.items():
                if key.lower() in normalized:
                    raise JobError("DUPLICATE_HEADER")
                normalized[key.lower()] = value
            if normalized.get("host") != self.expected_host:
                raise JobError("INVALID_HOST", 403)
            origin = normalized.get("origin")
            if (method == "POST" or origin is not None) and origin != "http://" + self.expected_host:
                raise JobError("INVALID_ORIGIN", 403)
            token = normalized.get("x-sapd-session-token", "")
            owner = token and self._session_verifier(token)
            if not owner:
                raise JobError("SESSION_REQUIRED", 401)
            url = urlsplit(path)
            if (url.path == ROOT + "/recent" and not url.netloc and not url.scheme and not url.fragment):
                if method != "GET":
                    raise JobError("METHOD_NOT_ALLOWED", 405)
                if body:
                    raise JobError("UNEXPECTED_BODY")
                if url.query and not re.fullmatch(r"before=[a-f0-9]{32}", url.query):
                    raise JobError("INVALID_QUERY")
                data = self.service.recent(owner, url.query.removeprefix("before=") or None)
                return 200, {"contract_version": CONTRACT, "data": data}
            route = re.fullmatch(ROOT + r"(?:/([0-9a-f]{32})(?:/(approve|cancel|review|input|reconcile|retry))?)?", url.path)
            if not route or url.netloc or url.scheme or url.fragment:
                raise JobError("NOT_FOUND", 404)
            job_id, action = route.groups()
            if method == "GET" and job_id and not action:
                if body:
                    raise JobError("UNEXPECTED_BODY")
                query = parse_qs(url.query, strict_parsing=True, max_num_fields=1, keep_blank_values=True)
                after = query.get("after_seq", ["0"])[0]
                if set(query) - {"after_seq"} or not re.fullmatch("[0-9]{1,12}", after):
                    raise JobError("INVALID_QUERY")
                status, data = 200, self.service.get(owner, job_id, int(after))
            elif method == "POST" and (action or not job_id):
                if url.query:
                    raise JobError("INVALID_QUERY")
                if normalized.get("content-type", "").partition(";")[0].strip().lower() != "application/json":
                    raise JobError("JSON_REQUIRED", 415)
                if len(body) > MAX_REQUEST:
                    raise JobError("BODY_TOO_LARGE", 413)
                status, data = self.service.change(owner, action or "prepare", job_id, decode(body))
            else:
                raise JobError("METHOD_NOT_ALLOWED", 405)
            return status, {"contract_version": CONTRACT, "data": data}
        except JobError as exc:
            return _error(exc)
        except (ValueError, UnicodeError, RecursionError, OverflowError):
            return _error(JobError("INVALID_REQUEST"))
        except Exception:
            return _error(JobError("INTERNAL_ERROR", 500))

    def close(self):
        if self.closed:
            return
        self.closed = True
        self._resources.close()


def build_isolated_agent_api(root: Path, *, expected_host: str, session_token: str,
                             acp_scenario="normal", a2a_scenario="normal", start_runner=True, peer=None):
    if (not re.fullmatch(r"127\.0\.0\.1:[0-9]{4,5}", expected_host)
            or not 1024 <= int(expected_host.split(":")[1]) <= 65535
            or int(expected_host.split(":")[1]) in (5173, 28774, 28775, 28776) or not session_token):
        raise ValueError("An isolated loopback host and a local session are required")
    store = Store(Path(root))
    acp = AcpClient(store.root, acp_scenario)
    with ExitStack() as resources:
        resources.enter_context(store.exclusive_host())
        if peer is None:
            peer = LoopbackPeer(a2a_scenario)
            resources.callback(peer.close)
        adapters = {ACP: acp, A2A: A2AClient(peer)}
        evidence = SyntheticEvidence(store.root)
        resources.callback(evidence.close)
        service = JobService(store, evidence, {k: v.profile for k, v in adapters.items()})

        def owner(token):
            return store.owner if secrets.compare_digest(token.encode(), session_token.encode()) else None

        api = AgentJobApi(service, expected_host, owner)
        api.acp, api.peer = acp, peer
        api.runner = Runner(service, adapters)
        resources.callback(api.runner.close)
        if start_runner:
            api.runner.start()
        api._resources = resources.pop_all()
        return api


def handle_agent_request(handler, api):
    if api is None or not (handler.path == ROOT or handler.path.startswith((ROOT + "/", ROOT + "?"))):
        return False
    try:
        lengths = handler.headers.get_all("Content-Length", [])
        if (len(lengths) > 1 or handler.headers.get_all("Transfer-Encoding")
                or lengths and not re.fullmatch("[0-9]{1,12}", lengths[0])):
            raise JobError("INVALID_LENGTH")
        size = int(lengths[0]) if lengths else 0
        if size > MAX_REQUEST:
            raise JobError("BODY_TOO_LARGE", 413)
        raw = handler.rfile.read(size) if size else b""
        if len(raw) != size:
            raise JobError("INCOMPLETE_BODY")
        status, response = api.dispatch(handler.command, handler.path, handler.headers, raw)
    except JobError as exc:
        handler.close_connection = True
        status, response = _error(exc)
    body = json.dumps(response, ensure_ascii=False).encode()
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json; charset=utf-8")
    handler.send_header("Cache-Control", "no-store")
    handler.send_header("Content-Length", str(len(body)))
    handler.send_header("X-Content-Type-Options", "nosniff")
    handler.end_headers()
    handler.wfile.write(body)
    return True
