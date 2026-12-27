from __future__ import annotations

import argparse
import json
import shutil
import subprocess
import sys
from contextlib import closing
from datetime import datetime
from pathlib import Path

from .db import connect, run_migrations
from .exports import (
    export_candidate,
    export_capability_workbench,
    export_capability_tree,
    export_content_views,
    export_environment_workbench,
    export_frontend_workbenches,
    export_import_summary,
    export_items,
    export_lifecycle_workbench,
    export_lifecycle_knowledge,
    export_maintenance_knowledge,
    export_relations,
    export_second_batch_summary,
    export_shared_lookups,
    export_standard_frameworks_data,
    latest_approved_import_job_id,
    write_import_result_report,
    write_warning_review,
)
from .excel_reader import inspect_workbook, workbook_summary_to_dict
from .loader import approve_import
from .import_review import keep_manual
from .import_lifecycle import (
    finalize_import,
    require_project_database_write_permission,
)
from .candidates import ParseResult, ValidationMessage
from .parsers import (
    SECOND_BATCH_SHEETS,
    STANDARD_FRAMEWORK_SHEETS,
    THIRD_BATCH_SHEETS,
    parse_core_sheets,
    parse_second_batch_sheets,
    parse_standard_framework_sheets,
    parse_third_batch_sheets,
)
from .paths import DEFAULT_DB_PATH, PROJECT_ROOT, display_path, resolve_project_path
from .queries import item_counts_by_type, latest_import_jobs, list_items, relation_counts_by_type, table_counts
from .api_server import serve
from .source_files import (
    create_import_job,
    register_source_file,
    update_import_job_summary,
)
from .staging import write_staging


CORE_SHEETS = [
    "安全能力目录",
    "安全能力作用域目录",
    "安全能力-安全技术服务",
    "安全技术模块清单",
    "作用域-安全技术服务-安全技术模块映射",
]

SHEET_ALIASES = {
    "all": CORE_SHEETS,
    "core": CORE_SHEETS,
    "capability": ["安全能力目录"],
    "second-batch": SECOND_BATCH_SHEETS,
    "third-batch": THIRD_BATCH_SHEETS,
    "standard-framework": STANDARD_FRAMEWORK_SHEETS,
}

BOOTSTRAP_IMPORT_PROFILES = {
    "core": ["core"],
    "full": ["core", "second-batch", "third-batch", "standard-framework"],
}

BOOTSTRAP_DEFAULT_WORKBOOK = PROJECT_ROOT / "data" / "raw-samples" / "wiki sample.xlsx"
FRONTEND_DATA_DIR = PROJECT_ROOT / "frontend" / "capability-browser" / "public" / "data"
BOOTSTRAP_OPTIONAL_INPUTS = [
    "data/raw-samples/wiki sample ppt.pptx",
    "data/raw-samples/drawio sample.drawio",
    "data/raw-samples/ds design/T00-面向业务的数据安全专项设计方法（V2.1）.pdf",
    "data/raw-samples/ds design/安全技术架构设计方法 V2.0.pdf",
]

PROTECTED_BASELINE_ITEM_TYPES = [
    "work_function_layer",
    "work_function",
    "process_domain",
    "process_group",
    "security_process",
    "process_reference",
    "gbt_42446_reference",
    "gartner_role",
    "application_system_type",
    "application_component",
    "standard_framework",
    "standard_control",
]

PROTECTED_FRONTEND_BASELINE_PATHS = [
    "frontend/capability-browser/public/data/maintenance-knowledge.json",
    "frontend/capability-browser/public/data/maintenance",
    "frontend/capability-browser/public/data/source-evidence/maintenance",
    "frontend/capability-browser/public/data/lifecycle-knowledge.json",
    "frontend/capability-browser/public/data/lifecycle-workbench.json",
    "frontend/capability-browser/public/data/standards-index.json",
    "frontend/capability-browser/public/data/standards-data.json",
    "frontend/capability-browser/public/data/standards",
    "frontend/capability-browser/public/data/environment-workbench.json",
    "frontend/capability-browser/public/data/capability-workbench.json",
    "frontend/capability-browser/generated/environmentBasemap.node-details.json",
]


def cmd_init_db(args: argparse.Namespace) -> int:
    db_path = resolve_project_path(args.db)
    results = run_migrations(db_path)
    print(f"database: {display_path(db_path)}")
    for result in results:
        status = "applied" if result.applied else "skipped"
        print(f"{status}: {display_path(result.path)}")
    return 0


def cmd_inspect_excel(args: argparse.Namespace) -> int:
    db_path = resolve_project_path(args.db)
    run_migrations(db_path)

    excel_path = resolve_project_path(args.excel_path)
    summary = inspect_workbook(excel_path)
    summary_dict = workbook_summary_to_dict(summary)

    with closing(connect(db_path)) as conn, conn:
        source_file = register_source_file(
            conn,
            excel_path,
            usage_policy="import_source",
            sensitive_level=args.sensitive_level,
        )
        import_job_id = create_import_job(
            conn,
            source_file.id,
            job_type="initial_import",
            status="parsed",
        )
        payload = {
            "source_file": {
                "id": source_file.id,
                "file_name": source_file.file_name,
                "file_type": source_file.file_type,
                "file_path": source_file.file_path,
                "file_hash": source_file.file_hash,
                "file_size": source_file.file_size,
                "created": source_file.created,
            },
            "import_job_id": import_job_id,
            "workbook": summary_dict,
            "note": "Phase 4 stage 1 only inspects the workbook; business rows are not imported yet.",
        }
        update_import_job_summary(
            conn,
            import_job_id,
            status="parsed",
            summary_json=json.dumps(payload, ensure_ascii=False),
        )

    if args.json:
        print(json.dumps(payload, ensure_ascii=False, indent=2))
    else:
        print(f"database: {display_path(db_path)}")
        print(f"source_file_id: {source_file.id}")
        print(f"source_file_created: {source_file.created}")
        print(f"import_job_id: {import_job_id}")
        print(f"excel: {display_path(excel_path)}")
        print(f"sheet_count: {summary.sheet_count}")
        if summary.missing_core_sheets:
            print("missing_core_sheets:")
            for sheet in summary.missing_core_sheets:
                print(f"  - {sheet}")
        else:
            print("missing_core_sheets: none")
        print("core_sheets:")
        for sheet in summary.core_sheets:
            if not sheet.present:
                print(f"  - {sheet.name}: missing")
            else:
                header = " | ".join(sheet.header_preview or [])
                print(f"  - {sheet.name}: rows={sheet.rows}, columns={sheet.columns}, header={header}")
    return 0


