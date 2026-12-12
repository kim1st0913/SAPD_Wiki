"""Read-only Q01-Q16 acceptance probes for the MCP query usability change.

This script intentionally opens only the formal base/content database in read-only
mode through BaseKnowledgeQueryService.  It prints compact evidence for the
execution report and never writes a database, user state, control store, or audit
record.
"""

from __future__ import annotations

import json
import sqlite3
import sys
import time
from pathlib import Path
from typing import Any, Callable


ROOT = Path(__file__).resolve().parents[1]
if str(ROOT / "src") not in sys.path:
    sys.path.insert(0, str(ROOT / "src"))
# The repository has a legacy ``scripts/sapd_wiki.py`` helper.  Remove the
# script directory from this process so it cannot shadow the package import.
SCRIPT_DIR = Path(__file__).resolve().parent
sys.path[:] = [
    path for path in sys.path
    if Path(path or ".").resolve() != SCRIPT_DIR
]

from sapd_wiki.local_mcp.base_query_service import (  # noqa: E402
    BaseKnowledgeQueryService,
)
from sapd_wiki.local_mcp.errors import McpCoreError  # noqa: E402
from sapd_wiki.local_mcp.models import RequestContext  # noqa: E402
from sapd_wiki.maturity_v16_rubric import (  # noqa: E402
    CAPABILITY_RUBRICS,
    MATURITY_V16_CAPABILITY_COUNT,
    MATURITY_V16_CRITERIA_CELL_COUNT,
    MATURITY_V16_LEVEL_ROW_COUNT,
)


DB = ROOT / "data" / "database" / "sapd_wiki.sqlite3"
REQUEST = RequestContext(
    client_id="mcp-query-usability-audit",
    grant_version="audit-v1",
    scope="sapd.base.knowledge.read",
    correlation_id="mcp-query-usability-20260920",
)


def short(value: Any, limit: int = 140) -> str:
    text = json.dumps(value, ensure_ascii=False, sort_keys=True, default=str)
    return text if len(text) <= limit else text[: limit - 1] + "…"


def timed(label: str, call: Callable[[], Any]) -> Any:
    started = time.perf_counter()
    try:
        result = call()
    except Exception as exc:  # evidence includes the stable contract error
        elapsed = (time.perf_counter() - started) * 1000
        print(f"{label} ERROR {type(exc).__name__}:{getattr(exc, 'code', '')}:{exc} ms={elapsed:.1f}")
        return exc
    elapsed = (time.perf_counter() - started) * 1000
    print(f"{label} OK ms={elapsed:.1f}")
    return result


def items(response: Any) -> list[dict[str, Any]]:
    return list(response.to_dict()["data"].get("items", []))


def one_search(service: BaseKnowledgeQueryService, query: str, **kwargs: Any) -> Any:
    response = timed(
        f"search {query!r}",
        lambda: service.search_knowledge(query, request=REQUEST, **kwargs),
    )
    if isinstance(response, McpCoreError):
        return response
    payload = response.to_dict()
    print(
        "  results=",
        len(payload["data"]["items"]),
        "total=",
        payload["data"].get("total_count"),
        "top=",
        short(
            [
                {
                    "ref": row.get("canonical_ref"),
                    "type": row.get("object_type"),
                    "name": row.get("display_name"),
                    "excerpt": row.get("match_excerpt"),
                    "maturity": row.get("maturity_match"),
                }
                for row in payload["data"]["items"][:3]
            ]
        ),
        "query_in_excerpt=",
        any(query in str(row.get("match_excerpt", "")) for row in payload["data"]["items"]),
    )
    return response


def paginate(
    label: str,
    call: Callable[[str | None], Any],
    identity: Callable[[dict[str, Any]], str],
) -> tuple[list[dict[str, Any]], list[float], bool]:
    cursor: str | None = None
    seen: set[str] = set()
    all_items: list[dict[str, Any]] = []
    elapsed: list[float] = []
    duplicate = False
    for page_no in range(1, 40):
        started = time.perf_counter()
        response = call(cursor)
        elapsed.append((time.perf_counter() - started) * 1000)
        if isinstance(response, McpCoreError):
            print(f"{label} page={page_no} ERROR {response.code}:{response}")
            break
        payload = response.to_dict()
        page_items = payload["data"].get("items", [])
        refs = [identity(row) for row in page_items]
        duplicate = duplicate or any(ref in seen for ref in refs)
        seen.update(refs)
        all_items.extend(page_items)
        page = payload["page"]
        print(
            f"{label} page={page_no} rows={len(page_items)} "
            f"has_more={page['has_more']} cursor={'yes' if page['next_cursor'] else 'no'} "
            f"ms={elapsed[-1]:.1f}"
        )
        cursor = page["next_cursor"]
        if not cursor:
            break
    return all_items, elapsed, duplicate


