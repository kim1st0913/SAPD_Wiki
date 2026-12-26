#!/usr/bin/env python3
"""Rehearse a copy-only maturity storage upgrade in an isolated temporary directory."""
import argparse
import json
import sqlite3
import sys
import zlib
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from sapd_wiki import maturity_upgrade as upgrade  # noqa: E402


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    for action in ("preflight", "upgrade", "resume", "verify", "rollback"):
        command = commands.add_parser(action)
        if action in {"preflight", "upgrade"}:
            command.add_argument("--source", type=Path, required=True)
        if action != "preflight":
            command.add_argument("--target", type=Path, required=True)
            command.add_argument("--expect", required=True)
    args = vars(parser.parse_args())
    function = getattr(upgrade, args.pop("command"))
    try:
        result = function(**args)
    except (OSError, ValueError, KeyError, TypeError, AttributeError, RuntimeError, sqlite3.Error, zlib.error) as exc:
        print(json.dumps({"ok": False, "state": "rejected", "error": type(exc).__name__, "message": str(exc)},
                         ensure_ascii=False))
        return 1
    print(json.dumps({"ok": True, **result}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