def _selected_sheets(value: str) -> list[str]:
    if value in SHEET_ALIASES:
        return SHEET_ALIASES[value]
    return [part.strip() for part in value.split(",") if part.strip()]


def _parse_selected_excel(excel_path, selected_sheets: list[str]) -> ParseResult:
    result = ParseResult()
    core_selection = [sheet for sheet in selected_sheets if sheet in CORE_SHEETS]
    second_batch_selection = [sheet for sheet in selected_sheets if sheet in SECOND_BATCH_SHEETS]
    third_batch_selection = [sheet for sheet in selected_sheets if sheet in THIRD_BATCH_SHEETS]
    standard_framework_selection = [sheet for sheet in selected_sheets if sheet in STANDARD_FRAMEWORK_SHEETS]
    unknown_selection = [
        sheet for sheet in selected_sheets
        if (
            sheet not in CORE_SHEETS
            and sheet not in SECOND_BATCH_SHEETS
            and sheet not in THIRD_BATCH_SHEETS
            and sheet not in STANDARD_FRAMEWORK_SHEETS
        )
    ]
    if core_selection:
        result.extend(parse_core_sheets(excel_path, core_selection))
    if second_batch_selection:
        result.extend(parse_second_batch_sheets(excel_path, second_batch_selection))
    if third_batch_selection:
        result.extend(parse_third_batch_sheets(excel_path, third_batch_selection))
    if standard_framework_selection:
        result.extend(parse_standard_framework_sheets(excel_path, standard_framework_selection))
    for sheet_name in unknown_selection:
        result.validations.append(
            ValidationMessage("error", sheet_name, None, "暂未实现该 Sheet 的解析器")
        )
    return result


def cmd_stage_excel(args: argparse.Namespace) -> int:
    db_path = resolve_project_path(args.db)
    run_migrations(db_path)

    excel_path = resolve_project_path(args.excel_path)
    selected_sheets = _selected_sheets(args.sheets)
    parse_result = _parse_selected_excel(excel_path, selected_sheets)

    with closing(connect(db_path)) as conn, conn:
        source_file = register_source_file(
            conn,
            excel_path,
            usage_policy="import_source",
            sensitive_level=args.sensitive_level,
        )
        import_job_id = create_import_job(
            conn,
            source_file.id,
            job_type="initial_import",
            status="reviewing",
        )
        stage_summary = write_staging(conn, import_job_id, parse_result, selected_sheets=selected_sheets)
        payload = {
            "source_file": {
                "id": source_file.id,
                "file_name": source_file.file_name,
                "file_path": source_file.file_path,
                "file_hash": source_file.file_hash,
                "created": source_file.created,
            },
            "selected_sheets": selected_sheets,
            "stage_summary": stage_summary.to_dict(),
        }
        update_import_job_summary(
            conn,
            import_job_id,
            status="reviewing",
            summary_json=json.dumps(payload, ensure_ascii=False),
        )

    if args.json:
        print(json.dumps(payload, ensure_ascii=False, indent=2))
    else:
        print(f"database: {display_path(db_path)}")
        print(f"source_file_id: {source_file.id}")
        print(f"import_job_id: {import_job_id}")
        print(f"selected_sheets: {', '.join(selected_sheets)}")
        print(f"objects_total: {stage_summary.objects_total}")
        print(f"objects_staged: {stage_summary.objects_staged}")
        print(f"relations_total: {stage_summary.relations_total}")
        print(f"relations_staged: {stage_summary.relations_staged}")
        print(f"preview_digest: {stage_summary.review_preview['digest']}")
        for issue in stage_summary.review_preview["issues"]:
            print(f"  - {issue['code']} {issue['kind']} {issue['staging_id']}")
        print("object_counts:")
        for key, value in stage_summary.object_counts.items():
            print(f"  - {key}: {value}")
        print("relation_counts:")
        for key, value in stage_summary.relation_counts.items():
            print(f"  - {key}: {value}")
        if stage_summary.validations:
            print("validations:")
            for validation in stage_summary.validations[:20]:
                print(f"  - [{validation['level']}] {validation['sheet']}:{validation['row']} {validation['message']}")
        else:
            print("validations: none")
    return 0


def cmd_keep_manual(args: argparse.Namespace) -> int:
    db_path = require_project_database_write_permission(args.db, allowed=args.allow_project_db_write)
    with closing(connect(db_path)) as conn:
        keep_manual(conn, args.import_job_id, staging_id=args.staging_id, preview_digest=args.preview_digest,
                    reviewer=args.reviewer, reason=args.reason)
    print(f"keep_manual: {args.import_job_id} {args.staging_id}")
    return 0


def cmd_approve_import(args: argparse.Namespace) -> int:
    db_path = require_project_database_write_permission(
        args.db,
        allowed=args.allow_project_db_write,
    )
    run_migrations(db_path)
    with closing(connect(db_path)) as conn, conn:
        summary = approve_import(conn, args.import_job_id)
    if args.json:
        print(json.dumps(summary.to_dict(), ensure_ascii=False, indent=2))
    else:
        print(f"import_job_id: {summary.import_job_id}")
        print(f"items_created: {summary.items_created}")
        print(f"items_updated: {summary.items_updated}")
        print(f"items_deprecated: {summary.items_deprecated}")
        print(f"relations_created: {summary.relations_created}")
        print(f"relations_deleted: {summary.relations_deleted}")
        print(f"source_references_created: {summary.source_references_created}")
        print(f"source_references_reused: {summary.source_references_reused}")
        if summary.warnings:
            print("warnings:")
            for warning in summary.warnings[:30]:
                print(f"  - {warning}")
        else:
            print("warnings: none")
    return 0


def cmd_finalize_import(args: argparse.Namespace) -> int:
    db_path = resolve_project_path(args.db).resolve()
    if (
        args.apply
        and db_path == DEFAULT_DB_PATH.resolve()
        and not args.allow_project_db_write
    ):
        raise ValueError(
            "--allow-project-db-write is required for the real project database"
        )
    result = finalize_import(
        db_path,
        args.import_job_id,
        apply=args.apply,
        output_root=args.output_root,
    )
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0


