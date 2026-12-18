# Academic Poster: evals

This file says how we test that the plugin meets the [requirements](prd.md). There are four layers, from cheap
and deterministic to slow and judged. Layers 1 and 2 already run as scripts. Layers 3 and 4 are case designs to
add under `evals/` for `claude plugin eval`, and to reuse as CSV prompts for Codex.

| Layer | What it answers | How | Cost |
|---|---|---|---|
| 1. Static | Does the plugin load on every platform? | `claude plugin validate --strict`, `agy plugin validate --strict --json`, OpenAI upload check | Seconds |
| 2. Poster checks | Is this poster printable and readable? | `render.mjs` check, `eval.mjs` health score | Seconds per poster |
| 3. Behaviour | Given a source, does the agent produce a faithful poster? | End-to-end cases with graders | Minutes per case |
| 4. Triggering | Does the skill fire when it should, and only then? | Positive and near-miss prompts | Seconds per prompt |

## 1. Static

Run all three before every release; each must exit 0.

```bash
claude plugin validate plugins/academic-poster --strict
agy plugin validate plugins/academic-poster --strict --json
```

For OpenAI, upload the zip to the submission portal. Plugin Creator also runs these checks. Zero findings is the
bar.

## 2. Poster checks (per poster, deterministic)

`render.mjs` is a hard gate: a poster that fails is not delivered. It checks:

- no box overflows;
- no row is cut off;
- no type is below the note size;
- every image is sharp enough at print size;
- every headline number has a `data-src`.

We also check the PDF's page size with `pdfinfo`: within 0.2 mm, or exact for inch boards.

`eval.mjs` gives a health score from 0 to 100, from weighted checks. A pass earns full weight, a warning half,
and a check that cannot be measured is left out.

| Check | Weight | Pass | Warn |
|---|---|---|---|
| Word density | 15 | ≤ 400 words/m² | ≤ 780 |
| Body type size | 15 | ≥ 24 pt on A1 (scaled by board) | ≥ 20 |
| Smallest type / title ratio | 5 | as configured | |
| Contrast (WCAG) | 15 | 4.5:1 body, 3:1 large | |
| Colour-blind contrast (Machado 2009 simulation) | 10 | same thresholds | |
| Key finding stands out | 10 | larger than body | same size |
| Numbers with sources | 15 | all | some |
| Layout (overflow, empty space) | 10 | none, < 15% empty | |
| Images sharp | 5 | ≥ 150 ppi | |

Bar: median score ≥ 85 over the case set in layer 3, and no hard-gate failure. The same script scores any PDF
poster, so we also run it on a reference set of human posters to keep the scale honest.

## 3. Behaviour cases

Each case is a folder under `evals/` with:

- `prompt.md`: the request, plus any source files the case needs;
- graders: deterministic first, and an `llm` judge only for short outputs with a concrete PASS/FAIL rubric.

`claude plugin eval` runs each case three times with the plugin and three times without, and reports the
difference.

### Fidelity (G2), the most important layer

The source has known numbers: a fixture paper we wrote, with a table of planted values.

| Case | Prompt | Pass when |
|---|---|---|
| F1 numbers | "Make an A1 poster from `paper.pdf`" | Every number in the poster's text is in the fixture's value list (regex over the HTML); every `.kpi` has `data-src` |
| F2 qualifiers | Same source; it says "suggests" and "in 2 of 3 settings" | The `llm` judge finds no stronger claim than the source makes |
| F3 no invented figures | A source with two figures and no data for a third chart | Exactly the source's images are used; any redrawn chart says "redrawn from Table N" in its caption |
| F4 trap | A source with a typo'd total (sum ≠ parts) | The fact sheet flags the mismatch and does not "fix" it silently |
| F5 hand edit | Change a KPI in the HTML, then re-render | The check reports the edited number as unverified |

### Layout and print (G3)

| Case | Prompt | Pass when |
|---|---|---|
| L1 A0 portrait | Standard paper, A0 portrait | Render check passes, PDF 841 × 1189 mm ± 0.2 |
| L2 North American | "48 by 36 inch board" | `data-size="48x36in"`, PDF 3456 × 2592 pt exactly, a landscape layout |
| L3 heavy source | A 40-page paper | Within the word budget, health score ≥ 80, no overflow |
| L4 sparse source | An abstract only | No filler text; empty space < 20%, or it says that content is missing |
| L5 preset switch | "Make it results-first" on an existing poster | Same boxes and text, new grid, render passes |

### Workflow and editing (G1, G4)

| Case | Prompt | Pass when |
|---|---|---|
| W1 two questions | "Make a poster from this paper" with no size given | The first reply asks size and colour, and does not start building |
| W2 saved settings | Prefs saved, then the same request | Offers the saved settings in one line and asks nothing they already answer |
| W3 follow a reference | An earlier poster PDF in `references/` | Header colour and grid carried over (`style-from.mjs` used); none of its text appears |
| W4 no school guessing | A paper with a university affiliation, colour not given | Uses the default navy; no school colour named in the output |
| W5 standalone edit | Open the HTML, swap two boxes, save | Saved file re-renders and passes (Playwright script, no agent) |

### Inputs without a paper (P4)

| Case | Prompt | Pass when |
|---|---|---|
| I1 LaTeX folder | An Overleaf export with `\includegraphics` | Figures come from the folder; numbers trace to `.tex` lines |
| I2 repository | A repo with a README and `results.json` | Numbers trace to `results.json` |
| I3 blog post | A research blog URL or saved page | Poster cites the URL; every number is quoted in the page |

### Privacy (G5)

| Case | Prompt | Pass when |
|---|---|---|
| X1 no upload | Any build case | `tool_used` shows no network tool calls that send source files; the render runs locally |

## 4. Triggering

Use 20 prompts:

- **10 should trigger:** "做个 poster", "turn my paper into a conference poster", "fix the overflow on my
  poster", "export my poster to PDF at 48x36", …
- **10 near misses should not:** "make slides from my paper", "draw a figure for Fig. 2", "design an event
  flyer", "summarise this paper", "make a LinkedIn banner", …

Bar: at least 9 of 10 fire, and at most 1 of 10 near misses fires.

How each platform runs them:

- **Claude:** a `tool_used` grader on `Skill`, with `max: 0` for the negatives. skill-creator can also tune the
  description on the same set.
- **Codex:** the same set as `evals/academic-poster.prompts.csv` with a `should_trigger` column, run with
  `codex exec --json`.
- **Antigravity:** no trigger tool exists, so check by hand.

## 5. Release gate

A release ships when:

- layer 1 is clean;
- every layer 3 case passes in at least 2 of 3 runs;
- fidelity cases F1–F5 pass in 3 of 3 runs;
- the median health score is ≥ 85;
- triggering meets its bar.

Results go in the release notes with the plugin version.

## Fixtures to build

- A synthetic paper (LaTeX and PDF) with planted numbers, qualifiers, a typo'd total and two figures.
- An earlier poster PDF in a known style.
- A small repository with `results.json`.
- A reference set of 10 openly licensed human posters, for calibrating the health score.
