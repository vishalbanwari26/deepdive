"""Collect sourced facts about a repo for a deep-dive deck.

Reads only what is already on the machine: the git history, the files, and the
local Claude Code session logs that edited this repo. Writes facts.json.
Every fact carries a source (a file and line, a commit, or a session) so the
deck can cite it.

Usage: python3 collect.py REPO_PATH OUT_JSON
"""

import json
import os
import re
import subprocess
import sys
from collections import Counter, defaultdict
from pathlib import Path

SESSION_ROOT = Path.home() / ".claude" / "projects"
CODE_SUFFIXES = {".py", ".ts", ".tsx", ".mts", ".js", ".jsx", ".mjs", ".cjs", ".go", ".rs", ".kt", ".java"}
DECISION = re.compile(
    r"\b(instead of|switched|chose|decided|trade-?off|tried|didn't work|failed|"
    r"rather than|went with|dropped|replaced|because|turned out|root cause)\b",
    re.IGNORECASE,
)
NUMBER = re.compile(r"\b\d+(?:[.,]\d+)?\s?(?:%|ms|s|x|of \d+|tests?|rows?|runs?)\b")


def git(repo: Path, *args: str) -> str:
    """Run a git command in the repo and return its output."""
    result = subprocess.run(["git", "-C", str(repo), *args], capture_output=True, text=True)
    return result.stdout


def tracked_files(repo: Path) -> list[str]:
    """Files git tracks, minus vendored folders (a folder below the root with its own LICENSE)."""
    files = [f for f in git(repo, "ls-files").splitlines() if f]
    vendored = {str(Path(f).parent) + "/" for f in files
                if Path(f).name.upper().startswith(("LICENSE", "LICENCE")) and "/" in f}
    return [f for f in files if not any(f.startswith(v) for v in vendored)]


def commits(repo: Path) -> list[dict]:
    """Every commit, oldest first, with how many files and lines it changed."""
    log = git(repo, "log", "--reverse", "--date=short", "--format=@@%h|%ad|%s", "--shortstat")
    out = []
    for block in log.split("@@")[1:]:
        head, _, stat = block.partition("\n")
        sha, date, subject = head.split("|", 2)
        nums = [int(n) for n in re.findall(r"(\d+) (?:files? changed|insertions?|deletions?)", stat)]
        out.append({"sha": sha, "date": date, "subject": subject, "files": nums[0] if nums else 0,
                    "lines": sum(nums[1:]) if len(nums) > 1 else 0})
    return out


def line_counts(repo: Path, files: list[str]) -> dict[str, int]:
    """Lines of code per top-level module (folder, or file at the root)."""
    counts: dict[str, int] = defaultdict(int)
    for name in files:
        path = repo / name
        if path.suffix not in CODE_SUFFIXES or not path.is_file():
            continue
        parts = Path(name).parts
        module = "/".join(parts[:2]) if len(parts) > 2 else name
        counts[module] += sum(1 for _ in path.open(errors="replace"))
    return dict(sorted(counts.items(), key=lambda kv: -kv[1]))


def python_imports(repo: Path, files: list[str]) -> list[list[str]]:
    """Edges between the repo's own Python modules, from import statements."""
    own = {Path(f).with_suffix("").as_posix().replace("/", ".") for f in files if f.endswith(".py")}
    edges = set()
    for name in files:
        if not name.endswith(".py") or name.startswith("tests/"):
            continue
        source = Path(name).with_suffix("").as_posix().replace("/", ".")
        package = source.rsplit(".", 1)[0] if "." in source else ""
        for match in re.finditer(r"^\s*(?:from|import)\s+(\.*)([\w.]*)", (repo / name).read_text(errors="replace"), re.M):
            dots, target = match.groups()
            if dots:  # relative import: resolve against this file's package
                base = package.rsplit(".", len(dots) - 1)[0] if len(dots) > 1 else package
                target = f"{base}.{target}" if target else base
            if target in own and target != source:
                edges.add((source, target))
    return sorted([list(e) for e in edges])


def count_tests(repo: Path, files: list[str]) -> int:
    """Test functions, counted from the source, not from a run."""
    pattern = re.compile(r"^\s*(?:async\s+)?def test_|^\s*(?:it|test)\(", re.M)
    return sum(len(pattern.findall((repo / f).read_text(errors="replace")))
               for f in files if "test" in f and Path(f).suffix in CODE_SUFFIXES)


def readme_facts(repo: Path) -> dict:
    """Headings and lines with numbers from the README, each with its line number."""
    readme = next((repo / n for n in ("README.md", "readme.md", "README") if (repo / n).exists()), None)
    if not readme:
        return {"headings": [], "numbers": []}
    headings, numbers = [], []
    for i, line in enumerate(readme.read_text(errors="replace").splitlines(), start=1):
        if line.startswith("#"):
            headings.append({"line": i, "text": line.lstrip("# ").strip()})
        elif NUMBER.search(line):
            numbers.append({"line": i, "text": line.strip()[:300]})
    return {"file": readme.name, "headings": headings, "numbers": numbers}


