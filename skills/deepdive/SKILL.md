---
name: deepdive
description: Turn the current repo into a 10-minute project deep-dive presentation for a technical interview, mostly graphics, with speaker notes, an appendix for drill-down questions and a Q&A sheet. Every number is sourced from the repo, its git history or the agent sessions that built it. Use when the user runs /deepdive or asks for a project presentation, a deep-dive deck, or slides to present a past project in an interview.
---

# deepdive

`$SKILL_DIR` below is this skill's base directory, which is shown when the
skill loads. The scripts need Python 3.10+, git, and for web screenshots Node
22+ and Google Chrome. Everything runs locally; nothing is uploaded.

The project deep dive is a standard technical interview round: the candidate
presents one past project for 8 to 12 minutes, then the panel drills in. This
skill builds that presentation from the repo the user is standing in.

Four rules decide everything else:

1. **One graphic per slide, almost no words on it.** The words go in the
   speaker notes. A title is at most 10 words and states the point. A step
   or term is at most 4 words; a line of supporting text at most 8.
   If a slide still needs a paragraph, it is two slides or it is notes.
2. **Show the product.** At least three slides carry a real product shot:
   output captured from a real run, or a screenshot of the real interface.
3. **Every number has a source** (a file and line, a commit, or a session).
   If a claim cannot be sourced, it does not go on a slide. Being caught on an
   unsupported claim ends a deep-dive interview.
4. **Show judgement, not just the build.** Panels probe decisions, dead ends
   and limits. A deck without a limit slide reads as a sales pitch.

## Steps

### 1. Collect facts

```bash
python3 "$SKILL_DIR/scripts/collect.py" . deepdive/facts.json
```

This writes the module sizes, import edges, test count, every commit, the
README lines that contain numbers, and the decision sentences from the local
agent sessions that edited this repo. Then read the README and the files that
`imports` shows at the centre of the graph. Do not invent structure the code
does not have.

The collector only keeps session text from the stretches where the agent
worked inside this repo, because long sessions mix projects. Still read every
decision sentence before using it, and never put anything from a session on a
slide that is not about this project (salary, other applications, personal
details).

**Check the facts for conflicts before writing anything.** If the README says
one test count and the source says another, or two numbers disagree, tell the
user and use the number you can verify. A panel will notice.

### 2. Capture the product

Find what the product looks like when it runs: a demo script, a CLI, an API
response, a saved result file, or the web UI. Capture real output, never
typed-up output:

```bash
python3 "$SKILL_DIR/scripts/capture.py" . deepdive/captures/demo.json -- 'python -m examples.demo'
```

For a web interface, start it locally and shoot one element at a time at 2x:

```bash
node "$SKILL_DIR/scripts/shoot.mjs" http://localhost:3000/ '#results' deepdive/img/results.png \
  --click 'button[data-id="42"]' --maxHeight 640
```

It hides sticky headers, clicks first if asked (to show the app mid-task), and
crops tall elements. Prefer the moment the product does its job (a result, a
refusal, a before and after) over a home screen. Check every image before
using it: a shot that is mostly page background or mostly empty is cropped
to the wrong element.

**Take the product's look.** The deck should look like it belongs to the
product, not to this tool. With the product running:

```bash
node "$SKILL_DIR/scripts/theme.mjs" http://localhost:3000/ deepdive/theme.json
```

It measures what the page renders (background, text, muted text, rules, panel
colour, the one accent the product uses most, and its fonts) and writes a
theme. Add `"theme": "theme.json"` to deck.json. The product's accent then
takes the place of the gate colour, so it still marks only checks and each
slide's point. It reads the dark scheme by default (`--scheme light` for the
light one); take screenshots in the same scheme so they match. A product with
no interface (a library, a CLI) has no look to borrow: leave `theme` out and
the deck uses the house style.

### 3. Ask one question

Ask the user only what the repo cannot tell you: who the audience is (the
company or role), and whether they want the deck to lean on the engineering or
on the outcome. Skip the question if they already said.

### 4. Write deepdive/deck.json

Use this slide order. Minutes are speaking time and must add up to 10 or less.

