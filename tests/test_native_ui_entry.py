"""Inspect the shipped entry, independent of the offline UI design archive."""

from html.parser import HTMLParser
from pathlib import Path
import re
import shutil
import tempfile
import unittest
from urllib.parse import parse_qs, urlsplit

from scripts import build_zip_bundle as bundle
from scripts import prepare_windows_electron_runtime as windows
from scripts import windows_code_bundle as code

FRONTEND = Path(__file__).resolve().parents[1] / "frontend/capability-browser"
NATIVE_STYLES = [
    "native-shell.css", "native-workspace.css", "native-inspection.css", "native-assessment.css",
    "native-catalog.css", "native-directory.css", "native-groups.css", "native-tables.css", "native-reference.css",
    "native-lifecycle.css", "native-environment.css", "native-objects.css", "native-network.css",
]
NETWORK = ("components/CapabilityNetworkPlacement.js", "components/CapabilityNetworkLayout.js", "components/CapabilityNetwork.js")
ORBIT = "native-orbit.js"
DESIGN_ONLY = {"atelier.js", "network.js", "orbit.js", "review.html", "offline.js", "pages.js", "business.js", "SAPD-Wiki.html", "SAPD-Wiki-Review.html"}


class Entry(HTMLParser):
    """Follow the static entry and the literal lazy-script URLs used by app.js."""

    def __init__(self, root):
        super().__init__()
        self.root = root
        self.styles = []
        self.scripts = []
        self.lazy = []
        self.bases = []
        self.assets = {"index.html"}
        self.feed((root / "index.html").read_text(encoding="utf-8"))
        self.close()
        app = (root / "app.js").read_text(encoding="utf-8")
        for value in re.findall(r"""\bloadScriptOnce\(\s*["']([^"']+)["']""", app):
            self.lazy.append(self.asset(value))

    def asset(self, value):
        url = urlsplit(value)
        if not re.fullmatch(r"\./[\w./-]+", url.path) or url.scheme or url.netloc:
            raise ValueError(f"nonlocal entry asset: {value}")
        name = url.path[2:]
        path = self.root / name
        if (
            name != Path(name).as_posix()
            or ".." in Path(name).parts
            or not path.resolve().is_relative_to(self.root.resolve())
            or path.name in DESIGN_ONLY
        ):
            raise ValueError(f"unexpected entry asset: {name}")
        if name in self.assets:
            raise ValueError(f"duplicate entry asset: {name}")
        if path.suffix in {".css", ".js"}:
            versions = parse_qs(url.query, keep_blank_values=True).get("v", [])
            if len(versions) != 1 or not versions[0].strip():
                raise ValueError(f"unversioned entry asset: {name}")
        if not path.is_file() or not path.stat().st_size:
            raise FileNotFoundError(name)
        self.assets.add(name)
        return name

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "script" and "src" in attrs:
            if "defer" in attrs or "async" in attrs:
                raise ValueError(f"unexpected script scheduling: {attrs['src']}")
            self.scripts.append(self.asset(attrs["src"]))
        if tag == "link" and "href" in attrs:
            name = self.asset(attrs["href"])
            if attrs.get("rel") == "stylesheet":
                self.styles.append(name)
        if tag == "base":
            self.bases.append(attrs.get("href"))


