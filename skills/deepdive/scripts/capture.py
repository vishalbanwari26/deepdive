"""Run a command in a repo and save exactly what it printed, for a terminal slide.

The deck shows product output verbatim, so it is captured from a real run rather
than typed. The capture records the command, the output, the exit code and when
it ran, so a slide can cite it.

Usage: python3 capture.py REPO_PATH OUT_JSON -- COMMAND...
"""

import json
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path


def run(repo: Path, command: str) -> dict:
    """Run one shell command in the repo and return what it printed."""
    result = subprocess.run(command, shell=True, cwd=repo, capture_output=True, text=True, timeout=300)
    return {
        "command": command,
        "output": (result.stdout + result.stderr).rstrip("\n"),
        "exit_code": result.returncode,
        "ran_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "repo": repo.resolve().name,
    }


def main() -> None:
    if "--" not in sys.argv:
        sys.exit("usage: capture.py REPO_PATH OUT_JSON -- COMMAND...")
    split = sys.argv.index("--")
    repo, out = Path(sys.argv[1]), Path(sys.argv[2])
    capture = run(repo, " ".join(sys.argv[split + 1:]))
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(capture, indent=2, ensure_ascii=False))
    print(f"exit {capture['exit_code']}, {len(capture['output'].splitlines())} lines -> {out}")


if __name__ == "__main__":
    main()