| # | kind | What it shows | min |
|---|---|---|---|
| 1 | `cover` | Name, one line, two figures, and a product shot | 1 |
| 2 | `pipelines` | The problem: the usual process next to this one | 1 |
| 3 | `schematic` | The real modules, from `imports`, with gates marked | 2 |
| 4 | `terminal` or `screenshot` | The product doing its job, from a real run | 1 |
| 5 | `terminal` + `steps` | The hard part: one real run, with a stage track | 1.5 |
| 6 | `chronology` | Decisions, titles only, from commits and sessions (use `terms` instead when the project was built in a day) | 1.5 |
| 7 | `estimates` | Results with intervals (or a screenshot of the result, if the product shows it) | 1 |
| 8 | `terms` | Limits, each with a short reason | 1 |

Then 2 to 4 appendix slides (`"appendix": true`) for the follow-ups the panel
is most likely to ask, using any kind.

The deck object is `{"title", "theme", "slides": [...]}`. Each slide object:

```json
{"kind": "figures", "section": "What it does", "title": "One sentence that states the point",
 "minutes": 1, "sources": ["README.md:43", "examples/live_runs.json"],
 "notes": "What the speaker says, in first person, 60 to 120 words.", ...kind fields}
```

`section` is a short sentence-case name shown in the margin under the slide
number. Kind fields:

- `cover`: `name`, `line` (one sentence), `figures: [{value, label, em}]` (two), `shot` (a product shot, below).
- `screenshot`: the same fields as `terminal`, for an `image`.
- `terminal`: a product shot: `capture` (path to a capture file) or `image` (path to a screenshot), plus
  `highlight` (regex for the words that matter, shown in amber), `dim` (regex for lines to mute),
  `size` (font px), `cols` (cut longer lines at the panel edge), `hideCommand`, and optional
  `steps` for a compact stage track under the panel (same fields as `trace`).
- `figures`: `items: [{value, label, em}]`. The first item is the lead. At most three.
- `pipelines`: `lanes: [{label, muted, steps: [{text, gate}]}]`. Two lanes; mark the weak one `muted`. 3 to 5 steps each.
- `terms`: `items: [{term, text, em}]`, 3 to 6 rows. Term at most 4 words, text one sentence.
- `schematic`: `nodes: [{id, label, sub, col, row, gate}]`, `edges: [[from, to, label]]`. 3 to 5 columns, at most 3 rows, at most 12 nodes. Keep `sub` under 26 characters. An edge back to an earlier row in the same column is drawn as the dashed amber retry loop, so use one only for a real retry or feedback path; draw "tested by" or "reads" links forwards. Leave labels off edges that cross between columns.
- `trace`: `steps: [{stage, result | caught + by, text, final}]`, 4 to 5 steps; optional `caption`.
- `chronology`: `events: [{date, title, em}]`, 4 to 5 events, in date order. Titles only; the why goes in notes.
- `estimates`: `rows: [{label, sub, value, lo, hi, em}]`, values in percent.

**The one colour is amber, and it means a gate or the slide's point.** Use
`gate` for checks that stopped something, and `em` on at most one item per
slide. Everything else stays ink on slate. Do not add colours for good and
bad; the geometry says that (a gate bar stops a line, a dot continues it).

Write the notes in the user's voice, short declarative sentences, no slogans.
Mention when the agent wrote code the user directed: say "I built" only for
what the user did, and "I had the agent write X and checked it by Y" otherwise.

### 5. Render and check

```bash
python3 "$SKILL_DIR/scripts/render.py" deepdive/deck.json deepdive/deck.html
```

The renderer refuses a deck with a slide that has no source, no notes, or an
unknown kind, and warns when the main slides run over the slot. Open the HTML
in a browser and look at every slide. Fix any text that overflows its box by
shortening it, never by shrinking the font.

### 6. Write deepdive/qa.md

Eight to twelve likely follow-up questions. For each: the honest answer in two
or three sentences, and the file, commit or session it rests on. Include at
least two hard ones about limits or things that went wrong.

### 7. Hand over

Tell the user the file paths, the total speaking time, and any conflicts you
found in step 1. Keys in the deck: arrow keys move, N shows the notes, the
clock in the corner times the talk. Print to PDF for a copy to send.
