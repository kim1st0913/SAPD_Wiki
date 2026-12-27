"""Run the actual Swift installer and geometry without launching NSApplication or a backend."""
from __future__ import annotations

import hashlib
import itertools
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

MAC = Path(__file__).resolve().parents[1] / "apps/macos/SAPDWiki"
SOURCES = MAC / "Sources/SAPDWiki"
KEY = "maturity_persistence_enabled"
MARKER = ".sapd-runtime-fingerprint"

HARNESS = r"""
@MainActor
func desktopTest() throws {
    let args = CommandLine.arguments
    let home = FileManager.default.homeDirectoryForCurrentUser.resolvingSymlinksInPath()
    let resources = Bundle.main.resourceURL?.resolvingSymlinksInPath()
    guard home.path == URL(fileURLWithPath: args[1]).resolvingSymlinksInPath().path,
          resources?.path == URL(fileURLWithPath: args[2]).resolvingSymlinksInPath().path else {
        throw RuntimeError("Test paths must be isolated: \(home), \(String(describing: resources))")
    }
    if args[3] == "dialogs" {
        let origin = URL(string: "http://127.0.0.1:29991/")
        let page = URL(string: "http://127.0.0.1:29991/#/maturity")
        precondition(DesktopDialogs.accepts(origin: origin, page: page, frame: origin, main: true))
        precondition(!DesktopDialogs.accepts(origin: origin, page: page, frame: origin, main: false))
        precondition(!DesktopDialogs.accepts(origin: nil, page: page, frame: page, main: true))
        for other in ["http://127.0.0.1:29992/", "http://localhost:29991/", "https://127.0.0.1:29991/",
                      "file:///tmp/test.html", "http://user@127.0.0.1:29991/"] {
            let url = URL(string: other)
            precondition(!DesktopDialogs.accepts(origin: origin, page: page, frame: url, main: true))
            precondition(!DesktopDialogs.accepts(origin: origin, page: url, frame: url, main: true))
        }
        for first in [nil, "", "说明"] as [String?] {
            var results: [String?] = []
            let callback = DesktopDialogResponse { results.append($0) }
            callback.finish(first)
            callback.finish("late")
            callback.finish(nil)
            precondition(results == [first])
        }
        return
    }
    if args[3] == "startup-error" {
        let root = URL(fileURLWithPath: args[2]).appendingPathComponent("backend")
        let logs = root.appendingPathComponent("logs")
        try FileManager.default.createDirectory(at: logs, withIntermediateDirectories: true)
        let console = logs.appendingPathComponent("backend-wrapper-console.log")
        let marker = "\n--- wrapper start current ---\n"
        let rejection = "maturity_store_error=fixture"
        let line = marker + rejection
        try (line + marker + "generic issue").write(to: console, atomically: true, encoding: .utf8)
        precondition(!RuntimePreferences.backendError(status: 2, runtimeRoot: root).contains("成熟度"))
        try (String(repeating: "x", count: 20000) + line).write(to: console, atomically: true, encoding: .utf8)
        let error = RuntimePreferences.backendError(status: 2, runtimeRoot: root)
        precondition(error.contains("保留原库") && error.contains("runtime.log") && !error.contains("fixture"))
        precondition(!RuntimePreferences.backendError(status: 1, runtimeRoot: root).contains("成熟度"))
        return
    }
    if args[3] == "geometry" {
        let primary = CGRect(x: 0, y: 20, width: 1920, height: 1080)
        let external = CGRect(x: -1280, y: 0, width: 1280, height: 800)
        let chrome = CGSize(width: 0, height: 50)
        func place(_ frame: CGRect?, _ screens: [CGRect]) -> (frame: CGRect, minimum: CGSize)? {
            DesktopGeometry.placement(saved: frame, screens: screens, chrome: chrome)
        }
        let initial = CGRect(x: 240, y: 75, width: 1440, height: 970)
        precondition(place(nil, [primary])?.frame == initial)
        precondition(place(.zero, [primary])?.frame == initial)
        precondition(place(.infinite, [primary])?.frame == initial)
        precondition(place(nil, []) == nil)
        let old = CGRect(x: -1200, y: 35, width: 1100, height: 760)
        precondition(place(old, [primary, external])?.frame == old)
        precondition(place(old, [primary])?.frame == CGRect(x: 410, y: 180, width: 1100, height: 760))
        let clipped = CGRect(x: -1000, y: -17, width: 1300, height: 840)
        precondition(place(clipped, [primary, external])?.frame == external)
        let tiny = CGRect(x: 20, y: 30, width: 150, height: 300)
        precondition(place(tiny, [primary])?.frame == CGRect(x: 20, y: 30, width: 960, height: 750))
        let short = CGRect(x: 0, y: 0, width: 1100, height: 730)
        precondition(place(nil, [short])?.minimum == CGSize(width: 960, height: 680))
        precondition(place(nil, [short])?.frame == short)
        return
    }
    let root = URL(fileURLWithPath: args[3], isDirectory: true)
    let settings = AppSettings(dataRoot: root, importDirectory: root.appendingPathComponent("import"),
                               downloadDirectory: root.appendingPathComponent("export"))
    _ = try RuntimeInstaller(settings: settings).prepareRuntime()
}
do { try desktopTest() } catch {
    FileHandle.standardError.write(Data(error.localizedDescription.utf8))
    exit(1)
}
"""