def main() -> int:
    if not DB.is_file():
        raise SystemExit(f"formal database missing: {DB}")
    service = BaseKnowledgeQueryService.create(base_database=DB, cursor_key=b"q" * 32)
    try:
        print(f"DB={DB}")
        with sqlite3.connect(f"file:{DB}?mode=ro", uri=True) as connection:
            connection.row_factory = sqlite3.Row
            for table in ("knowledge_items", "knowledge_relations", "content_documents", "content_fragments", "content_relations", "content_bindings"):
                row = connection.execute(f"SELECT COUNT(*) AS count FROM {table}").fetchone()
                print(f"count {table}={row['count']}")
            types = connection.execute(
                "SELECT type, COUNT(*) AS count FROM knowledge_items GROUP BY type ORDER BY type"
            ).fetchall()
            print("knowledge_type_count=", len(types))
            print("knowledge_types=", short({row["type"]: row["count"] for row in types}, 800))
            fragment_types = connection.execute(
                "SELECT fragment_type, COUNT(*) AS count FROM content_fragments GROUP BY fragment_type ORDER BY fragment_type"
            ).fetchall()
            print("fragment_type_count=", len(fragment_types))
            print("fragment_types=", short({row["fragment_type"]: row["count"] for row in fragment_types}, 800))

        print("Q01-Q06")
        one_search(service, "不是分数继承")
        one_search(service, "静默提高")
        spaced = one_search(service, "SAPD 成熟度模型 使用指南")
        compact = one_search(service, "SAPD成熟度模型使用指南")
        if not isinstance(spaced, McpCoreError) and not isinstance(compact, McpCoreError):
            spaced_refs = [row["canonical_ref"] for row in items(spaced)]
            compact_refs = [row["canonical_ref"] for row in items(compact)]
            print("Q02 same_top_document=", bool(spaced_refs and compact_refs and spaced_refs[0] == compact_refs[0]))
        fullwidth = one_search(service, "4）管理测试结果")
        halfwidth = one_search(service, "4)管理测试结果")
        named = timed(
            "name 4）管理测试结果",
            lambda: service.get_knowledge_object(name="4）管理测试结果", request=REQUEST),
        )
        if not isinstance(named, McpCoreError):
            print("  name_ref=", named.to_dict()["data"]["canonical_ref"])
        one_search(service, "资产安全管理能力")
        gov_short = one_search(service, "GOV-01")
        gov_full = one_search(service, "DSP-SCF-2026-GOV-01")
        if not isinstance(gov_short, McpCoreError):
            print("  GOV-01 refs=", short([row["canonical_ref"] for row in items(gov_short)]))
        if not isinstance(gov_full, McpCoreError):
            print("  full GOV refs=", short([row["canonical_ref"] for row in items(gov_full)]))
        drawio = one_search(
            service,
            "Application Component",
            object_types=["drawio_node"],
            statuses=["parsed"],
        )
        if not isinstance(drawio, McpCoreError):
            print("  drawio_filtered=", len(items(drawio)))

        print("Q07")
        timed("query 256", lambda: service.search_knowledge("x" * 256, request=REQUEST, limit=1))
        timed("query 257", lambda: service.search_knowledge("x" * 257, request=REQUEST, limit=1))
        timed("illegal edition role", lambda: service.search_knowledge("x", request=REQUEST, edition_roles=["current"]))
        timed("unsupported source ref", lambda: service.search_knowledge("x", request=REQUEST, source_refs=["sok-source:does-not-exist"]))

        guide_response = compact if not isinstance(compact, McpCoreError) else None
        guide_ref = None
        if guide_response is not None:
            guide_ref = next(
                (
                    row["canonical_ref"]
                    for row in items(guide_response)
                    if row.get("object_type") == "content_document"
                ),
                None,
            )
        if guide_ref is None:
            guide_ref = "base:content_document:sapd-maturity-model-usage-guide"
        print("guide_ref=", guide_ref)

        print("Q08-Q09")
        related_items, related_times, related_duplicate = paginate(
            "guide related",
            lambda cursor: service.get_related_knowledge(
                canonical_ref=guide_ref,
                direction="both",
                limit=30,
                cursor=cursor,
                request=REQUEST,
            ),
            lambda row: row["relation_ref"],
        )
        print(
            "guide related total=",
            len(related_items),
            "duplicate=",
            related_duplicate,
            "min_ms=",
            round(min(related_times), 1) if related_times else None,
            "max_ms=",
            round(max(related_times), 1) if related_times else None,
        )
        search_pages, search_times, search_duplicate = paginate(
            "search 测试",
            lambda cursor: service.search_knowledge(
                "测试",
                limit=15,
                cursor=cursor,
                request=REQUEST,
            ),
            lambda row: row["canonical_ref"],
        )
        print("search pages total=", len(search_pages), "duplicate=", search_duplicate)
        evidence_pages, evidence_times, evidence_duplicate = paginate(
            "source T-AS.AM",
            lambda cursor: service.get_source_evidence(
                code="T-AS.AM",
                include_excerpt=False,
                limit=15,
                cursor=cursor,
                request=REQUEST,
            ),
            lambda row: row["evidence_ref"],
        )
        print("source pages total=", len(evidence_pages), "duplicate=", evidence_duplicate)
        if search_pages and search_pages[0].get("canonical_ref"):
            stale_cursor = service.search_knowledge(
                "测试", limit=1, request=REQUEST
            ).to_dict()["page"]["next_cursor"]
            if stale_cursor:
                timed(
                    "stale cursor different query",
                    lambda: service.search_knowledge(
                        "资产", cursor=stale_cursor, request=REQUEST
                    ),
                )

        print("Q10-Q12")
        focus_related = timed(
            "T-AS.AM-01 mapped controls",
            lambda: service.get_related_knowledge(
                code="T-AS.AM-01",
                direction="outgoing",
                limit=30,
                request=REQUEST,
            ),
        )
        if not isinstance(focus_related, McpCoreError):
            mapped = items(focus_related)
            focus_data = focus_related.to_dict()["data"]
            print(
                "  mapped_count=",
                len(mapped),
                "NIST_AM02=",
                any("NIST-CSF-2.0-ID.AM-02" in row.get("target_code", "") for row in mapped),
                "summary=",
                short({key: focus_data.get(key) for key in ("total_count", "returned_count", "coverage", "framework_summary")}),
            )
            if mapped:
                print("  mapping_sample=", short(mapped[0]))
                reread = timed(
                    "reread derived relation",
                    lambda: service.repository.get_relation(mapped[0]["relation_ref"]),
                )
                print("  reread_present=", reread is not None)
        capability_items, capability_times, capability_duplicate = paginate(
            "T-AS.AM mapped controls",
            lambda cursor: service.get_related_knowledge(
                code="T-AS.AM",
                direction="outgoing",
                relation_types=["maps_to_standard"],
                limit=30,
                cursor=cursor,
                request=REQUEST,
            ),
            lambda row: row["relation_ref"],
        )
        print(
            "  capability_mapping_total=",
            len(capability_items),
            "duplicate=",
            capability_duplicate,
            "min_ms=",
            round(min(capability_times), 1) if capability_times else None,
            "max_ms=",
            round(max(capability_times), 1) if capability_times else None,
        )
        capability_summary = service.get_related_knowledge(
            code="T-AS.AM",
            direction="outgoing",
            relation_types=["maps_to_standard"],
            limit=1,
            request=REQUEST,
        ).to_dict()["data"]
        print(
            "  capability_summary=",
            short({key: capability_summary.get(key) for key in ("total_count", "returned_count", "coverage", "framework_summary")}),
        )
        timed(
            "wrong formal relation filter",
            lambda: service.get_related_knowledge(
                code="T-AS.AM",
                direction="outgoing",
                relation_types=["belongs_to"],
                limit=30,
                request=REQUEST,
            ),
        )
        timed(
            "approximate code",
            lambda: service.get_knowledge_object(code="T-AS.AM-0", request=REQUEST),
        )

        print("Q13-Q14")
        one_search(service, "资产登记靠手工表格")
        one_search(service, "架构设计由临时指派人员完成")
        capability = timed(
            "T-AS.AM detail",
            lambda: service.get_knowledge_object(code="T-AS.AM", request=REQUEST),
        )
        if not isinstance(capability, McpCoreError):
            detail = capability.to_dict()["data"]
            rubric = detail.get("maturity_rubric", {})
            print("  rubric detail=", short({"version": rubric.get("source_version"), "entries": len(rubric.get("entries", [])), "range": rubric.get("allowed_levels")}))
        ofat = timed(
            "T-OF.AT detail",
            lambda: service.get_knowledge_object(code="T-OF.AT", request=REQUEST),
        )
        if not isinstance(ofat, McpCoreError):
            levels = [row.get("level") for row in ofat.to_dict()["data"].get("maturity_rubric", {}).get("entries", [])]
            print("  T-OF.AT levels=", sorted(set(levels)))
        old = one_search(service, "network-security-maturity-assessment-form-v2")
        if not isinstance(old, McpCoreError):
            print("  historical_marker=", short([row.get("edition_status") for row in items(old)[:3]]))
        print(
            "rubric counts=",
            len(CAPABILITY_RUBRICS),
            sum(len(rubric["levels"]) for rubric in CAPABILITY_RUBRICS.values()),
            sum(len(levels) for rubric in CAPABILITY_RUBRICS.values() for levels in rubric["levels"].values()),
            "expected=",
            MATURITY_V16_CAPABILITY_COUNT,
            MATURITY_V16_LEVEL_ROW_COUNT,
            MATURITY_V16_CRITERIA_CELL_COUNT,
        )

        print("Q15-Q16")
        evidence = service.get_source_evidence(
            code="T-AS.AM", include_excerpt=False, limit=15, request=REQUEST
        )
        evidence_items = items(evidence)
        print("runtime evidence=", short([row for row in evidence_items if row.get("evidence_kind") == "runtime_derived"]))
        print("path_leak=", any("/Users/" in json.dumps(row, ensure_ascii=False) or "sqlite3" in json.dumps(row, ensure_ascii=False) for row in evidence_items))
        with sqlite3.connect(f"file:{DB}?mode=ro", uri=True) as coverage_connection:
            coverage_connection.row_factory = sqlite3.Row
            object_samples = coverage_connection.execute(
                """
                SELECT type, stable_ref, code, title
                FROM knowledge_items
                WHERE rowid IN (SELECT MIN(rowid) FROM knowledge_items GROUP BY type)
                ORDER BY type
                """
            ).fetchall()
            document_refs = [
                str(row["stable_ref"])
                for row in coverage_connection.execute(
                    "SELECT stable_ref FROM content_documents ORDER BY stable_ref"
                ).fetchall()
            ]
            fragment_samples = coverage_connection.execute(
                """
                SELECT fragment_type, stable_ref
                FROM content_fragments
                WHERE rowid IN (
                    SELECT MIN(rowid) FROM content_fragments GROUP BY fragment_type
                )
                ORDER BY fragment_type
                """
            ).fetchall()
        missing_search: list[str] = []
        missing_detail: list[str] = []
        for row in object_samples:
            canonical_ref = str(row["stable_ref"])
            detail = service.get_knowledge_object(
                canonical_ref=canonical_ref, request=REQUEST
            ).to_dict()["data"]
            if detail.get("canonical_ref") != canonical_ref:
                missing_detail.append(str(row["type"]))
            query = str(row["code"] or row["title"] or "").strip()
            if not query:
                continue
            found = service.search_knowledge(
                query,
                object_types=[str(row["type"])],
                limit=1,
                request=REQUEST,
            ).to_dict()["data"]["items"]
            if not found:
                missing_search.append(str(row["type"]))
        document_detail_count = sum(
            service.get_knowledge_object(
                canonical_ref=canonical_ref, request=REQUEST
            ).to_dict()["data"].get("object_type") == "content_document"
            for canonical_ref in document_refs
        )
        fragment_detail_types = {
            str(row["fragment_type"])
            for row in fragment_samples
            if service.get_knowledge_object(
                canonical_ref=str(row["stable_ref"]), request=REQUEST
            ).to_dict()["data"].get("canonical_ref")
        }
        print(
            "representative_coverage=",
            f"object_types={len(object_samples)}/{len(types)}",
            f"object_search_missing={missing_search}",
            f"object_detail_missing={missing_detail}",
            f"documents={document_detail_count}/{len(document_refs)}",
            f"fragment_types={len(fragment_detail_types)}/{len(fragment_types)}",
        )
        version = timed("knowledge version", lambda: service.get_knowledge_version(request=REQUEST))
        if not isinstance(version, McpCoreError):
            print("  version=", short(version.to_dict()["data"]))
    finally:
        service.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