def cmd_summary(args: argparse.Namespace) -> int:
    db_path = resolve_project_path(args.db)
    run_migrations(db_path)
    with closing(connect(db_path)) as conn, conn:
        payload = {
            "tables": table_counts(conn),
            "items_by_type": item_counts_by_type(conn),
            "relations_by_type": relation_counts_by_type(conn),
        }
    if args.json:
        print(json.dumps(payload, ensure_ascii=False, indent=2))
    else:
        print("tables:")
        for key, value in payload["tables"].items():
            print(f"  - {key}: {value}")
        print("items_by_type:")
        for key, value in payload["items_by_type"].items():
            print(f"  - {key}: {value}")
        print("relations_by_type:")
        for key, value in payload["relations_by_type"].items():
            print(f"  - {key}: {value}")
    return 0


def cmd_list_items(args: argparse.Namespace) -> int:
    db_path = resolve_project_path(args.db)
    run_migrations(db_path)
    with closing(connect(db_path)) as conn, conn:
        rows = list_items(conn, args.type, args.limit)
    if args.json:
        print(json.dumps(rows, ensure_ascii=False, indent=2))
    else:
        for row in rows:
            code = row["code"] or ""
            print(f"{row['type']}\t{code}\t{row['title']}\t{row['status']}")
    return 0


def cmd_imports(args: argparse.Namespace) -> int:
    db_path = resolve_project_path(args.db)
    run_migrations(db_path)
    with closing(connect(db_path)) as conn, conn:
        rows = latest_import_jobs(conn, args.limit)
    if args.json:
        print(json.dumps(rows, ensure_ascii=False, indent=2))
    else:
        for row in rows:
            print(f"{row['id']}\t{row['status']}\t{row['job_type']}\t{row['file_name']}\t{row['started_at']}")
    return 0


def _print_bootstrap_inputs(workbook_path) -> None:
    print("需要先放入的本地文件：")
    print(f"  必需: {display_path(workbook_path)}")
    print("  可选:")
    for item in BOOTSTRAP_OPTIONAL_INPUTS:
        print(f"    - {item}")
    print("\n这些文件只放在本机，受 .gitignore 保护，不提交 GitHub。")


def _ensure_bootstrap_dirs(db_path) -> None:
    for path in [
        PROJECT_ROOT / "data" / "raw-samples",
        db_path.parent,
        PROJECT_ROOT / "data" / "exports",
        FRONTEND_DATA_DIR,
    ]:
        path.mkdir(parents=True, exist_ok=True)


def _json_package(path) -> dict:
    if not path.exists() or not path.is_file():
        return {}
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return {}
    return payload if isinstance(payload, dict) else {}


def _list_count(value) -> int:
    return len(value) if isinstance(value, list) else 0


def _nested_count(payload: dict, *keys: str) -> int:
    current = payload
    for key in keys:
        if not isinstance(current, dict):
            return 0
        current = current.get(key)
    return _list_count(current)


def _protected_baseline_db_counts(db_path) -> dict[str, int]:
    if not db_path.exists():
        return {}
    placeholders = ",".join("?" for _ in PROTECTED_BASELINE_ITEM_TYPES)
    try:
        with closing(connect(db_path)) as conn, conn:
            rows = conn.execute(
                f"""
                SELECT type, COUNT(*) AS count
                FROM knowledge_items
                WHERE status = 'active'
                  AND type IN ({placeholders})
                GROUP BY type
                """,
                PROTECTED_BASELINE_ITEM_TYPES,
            ).fetchall()
    except Exception:
        return {}
    return {str(row[0]): int(row[1]) for row in rows}


def _protected_frontend_baseline_counts() -> dict[str, int]:
    maintenance = _json_package(FRONTEND_DATA_DIR / "maintenance-knowledge.json")
    lifecycle = _json_package(FRONTEND_DATA_DIR / "lifecycle-knowledge.json")
    lifecycle_workbench = _json_package(FRONTEND_DATA_DIR / "lifecycle-workbench.json")
    standards = _json_package(FRONTEND_DATA_DIR / "standards-index.json")
    return {
        "maintenance.work_function_layers": _list_count(maintenance.get("work_function_layers")),
        "maintenance.security_processes": _list_count(maintenance.get("security_processes")),
        "maintenance.gbt_42446_references": _list_count(maintenance.get("gbt_42446_references")),
        "maintenance.gartner_roles": _list_count(maintenance.get("gartner_roles")),
        "lifecycle.application_system_types": _nested_count(
            lifecycle,
            "application_security_development",
            "application_system_types",
        ),
        "lifecycle_workbench.relations": _list_count(lifecycle_workbench.get("relations")),
        "standards.controls": int((standards.get("stats") or {}).get("controls") or 0),
    }


def _positive_counts(counts: dict[str, int]) -> dict[str, int]:
    return {key: value for key, value in counts.items() if value > 0}


