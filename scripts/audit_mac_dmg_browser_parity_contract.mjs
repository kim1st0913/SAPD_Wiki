#!/usr/bin/env node
import { createHash } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const projectRoot = path.resolve(path.dirname(__filename), "..");
const args = new Set(process.argv.slice(2));
const strictCurrentSource = args.has("--strict-current-source");
const variantArgument = process.argv.slice(2).find((argument) => argument.startsWith("--variant="));
const requestedVariant = variantArgument ? variantArgument.slice("--variant=".length) : "all";
if (!["all", "license", "no-license"].includes(requestedVariant)) {
  throw new Error(`unsupported --variant=${requestedVariant}; use all, license, or no-license`);
}
const auditedVariants = requestedVariant === "all" ? ["license", "no-license"] : [requestedVariant];

function read(relativePath) {
  return readFileSync(path.join(projectRoot, relativePath), "utf8");
}

function isApplicationsDirectoryLink(linkPath) {
  try {
    return lstatSync(linkPath).isSymbolicLink() && readlinkSync(linkPath) === "/Applications";
  } catch {
    return false;
  }
}

function sha256File(filePath) {
  return createHash("sha256").update(readFileSync(filePath)).digest("hex");
}

const dashboardDemo = /^dashboard-home-demo\.(html|js|css)$/i;

function sha256Tree(rootPath, excludedSuffixes = new Set(), excludedPaths = new Set(), excludeDemo = false) {
  const files = [];
  function visit(directory) {
    for (const entry of readdirSync(directory, { withFileTypes: true }).sort((left, right) => left.name < right.name ? -1 : left.name > right.name ? 1 : 0)) {
      const absolutePath = path.join(directory, entry.name);
      if (entry.isDirectory()) visit(absolutePath);
      else if (
        entry.isFile()
        && !(excludeDemo && dashboardDemo.test(entry.name))
        && !excludedSuffixes.has(path.extname(entry.name).toLowerCase())
        && !excludedPaths.has(path.relative(rootPath, absolutePath).split(path.sep).join("/"))
      ) files.push(absolutePath);
    }
  }
  visit(rootPath);
  files.sort((left, right) => {
    const leftPath = path.relative(rootPath, left).split(path.sep).join("/");
    const rightPath = path.relative(rootPath, right).split(path.sep).join("/");
    return leftPath < rightPath ? -1 : leftPath > rightPath ? 1 : 0;
  });
  const digest = createHash("sha256");
  for (const filePath of files) {
    const relativePath = path.relative(rootPath, filePath).split(path.sep).join("/");
    digest.update(relativePath, "utf8");
    digest.update("\0");
    digest.update(readFileSync(filePath));
    digest.update("\0");
  }
  return { sha256: digest.digest("hex"), fileCount: files.length };
}

function frontendParityDriftFor(sourceFrontendRoot, runtimeRoots) {
  const sourceFrontendDigest = sha256Tree(
    sourceFrontendRoot,
    new Set([".drawio", ".pptx"]),
    new Set([
      "generated/branchOfficeBasemap.drawio",
      "generated/branchOfficeBasemap.svg",
    ]),
    true, // Mirror the Mac source exclusions. Always hash every staged file.
  );
  const drift = [];
  for (const runtimeRoot of runtimeRoots) {
    const stagedFrontendRoot = path.join(runtimeRoot, "app/frontend-dist");
    const manifestPath = path.join(runtimeRoot, "data/base/base-manifest.json");
    if (!existsSync(stagedFrontendRoot) || !existsSync(manifestPath)) {
      drift.push({ runtimeRoot: path.relative(projectRoot, runtimeRoot), reason: "missing_frontend_or_manifest" });
      continue;
    }
    let manifest;
    try {
      manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    } catch (error) {
      drift.push({ runtimeRoot: path.relative(projectRoot, runtimeRoot), reason: "invalid_manifest", error: String(error?.message || error) });
      continue;
    }
    const stagedFrontendDigest = sha256Tree(stagedFrontendRoot);
    const recorded = manifest?.frontend || {};
    if (
      recorded.source_sha256 !== sourceFrontendDigest.sha256
      || Number(recorded.source_file_count) !== sourceFrontendDigest.fileCount
      || recorded.runtime_sha256 !== stagedFrontendDigest.sha256
      || Number(recorded.runtime_file_count) !== stagedFrontendDigest.fileCount
    ) {
      drift.push({
        runtimeRoot: path.relative(projectRoot, runtimeRoot),
        reason: "frontend_tree_digest_mismatch",
        currentSource: sourceFrontendDigest,
        recordedSource: { sha256: recorded.source_sha256 || "", fileCount: Number(recorded.source_file_count || 0) },
        stagedRuntime: stagedFrontendDigest,
        recordedRuntime: { sha256: recorded.runtime_sha256 || "", fileCount: Number(recorded.runtime_file_count || 0) },
      });
    }
  }
  return drift;
}