@unittest.skipUnless(sys.platform == "darwin", "Swift AppKit contract requires macOS")
class MacDesktopWorkspaceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        build = MAC / ".build"
        build.mkdir(exist_ok=True)
        temporary = tempfile.TemporaryDirectory(prefix="desktop-contract-", dir=build)
        cls.addClassCleanup(temporary.cleanup)
        cls.root = Path(temporary.name).resolve()
        cls.home = cls.root / "home"
        cls.home.mkdir()
        cls.env = dict(os.environ, HOME=str(cls.home), CFFIXED_USER_HOME=str(cls.home), TMPDIR=str(cls.root),
                       CLANG_MODULE_CACHE_PATH=str(build / "modules"))
        # Replace the application entrypoint only. All installer and window code compiles unmodified.
        production = (SOURCES / "main.swift").read_text()
        source, marker, _ = production.partition("\nlet app = NSApplication.shared")
        assert marker
        harness = cls.root / "main.swift"
        harness.write_text(source + HARNESS)
        cls.binary = cls.root / "desktop-contract"
        others = sorted(p for p in SOURCES.glob("*.swift") if p.name != "main.swift")
        subprocess.run(["swiftc", "-swift-version", "6", *others, harness, "-o", cls.binary], env=cls.env, check=True)
        builder = (MAC / "script/build_and_run.sh").read_text().split("write_runtime_fingerprint() {", 1)[1]
        cls.fingerprint = builder.split("<<'PY'\n", 1)[1].split("\nPY", 1)[0]
        cls.bundle = cls.root / "Runtime"
        fixture = {
            "SAPD-Wiki-Backend": "test", "app/frontend-dist/index.html": "R4.2",
            "README-FIRST.md": "readme", "diagnostics/export.command": "export",
            "start-macos.command": "start", "stop-macos.command": "stop",
            "data/user/sapd_wiki_user.sqlite3": "empty-template", "data/base/assets.bin": "fixture",
            "data/base/base-manifest.json": json.dumps({"content_asset_database": {
                "file": "assets.bin", "sha256": hashlib.sha256(b"fixture").hexdigest()}}),
        }
        for name, text in fixture.items():
            path = cls.bundle / name
            path.parent.mkdir(exist_ok=True, parents=True)
            path.write_text(text)
        (cls.bundle / "config").mkdir()

    def run_test(self, target, ok=True):
        result = subprocess.run([self.binary, self.home, self.root, target], capture_output=True, text=True, env=self.env)
        self.assertEqual(result.returncode, 0 if ok else 1, result.stderr)
        return result.stderr

    def package(self, flag=None):
        obj = {"platform": "mac-arm64"}
        if flag is not None:
            obj[KEY] = flag
        (self.bundle / "config/app-config.json").write_text(json.dumps(obj))
        subprocess.run([sys.executable, "-B", "-c", self.fingerprint, self.bundle], check=True, env=self.env,
                       capture_output=True)
        return (self.bundle / MARKER).read_bytes()

    def setUp(self):
        self.data = self.root / self._testMethodName
        self.runtime = self.data / "Runtime"
        self.config = self.runtime / "config/app-config.json"
        self.store = self.runtime / "data/user/maturity"
        self.config.parent.mkdir(parents=True)

    def seed_store(self):
        for name in ["source/receipt.json", "live/maturity-v2.sqlite3", "store.lock"]:
            path = self.store / name
            path.parent.mkdir(exist_ok=True, parents=True)
            path.write_text("existing-" + name)  # Only file guards here. The backend validates the actual schema.

    def test_dialog_origin_and_single_result(self):
        self.run_test("dialogs")

    def test_backend_rejection_requires_this_run_and_matching_exit(self):
        self.run_test("startup-error")

    def test_screen_geometry(self):
        self.run_test("geometry")

    def test_upgrade_and_relaunch_all_preference_combinations(self):
        self.seed_store()
        user = self.store.parent / "sapd_wiki_user.sqlite3"
        user.write_text("user")
        for previous, bundled in itertools.product((None, False, True), repeat=2):
            with self.subTest(previous=previous, bundled=bundled):
                marker = self.package(bundled)
                (self.runtime / MARKER).write_text("older build")
                old = {"obsolete": 1} if previous is None else {"obsolete": 1, KEY: previous}
                self.config.write_text(json.dumps(old))
                expected = False if False in (previous, bundled) else previous if previous is not None else bundled
                self.run_test(self.data)
                fresh = json.loads(self.config.read_text())
                self.assertIs(fresh.get(KEY), expected)
                self.assertEqual(KEY in fresh, expected is not None)
                self.assertNotIn("obsolete", fresh)
                self.assertEqual(fresh["platform"], "mac-arm64")
                self.assertEqual(fresh["user_database_path"], str(user))
                self.assertEqual((self.runtime / MARKER).read_bytes(), marker)
                fresh["restart_sentinel"] = "reuse-installed-runtime"
                self.config.write_text(json.dumps(fresh))
                self.run_test(self.data)
                restarted = json.loads(self.config.read_text())
                self.assertIs(restarted.get(KEY), expected)
                self.assertEqual(restarted["restart_sentinel"], "reuse-installed-runtime")
                self.assertEqual((self.runtime / MARKER).read_bytes(), self.package(bundled))
                self.assertFalse(list(self.runtime.glob(".config-*")))
                self.assertEqual(user.read_text(), "user")
                self.assertEqual((self.store / "live/maturity-v2.sqlite3").read_text(), "existing-live/maturity-v2.sqlite3")

    def test_first_install_does_not_create_or_enable_store(self):
        before = self.package()
        self.config.parent.rmdir()
        self.run_test(self.data)
        self.assertNotIn(KEY, json.loads(self.config.read_text()))
        self.assertFalse(self.store.exists())
        self.assertNotEqual(before, self.package(True))
        self.assertIn("未创建", self.run_test(self.data, ok=False))
        self.assertEqual((self.runtime / MARKER).read_bytes(), before)
        self.assertFalse(self.store.exists())

    def test_missing_rolled_back_and_linked_stores_block_without_replacing_config(self):
        self.package()
        original = json.dumps({KEY: True})
        self.config.write_text(original)
        self.assertIn("成熟度工作区未就绪", self.run_test(self.data, ok=False))
        self.assertFalse((self.runtime / "data/user").exists())
        self.seed_store()
        rollback = self.store / "rollback"
        rollback.mkdir()
        self.assertIn("未创建", self.run_test(self.data, ok=False))
        rollback.rmdir()
        rollback.symlink_to(self.data / "deleted-rollback")
        self.assertIn("未创建", self.run_test(self.data, ok=False))
        rollback.unlink()
        lock = self.store / "store.lock"
        lock.rename(self.data / "external")
        for linked in [self.data / "external", self.data / "missing"]:
            lock.symlink_to(linked)
            self.assertIn("未创建", self.run_test(self.data, ok=False))
            lock.unlink()
        self.assertEqual(self.config.read_text(), original)
        self.assertEqual((self.data / "external").read_text(), "existing-store.lock")
        self.assertFalse((self.data / "missing").exists())

    def test_invalid_preference_fails_closed(self):
        self.package()
        for invalid in (1, 0, None, "true", [], {}):
            content = json.dumps({KEY: invalid})
            self.config.write_text(content)
            self.assertIn("true 或 false", self.run_test(self.data, ok=False))
            self.assertEqual(self.config.read_text(), content)
        self.config.write_text("not JSON")
        self.assertIn("请先恢复", self.run_test(self.data, ok=False))
        self.assertFalse(self.store.exists())
