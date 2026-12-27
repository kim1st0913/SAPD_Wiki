#!/usr/bin/env python3
"""Initialize, migrate, verify or recover an explicitly selected maturity store."""
import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from sapd_wiki import maturity_store as store  # noqa: E402


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    for action in ("init", "preflight", "upgrade", "resume", "verify", "backup", "restore", "rollback"):
        cmd = commands.add_parser(action)
        if action in {"preflight", "upgrade", "restore"}:
            cmd.add_argument("--source", type=Path, required=True)
        if action != "preflight":
            cmd.add_argument("--target", type=Path, required=True)
        if action in {"upgrade", "resume", "restore", "rollback", "verify"}:
            cmd.add_argument("--expect", required=action != "verify")
        if action == "backup":
            cmd.add_argument("--output", type=Path, required=True)
    args = vars(parser.parse_args())
    action = args.pop("command")
    try:
        if action in {"upgrade", "restore"}:
            result = store.migrate(**args, restore=action == "restore")
        else:
            result = getattr(store, action)(**args)
    except store.STORE_ERRORS as exc:
        print(json.dumps({"ok": False, "state": "rejected", "error": type(exc).__name__,
                          "message": store.user_message(exc)}, ensure_ascii=False))
        return 1
    print(json.dumps({"ok": True, **result}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
