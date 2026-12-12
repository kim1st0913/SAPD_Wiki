from __future__ import annotations

import hashlib
import json
import shutil
import tempfile
import unittest
from pathlib import Path

from sapd_wiki.local_mcp.base_query_service import SCOPE, BaseKnowledgeQueryService
from sapd_wiki.local_mcp.content_supplemental_projection import (
    ContentSupplementalProjection,
    _source_fragment_hash,
)
from sapd_wiki.local_mcp.models import RequestContext


ROOT = Path(__file__).resolve().parents[2]
FORMAL_DB = ROOT / "data" / "database" / "sapd_wiki.sqlite3"
FORMAL_CONTENT_ROOT = ROOT / "frontend" / "capability-browser" / "public" / "data"
FORMAL_ASSETS_ROOT = ROOT / "frontend" / "capability-browser" / "assets"
FORMAL_MANIFEST = FORMAL_CONTENT_ROOT / "content-supplemental-projection.v1.json"


class ContentSupplementalProjectionTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temporary = tempfile.TemporaryDirectory(prefix="sapd-content-supplemental-")
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name) / "content"
        self.root.mkdir()
        self.source = self.root / "source.pdf"
        self.source.write_bytes(b"formal source asset")
        self.source_hash = hashlib.sha256(self.source.read_bytes()).hexdigest()
        self.manifest = self.root / "content-supplemental-projection.v1.json"
        self.fragment_ref = "base:content_document:test-document:page:001"
        self.formal = {
            "document_ref": "base:content_document:test-document",
            "document_title": "Test document",
            "document_format": "pdf",
            "document_file_name": "test-document.pdf",
            "document_source_asset_hash": self.source_hash,
            "fragment_type": "pdf_page",
            "title": "第 1 页",
            "ordinal": 1,
            "body": "formal body must remain unchanged",
            "notes": "formal notes",
            "source_locator": "pdf-page:1",
            "extraction_status": "text_layer",
            "content_hash": "b" * 64,
            "metadata": {"source_refs": ["fixture://source/test"]},
        }

    def _write_manifest(
        self,
        *,
        source_asset_hash: str | None = None,
        source_asset_path: str = "source.pdf",
        document_format: str = "pdf",
        source_location: dict[str, object] | None = None,
        body_text: str = "supplemental visible body",
        visible_english_labels: list[str] | None = None,
        source_root: str | None = None,
        source_role: str | None = None,
        conflict_status: str | None = None,
        source_text_coverage: dict[str, object] | None = None,
    ) -> None:
        location = source_location or {"page": 1, "region": "test-region"}
        self.formal["document_format"] = document_format
        if document_format == "html":
            self.formal["source_locator"] = "html-section:intro"
            manifest_source_locator = "html-section:intro#region:test-region"
        elif document_format == "pptx":
            self.formal["source_locator"] = "pptx-slide:1"
            manifest_source_locator = "pptx-slide:1#region:test-region"
        else:
            self.formal["source_locator"] = "pdf-page:1"
            manifest_source_locator = "pdf-page:1#region:test-region"
        source_body = body_text
        for label in visible_english_labels or []:
            if label not in source_body:
                source_body += "\n" + label
        entry = {
            "fragment_ref": self.fragment_ref,
            "source_region_ref": self.fragment_ref,
            "source_location": location,
            "source_locator": manifest_source_locator,
            "body_status": "source_visible_text",
            "source_text": body_text,
            "base_content_hash": self.formal["content_hash"],
            "source_fragment_hash": _source_fragment_hash(
                fragment_ref=self.fragment_ref,
                source_location=location,
                source_asset_hash=source_asset_hash or self.source_hash,
                body_text=source_body,
            ),
            "extraction_method": "visible_text_cross_checked",
            "review": {"review_status": "candidate_cross_checked"},
        }
        if source_role is not None or conflict_status is not None:
            entry["authority"] = {
                "source_role": source_role or "reference_only",
                "conflict_status": conflict_status or "none",
            }
        if source_text_coverage is not None:
            entry["source_text_coverage"] = source_text_coverage
        if visible_english_labels is not None:
            entry["visible_english_labels"] = visible_english_labels
        payload = {
            "schema_version": "content-supplemental-v1",
            "mode": "readonly_existing_fragment_overlay",
            "formal_write": False,
            "new_objects": False,
            "new_relations": False,
            "documents": [
                {
                    "document_ref": "base:content_document:test-document",
                    "format": document_format,
                    "source_asset_path": source_asset_path,
                    "source_file_name": "source.pdf",
                    "source_asset_hash": source_asset_hash or self.source_hash,
                    "entries": [entry],
                }
            ],
        }
        if source_root is not None:
            payload["documents"][0]["source_root"] = source_root
        self.manifest.write_text(
            json.dumps(payload, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )

    def _load(self) -> ContentSupplementalProjection:
        return ContentSupplementalProjection.load(
            self.manifest,
            content_root=self.root,
            base_fragment_resolver=lambda _ref: self.formal,
        )

    def _load_with_roots(self, roots: dict[str, Path]) -> ContentSupplementalProjection:
        return ContentSupplementalProjection.load(
            self.manifest,
            content_roots=roots,
            base_fragment_resolver=lambda _ref: self.formal,
        )

    def test_valid_overlay_is_append_only_and_supports_non_pdf_location_without_visual(self) -> None:
        self._write_manifest(
            document_format="html",
            source_location={"section": "intro"},
            body_text="visible section body",
        )
        projection = self._load()
        self.assertEqual(projection.state, "enabled")
        entry = projection.entry(self.fragment_ref)
        self.assertIsNotNone(entry)
        assert entry is not None
        self.assertEqual(entry.base_body, "formal body must remain unchanged")
        self.assertEqual(entry.notes, "formal notes")
        self.assertEqual(entry.source_location, {"section": "intro"})
        self.assertEqual(entry.evidence()["file_type"], "html")
        self.assertEqual(entry.source_role, "reference_only")
        self.assertEqual(entry.conflict_status, "none")
        self.assertTrue(entry.default_search_allowed)
        self.assertNotIn("review explanation", entry.body_text)

    def test_legacy_manifest_defaults_to_not_declared_coverage(self) -> None:
        self._write_manifest(source_location={"page": 1, "region": "test-region"})
        projection = self._load()
        self.assertEqual(projection.state, "enabled")
        entry = projection.entry(self.fragment_ref)
        assert entry is not None
        coverage = entry.metadata()["content_supplemental_projection"][
            "source_text_coverage"
        ]
        self.assertEqual(coverage["status"], "not_declared")
        self.assertEqual(coverage["scope"], {"page": 1, "region": "test-region"})
        self.assertEqual(coverage["limitations"], ["coverage_not_declared"])

    def test_partial_coverage_round_trips_without_review_prose_or_paths(self) -> None:
        coverage = {
            "status": "partial",
            "scope": {"page": 1, "region": "test-region"},
            "limitations": [
                "ia_definition_bottom_truncated",
                "subsequent_rows_outside_page",
            ],
        }
        self._write_manifest(source_text_coverage=coverage)
        payload = json.loads(self.manifest.read_text(encoding="utf-8"))
        payload["documents"][0]["entries"][0]["review"]["review_notes"] = (
            "/private/tmp/review-notes.txt"
        )
        self.manifest.write_text(
            json.dumps(payload, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )

        projection = self._load()
        self.assertEqual(projection.state, "enabled")
        entry = projection.entry(self.fragment_ref)
        assert entry is not None
        metadata = entry.metadata()["content_supplemental_projection"]
        self.assertEqual(metadata["source_text_coverage"], coverage)
        self.assertEqual(metadata["review"], {"review_status": "candidate_cross_checked"})
        self.assertNotIn("review_notes", json.dumps(metadata, ensure_ascii=False))
        self.assertNotIn("/private/tmp", json.dumps(metadata, ensure_ascii=False))
        self.assertEqual(entry.evidence()["source_text_coverage"], coverage)

    def test_coverage_bad_values_fail_closed_without_echoing_paths(self) -> None:
        bad_values = (
            {
                "status": "complete",
                "scope": {"page": 1, "region": "test-region"},
                "limitations": ["background_not_covered"],
            },
            {
                "status": "partial",
                "scope": {"page": 1, "region": "/private/tmp/source.pdf"},
                "limitations": ["background_not_covered"],
            },
            {
                "status": "partial",
                "scope": {"page": 1, "region": "test-region"},
                "limitations": ["/private/tmp/review-notes.txt"],
            },
        )
        for bad_value in bad_values:
            with self.subTest(bad_value=bad_value):
                self._write_manifest(source_text_coverage=bad_value)
                projection = self._load()
                self.assertEqual(projection.state, "disabled")
                self.assertIn("manifest_invalid", projection.warnings[0])
                self.assertNotIn("/private/tmp", projection.warnings[0])

    def test_formal_document_hash_mismatch_disables_the_overlay(self) -> None:
        self._write_manifest()
        self.formal["document_source_asset_hash"] = "f" * 64
        projection = self._load()
        self.assertEqual(projection.state, "disabled")
        self.assertFalse(projection.entries_by_ref)
        self.assertIn("formal_document_hash_mismatch", projection.warnings[0])

    def test_path_escape_disables_the_overlay(self) -> None:
        self._write_manifest(source_asset_path="../source.pdf")
        projection = self._load()
        self.assertEqual(projection.state, "disabled")
        self.assertIn("path_invalid", projection.warnings[0])

    def test_formal_location_mismatch_disables_the_overlay(self) -> None:
        self._write_manifest(source_location={"page": 2, "region": "test-region"})
        projection = self._load()
        self.assertEqual(projection.state, "disabled")
        self.assertIn("formal_fragment_location_mismatch", projection.warnings[0])

    def test_source_location_rejects_arbitrary_fields_and_paths(self) -> None:
        self._write_manifest(
            source_location={
                "page": 1,
                "region": "test-region",
                "host_path": "/private/tmp/source.pdf",
            }
        )
        projection = self._load()
        self.assertEqual(projection.state, "disabled")
        self.assertIn("source_location_invalid", projection.warnings[0])
        self.assertNotIn("/private/tmp/source.pdf", projection.warnings[0])

    def test_source_text_and_visible_labels_are_combined_without_review_metadata(self) -> None:
        self._write_manifest(
            body_text="visible source sentence",
            visible_english_labels=["Visible Label", "visible source sentence"],
        )
        projection = self._load()
        self.assertEqual(projection.state, "enabled")
        entry = projection.entry(self.fragment_ref)
        self.assertIsNotNone(entry)
        assert entry is not None
        self.assertEqual(
            entry.body_text,
            "visible source sentence\nVisible Label",
        )
        self.assertNotIn("review_notes", entry.body_text)

    def test_body_text_cannot_replace_source_text(self) -> None:
        self._write_manifest(body_text="visible source sentence")
        payload = json.loads(self.manifest.read_text(encoding="utf-8"))
        entry = payload["documents"][0]["entries"][0]
        entry["body_text"] = entry.pop("source_text")
        self.manifest.write_text(
            json.dumps(payload, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        projection = self._load()
        self.assertEqual(projection.state, "disabled")
        self.assertIn("manifest_invalid", projection.warnings[0])

    def test_named_source_root_mapping_is_supported(self) -> None:
        self._write_manifest(source_root="raw_samples")
        projection = self._load_with_roots({"raw_samples": self.root})
        self.assertEqual(projection.state, "enabled")
        self.assertEqual(len(projection.entries_by_ref), 1)

    def test_missing_optional_source_root_does_not_disable_other_documents(self) -> None:
        self._write_manifest()
        payload = json.loads(self.manifest.read_text(encoding="utf-8"))
        payload["documents"].append(
            {
                "document_ref": "base:content_document:optional-missing-source",
                "source_root": "raw_samples",
                "source_asset_path": "missing.pdf",
                "source_file_name": "missing.pdf",
                "source_asset_hash": "a" * 64,
                "entries": [],
            }
        )
        self.manifest.write_text(
            json.dumps(payload, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        projection = self._load()
        self.assertEqual(projection.state, "enabled")
        self.assertEqual(len(projection.entries_by_ref), 1)
        self.assertIn("controlled_root_unavailable", projection.warnings[0])

    def test_missing_controlled_file_warning_does_not_expose_host_path(self) -> None:
        self._write_manifest(source_asset_path="missing-source.pdf")
        projection = self._load()
        self.assertEqual(projection.state, "disabled")
        self.assertEqual(
            projection.warnings,
            ("content supplemental projection disabled: controlled_file_missing",),
        )
        self.assertNotIn(str(self.root), projection.warnings[0])

    def test_review_boundary_text_is_not_accepted_as_body(self) -> None:
        self._write_manifest(body_text="正文\n复核边界：这是审查说明")
        projection = self._load()
        self.assertEqual(projection.state, "disabled")
        self.assertIn("review_text_in_source_body", projection.warnings[0])

    def test_authority_classification_is_controlled(self) -> None:
        self._write_manifest(source_role="untrusted")
        projection = self._load()
        self.assertEqual(projection.state, "disabled")
        self.assertIn("manifest_invalid", projection.warnings[0])


@unittest.skipUnless(
    FORMAL_DB.is_file() and FORMAL_MANIFEST.is_file(),
    "formal content fixture is unavailable",
)
class ContentSupplementalFormalQueryTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temporary = tempfile.TemporaryDirectory(prefix="sapd-content-supplemental-formal-")
        self.addCleanup(self.temporary.cleanup)
        self.database = Path(self.temporary.name) / "sapd_wiki.sqlite3"
        shutil.copy2(FORMAL_DB, self.database)
        self.service = BaseKnowledgeQueryService.create(
            base_database=self.database,
            cursor_key=b"content-supplemental-formal-key-" + (b"x" * 32),
            content_supplemental_path=FORMAL_MANIFEST,
            content_supplemental_content_roots={
                "frontend_data": FORMAL_CONTENT_ROOT,
                "frontend_assets": FORMAL_ASSETS_ROOT,
                "raw_samples": ROOT / "data" / "raw-samples",
            },
        )
        self.addCleanup(self.service.close)
        self.request = RequestContext(
            client_id="content-supplemental-formal",
            grant_version="test-v1",
            scope=SCOPE,
            correlation_id="content-supplemental-formal",
        )

    def test_poster_uses_existing_refs_and_preserves_formal_body(self) -> None:
        ref = (
            "base:content_document:archimate-3.2-reference-poster-zh:"
            "region:region-application-layer"
        )
        search = self.service.search_knowledge(
            "Application Component",
            object_types=["manual_catalog"],
            request=self.request,
        ).to_dict()["data"]
        self.assertIn(ref, [item["canonical_ref"] for item in search["items"]])

        detail = self.service.get_knowledge_object(
            ref,
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(detail["description"], "")
        self.assertIn("Application Component", detail["supplemental_body"])
        self.assertIn("description", detail["reading_hint"])
        self.assertIn("notes", detail["reading_hint"])
        self.assertIn("supplemental_body", detail["reading_hint"])
        self.assertEqual(
            detail["content_hash"],
            "7680c71ce8ef37cb860a76cdfce8f48fae2599ce4a3a542d5aa2c22d75d2bf52",
        )
        self.assertEqual(
            detail["business_metadata"]["content_supplemental_projection"]["source_page"],
            1,
        )
        self.assertEqual(
            detail["business_metadata"]["content_supplemental_projection"]["source_role"],
            "reference_only",
        )
        self.assertEqual(
            detail["business_metadata"]["content_supplemental_projection"]["conflict_status"],
            "none",
        )
        self.assertEqual(
            detail["business_metadata"]["content_supplemental_projection"][
                "source_text_coverage"
            ]["status"],
            "not_declared",
        )

        evidence = self.service.get_source_evidence(
            ref,
            include_excerpt=False,
            request=self.request,
        ).to_dict()["data"]["items"]
        self.assertTrue(
            any(item.get("evidence_kind") == "readonly_content_supplemental_projection" for item in evidence)
        )
        supplemental_evidence = next(
            item
            for item in evidence
            if item.get("evidence_kind") == "readonly_content_supplemental_projection"
        )
        self.assertEqual(
            supplemental_evidence["source_text_coverage"]["status"],
            "not_declared",
        )
        version = self.service.get_knowledge_version(request=self.request).to_dict()["data"]
        self.assertEqual(version["content_supplemental_projection"]["state"], "enabled")
        self.assertEqual(version["content_supplemental_projection"]["entry_count"], 17)

        section21 = self.service.get_knowledge_object(
            "base:content_document:sapd-maturity-model-usage-guide:section:0021",
            request=self.request,
        ).to_dict()["data"]
        self.assertIn("当前成熟度得分为2.7分", section21["supplemental_body"])
        self.assertEqual(
            section21["business_metadata"]["content_supplemental_projection"]["source_role"],
            "source_example",
        )

        section24 = self.service.get_knowledge_object(
            "base:content_document:sapd-maturity-model-usage-guide:section:0024",
            request=self.request,
        ).to_dict()["data"]
        self.assertIn("持续开展网络安全滚动规划", section24["supplemental_body"])
        self.assertEqual(
            section24["business_metadata"]["content_supplemental_projection"]["source_role"],
            "source_example",
        )

        expected_slides = {
            26: {
                "media": "image36.png",
                "content_hash": "0544820e36b4d5d7d6297e7a2c92a7bdb8d92a57f038a9bfc3c9e3514b86e5e6",
                "source_fragment_hash": "890101a3545c8d70b7079e207df26b13d615d646e1b2ae41724c7a567163522d",
            },
            27: {
                "media": "image38.png",
                "content_hash": "a3c0fd9fa6603dc8d497fcd3948726c177e8379b395eec1cc2c10b45af634d57",
                "source_fragment_hash": "3984006414d1df06c7033dbfa9c6de2dce37cc7e510e05845bf1cf9c89ae8885",
            },
            28: {
                "media": "image41.png",
                "content_hash": "f25e91f7ca06244630bd32fb95ad95e8800a9577c3816cfe4ba94f355cf9d0a0",
                "source_fragment_hash": "b2e72062dbf903ced6fba5a0c92828f53883273599aba4ad8e4cf01c9bc1b472",
            },
        }
        for slide, expected in expected_slides.items():
            with self.subTest(slide=slide):
                slide_ref = (
                    "base:content_document:"
                    "network-security-capability-maturity-model-introduction-2025-01:"
                    f"slide:{slide:03d}"
                )
                detail = self.service.get_knowledge_object(
                    slide_ref,
                    request=self.request,
                ).to_dict()["data"]
                projection = detail["business_metadata"][
                    "content_supplemental_projection"
                ]
                self.assertEqual(detail["content_hash"], expected["content_hash"])
                self.assertEqual(projection["source_slide"], slide)
                self.assertEqual(projection["source_role"], "source_example")
                self.assertEqual(projection["conflict_status"], "none")
                self.assertEqual(
                    detail["supplemental_content_location"],
                    f"pptx-slide:{slide}#media:{expected['media']}",
                )
                self.assertNotIn("复核边界", detail["supplemental_body"])
                evidence = self.service.get_source_evidence(
                    slide_ref,
                    include_excerpt=False,
                    request=self.request,
                ).to_dict()["data"]["items"]
                supplemental = next(
                    item
                    for item in evidence
                    if item.get("evidence_kind")
                    == "readonly_content_supplemental_projection"
                )
                self.assertEqual(
                    supplemental["source_hash"],
                    "4dc4244d7c14aa8629e4deabe5e5b32dbf680ee4b9aac90283fe0c0014d05e2a",
                )
                self.assertEqual(
                    supplemental["content_location"],
                    f"pptx-slide:{slide}#media:{expected['media']}",
                )
                self.assertEqual(
                    supplemental["evidence_hash"],
                    expected["source_fragment_hash"],
                )

        document = self.service.get_knowledge_object(
            "base:content_document:archimate-3.2-reference-poster-zh",
            request=self.request,
        ).to_dict()["data"]
        self.assertIn("supplemental_body", document["reading_hint"])
        self.assertEqual(document["ocr_policy"], "never")
        self.assertEqual(document["parser"], "manual-catalog-only")

        related = self.service.get_related_knowledge(
            "base:content_document:archimate-3.2-reference-poster-zh",
            "outgoing",
            request=self.request,
        ).to_dict()["data"]["items"]
        related_item = next(
            item for item in related if item["related_object"]["canonical_ref"] == ref
        )
        self.assertEqual(
            related_item["related_object"]["business_metadata"][
                "content_supplemental_projection"
            ]["source_text_coverage"]["status"],
            "not_declared",
        )

    def test_source_version_conflict_is_not_default_searchable(self) -> None:
        payload = json.loads(FORMAL_MANIFEST.read_text(encoding="utf-8"))
        target_ref = (
            "base:content_document:sapd-maturity-model-usage-guide:section:0005"
        )
        for document in payload["documents"]:
            for entry in document["entries"]:
                if entry["fragment_ref"] == target_ref:
                    entry["authority"] = {
                        "source_role": "source_example",
                        "conflict_status": "source_version_conflict",
                    }
        conflict_manifest = Path(self.temporary.name) / "conflict-manifest.json"
        conflict_manifest.write_text(
            json.dumps(payload, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        service = BaseKnowledgeQueryService.create(
            base_database=self.database,
            cursor_key=b"content-supplemental-conflict-key-" + (b"x" * 32),
            content_supplemental_path=conflict_manifest,
            content_supplemental_content_roots={
                "frontend_data": FORMAL_CONTENT_ROOT,
                "frontend_assets": FORMAL_ASSETS_ROOT,
            },
        )
        self.addCleanup(service.close)

        search = service.search_knowledge(
            "ISO270001",
            object_types=["html_section"],
            request=self.request,
        ).to_dict()["data"]
        self.assertNotIn(
            target_ref,
            [item["canonical_ref"] for item in search["items"]],
        )
        detail = service.get_knowledge_object(
            target_ref,
            request=self.request,
        ).to_dict()["data"]
        projection = detail["business_metadata"]["content_supplemental_projection"]
        self.assertEqual(projection["conflict_status"], "source_version_conflict")
        self.assertEqual(projection["default_current_search"], "excluded")
        self.assertIn("source_version_conflict", detail["reading_hint"])
        self.assertIn("formal_database", detail["reading_hint"])

    def test_coverage_limitations_are_metadata_only_and_not_searchable(self) -> None:
        payload = json.loads(FORMAL_MANIFEST.read_text(encoding="utf-8"))
        target_ref = (
            "base:content_document:archimate-3.2-reference-poster-zh:"
            "region:region-application-layer"
        )
        marker = "connections_not_covered"
        expected_coverage = {
            "status": "complete_for_declared_region",
            "scope": {"page": 1, "region": "region-application-layer"},
            "limitations": [marker],
        }
        for document in payload["documents"]:
            for entry in document["entries"]:
                if entry["fragment_ref"] == target_ref:
                    entry["source_text_coverage"] = expected_coverage
        coverage_manifest = Path(self.temporary.name) / "coverage-manifest.json"
        coverage_manifest.write_text(
            json.dumps(payload, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        service = BaseKnowledgeQueryService.create(
            base_database=self.database,
            cursor_key=b"content-supplemental-coverage-key-" + (b"x" * 32),
            content_supplemental_path=coverage_manifest,
            content_supplemental_content_roots={
                "frontend_data": FORMAL_CONTENT_ROOT,
                "frontend_assets": FORMAL_ASSETS_ROOT,
            },
        )
        self.addCleanup(service.close)

        search = service.search_knowledge(
            marker,
            object_types=["manual_catalog"],
            request=self.request,
        ).to_dict()["data"]
        self.assertNotIn(
            target_ref,
            [item["canonical_ref"] for item in search["items"]],
        )
        detail = service.get_knowledge_object(
            target_ref,
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(
            detail["business_metadata"]["content_supplemental_projection"][
                "source_text_coverage"
            ],
            expected_coverage,
        )


if __name__ == "__main__":
    unittest.main()