def _backup_protected_frontend_data(reason: str) -> str:
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    target = PROJECT_ROOT / "data" / "exports" / "worker-verify" / "protected-baseline-cli-guard-backup" / stamp
    target.mkdir(parents=True, exist_ok=True)
    copied: list[str] = []
    for relative_path in PROTECTED_FRONTEND_BASELINE_PATHS:
        source = PROJECT_ROOT / relative_path
        if not source.exists():
            continue
        dest = target / relative_path
        dest.parent.mkdir(parents=True, exist_ok=True)
        if source.is_dir():
            shutil.copytree(source, dest, dirs_exist_ok=True)
        else:
            shutil.copy2(source, dest)
        copied.append(relative_path)
    manifest = {
        "created_at": datetime.now().isoformat(timespec="seconds"),
        "reason": reason,
        "copied": copied,
    }
    (target / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return display_path(target)


def _guard_core_bootstrap_against_protected_baseline(args: argparse.Namespace, db_path) -> int | None:
    if args.profile != "core":
        return None
    db_counts = _positive_counts(_protected_baseline_db_counts(db_path)) if args.reset else {}
    frontend_counts = (
        _positive_counts(_protected_frontend_baseline_counts())
        if args.reset or not args.skip_frontend_export
        else {}
    )
    if not db_counts and not frontend_counts:
        return None
    if args.allow_protected_baseline_reset:
        backup_dir = _backup_protected_frontend_data("allowed core bootstrap touching protected baseline")
        print(f"已按显式授权备份保护基线数据包: {backup_dir}")
        return None

    print("error: 已拦截 core-only bootstrap，避免覆盖知识库字典 / 安全标准 / 生命周期保护基线。", file=sys.stderr)
    if db_counts:
        print("当前 SQLite 中存在保护基线类型:", file=sys.stderr)
        for key, value in sorted(db_counts.items()):
            print(f"  - {key}: {value}", file=sys.stderr)
    if frontend_counts:
        print("当前前端数据包中存在保护基线数据:", file=sys.stderr)
        for key, value in sorted(frontend_counts.items()):
            print(f"  - {key}: {value}", file=sys.stderr)
    print("如确需执行，请先取得用户明确确认，再追加 --allow-protected-baseline-reset。", file=sys.stderr)
    return 3


def _audit_protected_baseline_after_export() -> int:
    script = PROJECT_ROOT / "scripts" / "audit_dictionary_standard_baseline_integrity.py"
    if not script.exists():
        print(f"warning: baseline audit script missing: {display_path(script)}", file=sys.stderr)
        return 0
    result = subprocess.run([sys.executable, str(script)], cwd=PROJECT_ROOT)
    return int(result.returncode)


def _reset_bootstrap_database(db_path) -> None:
    if not db_path.exists():
        return
    backup = db_path.with_suffix(".sqlite3.before-bootstrap.bak")
    if backup.exists():
        backup.unlink()
    shutil.move(db_path, backup)
    print(f"已备份旧数据库: {display_path(backup)}")


def _stage_and_approve_bootstrap_sheet_set(
    *,
    db_path,
    workbook_path,
    sheet_set: str,
    sensitive_level: str,
    allow_validation_errors: bool,
) -> str | None:
    selected_sheets = _selected_sheets(sheet_set)
    parse_result = _parse_selected_excel(workbook_path, selected_sheets)

    with closing(connect(db_path)) as conn, conn:
        source_file = register_source_file(
            conn,
            workbook_path,
            usage_policy="import_source",
            sensitive_level=sensitive_level,
        )
        import_job_id = create_import_job(
            conn,
            source_file.id,
            job_type="initial_import",
            status="reviewing",
        )
        stage_summary = write_staging(conn, import_job_id, parse_result, selected_sheets=selected_sheets)
        payload = {
            "source_file": {
                "id": source_file.id,
                "file_name": source_file.file_name,
                "file_path": source_file.file_path,
                "file_hash": source_file.file_hash,
                "created": source_file.created,
            },
            "selected_sheets": selected_sheets,
            "stage_summary": stage_summary.to_dict(),
        }
        update_import_job_summary(
            conn,
            import_job_id,
            status="reviewing",
            summary_json=json.dumps(payload, ensure_ascii=False),
        )
        blocking = [
            item
            for item in payload["stage_summary"].get("validations", [])
            if item.get("level") in {"error", "blocking"}
        ]
        print(
            f"导入暂存: sheets={sheet_set}, import_job_id={import_job_id}, "
            f"validations={len(stage_summary.validations)}, blocking={len(blocking)}"
        )
        if blocking:
            if allow_validation_errors:
                print("--allow-validation-errors 不能跳过审批阻断。")
            for item in blocking[:10]:
                print(f"  - [{item.get('level')}] {item.get('sheet')}:{item.get('row')} {item.get('message')}")
            print("存在阻断级校验问题，已停止审批入库。可修正源文件后重跑。")
            return None

        conn.commit()
        approve_summary = approve_import(conn, import_job_id)
        print(
            "审批入库: "
            f"items_created={approve_summary.items_created}, "
            f"items_updated={approve_summary.items_updated}, "
            f"relations_created={approve_summary.relations_created}"
        )
    return import_job_id


def _export_bootstrap_outputs(db_path, latest_import_job_id: str | None) -> None:
    with closing(connect(db_path)) as conn, conn:
        with export_candidate(conn, FRONTEND_DATA_DIR) as candidate:
            export_steps = [
                export_maintenance_knowledge(conn, output_path=candidate / "maintenance-knowledge.json"),
                export_shared_lookups(conn, output_path=candidate / "shared-lookups.json"),
                export_lifecycle_knowledge(conn, output_path=candidate / "lifecycle-knowledge.json"),
                export_standard_frameworks_data(conn, output_path=candidate / "standards-index.json"),
                export_content_views(conn, output_path=candidate / "content-views.json"),
                export_capability_tree(conn, output_path=candidate / "capability-tree.json"),
                export_frontend_workbenches(conn, output_dir=candidate),
            ]
            for result in export_steps:
                result["files"] = [str(FRONTEND_DATA_DIR / Path(p).relative_to(candidate)) for p in result["files"]]
        export_steps.extend([
            export_items(conn, fmt="all"),
            export_relations(conn, fmt="all"),
        ])
        if latest_import_job_id:
            export_steps.extend(
                [
                    write_import_result_report(conn, latest_import_job_id, sample_limit=20),
                    write_warning_review(conn, latest_import_job_id),
                    export_import_summary(conn, latest_import_job_id),
                ]
            )
    print("已生成本地数据库摘要、前端离线数据包和基础导出报告。")
    for result in export_steps:
        for file in result.get("files", []):
            print(f"  - {display_path(file)}")


def cmd_bootstrap_local_data(args: argparse.Namespace) -> int:
    db_path = resolve_project_path(args.db)
    workbook_path = resolve_project_path(args.workbook)

    if args.print_inputs:
        _print_bootstrap_inputs(workbook_path)
        return 0

    _ensure_bootstrap_dirs(db_path)
    if not workbook_path.exists():
        _print_bootstrap_inputs(workbook_path)
        print(f"error: missing required workbook: {display_path(workbook_path)}", file=sys.stderr)
        return 1
    if db_path.exists() and not args.reset and not args.append:
        print(f"数据库已存在: {display_path(db_path)}")
        print("如果要重新初始化，请执行: python scripts/sapd_wiki.py bootstrap-local-data --reset")
        print("如果确认要追加导入，请执行: python scripts/sapd_wiki.py bootstrap-local-data --append")
        return 2
    guard_result = _guard_core_bootstrap_against_protected_baseline(args, db_path)
    if guard_result is not None:
        return guard_result
    if args.reset:
        _reset_bootstrap_database(db_path)

    run_migrations(db_path)
    imported_jobs: list[str] = []
    for sheet_set in BOOTSTRAP_IMPORT_PROFILES[args.profile]:
        import_job_id = _stage_and_approve_bootstrap_sheet_set(
            db_path=db_path,
            workbook_path=workbook_path,
            sheet_set=sheet_set,
            sensitive_level=args.sensitive_level,
            allow_validation_errors=args.allow_validation_errors,
        )
        if import_job_id is None:
            return 1
        imported_jobs.append(import_job_id)

    if not args.skip_frontend_export:
        _export_bootstrap_outputs(db_path, imported_jobs[-1] if imported_jobs else None)
        if args.profile == "full" or args.allow_protected_baseline_reset:
            audit_result = _audit_protected_baseline_after_export()
            if audit_result != 0:
                return audit_result

    with closing(connect(db_path)) as conn, conn:
        payload = {
            "tables": table_counts(conn),
            "items_by_type": item_counts_by_type(conn),
            "relations_by_type": relation_counts_by_type(conn),
        }
    print("\n本地初始化完成。")
    print(f"数据库: {display_path(db_path)}")
    print(f"前端数据包目录: {display_path(FRONTEND_DATA_DIR)}")
    print(f"导入任务: {', '.join(imported_jobs)}")
    print("tables:")
    for key, value in payload["tables"].items():
        print(f"  - {key}: {value}")
    print("上述数据库和生成数据包均为本地文件，不提交 GitHub。")
    return 0


def _target_import_job_id(conn, value: str | None) -> str:
    return value or latest_approved_import_job_id(conn)


def _print_export_result(result: dict) -> None:
    if "count" in result:
        print(f"count: {result['count']}")
    if "validation_count" in result:
        print(f"validation_count: {result['validation_count']}")
    print("files:")
    for file in result.get("files", []):
        print(f"  - {display_path(file)}")


def _prepare_export_database(value: str | Path) -> Path:
    """Reject isolated candidates before even schema migration can alter their identity."""
    import sqlite3
    from .reconciled_sources import registered_candidate

    db_path = resolve_project_path(value)
    if db_path.is_file():
        path = db_path.resolve(strict=True)
        # A clean snapshot needs no journal or shared-memory side files. On
        # a live ordinary database, include committed WAL entries in the read.
        options = "?mode=ro" if Path(str(path) + "-wal").exists() else "?mode=ro&immutable=1"
        with closing(sqlite3.connect(path.as_uri() + options, uri=True)) as guard:
            guard.execute("PRAGMA query_only=ON")
            if registered_candidate(guard):
                from .confirmed_export_050 import confirmed_database
                if not confirmed_database(guard) or path != db_path:
                    raise ValueError("IMPORT_PUBLICATION_BLOCKED: isolated workbook comparison required")
                return path  # A confirmed query is immutable. Never run migrations on it.
    run_migrations(db_path)
    return db_path


def _export_connection(value):
    """Keep the independently verified snapshot read-only during actual projection."""
    import sqlite3
    path = _prepare_export_database(value).resolve(strict=True)
    options = "?mode=ro" if Path(str(path) + "-wal").exists() else "?mode=ro&immutable=1"
    conn = sqlite3.connect(path.as_uri() + options, uri=True)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA query_only=ON")
    return conn


def cmd_export_items(args: argparse.Namespace) -> int:
    with closing(_export_connection(args.db)) as conn, conn:
        result = export_items(conn, output_dir=args.output_dir, item_type=args.type, fmt=args.format)
    _print_export_result(result)
    return 0


def cmd_export_relations(args: argparse.Namespace) -> int:
    with closing(_export_connection(args.db)) as conn, conn:
        result = export_relations(
            conn,
            output_dir=args.output_dir,
            relation_type=args.type,
            fmt=args.format,
            include_deprecated=args.include_deprecated,
        )
    _print_export_result(result)
    return 0


def cmd_export_import_summary(args: argparse.Namespace) -> int:
    with closing(_export_connection(args.db)) as conn, conn:
        import_job_id = _target_import_job_id(conn, args.import_job_id)
        result = export_import_summary(conn, import_job_id, output_dir=args.output_dir)
    print(f"import_job_id: {import_job_id}")
    _print_export_result(result)
    return 0


def cmd_export_report(args: argparse.Namespace) -> int:
    with closing(_export_connection(args.db)) as conn, conn:
        import_job_id = _target_import_job_id(conn, args.import_job_id)
        report = write_import_result_report(
            conn,
            import_job_id,
            output_dir=args.output_dir,
            sample_limit=args.sample_limit,
        )
        warnings = write_warning_review(conn, import_job_id, output_dir=args.output_dir)
        summary = export_import_summary(conn, import_job_id, output_dir=args.output_dir)
    print(f"import_job_id: {import_job_id}")
    for result in [report, warnings, summary]:
        _print_export_result(result)
    return 0


def cmd_export_capability_tree(args: argparse.Namespace) -> int:
    with closing(_export_connection(args.db)) as conn, conn:
        result = export_capability_tree(conn, output_path=args.output)
    _print_export_result(result)
    print("stats:")
    for key, value in result.get("stats", {}).items():
        print(f"  - {key}: {value}")
    return 0


def cmd_export_maintenance_knowledge(args: argparse.Namespace) -> int:
    with closing(_export_connection(args.db)) as conn, conn:
        result = export_maintenance_knowledge(conn, output_path=args.output)
    _print_export_result(result)
    print("stats:")
    for key, value in result.get("stats", {}).items():
        print(f"  - {key}: {value}")
    return 0


def cmd_export_shared_lookups(args: argparse.Namespace) -> int:
    with closing(_export_connection(args.db)) as conn, conn:
        result = export_shared_lookups(conn, output_path=args.output)
    _print_export_result(result)
    print("stats:")
    for key, value in result.get("stats", {}).items():
        print(f"  - {key}: {value}")
    return 0


def cmd_export_lifecycle_knowledge(args: argparse.Namespace) -> int:
    with closing(_export_connection(args.db)) as conn, conn:
        result = export_lifecycle_knowledge(conn, output_path=args.output)
    _print_export_result(result)
    print("stats:")
    for key, value in result.get("stats", {}).items():
        print(f"  - {key}: {value}")
    return 0


def cmd_export_content_views(args: argparse.Namespace) -> int:
    with closing(_export_connection(args.db)) as conn, conn:
        result = export_content_views(conn, output_path=args.output)
    _print_export_result(result)
    print("stats:")
    for key, value in result.get("stats", {}).items():
        print(f"  - {key}: {value}")
    return 0


def cmd_export_capability_workbench(args: argparse.Namespace) -> int:
    with closing(_export_connection(args.db)) as conn, conn:
        result = export_capability_workbench(conn, output_path=args.output)
    _print_export_result(result)
    print("stats:")
    for key, value in result.get("stats", {}).items():
        print(f"  - {key}: {value}")
    return 0


def cmd_export_environment_workbench(args: argparse.Namespace) -> int:
    with closing(_export_connection(args.db)) as conn, conn:
        result = export_environment_workbench(conn, output_path=args.output)
    _print_export_result(result)
    print("stats:")
    for key, value in result.get("stats", {}).items():
        print(f"  - {key}: {value}")
    return 0


def cmd_export_lifecycle_workbench(args: argparse.Namespace) -> int:
    with closing(_export_connection(args.db)) as conn, conn:
        result = export_lifecycle_workbench(conn, output_path=args.output)
    _print_export_result(result)
    print("stats:")
    for key, value in result.get("stats", {}).items():
        print(f"  - {key}: {value}")
    return 0


def cmd_export_frontend_workbenches(args: argparse.Namespace) -> int:
    with closing(_export_connection(args.db)) as conn, conn:
        result = export_frontend_workbenches(conn, output_dir=args.output_dir)
    _print_export_result(result)
    print("stats:")
    for key, value in result.get("stats", {}).items():
        print(f"  - {key}: {value}")
    return 0


def cmd_export_standard_frameworks_data(args: argparse.Namespace) -> int:
    with closing(_export_connection(args.db)) as conn, conn:
        result = export_standard_frameworks_data(conn, output_path=args.output)
    _print_export_result(result)
    print("stats:")
    for key, value in result.get("stats", {}).items():
        print(f"  - {key}: {value}")
    return 0


def cmd_export_second_batch_summary(args: argparse.Namespace) -> int:
    with closing(_export_connection(args.db)) as conn, conn:
        result = export_second_batch_summary(
            conn,
            output_path=args.output,
            import_job_id=args.import_job_id,
        )
    _print_export_result(result)
    print("stats:")
    for key, value in result.get("stats", {}).items():
        print(f"  - {key}: {value}")
    return 0


def cmd_serve(args: argparse.Namespace) -> int:
    serve(args)
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="sapd-wiki")
    parser.add_argument(
        "--db",
        default=str(DEFAULT_DB_PATH),
        help="SQLite database path. Defaults to data/database/sapd_wiki.sqlite3.",
    )
    subparsers = parser.add_subparsers(dest="command", required=True)

    init_db = subparsers.add_parser("init-db", help="Run SQLite migrations.")
    init_db.set_defaults(func=cmd_init_db)

    inspect_excel = subparsers.add_parser(
        "inspect-excel",
        help="Register an Excel source file and inspect workbook/sheet structure.",
    )
    inspect_excel.add_argument("excel_path", help="Path to the Excel file.")
    inspect_excel.add_argument(
        "--sensitive-level",
        default="unknown",
        choices=["unknown", "internal", "public", "confidential"],
        help="Sensitivity label for the source file.",
    )
    inspect_excel.add_argument("--json", action="store_true", help="Print JSON summary.")
    inspect_excel.set_defaults(func=cmd_inspect_excel)

    stage_excel = subparsers.add_parser(
        "stage-excel",
        help="Parse Excel sheets into staging_items and staging_relations.",
    )
    stage_excel.add_argument("excel_path", help="Path to the Excel file.")
    stage_excel.add_argument(
        "--sheets",
        default="all",
        help="Sheet selection: all, capability, or comma-separated Sheet names.",
    )
    stage_excel.add_argument(
        "--sensitive-level",
        default="unknown",
        choices=["unknown", "internal", "public", "confidential"],
        help="Sensitivity label for the source file.",
    )
    stage_excel.add_argument("--json", action="store_true", help="Print JSON summary.")
    stage_excel.set_defaults(func=cmd_stage_excel)

    approve = subparsers.add_parser(
        "approve-import",
        help="Approve staged records for an import job and load them into formal tables.",
    )
    approve.add_argument("import_job_id", help="Import job id to approve.")
    approve.add_argument(
        "--allow-project-db-write",
        action="store_true",
        help="Required for approval writes to the real project database.",
    )
    approve.add_argument("--json", action="store_true", help="Print JSON summary.")
    approve.set_defaults(func=cmd_approve_import)

    preserve = subparsers.add_parser("keep-manual", help="Retain one protected target in this exact preview.")
    preserve.add_argument("import_job_id")
    preserve.add_argument("--staging-id", required=True)
    preserve.add_argument("--preview-digest", required=True)
    preserve.add_argument("--reviewer", required=True)
    preserve.add_argument("--reason", required=True)
    preserve.add_argument("--allow-project-db-write", action="store_true")
    preserve.set_defaults(func=cmd_keep_manual)

    finalize = subparsers.add_parser(
        "finalize-import",
        help="Dry-run or apply per-job staging/review cleanup after acceptance.",
    )
    finalize.add_argument("import_job_id", help="Import job id to finalize.")
    finalize.add_argument(
        "--apply",
        action="store_true",
        help="Apply cleanup. Omit for read-only dry-run.",
    )
    finalize.add_argument(
        "--allow-project-db-write",
        action="store_true",
        help="Required with --apply for the real project database.",
    )
    finalize.add_argument(
        "--output-root",
        default=None,
        help="Recovery package root. Defaults to controlled worker-verify storage.",
    )
    finalize.set_defaults(func=cmd_finalize_import)

    summary = subparsers.add_parser("summary", help="Show table and object counts.")
    summary.add_argument("--json", action="store_true", help="Print JSON summary.")
    summary.set_defaults(func=cmd_summary)

    list_items_cmd = subparsers.add_parser("list-items", help="List knowledge items.")
    list_items_cmd.add_argument("--type", help="Filter by knowledge item type.")
    list_items_cmd.add_argument("--limit", type=int, default=20, help="Maximum number of rows.")
    list_items_cmd.add_argument("--json", action="store_true", help="Print JSON rows.")
    list_items_cmd.set_defaults(func=cmd_list_items)

    imports = subparsers.add_parser("imports", help="List recent import jobs.")
    imports.add_argument("--limit", type=int, default=10, help="Maximum number of rows.")
    imports.add_argument("--json", action="store_true", help="Print JSON rows.")
    imports.set_defaults(func=cmd_imports)

    bootstrap = subparsers.add_parser(
        "bootstrap-local-data",
        help="Initialize local SQLite and frontend data packages from local source files.",
    )
    bootstrap.add_argument(
        "--profile",
        choices=sorted(BOOTSTRAP_IMPORT_PROFILES),
        default="full",
        help="Import profile. full imports core, second-batch, third-batch and standard-framework sheets.",
    )
    bootstrap.add_argument(
        "--workbook",
        default=str(BOOTSTRAP_DEFAULT_WORKBOOK),
        help="Main Excel workbook path. Defaults to data/raw-samples/wiki sample.xlsx.",
    )
    bootstrap.add_argument(
        "--reset",
        action="store_true",
        help="Back up the existing local database before rebuilding.",
    )
    bootstrap.add_argument(
        "--append",
        action="store_true",
        help="Append imports to an existing database. Defaults to refusing when the database exists.",
    )
    bootstrap.add_argument(
        "--skip-frontend-export",
        action="store_true",
        help="Import SQLite only; do not generate frontend public/data packages.",
    )
    bootstrap.add_argument(
        "--allow-validation-errors",
        action="store_true",
        help="Legacy compatibility only. Error/blocking validations always prevent approval.",
    )
    bootstrap.add_argument(
        "--allow-protected-baseline-reset",
        action="store_true",
        help="Explicitly allow core-only bootstrap to touch protected dictionary, standard and lifecycle baselines after backing them up.",
    )
    bootstrap.add_argument(
        "--sensitive-level",
        default="confidential",
        choices=["unknown", "internal", "public", "confidential"],
        help="Sensitivity label for the source file.",
    )
    bootstrap.add_argument(
        "--print-inputs",
        action="store_true",
        help="Print required and optional local input files without importing.",
    )
    bootstrap.set_defaults(func=cmd_bootstrap_local_data)

    export_items_cmd = subparsers.add_parser("export-items", help="Export knowledge items to CSV/JSON.")
    export_items_cmd.add_argument("--type", help="Filter by knowledge item type.")
    export_items_cmd.add_argument(
        "--format",
        choices=["csv", "json", "all"],
        default="all",
        help="Export format.",
    )
    export_items_cmd.add_argument("--output-dir", default=None, help="Output directory. Defaults to data/exports.")
    export_items_cmd.set_defaults(func=cmd_export_items)

    export_relations_cmd = subparsers.add_parser("export-relations", help="Export knowledge relations to CSV/JSON.")
    export_relations_cmd.add_argument("--type", help="Filter by relation type.")
    export_relations_cmd.add_argument(
        "--include-deprecated",
        action="store_true",
        help="Include relations whose source or target item is deprecated. Defaults to active endpoints only.",
    )
    export_relations_cmd.add_argument(
        "--format",
        choices=["csv", "json", "all"],
        default="all",
        help="Export format.",
    )
    export_relations_cmd.add_argument("--output-dir", default=None, help="Output directory. Defaults to data/exports.")
    export_relations_cmd.set_defaults(func=cmd_export_relations)

    export_summary = subparsers.add_parser("export-import-summary", help="Export import job summary JSON.")
    export_summary.add_argument("--import-job-id", help="Import job id. Defaults to latest approved job.")
    export_summary.add_argument("--output-dir", default=None, help="Output directory. Defaults to data/exports.")
    export_summary.set_defaults(func=cmd_export_import_summary)

    export_report = subparsers.add_parser("export-report", help="Export import result report and warning review files.")
    export_report.add_argument("--import-job-id", help="Import job id. Defaults to latest approved job.")
    export_report.add_argument("--sample-limit", type=int, default=20, help="Number of sample items in report.")
    export_report.add_argument("--output-dir", default=None, help="Output directory. Defaults to data/exports.")
    export_report.set_defaults(func=cmd_export_report)

    capability_tree = subparsers.add_parser(
        "export-capability-tree",
        help="Export frontend-ready capability tree JSON.",
    )
    capability_tree.add_argument(
        "--output",
        default="frontend/capability-browser/public/data/capability-tree.json",
        help="Output JSON path.",
    )
    capability_tree.set_defaults(func=cmd_export_capability_tree)

    maintenance_knowledge = subparsers.add_parser(
        "export-maintenance-knowledge",
        help="Export frontend-ready maintenance knowledge JSON.",
    )
    maintenance_knowledge.add_argument(
        "--output",
        default="frontend/capability-browser/public/data/maintenance-knowledge.json",
        help="Output JSON path.",
    )
    maintenance_knowledge.set_defaults(func=cmd_export_maintenance_knowledge)

    shared_lookups = subparsers.add_parser(
        "export-shared-lookups",
        help="Export frontend-ready shared lookup JSON.",
    )
    shared_lookups.add_argument(
        "--output",
        default="frontend/capability-browser/public/data/shared-lookups.json",
        help="Output JSON path.",
    )
    shared_lookups.set_defaults(func=cmd_export_shared_lookups)

    lifecycle_knowledge = subparsers.add_parser(
        "export-lifecycle-knowledge",
        help="Export frontend-ready lifecycle knowledge JSON.",
    )
    lifecycle_knowledge.add_argument(
        "--output",
        default="frontend/capability-browser/public/data/lifecycle-knowledge.json",
        help="Output JSON path.",
    )
    lifecycle_knowledge.set_defaults(func=cmd_export_lifecycle_knowledge)

    content_views = subparsers.add_parser(
        "export-content-views",
        help="Export frontend-ready content view stub JSON.",
    )
    content_views.add_argument(
        "--output",
        default="frontend/capability-browser/public/data/content-views.json",
        help="Output JSON path.",
    )
    content_views.set_defaults(func=cmd_export_content_views)

    capability_workbench = subparsers.add_parser(
        "export-capability-workbench",
        help="Export frontend data contract v1 capability workbench JSON.",
    )
    capability_workbench.add_argument(
        "--output",
        default="frontend/capability-browser/public/data/capability-workbench.json",
        help="Output JSON path.",
    )
    capability_workbench.set_defaults(func=cmd_export_capability_workbench)

    environment_workbench = subparsers.add_parser(
        "export-environment-workbench",
        help="Export frontend data contract v1 environment workbench JSON.",
    )
    environment_workbench.add_argument(
        "--output",
        default="frontend/capability-browser/public/data/environment-workbench.json",
        help="Output JSON path.",
    )
    environment_workbench.set_defaults(func=cmd_export_environment_workbench)

    lifecycle_workbench = subparsers.add_parser(
        "export-lifecycle-workbench",
        help="Export frontend data contract v1 lifecycle workbench JSON.",
    )
    lifecycle_workbench.add_argument(
        "--output",
        default="frontend/capability-browser/public/data/lifecycle-workbench.json",
        help="Output JSON path.",
    )
    lifecycle_workbench.set_defaults(func=cmd_export_lifecycle_workbench)

    frontend_workbenches = subparsers.add_parser(
        "export-frontend-workbenches",
        help="Export all frontend data contract v1 workbench JSON files.",
    )
    frontend_workbenches.add_argument(
        "--output-dir",
        default="frontend/capability-browser/public/data",
        help="Output directory for capability/environment/lifecycle workbench JSON files.",
    )
    frontend_workbenches.set_defaults(func=cmd_export_frontend_workbenches)

    standards_data = subparsers.add_parser(
        "export-standard-frameworks-data",
        help="Export frontend-ready standard framework control JSON.",
    )
    standards_data.add_argument(
        "--output",
        default="frontend/capability-browser/public/data/standards-index.json",
        help="Output index JSON path.",
    )
    standards_data.set_defaults(func=cmd_export_standard_frameworks_data)

    second_batch_summary = subparsers.add_parser(
        "export-second-batch-summary",
        help="Export second-batch verification summary JSON.",
    )
    second_batch_summary.add_argument(
        "--import-job-id",
        help="Import job id. Defaults to latest approved import job.",
    )
    second_batch_summary.add_argument(
        "--output",
        default="data/exports/second-batch-summary-latest/second-batch-summary.json",
        help="Output JSON path.",
    )
    second_batch_summary.set_defaults(func=cmd_export_second_batch_summary)

    serve_cmd = subparsers.add_parser(
        "serve",
        help="Run local frontend static server with /api/v1 backend endpoints.",
    )
    serve_cmd.add_argument("--host", default="127.0.0.1", help="Host to bind. Defaults to 127.0.0.1.")
    serve_cmd.add_argument("--port", type=int, default=5173, help="Port to bind. Defaults to 5173.")
    serve_cmd.add_argument(
        "--static-dir",
        default="frontend/capability-browser",
        help="Static frontend directory. Defaults to frontend/capability-browser.",
    )
    serve_cmd.add_argument(
        "--base-db",
        default=None,
        help="Runtime base database path for health/profile binding. Defaults to the global --db path.",
    )
    serve_cmd.add_argument(
        "--content-query-db",
        default=None,
        help="Optional unified content query database. Defaults to --base-db.",
    )
    serve_cmd.add_argument(
        "--content-asset-db",
        default=None,
        help="Optional separate read-only content asset database.",
    )
    serve_cmd.add_argument(
        "--user-db",
        default=None,
        help="Runtime user database path. Defaults to data/user/sapd_wiki_user.sqlite3.",
    )
    serve_cmd.add_argument(
        "--maturity-mode", choices=("local", "compat"),
        help="Persistent Web services default to local storage beside --user-db. Use compat for old browser projects.",
    )
    serve_cmd.add_argument(
        "--maturity-store-dir", type=Path, default=None,
        help="Use an existing verified local maturity workspace by absolute path. Never initializes this path.",
    )
    serve_cmd.add_argument(
        "--ephemeral-user-state",
        action="store_true",
        help="Keep Web-development user state in isolated memory; never opens or creates a user database file.",
    )
    serve_cmd.add_argument(
        "--data-root",
        default=None,
        help="Runtime frontend data package root. Defaults to frontend/capability-browser/public/data.",
    )
    serve_cmd.add_argument(
        "--export-dir",
        default=None,
        help="User-visible export directory. Defaults to data/exports.",
    )
    serve_cmd.add_argument(
        "--import-dir",
        default=None,
        help="User-visible file upload directory. Defaults to data/import.",
    )
    serve_cmd.add_argument(
        "--app-data-root",
        default=None,
        help="App save location shown in system settings. Defaults to the project root.",
    )
    serve_cmd.add_argument(
        "--app-version",
        default="0.5.0",
        help="Display version shown in system settings. Defaults to 0.5.0.",
    )
    serve_cmd.add_argument(
        "--runtime-label",
        default="stable",
        help="Runtime profile label shown by /api/v1/health. Defaults to stable.",
    )
    serve_cmd.add_argument(
        "--mcp-port",
        type=int,
        default=28775,
        help="MCP loopback port for isolated non-5173 runs; the stable Web endpoint is fixed at 28775.",
    )
    serve_cmd.add_argument(
        "--mcp-runtime-root",
        default=None,
        help=(
            "Optional isolated MCP dev runtime directory; stable Web uses the "
            "project data/mcp/web-stable root."
        ),
    )
    serve_cmd.add_argument(
        "--mcp-python",
        default=None,
        help="Isolated Python executable for the MCP Sidecar. Defaults to .venv-local-mcp-web.",
    )
    serve_cmd.add_argument(
        "--mcp-platform-integration",
        action="store_true",
        help=(
            "Enable the persistent MCP runtime; stable 5173 enables the "
            "project-owned runtime automatically."
        ),
    )
    serve_cmd.set_defaults(func=cmd_serve)

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    try:
        return args.func(args)
    except Exception as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
