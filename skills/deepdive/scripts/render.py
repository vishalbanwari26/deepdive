"""Render a deck.json into one self-contained HTML file.

Usage: python3 render.py DECK_JSON OUT_HTML

Checks the deck before rendering: every slide needs a known kind, a title (the
cover needs a name instead), speaker notes, and a source on every main slide.
Captured output and images are read from files next to the deck and embedded,
so the HTML works offline as one file.
"""

import base64
import html
import json
import mimetypes
import sys
from pathlib import Path

TEMPLATE = Path(__file__).with_name("template.html")
KINDS = {"figures", "pipelines", "terms", "schematic", "trace", "chronology", "estimates", "terminal", "screenshot", "cover"}
MAX_TITLE_WORDS = 10


def problems(deck: dict) -> list[str]:
    """Reasons the deck is not ready, empty when it is."""
    found = []
    for i, slide in enumerate(deck.get("slides", []), start=1):
        kind = slide.get("kind")
        if kind not in KINDS:
            found.append(f"slide {i}: unknown kind {kind!r}")
        if kind == "cover":
            if not slide.get("name"):
                found.append(f"slide {i}: cover has no name")
        elif not slide.get("title"):
            found.append(f"slide {i}: no title")
        elif len(slide["title"].split()) > MAX_TITLE_WORDS:
            found.append(f"slide {i}: title has {len(slide['title'].split())} words, keep it to {MAX_TITLE_WORDS}")
        if not slide.get("notes"):
            found.append(f"slide {i}: no speaker notes")
        if not slide.get("appendix") and not slide.get("sources"):
            found.append(f"slide {i}: no source for its claims")
    main_minutes = sum(s.get("minutes", 0) for s in deck.get("slides", []) if not s.get("appendix"))
    if main_minutes > 12:
        found.append(f"main slides add up to {main_minutes} minutes, over the 10-minute slot")
    return found


def embed_shot(shot: dict, base: Path) -> None:
    """Replace a shot's file reference with its content: a capture's text or an image's data URI."""
    if "capture" in shot:
        capture = json.loads((base / shot.pop("capture")).read_text())
        shot.setdefault("command", capture["command"])
        shot["output"] = capture["output"]
    if "image" in shot:
        path = base / shot.pop("image")
        mime = mimetypes.guess_type(path.name)[0] or "image/png"
        shot["src"] = f"data:{mime};base64,{base64.b64encode(path.read_bytes()).decode()}"


def embed(deck: dict, base: Path) -> dict:
    """Inline the theme and every capture and image the deck refers to."""
    if isinstance(deck.get("theme"), str):
        deck["theme"] = json.loads((base / deck["theme"]).read_text())
    for slide in deck["slides"]:
        if slide.get("kind") in ("terminal", "screenshot"):
            embed_shot(slide, base)
        if slide.get("kind") == "cover" and slide.get("shot"):
            embed_shot(slide["shot"], base)
    return deck


def render(deck: dict) -> str:
    """The template with the deck data and title filled in."""
    data = json.dumps(deck, ensure_ascii=False).replace("</", "<\\/")
    return (TEMPLATE.read_text()
            .replace("__TITLE__", html.escape(deck.get("title", "Deep dive")))
            .replace("__DECK__", data))


def main() -> None:
    deck_path = Path(sys.argv[1])
    deck = json.loads(deck_path.read_text())
    issues = problems(deck)
    for issue in issues:
        print("problem:", issue)
    if issues:
        sys.exit(1)
    out = Path(sys.argv[2])
    out.write_text(render(embed(deck, deck_path.parent)))
    main_slides = [s for s in deck["slides"] if not s.get("appendix")]
    print(f"{len(main_slides)} main slides, {len(deck['slides']) - len(main_slides)} appendix, "
          f"{sum(s.get('minutes', 0) for s in main_slides)} min -> {out}")


if __name__ == "__main__":
    main()
