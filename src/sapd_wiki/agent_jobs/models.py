"""The web operations and the two fixed, synthetic-only targets."""

from __future__ import annotations

import hashlib
import json
import re
import uuid

import rfc8785

CONTRACT = "sapd-agent-job-v1"
ROOT = "/api/v1/agent-jobs"
MAX_REQUEST = 32 * 1024
MAX_RESULT = 256 * 1024
ACP = "acp-local"
A2A = "a2a-loopback"
IN_FLIGHT = {"dispatching", "running", "waiting_input", "waiting_auth", "cancelling"}
TERMINAL = {"expired", "failed", "quarantined", "cancelled", "accepted_draft", "rejected"}


class JobError(Exception):
    def __init__(self, code: str, status: int = 400):
        super().__init__(code)
        self.code = code
        self.status = status


class UnknownDelivery(Exception):
    """The peer may already have received this attempt."""


class ProtocolViolation(Exception):
    """Untrusted, out-of-scope, or conflicting data."""


def uid():
    return uuid.uuid4().hex


def digest(value):
    return hashlib.sha256(rfc8785.dumps(value)).hexdigest()


def decode(raw):
    def unique(pairs):
        result = dict(pairs)
        if len(result) != len(pairs):
            raise ValueError("Duplicate key")
        return result

    def invalid(_):
        raise ValueError("Invalid JSON constant")

    value = json.loads(raw.decode("utf-8"), object_pairs_hook=unique, parse_constant=invalid)
    if not isinstance(value, dict):
        raise ValueError("Object required")
    return value


def closed(value, keys, optional=()):
    if not isinstance(value, dict) or not set(keys) <= value.keys() <= set(keys) | set(optional):
        raise JobError("INVALID_FIELDS")


def validate_request(action, data):
    keys = {
        "prepare": {"operation", "target_profile_id", "knowledge_version", "refs"},
        "approve": {"manifest_sha256"},
        "cancel": set(),
        "reconcile": set(),
        "retry": {"manifest_sha256"},
        "review": {"result_sha256", "decision"},
        "input": {"pending_id", "attempt_id", "pending_digest", "choice"},
    }[action] | {"request_id"}
    if action != "prepare":
        keys.add("expected_revision")
    optional = {"prepare": {"parent_job_id"},
                "input": {"option_id", "input_id", "host_receipt_id"}}.get(action, set())
    closed(data, keys, optional)
    for key, value in data.items():
        if key == "expected_revision":
            if type(value) is not int or not 1 <= value < 2**53:
                raise JobError("INVALID_REVISION")
        elif key == "refs":
            if not isinstance(value, list) or not 1 <= len(value) <= 8:
                raise JobError("INVALID_REFS")
            for ref in value:
                closed(ref, {"canonical_ref"}, {"source_ref"})
                if not all(isinstance(s, str) and 0 < len(s) <= 512 and s.isascii()
                           for s in ref.values()):
                    raise JobError("INVALID_REFS")
        elif not isinstance(value, str) or not re.fullmatch(r"[A-Za-z0-9_.:-]{1,128}", value):
            raise JobError("INVALID_FIELD")
    if action == "prepare":
        if data["operation"] not in ("draft", "review") or (
            (data["operation"] == "review") != ("parent_job_id" in data)
        ):
            raise JobError("INVALID_OPERATION")
        if data["target_profile_id"] not in (ACP, A2A):
            raise JobError("TARGET_FORBIDDEN", 403)
    if action == "review" and data["decision"] not in ("accept_draft", "reject"):
        raise JobError("INVALID_DECISION")


def actions(state):
    if state == "awaiting_approval":
        return ["approve", "cancel"]
    if state == "pending_review":
        return ["review", "cancel"]
    if state in ("waiting_input", "waiting_auth"):
        return ["input", "cancel"]
    if state in ("queued", "dispatching", "running"):
        return ["cancel"]
    return []
