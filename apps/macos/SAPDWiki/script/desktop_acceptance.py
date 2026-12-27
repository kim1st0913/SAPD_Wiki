"""Build just the isolated Swift / WebKit acceptance host. Does not start any app or server."""
import argparse
import json
import os
from pathlib import Path
import plistlib
import subprocess
import tempfile
import uuid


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
    print(json.dumps(dict(app=str(app), binary=str(binary), bundleId=identifier)))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--prepare", required=True, action="store_true")
    parser.parse_args()
    prepare()
