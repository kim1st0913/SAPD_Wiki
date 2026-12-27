"""Project-local CLI. Pass -IB to the interpreter belonging to the requested SDK."""
from pathlib import Path
import sys

if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
    from sapd_wiki.local_mcp.sdk2_demo import main

    main()
