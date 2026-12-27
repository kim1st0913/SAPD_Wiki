"""Build or check a running isolated Swift / WebKit host. Does not start any app or server."""
import argparse
import http.client
import json
import os
from pathlib import Path
import plistlib
import subprocess
import tempfile
import uuid
from urllib.parse import urlsplit


def prepare():
    root = Path(__file__).resolve().parents[1]
    staging = root / ".build" / "desktop-acceptance"
    staging.mkdir(parents=True, exist_ok=True)
    destination = Path(tempfile.mkdtemp(prefix="probe-", dir=staging))
    app = destination / "SAPDDesktopProbe.app"
    binary = app / "Contents" / "MacOS" / "SAPDDesktopProbe"
    binary.parent.mkdir(parents=True)
    identifier = "com.sapd.wiki.probe.b" + uuid.uuid4().hex
    info = dict(CFBundleIdentifier=identifier, CFBundleName="SAPD Desktop Probe",
                CFBundleExecutable=binary.name, CFBundlePackageType="APPL", NSPrincipalClass="NSApplication",
                LSMinimumSystemVersion="13.0", SAPDWikiLicenseMode="no-license", SAPDWikiDisplayVersion="0.5.0",
                NSHighResolutionCapable=True, NSAppTransportSecurity={"NSAllowsLocalNetworking": True})
    (app / "Contents" / "Info.plist").write_bytes(plistlib.dumps(info))
    env = os.environ.copy()
    for key, name in [("HOME", "home"), ("TMPDIR", "tmp"), ("CLANG_MODULE_CACHE_PATH", "modules")]:
        path = root / ".build" / name
        path.mkdir(exist_ok=True)
        env[key] = str(path)
    sources = sorted((root / "Sources" / "SAPDWiki").glob("*.swift"))
    subprocess.run(["swiftc", "-swift-version", "6", "-D", "SAPD_DESKTOP_PROBE", *sources,
                    root / "script" / "DesktopProbe.swift", "-o", binary], check=True, env=env)
    subprocess.run(["codesign", "--force", "--sign", "-", app], check=True, env=env)
    subprocess.run(["codesign", "--verify", "--strict", app], check=True, env=env)
    print(json.dumps(dict(app=str(app), binary=str(binary), bundleId=identifier)))


def read_api(port, route):
    connection = http.client.HTTPConnection("127.0.0.1", port, timeout=4)
    try:
        connection.request("GET", "/api/v1/" + route)
        response = connection.getresponse()
        if response.status != 200:
            raise ValueError(f"Unexpected {route} response {response.status}")
        return json.load(response)["data"]
    finally:
        connection.close()


def check_session(folder, url, bundle, label, issue=None):
    origin = urlsplit(url)
    if (origin.scheme != "http" or not origin.port or origin.port <= 1024
            or origin.port in (5173, 28775) or origin.netloc != f"127.0.0.1:{origin.port}"
            or not label or label == "stable" or not bundle.startswith("com.sapd.wiki.probe.")):
        raise ValueError("Use a dedicated loopback port, runtime label and probe bundle")
    ready = folder / "ready.json"
    if (not folder.is_relative_to("/private/tmp") or folder.resolve(strict=True) != folder
            or folder.stat().st_uid != os.getuid() or folder.stat().st_mode & 0o077
            or ready.is_symlink() or not ready.is_file() or ready.stat().st_nlink != 1):
        raise ValueError("Expected a private physical probe session")
    receipt = json.loads(ready.read_text())
    if receipt["bundleId"] != bundle or receipt["url"] != url or int(receipt["pid"]) <= 1:
        raise ValueError("Session does not match the expected host")
    os.kill(int(receipt["pid"]), 0)  # Existence check only.
    runtime = read_api(origin.port, "health")["runtime"]
    database = runtime["user_database"]
    if runtime["label"] != label or database["ready"] is not True or database["persistent"] is not True:
        raise ValueError("Unexpected runtime or non-persistent user database")
    workspace = folder / "SAPDWiki"
    project = Path(__file__).resolve().parents[4]  # health returns project-relative paths when possible.
    for key, expected in (("app_data_root", workspace), ("import_directory", workspace / "import"),
                          ("export_directory", workspace / "export")):
        path = project / runtime[key]["path"]
        if path != expected or not path.is_dir() or path.resolve() != path:
            raise ValueError(f"Unexpected {key}")
    path = project / database["path"]
    if (not path.is_relative_to(workspace) or not path.is_file() or path.resolve() != path
            or path.stat().st_nlink != 1 or path.stat().st_uid != os.getuid()):
        raise ValueError("User database is outside this private workspace")
    result = dict(bundleId=bundle, pid=receipt["pid"], label=label, schema=database["schema_version"], database=str(path))
    if issue:
        notes = read_api(origin.port, "user/notes")["notes"]
        rows = [item for item in notes if item.get("id") == issue[0]]
        if len(rows) != 1 or (rows[0]["page_route"], rows[0]["target_ref"]) != tuple(issue[1:]):
            raise ValueError("Expected exactly one Issue with the original route and target")
        result["issueId"] = issue[0]
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--prepare", action="store_true")
    mode.add_argument("--check-session", type=Path)
    parser.add_argument("--url")
    parser.add_argument("--bundle-id")
    parser.add_argument("--runtime-label", default="desktop-acceptance")
    parser.add_argument("--issue", nargs=3, metavar=("ID", "ROUTE", "TARGET_REF"))
    args = parser.parse_args()
    if args.prepare:
        prepare()
    elif not args.url or not args.bundle_id:
        parser.error("--check-session requires --url and --bundle-id")
    else:
        print(json.dumps(check_session(args.check_session, args.url, args.bundle_id, args.runtime_label, args.issue)))