function verifyFrontendParityBehavior() {
  const temporary = mkdtempSync(path.join(tmpdir(), "sapd-frontend-parity-"));
  try {
    const source = path.join(temporary, "source");
    const runtime = path.join(temporary, "runtime");
    const staged = path.join(runtime, "app/frontend-dist");
    mkdirSync(path.join(source, "components"), { recursive: true });
    mkdirSync(path.join(staged, "components"), { recursive: true });
    mkdirSync(path.join(runtime, "data/base"), { recursive: true });
    writeFileSync(path.join(source, "index.html"), "current");
    writeFileSync(path.join(source, "components/owner.js"), "owner-v1");
    writeFileSync(path.join(source, "editable.drawio"), "excluded");
    writeFileSync(path.join(staged, "index.html"), "packaged");
    writeFileSync(path.join(staged, "components/owner.js"), "owner-v1");
    const sourceDigest = sha256Tree(source, new Set([".drawio", ".pptx"]));
    writeFileSync(path.join(source, "components/Dashboard-Home-Demo.JS"), "excluded");
    const runtimeDigest = sha256Tree(staged);
    writeFileSync(path.join(runtime, "data/base/base-manifest.json"), JSON.stringify({ frontend: {
      source_sha256: sourceDigest.sha256,
      source_file_count: sourceDigest.fileCount,
      runtime_sha256: runtimeDigest.sha256,
      runtime_file_count: runtimeDigest.fileCount,
    } }));
    if (frontendParityDriftFor(source, [runtime]).length) return false;
    const leakedDemo = path.join(staged, "dashboard-home-demo.html");
    writeFileSync(leakedDemo, "should never ship");
    if (frontendParityDriftFor(source, [runtime]).length !== 1) return false;
    rmSync(leakedDemo);
    writeFileSync(path.join(source, "components/owner.js"), "owner-v2");
    return frontendParityDriftFor(source, [runtime]).length === 1;
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}

function add(checks, id, ok, detail = {}) {
  checks.push({ id, ok: Boolean(ok), ...detail });
}

function warn(warnings, id, detail = {}) {
  warnings.push({ id, ...detail });
}

const files = {
  buildAndRun: "apps/macos/SAPDWiki/script/build_and_run.sh",
  packageDmg: "apps/macos/SAPDWiki/script/package_dmg.sh",
  macWrapper: "apps/macos/SAPDWiki/Sources/SAPDWiki/main.swift",
  macReadme: "apps/macos/SAPDWiki/README.md",
  dataClient: "frontend/capability-browser/dataClient.js",
  buildZipBundle: "scripts/build_zip_bundle.py",
  bundleServer: "scripts/run_local_server.py",
  apiServer: "src/sapd_wiki/api_server.py",
  maturity: "src/sapd_wiki/maturity.py",
  packageBackend: "scripts/package_backend_pyinstaller.py",
  agents: "AGENTS.md",
  contract: "docs/09-delivery/mac-dmg-browser-parity-contract.md",
  releaseMatrix: "docs/09-delivery/release-acceptance-matrix-0.1.md",
  projectTestRunner: "scripts/run_project_test_suite.mjs",
  verifyMacDmg: "scripts/verify_mac_dmg_artifacts.py",
};

const buildAndRun = read(files.buildAndRun);
const packageDmg = read(files.packageDmg);
const macWrapper = read(files.macWrapper);
const macReadme = read(files.macReadme);
const dataClient = read(files.dataClient);
const buildZipBundle = read(files.buildZipBundle);
const bundleServer = read(files.bundleServer);
const apiServer = read(files.apiServer);
const maturity = read(files.maturity);
const packageBackend = read(files.packageBackend);
const agents = read(files.agents);
const contract = read(files.contract);
const releaseMatrix = read(files.releaseMatrix);
const projectTestRunner = read(files.projectTestRunner);
const verifyMacDmg = read(files.verifyMacDmg);
const auditSource = readFileSync(__filename, "utf8");

const checks = [];
const warnings = [];

add(checks, "strict_current_source_fails_when_staging_is_missing", [
  "missingStagingRuntimeRoots",
  "missingStagingRuntimeRoots.length === 0 && frontendDrift.length === 0",
].every((item) => auditSource.includes(item)), {
  file: path.relative(projectRoot, __filename),
});
add(checks, "strict_current_source_checks_complete_frontend_tree", verifyFrontendParityBehavior(), {
  file: path.relative(projectRoot, __filename),
});

add(checks, "frontend_source_is_capability_browser", buildAndRun.includes("frontend/capability-browser"), {
  file: files.buildAndRun,
});
add(checks, "base_db_source_is_project_sqlite", buildAndRun.includes("data/database/sapd_wiki.sqlite3"), {
  file: files.buildAndRun,
});
add(checks, "content_asset_db_is_packaged_when_present", [
  "SAPD_WIKI_CONTENT_ASSET_DB",
  "data/database/sapd_content_assets.sqlite3",
  "--content-asset-db",
].every((item) => buildAndRun.includes(item)) && [
  "sapd_content_assets.sqlite3",
  '"content_asset_database"',
  "args.content_asset_db",
].every((item) => buildZipBundle.includes(item)) && [
  "content_asset_database",
  "ContentAssetService",
].every((item) => bundleServer.includes(item)), {
  files: [files.buildAndRun, files.buildZipBundle, files.bundleServer],
});

const backendHashInputs = [
  "run_local_server.py",
  "check_bundle_runtime.py",
  "create_user_db.py",
  "export_diagnostics.py",
  "package_backend_pyinstaller.py",
  "src\" / \"sapd_wiki",
  "contracts\" / \"mcp",
];
add(checks, "backend_hash_covers_runtime_inputs", backendHashInputs.every((item) => buildAndRun.includes(item)), {
  missing: backendHashInputs.filter((item) => !buildAndRun.includes(item)),
});
add(checks, "external_backend_requires_explicit_opt_in", buildAndRun.includes("SAPD_WIKI_ALLOW_EXTERNAL_BACKEND") && buildAndRun.includes("emergency diagnostics only"), {
  file: files.buildAndRun,
});
add(checks, "external_backend_does_not_search_retired_0_3_0_bundle", !buildAndRun.includes("SAPD-Wiki-v0.3.0-$PLATFORM"), {
  file: files.buildAndRun,
});
add(checks, "delivery_gate_covers_packaging_scripts_and_windows_contracts", [
  "scripts/build_zip_bundle.py",
  "apps/macos/SAPDWiki/script/build_and_run.sh",
  "apps/macos/SAPDWiki/script/package_dmg.sh",
  "tests.test_prepare_windows_electron_runtime",
  "tests.test_windows_delivery_data",
  "tests.test_verify_windows_installer_contract",
  "tests.mcp_integration.test_ephemeral_web_user_state",
  "tests.mcp_integration.test_user_notes_export_security",
  "tests.test_content_offline_bundle_t5",
  "tests.test_verify_mac_dmg_artifacts",
].every((item) => projectTestRunner.includes(item)), {
  files: [files.projectTestRunner],
});
add(checks, "release_full_validates_built_dmg_artifacts", [
  '"release-full": ["static", "boundaries", "data", "frontend", "runtime", "mcp", "user", "delivery", "core-regressions", "dmg-build", "artifact-validation"]',
  '"scripts/verify_mac_dmg_artifacts.py"',
  '"--strict-current-source"',
  'SAPD_WIKI_ALLOW_EXTERNAL_BACKEND: "0"',
  'SAPD_WIKI_DMG_VARIANT: "all"',
  "SAPD_WIKI_BUILD_STAMP: ctx.releaseBuildStamp",
].every((item) => projectTestRunner.includes(item)) && [
  'subprocess.run(["hdiutil", "verify", str(dmg_path)], check=True)',
  'CFBundleShortVersionString',
  'SAPDWikiDisplayVersion',
  'SAPDWikiLicenseMode',
  '"codesign", "--verify", "--deep", "--strict"',
  '"hdiutil", "attach", "-readonly", "-nobrowse"',
  '"--check-only"',
  'USER_DATA_TABLES',
  '_verify_current_backend_source_stamp',
  '_macho_architectures',
  'runtime / ".sapd-runtime-fingerprint"',
  'manifest.get("app_version") != version',
  'runtime / "start-macos.command"',
  'runtime / "diagnostics/export-diagnostics.command"',
  'VARIANTS = ("license", "no-license")',
].every((item) => verifyMacDmg.includes(item))
  && !verifyMacDmg.includes("SAPDWikiKeychainRepair")
  && !verifyMacDmg.includes("keychain_helper_stable_code_sha256"), {
  files: [files.projectTestRunner, files.verifyMacDmg],
});
add(checks, "mac_app_does_not_stage_keychain_repair_helper", [
  !buildAndRun.includes("SAPDWikiKeychainRepair"),
  !buildAndRun.includes("sign_path \"$APP_HELPERS/SAPDWikiKeychainRepair\""),
].every(Boolean), {
  files: [files.buildAndRun],
});
add(checks, "runtime_fingerprint_covers_frontend_config_base_backend", [
  "SAPD-Wiki-Backend",
  "app\" / \"frontend-dist",
  "config",
  "data\" / \"base",
  "diagnostics",
].every((item) => buildAndRun.includes(item)), {
  file: files.buildAndRun,
});
add(checks, "runtime_fingerprint_is_stable_across_release_variants", [
  'manifest.pop("build_time", None)',
  'separators=(",", ":")',
].every((item) => buildAndRun.includes(item)) && !buildAndRun.includes('root / "README-FIRST.md",'), {
  file: files.buildAndRun,
});
add(checks, "runtime_startup_uses_marker_without_full_tree_rehash", [
  "let sourceFingerprint = readTrimmed",
  "sourceFingerprint == targetFingerprint",
].every((item) => macWrapper.includes(item))
  && !macWrapper.includes("RuntimeIntegrity.isCurrent")
  && !macWrapper.includes("RuntimeIntegrity.verifyInstalledRuntime"), {
  file: files.macWrapper,
});

add(checks, "dmg_runtime_uses_wkwebview_wrapper_not_system_browser", [
  "WKWebViewConfiguration",
  "WKWebView(frame: .zero",
  "webView?.load(URLRequest(url: url))",
  "\"--no-browser\"",
].every((item) => macWrapper.includes(item)), {
  file: files.macWrapper,
});

if (!macWrapper.includes("WKUIDelegate")) {
  warn(warnings, "wkwebview_has_no_explicit_ui_delegate", {
    file: files.macWrapper,
    impact: "JavaScript alert/confirm, target=_blank, file panels, and some browser UI behaviors are not equivalent to Safari/Chrome unless bridged explicitly.",
  });
}
if (!macWrapper.includes("WKDownload") && !macWrapper.includes("decidePolicyFor navigationResponse") && !dataClient.includes("saveToConfiguredDirectory")) {
  warn(warnings, "wkwebview_has_no_explicit_download_delegate", {
    file: files.macWrapper,
    impact: "Browser-native downloads are not guaranteed to behave like a system browser; backend-saved exports are safer than anchor downloads.",
  });
}
add(checks, "app_separates_import_export_and_internal_runtime", [
  'defaultImportDirectory(for: dataRoot)',
  '"maturity-reports"',
  '"maturity-scores"',
  '"maturity-templates"',
  '"issues"',
  '"diagnostics"',
  'title: "文件上传路径"',
  'title: "文件下载路径"',
  'title: "Runtime"',
  'object["import_dir"]',
  'object["download_dir"]',
].every((item) => macWrapper.includes(item)) && [
  "saveToConfiguredDirectory",
  "/api/v1/maturity/report/export",
].every((item) => dataClient.includes(item)), {
  files: [files.macWrapper, files.dataClient],
});
if (!macWrapper.includes("toggleFullScreen") && !macWrapper.includes("enterFullScreenMode")) {
  warn(warnings, "wrapper_has_no_explicit_fullscreen_bridge", {
    file: files.macWrapper,
    impact: "DOM Fullscreen API and native window fullscreen are not a single verified contract in the DMG wrapper.",
  });
}

add(checks, "dmg_050_defaults_to_no_license_with_explicit_variant_support", [
  'if [[ "$APP_VERSION" == "0.5.0" && -z "${SAPD_WIKI_DMG_VARIANT:-}" ]]',
  "DMG_VARIANT=no-license",
  'build_variant "license"',
  'build_variant "no-license"',
].every((item) => packageDmg.includes(item)), {
  file: files.packageDmg,
});
add(checks, "dmg_uses_build_and_run_build_per_variant", [
  "run_package_command env",
  '"SAPD_WIKI_LICENSE_MODE=$license_mode"',
  '"SAPD_WIKI_REBUILD_BACKEND=$rebuild_backend"',
  "SAPD_WIKI_INTERNAL_PACKAGE_LOCK_HELD=1",
  '"$SCRIPT_DIR/build_and_run.sh" build',
].every((item) => packageDmg.includes(item)), {
  file: files.packageDmg,
});
add(checks, "dmg_reuses_one_current_source_backend_across_variants", [
  "BACKEND_BUILT_THIS_RUN=0",
  'if [[ "$BACKEND_BUILT_THIS_RUN" == "1" ]]',
  "BACKEND_BUILT_THIS_RUN=1",
].every((item) => packageDmg.includes(item)), { file: files.packageDmg });
add(checks, "app_bundle_version_defaults_to_display_version", [
  'DISPLAY_VERSION="${SAPD_WIKI_DISPLAY_VERSION:-${SAPD_WIKI_APP_VERSION:-0.5.0}}"',
  'BUNDLE_VERSION="${SAPD_WIKI_BUNDLE_VERSION:-$DISPLAY_VERSION}"',
  '<string>$BUNDLE_VERSION</string>',
].every((item) => buildAndRun.includes(item)), {
  file: files.buildAndRun,
});
add(checks, "dmg_resigns_staged_app_after_readme_mutation", packageDmg.includes("write_runtime_readme") && packageDmg.includes("resign_staged_app"), {
  file: files.packageDmg,
});
add(checks, "dmg_image_staging_is_outside_repository", [
  'DMG_TEMP_ROOT="${SAPD_WIKI_DMG_TEMP_ROOT:-${TMPDIR:-/private/tmp}}"',
  'DMG_TEMP_ROOT_RESOLVED="$(cd "$DMG_TEMP_ROOT" && pwd -P)"',
  '"$REPO_ROOT/"*)',
  'ACTIVE_DMG_IMAGE_STAGING="$(mktemp -d "$DMG_TEMP_ROOT_RESOLVED/sapd-wiki-dmg-${variant}.XXXXXX")"',
].every((item) => packageDmg.includes(item)), {
  file: files.packageDmg,
});
add(checks, "dmg_image_staging_includes_applications_install_shortcut", [
  'ln -s /Applications "$ACTIVE_DMG_IMAGE_STAGING/Applications"',
  "拖到镜像内的 \\`Applications\\` 图标完成安装",
].every((item) => packageDmg.includes(item)), {
  file: files.packageDmg,
});
add(checks, "dmg_retained_staging_never_creates_applications_shortcut", !packageDmg.includes('ln -s /Applications "$staging_dir/Applications"'), {
  file: files.packageDmg,
});
add(checks, "dmg_image_staging_cleanup_covers_all_script_exits", [
  "trap cleanup_active_dmg_image_staging EXIT",
  'rm -rf -- "$ACTIVE_DMG_IMAGE_STAGING"',
  'rm -f "$ACTIVE_DMG_IMAGE_STAGING/Applications"',
  'mv "$ACTIVE_DMG_IMAGE_STAGING" "$staging_dir"',
].every((item) => packageDmg.includes(item)), {
  file: files.packageDmg,
});
const retainedDmgStagingRoots = auditedVariants.map((variant) => path.join(
  projectRoot,
  "apps/macos/SAPDWiki/.build/packaging",
  `dmg-staging-${variant}`,
  "Applications",
));
add(checks, "current_retained_dmg_staging_has_no_applications_directory_link", !retainedDmgStagingRoots.some(isApplicationsDirectoryLink), {
  file: files.packageDmg,
});
add(checks, "dmg_created_with_hdiutil", packageDmg.includes("hdiutil create"), {
  file: files.packageDmg,
});
add(checks, "bundle_copies_frontend_base_and_creates_empty_user_db", [
  "copy_tree(frontend_source",
  "sapd_wiki_base.sqlite3",
  "initialize_user_db",
  "sapd_wiki_user.sqlite3",
].every((item) => buildZipBundle.includes(item)), {
  file: files.buildZipBundle,
});
add(checks, "bundle_excludes_editable_frontend_source_artifacts", [
  'FRONTEND_SOURCE_ARTIFACT_SUFFIXES = {".drawio", ".pptx"}',
  'FRONTEND_SOURCE_ARTIFACT_PATHS = {',
  '"generated/branchOfficeBasemap.drawio"',
  '"generated/branchOfficeBasemap.svg"',
  "exclude_frontend_source_artifacts",
  '"frontend_source_artifacts_excluded"',
  '"source_sha256"',
  '"runtime_sha256"',
].every((item) => buildZipBundle.includes(item)), {
  file: files.buildZipBundle,
});
add(checks, "bundle_manifest_records_user_schema", buildZipBundle.includes('"user_database"') && buildZipBundle.includes('"schema_version": args.user_schema_version'), {
  file: files.buildZipBundle,
});
add(checks, "backend_collects_unified_query_runtime_and_contract", [
  'rglob("*.py")',
  "runtime_src",
  "base-knowledge",
  '"mcp"',
  '"cryptography"',
].every((item) => packageBackend.includes(item)), {
  file: files.packageBackend,
});
add(checks, "bundle_runtime_wires_persistent_mcp_control_and_frozen_sidecar", [
  '"mcp_platform_integration": True',
  '"mcp_port": 28775',
].every((item) => buildZipBundle.includes(item)) && [
  'runtime.config.get("mcp_platform_integration", False)',
  'mcp_root = runtime.root / "data" / "mcp"',
  "projection_api.DevSidecarSupervisor(",
  "projection_api.build_dev_control_api(",
  'parsed.path.startswith("/api/v1/mcp/")',
  "mcp_supervisor.close()",
  '"--mcp-sidecar"',
].every((item) => bundleServer.includes(item)) && [
  "_sidecar_command_prefix",
  '"--mcp-sidecar"',
].every((item) => read("src/sapd_wiki/local_mcp/dev_supervisor.py").includes(item)), {
  files: [files.bundleServer, "src/sapd_wiki/local_mcp/dev_supervisor.py"],
});
add(checks, "dmg_readme_documents_mcp_configuration", [
  "## MCP 配置说明",
  "Streamable HTTP",
  "http://127.0.0.1:28775/mcp",
  "不使用证书、OAuth、Token、客户端注册或额外认证",
  "search_knowledge",
  "get_knowledge_object",
  "get_related_knowledge",
  "get_source_evidence",
  "get_knowledge_version",
  "Runtime/data/mcp",
].every((item) => packageDmg.includes(item)), {
  file: files.packageDmg,
});
add(checks, "mac_050_prevents_user_report_seeding", [buildAndRun, packageDmg].every((source) =>
  source.includes("macOS 0.5.0 rejects external maturity report seeds")
  && !source.includes("$REPO_ROOT/data/user/maturity-reports")
) && buildZipBundle.includes("confirmed_mac and (args.maturity_report_seed or args.maturity_report_seed_artifact)"), {
  files: [files.buildAndRun, files.packageDmg, files.buildZipBundle],
});
add(checks, "bundle_includes_controlled_maturity_report_seed", [
  "build_mac_demo_seed",
  "verify_mac_demo_seed",
  "create_maturity_report_snapshot",
  'project_profile="delivery"',
  '"app/maturity-reports"',
].every((item) => buildZipBundle.includes(item))
  && macWrapper.includes('appendingPathComponent("app/maturity-reports"')
  && macWrapper.includes("seedMaturityReportsIfNeeded")
  && bundleServer.includes("fixed_maturity_report")
  && bundleServer.includes("app/maturity-reports/demo-project-002/artifacts"), {
  files: [files.buildZipBundle, files.macWrapper, files.bundleServer],
});
add(checks, "maturity_test_package_declares_two_cases_and_one_matching_report", [
  "2 个受控测试案例",
  "1 个已完成、1 个正在进行",
  "1 份与当前评分哈希一致的正式报告",
].every((item) => packageDmg.includes(item)), {
  file: files.packageDmg,
});
const maturitySeedIds = Array.from(
  maturity.matchAll(/^\s*"(demo-project-\d+)":\s*_project_detail\(/gm),
  (match) => match[1],
).sort();
add(checks, "bundle_runtime_selects_two_case_delivery_profile", [
  'RUNTIME_LABEL == "bundle"',
  'return "delivery"',
  "project_profile=maturity_workspace_project_profile()",
  "standard = _maturity_standard()",
  "return maturity_workspace.load(standard) if maturity_workspace.enabled() else standard",
].every((item) => apiServer.includes(item)) && [
  'runtime_label="bundle"',
  '"/api/v1/maturity/workspace"',
  'projection_api.maturity_workspace_response()',
  'projection_api.maturity_summary_response()',
  'projection_api.maturity_command(parsed.path, payload)',
].every((item) => bundleServer.includes(item)) && [
  'project_profile: str = "development"',
  'normalized_profile = "delivery" if str(project_profile).strip().lower() == "delivery" else "development"',
  '"projectProfile": normalized_profile',
].every((item) => maturity.includes(item))
  && maturitySeedIds.join(",") === "demo-project-001,demo-project-002", {
  files: [files.apiServer, files.bundleServer, files.maturity],
});
add(checks, "backend_collects_maturity_xlsx_dependency", [
  "ensure_runtime_dependencies",
  '"--collect-all"',
  '"openpyxl"',
].every((item) => packageBackend.includes(item)), {
  file: files.packageBackend,
});

const readmeRequiredSnippets = [
  "用户选择父级保存位置",
  "SAPDWiki/",
  "import/",
  "export/",
  "Runtime/",
  "已有用户库默认复用",
  "user_schema_0.3",
];
const readmeForbiddenSnippets = [
  "~/Library/Application Support/SAPD Wiki/Runtime",
  "Runtime 指纹变化时",
  "重新 seed 空用户库",
];
add(checks, "mac_readme_matches_selected_runtime_root_contract", readmeRequiredSnippets.every((item) => macReadme.includes(item)) && readmeForbiddenSnippets.every((item) => !macReadme.includes(item)), {
  file: files.macReadme,
  missing: readmeRequiredSnippets.filter((item) => !macReadme.includes(item)),
  forbiddenPresent: readmeForbiddenSnippets.filter((item) => macReadme.includes(item)),
});

const requiredContractSnippets = [
  "必须一致",
  "允许差异",
  "当前流程差异",
  "可接受",
  "不可接受",
  "5173",
  "DMG Runtime",
  "license",
  "no-license",
  "user_schema_0.3",
];
add(checks, "contract_documents_parity_and_difference_rules", requiredContractSnippets.every((item) => contract.includes(item)), {
  file: files.contract,
  missing: requiredContractSnippets.filter((item) => !contract.includes(item)),
});

const interactionContractSnippets = [
  "交互验收矩阵",
  "架构分层差异",
  "全屏控件",
  "按钮可点性",
  "显示异常",
  "同包多机差异",
  "Runtime 指纹",
  "前端文件哈希",
];
add(checks, "contract_documents_runtime_interaction_audit_matrix", interactionContractSnippets.every((item) => contract.includes(item)), {
  file: files.contract,
  missing: interactionContractSnippets.filter((item) => !contract.includes(item)),
});

const bugRuntimeClassificationSnippets = [
  "For a non-trivial change, identify the affected runtime:",
  "shared runtime",
  "data / ETL / package",
  "web-only",
  "app-only",
  "release blocker",
  "Passing at `5173` does not prove the DMG App",
];
add(checks, "agents_documents_bug_runtime_impact_classification", bugRuntimeClassificationSnippets.every((item) => agents.includes(item)), {
  file: files.agents,
  missing: bugRuntimeClassificationSnippets.filter((item) => !agents.includes(item)),
});

const parityBugClassificationSnippets = [
  "Bug 修复影响面分类",
  "后续所有 bug 根因修复都必须先判断运行面",
  "Web 通过不能关闭",
  "包内 Runtime 是否需要重建",
  "release-acceptance-matrix-0.1.md",
];
add(checks, "contract_documents_bug_runtime_impact_classification", parityBugClassificationSnippets.every((item) => contract.includes(item)), {
  file: files.contract,
  missing: parityBugClassificationSnippets.filter((item) => !contract.includes(item)),
});

const requiredReleaseMatrixSnippets = [
  "SAPD Wiki 发布验收对象不是“网页是否能打开”",
  "dev-smoke",
  "pre-dmg",
  "internal-release",
  "public-release",
  "证据目录",
  "退出标准",
  "阻断分级",
  "自动验收闸门",
  "人工验收矩阵",
  "M1-01",
  "M2-01",
  "M3-01",
  "M5-01",
  "M7-01",
  "不做全量笛卡尔积",
];
add(checks, "release_acceptance_matrix_defines_execution_gates", requiredReleaseMatrixSnippets.every((item) => releaseMatrix.includes(item)), {
  file: files.releaseMatrix,
  missing: requiredReleaseMatrixSnippets.filter((item) => !releaseMatrix.includes(item)),
});

const releaseBugClassificationSnippets = [
  "Bug 修复进入发布验收的规则",
  "每个 bug 根因修复都必须先做 Web / App 运行面分类",
  "manual-test-log.md",
  "known-limitations.md",
  "P0 / P1",
];
add(checks, "release_matrix_documents_bug_fix_acceptance_routing", releaseBugClassificationSnippets.every((item) => releaseMatrix.includes(item)), {
  file: files.releaseMatrix,
  missing: releaseBugClassificationSnippets.filter((item) => !releaseMatrix.includes(item)),
});

const expectedStagingRuntimeRoots = auditedVariants.map((variant) => path.join(
  projectRoot,
  `apps/macos/SAPDWiki/.build/packaging/dmg-staging-${variant}/SAPD Wiki.app/Contents/Resources/Runtime`,
));
const stagingRuntimeRoots = expectedStagingRuntimeRoots.filter((runtimeRoot) => existsSync(runtimeRoot));
const missingStagingRuntimeRoots = expectedStagingRuntimeRoots
  .filter((runtimeRoot) => !existsSync(runtimeRoot))
  .map((runtimeRoot) => path.relative(projectRoot, runtimeRoot));

const sourceFrontendRoot = path.join(projectRoot, "frontend/capability-browser");
const frontendDrift = frontendParityDriftFor(sourceFrontendRoot, stagingRuntimeRoots);
if (strictCurrentSource) {
  add(checks, "latest_dmg_staging_frontend_matches_current_source", missingStagingRuntimeRoots.length === 0 && frontendDrift.length === 0, {
    missingStagingRuntimeRoots,
    drift: frontendDrift,
  });
} else if (frontendDrift.length) {
  warn(warnings, "latest_dmg_staging_frontend_differs_from_current_source", {
    skipped: stagingRuntimeRoots.length === 0,
    drift: frontendDrift,
    impact: "This is a release freshness warning, not proof of the historical Web-vs-DMG root cause. Use --strict-current-source only immediately after a build when staging is expected to equal the current workspace.",
  });
}

const variantFrontendDrift = [];
if (stagingRuntimeRoots.length >= 2) {
  const [firstRoot, ...otherRoots] = stagingRuntimeRoots;
  const firstFrontendRoot = path.join(firstRoot, "app/frontend-dist");
  const firstDigest = existsSync(firstFrontendRoot) ? sha256Tree(firstFrontendRoot) : null;
  for (const runtimeRoot of otherRoots) {
    const nextFrontendRoot = path.join(runtimeRoot, "app/frontend-dist");
    const nextDigest = existsSync(nextFrontendRoot) ? sha256Tree(nextFrontendRoot) : null;
    if (!firstDigest || !nextDigest || firstDigest.sha256 !== nextDigest.sha256 || firstDigest.fileCount !== nextDigest.fileCount) {
      variantFrontendDrift.push({
        left: path.relative(projectRoot, firstRoot),
        right: path.relative(projectRoot, runtimeRoot),
        leftDigest: firstDigest,
        rightDigest: nextDigest,
      });
    }
  }
}
add(checks, "license_and_no_license_staging_frontend_match", variantFrontendDrift.length === 0, {
  skipped: stagingRuntimeRoots.length < 2,
  drift: variantFrontendDrift,
});

const failed = checks.filter((check) => !check.ok);
const output = {
  result: failed.length ? "fail" : "pass",
  failed: failed.map((check) => check.id),
  warnings,
  checks,
};

if (args.has("--json")) {
  console.log(JSON.stringify(output, null, 2));
} else {
  console.log(`result=${output.result}`);
  for (const check of checks) {
    const missing = check.missing?.length ? ` missing=${check.missing.join(",")}` : "";
    console.log(`check=${check.id} ok=${check.ok}${missing}`);
  }
  for (const warning of warnings) {
    console.log(`warning=${warning.id}`);
  }
}

if (failed.length) process.exit(1);
