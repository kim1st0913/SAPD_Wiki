"""Resolve exact fixture references through SAPD's read-only business service."""

from __future__ import annotations

import asyncio
import hashlib
from pathlib import Path
import secrets
import tempfile

import rfc8785

from ..local_mcp.base_query_service import BaseKnowledgeQueryService
from ..local_mcp.core_adapter import CoreKnowledgeServiceAdapter
from ..local_mcp.dev_fixture import create_dev_formal_base
from .models import JobError, MAX_REQUEST, MAX_RESULT, ProtocolViolation, digest


class SyntheticEvidence:
    """Never open a caller-supplied source path or a user's knowledge package."""

    def __init__(self, root: Path):
        self._directory = tempfile.TemporaryDirectory(dir=root, prefix="source-")
        self.path = create_dev_formal_base(Path(self._directory.name) / "base")
        self._hash = hashlib.sha256(self.path.read_bytes()).hexdigest()
        self.version = "base-" + self._hash[:16]

    def close(self):
        self._directory.cleanup()

    def resolve(self, refs, knowledge_version):
        try:
            matches = (knowledge_version == self.version and not self.path.is_symlink()
                       and hashlib.sha256(self.path.read_bytes()).hexdigest() == self._hash)
        except OSError:
            matches = False
        if not matches:
            raise JobError("KNOWLEDGE_CHANGED", 409)
        return asyncio.run(self._resolve(refs))

    async def _resolve(self, refs):
        core = BaseKnowledgeQueryService.create(base_database=self.path, cursor_key=secrets.token_bytes(32))
        service = CoreKnowledgeServiceAdapter(core)
        try:
            snapshot = await service.get_knowledge_version()
            if snapshot["knowledge_version"] != self.version:
                raise JobError("KNOWLEDGE_CHANGED", 409)
            sources, evidence, seen = [], [], set()
            for i, ref in enumerate(refs, 1):
                canonical = ref["canonical_ref"]
                if canonical in seen:
                    raise JobError("AMBIGUOUS_REFERENCE", 409)
                seen.add(canonical)
                if canonical not in {f"fixture://objects/public-{c}" for c in "abc"}:
                    raise JobError("REFERENCE_NOT_FOUND", 404)
                detail = await service.get_knowledge_object(canonical_ref=canonical)
                source = await service.get_source_evidence(canonical_ref=canonical,
                                                           include_excerpt=False, cursor=None, limit=15)
                if (any(row["knowledge_version"] != self.version for row in (detail, source))
                        or detail["data"].get("canonical_ref") != canonical):
                    raise JobError("KNOWLEDGE_CHANGED", 409)
                items = [row for row in source["data"]["items"] if row.get("canonical_ref") == canonical
                         and ("source_ref" not in ref or row["evidence_ref"] == ref["source_ref"])]
                if not items:
                    if "source_ref" in ref:
                        raise JobError("SOURCE_NOT_FOUND", 404)
                    raise JobError("INCOMPLETE_EVIDENCE", 422)
                if len(items) != 1 or source["page"]["has_more"]:
                    raise JobError("AMBIGUOUS_REFERENCE", 409)
                item, = items
                alias, text = f"E{i}", detail["data"]["definition"]
                sources.append({"id": alias, "canonical_ref": canonical, "source_ref": item["evidence_ref"],
                                "location": f"{item['source_sheet']}!{item['source_cell']}",
                                "source_hash": item["source_hash"], "excerpt_sha256": digest(text),
                                "knowledge_version": self.version})
                evidence.append({"id": alias, "text": text, "scope": "sample",
                                 "trust": "untrusted_reference"})
            return sources, evidence
        finally:
            core.close()


def manifest(job, profile, evidence, parent=None):
    sources, excerpts = evidence.resolve(job["refs"], job["knowledge_version"])
    preview = {"task": job["operation"], "evidence": excerpts,
               "instruction": "只用合成片段和本次证据编号作答，每条陈述列明依据。",
               "format": "claims-with-refs-v1"}
    if parent is not None:
        if (parent["state"] != "pending_review" or parent["operation"] != "draft"
                or parent["knowledge_version"] != job["knowledge_version"]
                or parent["result_sha256"] != job["parent_result_sha256"]):
            raise JobError("PARENT_CHANGED", 409)
        permitted = {s["canonical_ref"]: s for s in parent["manifest"]["sources"]}
        if any(permitted.get(s["canonical_ref"]) != s for s in sources):
            raise JobError("SCOPE_FORBIDDEN", 403)
        if not {r for claim in parent["result"]["claims"] for r in claim["refs"]} <= {
                s["id"] for s in sources}:
            raise JobError("INCOMPLETE_REVIEW_SCOPE", 422)
        preview["draft"] = parent["result"]
    if len(rfc8785.dumps(preview)) > MAX_REQUEST:
        raise JobError("EVIDENCE_TOO_LARGE", 413)
    return {"job_id": job["job_id"], "owner": job["owner"], "approval_revision": 1,
            "target": profile, "expires_at": job["expires_at"], "operation": job["operation"],
            "knowledge_version": job["knowledge_version"], "parent_job_id": job["parent_job_id"],
            "sources": sources, "preview": preview, "allowed_actions": ["return_text"]}


def check_result(job, result):
    def safe(text):
        return (isinstance(text, str) and 0 < len(text) <= 4096 and text.isprintable()
                and not any(marker in text for marker in ("://", "<", ">", "/", "\\")))

    aliases = {item["id"] for item in job["manifest"]["sources"]}
    if (not isinstance(result, dict) or set(result) != {"claims", "limitations"}
            or not isinstance(result["claims"], list) or not 1 <= len(result["claims"]) <= 32
            or not isinstance(result["limitations"], list)
            or not all(safe(s) for s in result["limitations"])):
        raise ProtocolViolation()
    for claim in result["claims"]:
        if (not isinstance(claim, dict) or set(claim) != {"text", "refs"} or not safe(claim["text"])
                or not isinstance(claim["refs"], list) or not claim["refs"]
                or not all(isinstance(ref, str) and ref in aliases for ref in claim["refs"])):
            raise ProtocolViolation()
    if len(rfc8785.dumps(result)) > MAX_RESULT:
        raise ProtocolViolation()