def session_records(path: Path):
    """Parsed records from one session log, skipping broken lines."""
    with path.open(encoding="utf-8", errors="replace") as handle:
        for line in handle:
            try:
                yield json.loads(line)
            except json.JSONDecodeError:
                continue


def edited_files(record: dict) -> list[str]:
    """File paths that an assistant tool call wrote to."""
    content = record.get("message", {}).get("content")
    if record.get("type") != "assistant" or not isinstance(content, list):
        return []
    paths = []
    for block in content:
        if block.get("type") == "tool_use" and block.get("name") in {"Edit", "Write", "MultiEdit"}:
            paths.append(os.path.expanduser(str(block.get("input", {}).get("file_path", ""))))
    return paths


def touches(record: dict, prefix: str) -> bool:
    """True when any assistant tool call in this record works inside the repo (edit, shell, read)."""
    content = record.get("message", {}).get("content")
    if record.get("type") != "assistant" or not isinstance(content, list):
        return False
    home = str(Path.home())
    spellings = {prefix.rstrip("/"), prefix.rstrip("/").replace(home, "~", 1), prefix.rstrip("/").replace(home, "$HOME", 1)}
    return any(block.get("type") == "tool_use" and any(p in json.dumps(block.get("input", {})) for p in spellings)
               for block in content)


def assistant_text(record: dict) -> str:
    """Visible assistant text in one record."""
    content = record.get("message", {}).get("content")
    if record.get("type") != "assistant" or not isinstance(content, list):
        return ""
    return "\n".join(b.get("text", "") for b in content if b.get("type") == "text")


NEAR_EDIT = 40  # records either side of an edit to this repo that count as working on it


def relevant_indexes(records: list[dict], prefix: str, repo_name: str) -> set[int]:
    """Records close to tool calls inside this repo, or that name the repo.

    A long general session may work on a repo between unrelated tasks; only the
    stretches around that work are about this repo. A session still has to edit
    the repo at least once to count as a build session (see build_sessions).
    """
    work = [i for i, r in enumerate(records) if touches(r, prefix)]
    keep = {j for i in work for j in range(i - NEAR_EDIT, i + NEAR_EDIT + 1)}
    keep |= {i for i, r in enumerate(records) if repo_name in assistant_text(r)}
    return keep


def build_sessions(repo: Path) -> list[dict]:
    """Sessions that edited files in this repo, with decision sentences from the parts about it."""
    prefix, repo_name = str(repo.resolve()) + "/", repo.resolve().name
    found = []
    for path in sorted(SESSION_ROOT.glob("*/*.jsonl")):
        records = list(session_records(path))
        edits = sum(1 for r in records for f in edited_files(r) if f.startswith(prefix))
        if edits == 0:
            continue
        keep = relevant_indexes(records, prefix, repo_name)
        decisions, seen = [], set()
        for index, record in enumerate(records):
            if index not in keep:
                continue
            for sentence in re.split(r"(?<=[.!?])\s+|\n+", assistant_text(record)):
                sentence = sentence.strip(" -*>")
                if 40 <= len(sentence) <= 300 and DECISION.search(sentence) and sentence not in seen:
                    seen.add(sentence)
                    decisions.append({"time": (record.get("timestamp") or "")[:16], "text": sentence})
        found.append({"session": path.stem, "edits": edits, "decisions": decisions})
    return sorted(found, key=lambda s: -s["edits"])


def collect(repo: Path) -> dict:
    """All facts for one repo."""
    files = tracked_files(repo)
    return {
        "repo": repo.resolve().name,
        "files": len(files),
        "languages": dict(Counter(Path(f).suffix for f in files if Path(f).suffix in CODE_SUFFIXES)),
        "modules": line_counts(repo, files),
        "imports": python_imports(repo, files),
        "tests": count_tests(repo, files),
        "commits": commits(repo),
        "readme": readme_facts(repo),
        "sessions": build_sessions(repo),
    }


def main() -> None:
    repo, out = Path(sys.argv[1]), Path(sys.argv[2])
    facts = collect(repo)
    out.write_text(json.dumps(facts, indent=2, ensure_ascii=False))
    decisions = sum(len(s["decisions"]) for s in facts["sessions"])
    print(f"{facts['repo']}: {facts['files']} files, {facts['tests']} tests, {len(facts['commits'])} commits, "
          f"{len(facts['sessions'])} build sessions, {decisions} decision sentences -> {out}")


if __name__ == "__main__":
    main()
