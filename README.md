# /deepdive

**Your repo, as a 10-minute project deep dive for a technical interview.**

[![The cover slide /deepdive made for auditfix](docs/assets/hero.png)](https://vishalbanwari.tech/deepdive/)

Many technical interviews have a round where you present a past project for about ten minutes and the panel drills in. `/deepdive` builds that presentation from the repo you are standing in: graphic slides, real shots of the product running, speaker notes, and a sheet of the hard questions with honest answers. Every number on a slide points to the file, commit or run it came from.

**See two real decks it made:** [vishalbanwari.tech/deepdive](https://vishalbanwari.tech/deepdive/)

## Install

In Claude Code:

```
/plugin marketplace add vishalbanwari26/deepdive
/plugin install deepdive@deepdive
```

Then open a project and run `/deepdive`.

Other agents that read skills:

```bash
npx skills add https://github.com/vishalbanwari26/deepdive --skill deepdive
```

Or copy `skills/deepdive/` into your agent's skills folder.

**Needs:** Python 3.10+ and git. For screenshots of a web interface, also Node 22+ and Google Chrome.

## What you get

| | |
|---|---|
| `deepdive/deck.html` | Eight slides that take ten minutes, plus an appendix for follow-ups. One self-contained file: arrow keys move, `N` shows the speaker notes, and a clock times you. Print it to PDF to send. |
| `deepdive/qa.md` | The questions a panel is likely to ask, the hard ones included, each with an honest answer and its source. |
| `deepdive/captures/`, `deepdive/img/` | The product output and screenshots the slides use. |

The eight slides: what it does, the problem, the architecture, the product doing its job, the hardest case, the decisions, the results, and the limits.

![The pr-to-po cover slide, in pr-to-po's own colours and fonts](docs/assets/slide-pr-to-po.png)

## How it works

1. **Collect.** `collect.py` reads the module sizes, imports between modules, tests, commits, the README lines that contain numbers, and the decision sentences from the local agent sessions that edited the repo.
2. **Capture.** `capture.py` runs the product and saves exactly what it printed. For a web interface, `shoot.mjs` drives headless Chrome and saves one element at 2x, after clicking into the state that matters, and `theme.mjs` reads its look.
3. **Write.** One graphic per slide, titles of ten words or fewer, the story in the speaker notes. The deck wears the product's own look: `theme.mjs` reads the colours and fonts the running product renders, and its accent marks only the checks that stopped something. A CLI or library with no interface gets a clean house style.
4. **Check.** `render.py` refuses a slide with no source or no notes, a title over ten words, or main slides that run over the slot.

## Rules it keeps

- **A number without a source does not go on a slide.** If the README and the test run disagree, it tells you, and uses the number it can verify. On auditfix it found the README giving 176 tests in two places and 189 in a third.
- **Product output is captured, never typed.** Long lines are cut at the panel edge, never rewritten.
- **The limits slide is not optional.** A deck with no weaknesses reads as a sales pitch, and panels ask anyway.

## What stays on your machine

Everything. The scripts read your repo and your local session logs and write files next to them. Only the parts of a session where the agent worked inside this repo are read, so another project discussed in the same session stays out of the deck. `facts.json` holds those sentences and is gitignored here; keep it out of your own commits too.

## Examples

auditfix is a CLI, so it uses the house style. pr-to-po and loadshift wear their own products' colours and fonts.


| Repo | Deck | Questions |
|---|---|---|
| [auditfix](https://github.com/vishalbanwari26/auditfix): an agent that proposes database fixes and proves them first | [examples/auditfix/deck.html](examples/auditfix/deck.html) | [qa.md](examples/auditfix/qa.md) |
| [pr-to-po](https://github.com/vishalbanwari26/pr-to-po): purchase requests to checked purchase orders | [examples/pr-to-po/deck.html](examples/pr-to-po/deck.html) | [qa.md](examples/pr-to-po/qa.md) |
| [loadshift](https://github.com/vishalbanwari26/loadshift): cheapest hours for a flexible load, made by a fresh install on a repo the skill had never seen | [examples/loadshift/deck.html](examples/loadshift/deck.html) | [qa.md](examples/loadshift/qa.md) |

## Layout

```
.claude-plugin/          plugin and marketplace manifests
skills/deepdive/
  SKILL.md               the steps the agent follows
  scripts/collect.py     facts from git, files, README and sessions
  scripts/capture.py     run a command, save its exact output
  scripts/shoot.mjs      2x element screenshots with headless Chrome
  scripts/theme.mjs      read a running product's colours and fonts
  scripts/cdp.mjs        the small Chrome DevTools client both use
  scripts/render.py      check the deck, embed captures and images
  scripts/template.html  the slide renderer
examples/                three decks with their inputs and themes
docs/                    the landing page
```

## Licence

MIT
