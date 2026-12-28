# Academic Poster

Turn papers, drafts, figures, and research in progress into editable, print-ready academic posters.

Researchers often work with unpublished results, preliminary findings, and materials that cannot be shared
publicly. This open-source plugin for Claude Code and OpenAI Codex supports local rendering, source traceability, and
offline editing, with no additional API keys or hosted backend.

[Security](SECURITY.md) · [Privacy](PRIVACY.md) · [Installation](#install) · [Examples](examples/bioevidencebench/) · [MIT License](LICENSE)

![Eight looks of the same checked BioEvidenceBench poster](docs/images/looks.png)

<sub>Eight looks of the author's own BioEvidenceBench poster (A1 portrait, 34 numbers traced to the source). One command builds styles, palettes and grids of the same checked content; pick one by letter. The poster, its sources and its reports are in [examples/bioevidencebench](examples/bioevidencebench/).</sub>

```text
# From research in progress
Build an A1 poster from this repo's README, results/ and figures/

# From a paper
Make a NeurIPS 2026 poster from paper.pdf

# From a LaTeX project
Build a 48x36in poster from ./overleaf-src with 3mm bleed
```

Local rendering does not make the whole session offline: whatever you share in a conversation is still seen by
the agent's model. See [PRIVACY.md](PRIVACY.md).

**How it works:** ask for the board size and colour first → trace numbers and figures back to your source files → show three narrative drafts and up to a dozen looks side by side → export an exact-size PDF alongside an editable HTML file.

## What it takes care of

**1. Numbers that drift from the paper.** The plugin traces numerical findings back to source files and flags
missing or inconsistent evidence. Where a script cannot judge, the report lists the item for the author to
confirm.

![Numbers traced to their sources](docs/images/numbers.png)

**2. Figures with no provenance.** Figures come from the work itself (LaTeX, PDF or workspace files) at print
resolution, each recorded with its source, page, crop box and SHA-256.

![Figures come from the work, with a record of where](docs/images/figures.png)

**3. Clipped text, squeezed figures, the wrong print size.** The poster is laid out and measured in a real
browser, and the PDF is read back to check its exact page size.

![Laid out and measured in a real browser](docs/images/layout.png)

**4. "Looks done" without being checked.** Quality and verification coverage are always reported apart; a
check that could not run is never counted as a pass. Optional checks, such as decoding the QR code, are listed on their own and do
not count towards coverage.

![Honest about what was checked](docs/images/verdict.png)

**5. Every venue has its own board.** Pick a common size by name (`A0`, `A1` or `A2`, portrait or landscape),
use a venue's board from the table below, or give any custom size such as `--size 140x90cm` or `48x36in`. The
same checked poster is laid out again for that board, with optional `--bleed 3mm`, and printed at its exact
physical size.

![One poster, every board](docs/images/sizes.png)

## Stays editable in any browser

The delivered `poster.html` carries a screen-only toolbar: edit text inline, swap panels, drag the yellow
dividers, switch presets or styles, pick a colour (keeping 4.5:1 title contrast), undo, save and print. It
needs only its `fig/` folder beside it; `--portable` also writes a single file with the images inside. If you
edit a traced number by hand, it is underlined and reported as user-modified. Update its record and run
`claims.mjs --accept-edits`: the mark clears only when the new value agrees with the source.

![Offline browser editing toolbar with hand-edit check](docs/images/edit.png)

## Install

**Claude Code**

```text
/plugin marketplace add dekunsun/academic-poster
/plugin install academic-poster@academic-poster
```

Or, from a clone of this repository, `claude --plugin-dir plugins/academic-poster`. The skill is
`academic-poster:academic-poster`; asking for a poster is enough to start it.

**OpenAI Codex**

```bash
codex plugin marketplace add dekunsun/academic-poster
codex plugin add academic-poster@academic-poster
```

Codex runs commands in its own sandbox, which usually stops the browser from starting. When the agent asks,
allow the render command to run outside it; the plugin still needs Chromium's own sandbox (see
[SECURITY.md](SECURITY.md#browser-controls)).

Only `plugins/academic-poster/` is installed; the rest of this repository is not.

### Prerequisites

| Need | For |
|---|---|
| Node.js 18 or later | Every script. No npm packages are installed by the plugin. |
| Playwright with Chromium | Layout checks, the PDF and the preview, with Chromium's sandbox on. Without a browser, or when the sandbox cannot start, the poster HTML is kept, the layout checks do not run, and the result is reported as `NOT_VERIFIED`. |
| Poppler (`pdftotext`, `pdftoppm`, `pdftocairo`) | Reading PDF inputs: text, page images and figure crops. Not needed when the input is LaTeX, text or image files. |

Install Playwright once, in the folder the plugin looks in. `jsqr` and `pngjs` are optional and read QR codes:

```bash
npm install --prefix ~/.academic-poster playwright jsqr pngjs
npm exec --prefix ~/.academic-poster -- playwright install chromium
```

Since 1.5.1 a copy of Playwright in your project or beside the poster is not used.

No additional API keys, accounts or developer-operated services.

## Repository

| Path | Contents |
|---|---|
| `plugins/academic-poster/` | The plugin: the only part that is installed |
| `examples/bioevidencebench/` | A poster built with the plugin, with its sources, evidence records and reports |
| `evals/` | The offline test suite and its fixtures; run on every push by [CI](.github/workflows/ci.yml) |
| `docs/images/` | The pictures on this page |
| `docs/` | How the plugin packages for [Claude Code and Codex](docs/platforms.md), the [submission sheet](docs/submission.md) and the [product requirements](docs/prd.md) |
| `academic-poster-benchmark-v1/` | A benchmark for this and other poster skills: invented studies with ground truth, graders, runner, results |
| `scripts/package-openai.py` | Builds and checks the ZIP for the OpenAI plugin directory |

**Status:** version 1.5.2. It started from the Antigravity edition's 1.0.2 and differs from it as
[docs/platforms.md](docs/platforms.md) lists. The test suite runs on Ubuntu with Node.js 22, Chromium and
Poppler. Changes: [CHANGELOG.md](CHANGELOG.md). Agent runs are documented for Claude Code with 1.4.0
([benchmark report](docs/benchmark/REPORT.md)). What has been checked at this version is in the
[submission sheet](docs/submission.md). Posters made in Codex, and macOS and Windows test results, are not yet documented.

## Known limits

Found by running the skill on 30 conference papers and 6 code repositories at three board sizes. Every run
ended with a usable poster; these needed a person's or the agent's hand.

- **Figures from a PDF.** Automatic crops are right for most figures and wrong for some: a figure that text
  wraps around can be missed, and a crop can keep the rule of a table above it. Open each crop before using it.
- **Automatic layout.** A layout that already fits is kept unless a new one gains at least 1% of the page, so
  laying a poster out again does not change it. A wide figure can still be given a narrow column. When a
  figure comes out small, set the rows and columns and render with `--layout keep`.
- **Presets move panels.** `story`, `results-first`, `hero` and `side-by-side` change the panel order unless
  `--keep-order` is given; with it, panels keep their order but can still be regrouped into different bands, and
  more posters fail to fit. The render says when the order changed.
- **Tables from a PDF.** `tables.mjs` writes each table it finds as rows of cells, and names the ones it leaves
  out (about a fifth in the test papers, mostly tables beside running text). A cell whose text wraps comes out
  as extra rows. Read the row against the page before quoting it.
- **Empty space.** The render measures blank blocks inside panels and advises when one is 3% of the page or
  they total 6%. Those two thresholds are a first setting, not calibrated, and on a dense poster a blank block
  can go unreported. Look at the preview.
- **Changing orientation.** Re-laying a portrait poster out on a landscape board, or the reverse, often leaves
  more than 12% of the page empty; regrid by hand.
- **Numbers.** Checks compare what is written. They do not catch a paper that disagrees with itself, a number
  spelled as a word, a value read from the wrong row, or a number joined to a unit that is also a name (`7T`,
  `10m`): write `7 T`. Tracing a number does not check the statement around it. An untagged number that passes only because a claim
  has the same value is listed for a person to check, not failed.
- **`PRINT_READY`** means the checks passed on the exported PDF. It is not a judgement that the poster reads
  well: look at the preview.

## Security, privacy and terms

- **Security:** what runs, what it reads and writes, network, untrusted input, and what the checks guarantee.
  See [SECURITY.md](SECURITY.md).
- **Privacy:** the plugin collects no data and has no backend; rendering blocks web requests. See [PRIVACY.md](PRIVACY.md) and
  [TERMS.md](TERMS.md).
- **Independence:** Academic Poster is an independent project, not affiliated with or endorsed by Anthropic or
  OpenAI.

## Licence

MIT. See [LICENSE](LICENSE).
