from __future__ import annotations

import argparse
import hashlib
import json
import re
import subprocess
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import call, patch

from scripts import windows_code_bundle as bundle
from scripts import windows_policy as policy


SOURCE_SHA = "a" * 40
WORKFLOW_SHA = "b" * 40


class WindowsCodeBundleTests(unittest.TestCase):
    def _policy_files(self, root: Path) -> tuple[Path, Path, str]:
        policy_path = root / "windows-build-policy.json"
        lock_path = root / "windows-build-py311-x64.lock"
        document = policy.build_document(Path(__file__).resolve().parents[1])
        canonical = policy.canonical_bytes(document)
        policy_path.write_bytes(canonical)
        lock_path.write_text(
            "test-package==1.0.0 --hash=sha256:" + ("0" * 64) + "\n",
            encoding="utf-8",
        )
        digest = hashlib.sha256(canonical).hexdigest()
        return policy_path, lock_path, digest

    def _repo(self, root: Path) -> tuple[Path, str]:
        repo = root / "repo"
        files = {
            "pyproject.toml": "[project]\nname='test'\n",
            "apps/electron/package.json": json.dumps({"version": "0.4.1"}),
            "apps/electron/package-lock.json": "{}\n",
            "apps/electron/main.cjs": "module.exports = {};\n",
            "config/runtime.json": "{}\n",
            "frontend/capability-browser/index.html": "ok\n",
            "src/sapd_wiki/__init__.py": "\n",
        }
        for required in bundle.ALLOWED_EXACT:
            files.setdefault(required, "# controlled test payload\n")
        for relative, content in files.items():
            path = repo / relative
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(content, encoding="utf-8")
        subprocess.run(["git", "init", "-q"], cwd=repo, check=True)
        subprocess.run(["git", "config", "user.email", "test@example.com"], cwd=repo, check=True)
        subprocess.run(["git", "config", "user.name", "Test"], cwd=repo, check=True)
        subprocess.run(["git", "add", "."], cwd=repo, check=True)
        subprocess.run(["git", "commit", "-qm", "fixture"], cwd=repo, check=True)
        sha = subprocess.run(
            ["git", "rev-parse", "HEAD"], cwd=repo, check=True, capture_output=True, text=True
        ).stdout.strip()
        return repo, sha

    def _backend(self, root: Path, source_sha: str) -> Path:
        backend = root / "backend"
        (backend / "_internal").mkdir(parents=True)
        (backend / "SAPD-Wiki-Backend.exe").write_bytes(b"native-backend")
        (backend / "_internal/runtime.dll").write_bytes(b"runtime")
        (backend / "build-info.json").write_text(
            json.dumps({"schemaVersion": "sapd-windows-backend-artifact-v1", "sourceRevision": source_sha}),
            encoding="utf-8",
        )
        return backend

    def test_build_and_verify_round_trip(self) -> None:
        with tempfile.TemporaryDirectory() as name:
            root = Path(name)
            repo, source_sha = self._repo(root)
            output = root / "output"
            policy_path, lock_path, policy_sha256 = self._policy_files(root)
            result = bundle.build(
                argparse.Namespace(
                    repo_root=repo,
                    backend_root=self._backend(root, source_sha),
                    output_dir=output,
                    policy_manifest=policy_path,
                    build_lock=lock_path,
                    workflow_sha=WORKFLOW_SHA,
                    source_sha=source_sha,
                    app_version="0.4.1",
                    repository="owner/public",
                    workflow=".github/workflows/windows-code-bundle.yml",
                    workflow_ref="owner/public/.github/workflows/windows-code-bundle.yml@refs/heads/main",
                    run_id="123",
                    run_attempt="1",
                )
            )
            verified = bundle.verify_archive(
                output / str(result["archive"]),
                output / bundle.MANIFEST_NAME,
                expected_policy_sha256=policy_sha256,
                expected_workflow_sha=WORKFLOW_SHA,
                expected_source_sha=source_sha,
                expected_app_version="0.4.1",
                expected_repository="owner/public",
                expected_workflow=".github/workflows/windows-code-bundle.yml",
                expected_run_id="123",
            )
            self.assertEqual(verified["archiveSha256"], result["archiveSha256"])
            manifest_bytes = (output / bundle.MANIFEST_NAME).read_bytes()
            manifest = json.loads(manifest_bytes.decode("utf-8"))
            self.assertEqual(manifest_bytes, policy.canonical_bytes(manifest))
            self.assertNotIn(b"\r", manifest_bytes)
            self.assertEqual(manifest["workflowSha"], WORKFLOW_SHA)
            self.assertEqual(manifest["build"]["workflowSha"], WORKFLOW_SHA)
            self.assertEqual(manifest["build"]["sourceSha"], source_sha)
            self.assertEqual(manifest["build"]["policySha256"], policy_sha256)
            self.assertEqual(manifest["sourceSha"], source_sha)
            self.assertNotEqual(manifest["build"]["workflowSha"], manifest["sourceSha"])
            self.assertEqual(
                manifest["instance"],
                {
                    "schemaVersion": bundle.INSTANCE_SCHEMA_VERSION,
                    "appVersion": "0.4.1",
                    "workflowSha": WORKFLOW_SHA,
                    "sourceSha": source_sha,
                    "sourceTree": manifest["sourceTree"],
                    "policySha256": policy_sha256,
                    "payloadCoverage": "all-selected-files-by-sha256",
                },
            )
            with zipfile.ZipFile(output / str(result["archive"])) as archive:
                names = set(archive.namelist())
            self.assertIn("payload/frontend/capability-browser/index.html", names)
            self.assertIn("native-backend/win-x64/SAPD-Wiki-Backend.exe", names)
            self.assertIn(bundle.BUILD_POLICY_PATH, names)
            self.assertIn(bundle.BUILD_LOCK_PATH, names)
            self.assertNotIn(".git/config", names)
            declared = {record["path"] for record in manifest["files"]}
            self.assertEqual(names, declared)

    def test_product_change_changes_instance_but_not_stable_policy(self) -> None:
        with tempfile.TemporaryDirectory() as name:
            root = Path(name)
            policy_path, lock_path, policy_sha256 = self._policy_files(root)
            manifests = []
            for label, version in (("first", "0.4.1"), ("second", "0.4.2")):
                repo, source_sha = self._repo(root / label)
                package_path = repo / "apps/electron/package.json"
                if version != "0.4.1":
                    package_path.write_text(json.dumps({"version": version}), encoding="utf-8")
                    subprocess.run(["git", "add", "apps/electron/package.json"], cwd=repo, check=True)
                    subprocess.run(["git", "commit", "-qm", version], cwd=repo, check=True)
                source_sha = subprocess.run(
                    ["git", "rev-parse", "HEAD"], cwd=repo, check=True, capture_output=True, text=True
                ).stdout.strip()
                output = root / f"output-{label}"
                result = bundle.build(
                    argparse.Namespace(
                        repo_root=repo,
                        backend_root=self._backend(root / label, source_sha),
                        output_dir=output,
                        policy_manifest=policy_path,
                        build_lock=lock_path,
                        workflow_sha=WORKFLOW_SHA,
                        source_sha=source_sha,
                        app_version=version,
                        repository="owner/public",
                        workflow=".github/workflows/windows-code-bundle.yml",
                        workflow_ref="owner/public/.github/workflows/windows-code-bundle.yml@refs/heads/main",
                        run_id="123",
                        run_attempt="1",
                    )
                )
                self.assertEqual(result["policySha256"], policy_sha256)
                manifests.append(json.loads((output / bundle.MANIFEST_NAME).read_text()))
            self.assertNotEqual(manifests[0]["sourceSha"], manifests[1]["sourceSha"])
            self.assertNotEqual(manifests[0]["instance"], manifests[1]["instance"])
            self.assertNotEqual(manifests[0]["treeSha256"], manifests[1]["treeSha256"])

    def test_build_normalizes_embedded_policy_representation(self) -> None:
        with tempfile.TemporaryDirectory() as name:
            root = Path(name)
            repo, source_sha = self._repo(root)
            output = root / "output"
            policy_path, lock_path, policy_sha256 = self._policy_files(root)
            document = json.loads(policy_path.read_text(encoding="utf-8"))
            policy_path.write_bytes(
                (json.dumps(document, indent=2).replace("\n", "\r\n") + "\r\n").encode(
                    "utf-8"
                )
            )
            result = bundle.build(
                argparse.Namespace(
                    repo_root=repo,
                    backend_root=self._backend(root, source_sha),
                    output_dir=output,
                    policy_manifest=policy_path,
                    build_lock=lock_path,
                    workflow_sha=WORKFLOW_SHA,
                    source_sha=source_sha,
                    app_version="0.4.1",
                    repository="owner/public",
                    workflow=".github/workflows/windows-code-bundle.yml",
                    workflow_ref="owner/public/.github/workflows/windows-code-bundle.yml@refs/heads/main",
                    run_id="123",
                    run_attempt="1",
                )
            )
            self.assertEqual(result["policySha256"], policy_sha256)
            with zipfile.ZipFile(output / str(result["archive"])) as archive:
                self.assertEqual(
                    archive.read(bundle.BUILD_POLICY_PATH),
                    policy.canonical_bytes(document),
                )
            bundle.verify_archive(
                output / str(result["archive"]),
                output / bundle.MANIFEST_NAME,
                expected_policy_sha256=policy_sha256,
                expected_workflow_sha=WORKFLOW_SHA,
                expected_source_sha=source_sha,
                expected_app_version="0.4.1",
                expected_repository="owner/public",
                expected_workflow=".github/workflows/windows-code-bundle.yml",
                expected_run_id="123",
            )

    def test_verify_rejects_tampered_payload(self) -> None:
        with tempfile.TemporaryDirectory() as name:
            root = Path(name)
            repo, source_sha = self._repo(root)
            output = root / "output"
            policy_path, lock_path, policy_sha256 = self._policy_files(root)
            result = bundle.build(
                argparse.Namespace(
                    repo_root=repo,
                    backend_root=self._backend(root, source_sha),
                    output_dir=output,
                    policy_manifest=policy_path,
                    build_lock=lock_path,
                    workflow_sha=WORKFLOW_SHA,
                    source_sha=source_sha,
                    app_version="0.4.1",
                    repository="owner/public",
                    workflow=".github/workflows/windows-code-bundle.yml",
                    workflow_ref="owner/public/.github/workflows/windows-code-bundle.yml@refs/heads/main",
                    run_id="123",
                    run_attempt="1",
                )
            )
            archive_path = output / str(result["archive"])
            with zipfile.ZipFile(archive_path, "a") as archive:
                archive.writestr("payload/frontend/capability-browser/index.html", b"tampered")
            with self.assertRaisesRegex(ValueError, "archive identity|file count|duplicate"):
                bundle.verify_archive(
                    archive_path,
                    output / bundle.MANIFEST_NAME,
                    expected_policy_sha256=policy_sha256,
                    expected_workflow_sha=WORKFLOW_SHA,
                    expected_source_sha=source_sha,
                    expected_app_version="0.4.1",
                    expected_repository="owner/public",
                    expected_workflow=".github/workflows/windows-code-bundle.yml",
                    expected_run_id="123",
                )

    def test_backend_rejects_private_key_marker(self) -> None:
        with tempfile.TemporaryDirectory() as name:
            root = Path(name)
            backend = self._backend(root, SOURCE_SHA)
            (backend / "_internal/private.pem").write_bytes(b"-----BEGIN PRIVATE KEY-----")
            with self.assertRaisesRegex(ValueError, "secret marker"):
                bundle.copy_backend(backend, root / "target")

    def test_bundle_helper_checks_commit_identity_and_ancestry(self) -> None:
        root = Path(__file__).resolve().parents[1]
        with patch.object(bundle.subprocess, "run") as run:
            run.return_value = subprocess.CompletedProcess([], 0, stdout="")
            bundle.validate_source_ancestry(root, WORKFLOW_SHA, SOURCE_SHA)
            self.assertEqual(
                run.call_args_list,
                [
                    call(
                        ["git", "cat-file", "-e", f"{WORKFLOW_SHA}^{{commit}}"],
                        cwd=root, check=True, capture_output=True, text=True,
                    ),
                    call(
                        ["git", "cat-file", "-e", f"{SOURCE_SHA}^{{commit}}"],
                        cwd=root, check=True, capture_output=True, text=True,
                    ),
                    call(
                        ["git", "merge-base", "--is-ancestor", SOURCE_SHA, WORKFLOW_SHA],
                        cwd=root, capture_output=True, text=True,
                    ),
                ],
            )

    def test_non_ancestor_source_fails_closed(self) -> None:
        root = Path(__file__).resolve().parents[1]
        with patch.object(bundle.subprocess, "run") as run:
            run.side_effect = [
                subprocess.CompletedProcess([], 0, stdout=""),
                subprocess.CompletedProcess([], 0, stdout=""),
                subprocess.CompletedProcess([], 1, stdout=""),
            ]
            with self.assertRaisesRegex(ValueError, "not an ancestor"):
                bundle.validate_source_ancestry(root, WORKFLOW_SHA, SOURCE_SHA)

    def test_editable_source_artifacts_are_forbidden(self) -> None:
        self.assertTrue(bundle.forbidden_path("payload/frontend/architecture.drawio"))
        self.assertTrue(bundle.forbidden_path("payload/docs/review.pptx"))

    def test_workflow_builds_only_backend_from_exact_source(self) -> None:
        workflow = (
            Path(__file__).resolve().parents[1] / ".github/workflows/windows-code-bundle.yml"
        ).read_text(encoding="utf-8")
        dispatch, build = workflow.split("\njobs:\n", 1)
        self.assertEqual(re.findall(r"^  (\w+):$", build, re.MULTILINE), ["build"])
        self.assertIn("  workflow_dispatch:", dispatch)
        self.assertNotRegex(dispatch, r"(?m)^  (schedule|push|pull_request|workflow_run):")
        self.assertIn("permissions: {}", dispatch)
        self.assertIn("contents: read", build)
        self.assertNotRegex(build, r"(?m)^      \S+: write$")
        self.assertIn("runs-on: windows-2022", build)
        self.assertIn("timeout-minutes: 20", build)
        self.assertEqual(build.count("uses: actions/checkout@"), 1)
        self.assertIn("ref: ${{ inputs.source_sha }}", build)
        self.assertIn("persist-credentials: false", build)
        action_refs = re.findall(r"(?m)^        uses: (.+)$", build)
        self.assertEqual(len(action_refs), 3)
        for action_ref in action_refs:
            self.assertRegex(action_ref, r"^actions/[a-z-]+@[0-9a-f]{40}$")
        self.assertIn("SOURCE_SHA: ${{ inputs.source_sha }}", dispatch)
        self.assertIn("$env:SOURCE_SHA -cnotmatch '^[0-9a-f]{40}$'", build)
        self.assertIn("$checkedOutSha = git rev-parse HEAD", build)
        self.assertIn("$checkedOutSha -cne $env:SOURCE_SHA", build)
        self.assertIn("-SourceRevision $env:SOURCE_SHA", build)
        self.assertIn(r"python scripts\check_github_data_boundary.py", build)
        self.assertLess(
            build.index("check_github_data_boundary.py"),
            build.index("package_backend_windows.ps1"),
        )
        self.assertIn("$backendExe --help", build)
        self.assertIn("$backendExe --mcp-sidecar --help", build)
        for required in ("SAPD-Wiki-Backend.exe", "_internal", "build-info.json"):
            self.assertIn(required, build)
        self.assertEqual(build.count("uses: actions/upload-artifact@"), 1)
        upload = build.split("uses: actions/upload-artifact@", 1)[1]
        self.assertIn("name: windows-code-bundle-${{ inputs.source_sha }}", upload)
        self.assertEqual(
            re.findall(r"(?m)^          path: (.+)$", upload),
            ["dist/windows-backend/backend/win-x64"],
        )
        self.assertIn("if-no-files-found: error", upload)
        self.assertIn("retention-days: 1", upload)
        self.assertNotIn("PUBLIC_ARTIFACT_READER_APP_ID", workflow)
        self.assertNotIn("PUBLIC_ARTIFACT_READER_PRIVATE_KEY", workflow)
        self.assertNotIn("secrets.", workflow)


if __name__ == "__main__":
    unittest.main()