class NativeUiEntryTests(unittest.TestCase):
    def test_real_entry_and_lazy_graph(self):
        entry = Entry(FRONTEND)
        self.assertEqual(entry.bases, ["/"], "deep links must resolve assets from the application root")
        expected = ["apple-shell.css", *NATIVE_STYLES]
        self.assertEqual(entry.styles[-len(expected):], expected)
        panels = [f"components/{name}.js" for name in
                  ("DirectoryGroups", "DirectoryTables", "ReferenceTables", "DirectoryWorkspace")]
        self.assertEqual(entry.scripts[-6:], [*panels, ORBIT, "app.js"])
        self.assertLess(entry.scripts.index("components/StandardFrameworkTable.js"), entry.scripts.index(panels[0]))
        self.assertLess(entry.scripts.index("components/CapabilityDirectoryMaintenanceTable.js"), entry.scripts.index(panels[0]))
        self.assertLess(entry.scripts.index("dataClient.js"), entry.scripts.index("viewModels.js"))
        self.assertLess(entry.scripts.index("components/AppShell.js"),
                        entry.scripts.index("components/P2ProductWorkspace.js"))
        self.assertLess(entry.lazy.index("models/relationGraphModel.js"),
                        entry.lazy.index("components/LocalRelationNetworkGraph.js"))
        self.assertLess(entry.lazy.index("components/LocalRelationNetworkGraph.js"),
                        entry.lazy.index("components/CapabilityLocalRelationMap.js"))
        self.assertLess(entry.lazy.index("models/environmentRelationGraphModel.js"),
                        entry.lazy.index("components/EnvironmentLocalRelationMap.js"))
        for first, second in zip(NETWORK, NETWORK[1:]):
            self.assertLess(entry.lazy.index(first), entry.lazy.index(second))
        self.assertLess(entry.lazy.index(NETWORK[-1]), entry.lazy.index("components/CapabilityLocalRelationMap.js"))
        for file in FRONTEND.rglob("*"):
            if file.name in DESIGN_ONLY:
                self.fail(f"design-only file would reach the offline runtime: {file}")
        for file in NATIVE_STYLES:
            css = (FRONTEND / file).read_text(encoding="utf-8")
            self.assertNotRegex(css, r"(?i)@import\b|url\(\s*(?!#)|\bzoom\s*:", file)
        orbit = (FRONTEND / ORBIT).read_text(encoding="utf-8")
        self.assertNotRegex(orbit, r"\b(?:fetch|import|XMLHttpRequest|WebSocket)\s*\(|\bhref\s*=")

    def test_offline_projection_and_missing_files(self):
        # Stage only the entry dependencies, never copy the user's data tree.
        entry = Entry(FRONTEND)
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "web"
            for name in sorted(entry.assets):
                relative = "frontend/capability-browser/" + name
                self.assertTrue(relative.startswith(code.ALLOWED_PREFIXES), relative)
                self.assertFalse(code.forbidden_path(relative), relative)
                (source / name).parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(FRONTEND / name, source / name)
            for name in windows.REQUIRED_FRONTEND_DATA_FILES:
                placeholder = root / "data" / name
                placeholder.parent.mkdir(parents=True, exist_ok=True)
                placeholder.write_text("{}", encoding="utf-8")
            staged = windows.stage_frontend_dist(source, root / "data", root / "staged")
            bundle.exclude_frontend_source_artifacts(staged)
            self.assertEqual(entry.assets, Entry(staged).assets)
            for missing in (ORBIT, "native-reference.css", *NATIVE_STYLES[-4:], *NETWORK, "components/CapabilityLocalRelationMap.js"):
                with self.subTest(missing=missing):
                    (staged / missing).unlink()
                    with self.assertRaisesRegex(FileNotFoundError, re.escape(missing)):
                        Entry(staged)
                    shutil.copyfile(source / missing, staged / missing)

    def test_invalid_entry_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "app.js").write_text("// test entry", encoding="utf-8")
            for url in ("./offline.js?v=x", "./pages.js?v=x", "./../missing.js?v=x",
                        "https://example.invalid/main.js?v=x", "./app.js", "./app.js?v=x&v=y"):
                with self.subTest(url=url):
                    (root / "index.html").write_text(f'<script src="{url}"></script>', encoding="utf-8")
                    with self.assertRaises(ValueError):
                        Entry(root)
            duplicate = '<script src="./app.js?v=1"></script>' * 2
            (root / "index.html").write_text(duplicate, encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "duplicate entry asset"):
                Entry(root)
