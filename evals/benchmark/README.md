# Rendering benchmark and stress experiments

Scripts in this folder render posters with the plugin's own `render.mjs` and record what was measured. They
call no model and need no network. They are the repository side of the benchmark: the portable package is
`academic-poster-benchmark-v1/`, and two of its files are used here:

- `academic-poster-benchmark-v1/tools/build-reference.mjs` builds a poster from a case's reference content,
  with the skill's template, without an agent;
- `academic-poster-benchmark-v1/graders/artifact.mjs` checks a delivered `poster.html` and `poster.pdf`
  without a browser.

## Requirements

- Node.js 22.
- Playwright with Chromium where `render.mjs` can find it. In this repository that is `evals/node_modules`
  (`cd evals && npm install`); the scripts start `render.mjs` from `evals/`.
- Poppler (`pdfinfo`, `pdffonts`, `pdftotext`, `pdftoppm`) for the PDF checks and the previews. Without it
  those fields are `null` or `NOT_VERIFIED`.
- Chromium's sandbox. When the process is root, `render.mjs` renders nothing unless `--allow-unsandboxed` is
  given; every script here passes that flag through and records it in `execution_environment.browser_sandbox`.

## Commands

Run from the repository root.

```bash
# Rendering benchmark: every "render" scenario of the package's scenarios.jsonl
node evals/benchmark/render-bench.mjs --out results/render.jsonl

# Options
#   --cases ml-01,bio-02     only these cases
#   --boards A0-portrait     only these boards
#   --limit N                first N scenarios
#   --jobs N                 renders at a time (default 4)
#   --repeat 3               render each poster three times in a row (layout stability)
#   --keep <dir>             keep the folders of failed scenarios, and PNG previews of every tenth scenario
#   --matrix                 ignore scenarios.jsonl and use the built-in matrix (below)
#   --no-probe               skip the independent DOM measurements
#   --scenarios <file>       another scenario file
#   --package <dir>          another copy of the benchmark package (or a folder with only reference/ and cases/)
#   --skill <dir>            another copy of the skill
#   --work <dir>             where temporary posters are built (default: beside --out; removed at the end)
#   --allow-unsandboxed      passed to render.mjs

# Stress experiments: each writes <dir>/<name>.jsonl and prints a table
node evals/benchmark/stress-wide.mjs    --out results/stress     # one very wide figure
node evals/benchmark/stress-table.mjs   --out results/stress     # tables of 3 to 8 columns
node evals/benchmark/stress-title.mjs   --out results/stress     # long titles, many authors and affiliations
node evals/benchmark/stress-density.mjs --out results/stress     # 200 to 1300 words per square metre
#   --jobs N  --limit N  --keep <dir> (PNG previews)  --allow-unsandboxed  --skill <dir>  --package <dir>

# The two package tools on their own
node academic-poster-benchmark-v1/tools/build-reference.mjs --case ml-01 \
     --skill plugins/academic-poster/skills/academic-poster --out /path/to/out --board A0-portrait --columns 2 --claims
node academic-poster-benchmark-v1/graders/artifact.mjs --out /path/to/out/ml-01 --board A0-portrait --json
```

Keep results, PDFs and previews out of the repository unless a small, final result file is meant to be
committed.

## What one scenario does (`render-bench.mjs`)

1. `build-reference.mjs` writes `poster.html` and `fig/` for the case, on the scenario's board, with the
   panels in bands of `columns` panels.
2. `render.mjs poster.html --size <board> --draft --json` lays it out, writes `poster.pdf` and reports its
   checks. `--draft` only keeps the usual file names when a check fails; it changes no check.
3. `graders/artifact.mjs` checks the HTML and the PDF.
4. The DOM probe opens the written `poster.html` in a page of the board's size and measures it without the
   poster script's own checks.
5. With `--repeat N`, `render.mjs` runs again on the poster it has just rewritten, N - 1 more times.

Scenarios come from `scenarios.jsonl` lines with `kind: "render"` (`board` + `orientation`, `columns`). With
`--matrix`, or when that file has no render scenario, the built-in matrix is used: every case that has a
reference file × boards A0, A1, 36x48in, 700x1000mm × portrait (2 and 3 columns) and landscape (3 and 4
columns), 16 scenarios a case.

## Result lines

One JSON object per scenario, with the fields of the package's `schemas/result.schema.json`. For these
script runs: `platform` is `"script"`, `evaluation_level` `"L2"`, `plugin_version` is read from the plugin
manifest, `commit_sha` from `git rev-parse HEAD`; `model`, `client_version`, `prompt_hash`, `token_usage`,
`cost_usd` and the seven agent `checks` are `null`, because no agent ran. `task_id` is `null` unless the
scenario names an `AP-` task.

`status`:

| Value | Meaning |
|---|---|
| `completed` | `render.mjs` measured the poster, none of its hard gates failed, no artifact check failed |
| `failed` | a hard gate or an artifact check failed; `failure_category` says which kind |
| `error` | no measured report (no browser, sandbox refused, time-out, missing case file); not a result about the poster |

`failure_category`: `overflow` for a failed `overflow` or `figure-size` gate (the schema has no separate
category for a collapsed figure; `metrics.render.hard_fail_ids` has the exact gate), `wrong_board` for a failed
`print-size`, `pdf_mediabox` or `pdf_pages`, `invalid_pdf` for another failed PDF check, `invalid_html` for any
other failed gate or HTML check, `timeout`, `harness_error`.

### `metrics.task`

`board`, `columns`, `preset`, `keep_order`, `layout`, `mutation`: what was asked. `panels`, `statements`: size
of the reference poster. `scenario_origin`: `scenarios.jsonl` or `matrix`. `split`: the case's set when the
scenario file gives it.

### `metrics.render`: what `render.mjs` decided

| Field | Meaning |
|---|---|
| `verdict` | `DRAFT` (no hard gate failed) or `NEEDS_REPAIR`. `render.mjs` never says `PRINT_READY`; it does not check evidence |
| `checks` | state of every `render.mjs` check by id (`PASS`, `ADVICE`, `FAIL`, `NOT_VERIFIED`) |
| `hard_fail_ids`, `advice_ids`, `not_verified_ids` | the ids in each state (`evidence` is left out of the last: `render.mjs` never checks it) |
| `grid_before`, `grid`, `grid_changed_by_render` | panels per band before and after the render, e.g. `2-2-2` |
| `type_scale`, `rows`, `cols`, `layout_mode`, `preset_chosen`, `panels_reordered` | the layout `render.mjs` chose |
| `browser_sandbox` | whether Chromium's sandbox was on |
| `render_ms`, `render_exit_code` | wall time and exit code of the first `render.mjs` run |
| `stability` | with `--repeat`: per run `grid`, `scale`, `rows`, `waste_pct`, `verdict`, `hard_fail_ids`, sha256 of `poster.html`, and two fingerprints of the PDF's text (its letters and digits in reading order, and the same characters sorted); then `grid_changed`, `type_scale_changed`, `rows_changed`, `verdict_changed`, `html_changed`, `settled_after_second_run` (the second and the last render wrote the same HTML), `pdf_text_differs` (the characters differ: text was lost or added), `pdf_text_order_differs` (only their order may differ: line breaks or reading order), `waste_pct_range` |

### `metrics.geometry`: what was measured on the page

From `render.mjs`'s report (`facts`):

| Field | Meaning |
|---|---|
| `overflow_count`, `overflow_px_max`, `overflow_panels` | panels whose content overflows, the largest overflow in CSS px, their titles |
| `grid_overflow_px`, `overlap_px` | overflow of the whole grid; overlap between sibling blocks |
| `clipped_or_overflowing` | the `overflow` gate's own answer. `render.mjs` reports clipping, overflow and overlap as one gate |
| `min_font_pt`, `body_font_pt`, `note_font_pt` | smallest, body and note type at print size, in points |
| `words`, `area_m2`, `words_per_m2` | as `render.mjs` counts words (two CJK characters count as one word) |
| `waste_pct`, `side_empty_pct` | share of the page that carries nothing; the part of it beside short text |
| `holes_pct`, `hole_count`, `largest_hole_pct` | blank rectangles inside panels: total share of the page, number, the largest |
| `band_spread_pct` | largest difference between column bottoms in a band, in % of the page height |
| `figure_pct`, `collapsed_figures` | share of the page covered by figures; figures drawn under 3% of the page height |
| `figures[]` | per figure: `area_pct`, `height_pct`, `width_pct` of the page; `box_fill_pct` (share of its box it fills); `aspect_natural`, `aspect_drawn`, `aspect_drawn_over_natural` (1 means not distorted); `effective_dpi` (natural pixels per printed inch; nominal for SVG); `vector`; `svg_min_font_px` and `lettering_pt_est` (the SVG's smallest font size as it prints); `panel_width_pct_of_page`, `drawn_width_pct_of_panel` (from the probe) |
| `figure_count`, `min_figure_area_pct`, `min_figure_height_pct`, `min_lettering_pt_est` | summaries of `figures[]` |
| `images_not_loaded`, `glyphs_missing`, `main_finding_words`, `contrast_low` | counts from the report |

From the DOM probe (`null` when it did not run; `probe_error` says why):

| Field | Meaning |
|---|---|
| `probe_clipped_text_rects`, `probe_clipped_in` | text line boxes that end outside their panel or the masthead, and where |
| `probe_text_outside_page`, `probe_panel_overlaps` | text line boxes outside the page; pairs of panels that overlap |
| `probe_min_font_pt` | smallest computed font size of an element with text (not `sup`, `sub`, maths) |
| `header_height_pct`, `title_lines` | masthead height in % of the page height; lines of the title |
| `table_count`, `tables[]` | per table: `columns`, `rows`, `cells`, `wrapped_cells`, `max_lines_in_cell`, `cells_text_overflow`, `overflows_width` and `overflows_height` (past the panel body's edge), `overflows_content_box` and `into_padding_px` (into the panel's right padding only), sizes, `font_pt` |
| `table_overflow`, `table_into_padding`, `table_wrapped_cells` | summaries of `tables[]` |

From `graders/artifact.mjs`: `pdf_mediabox` (state), `pdf_page_mm`, `pdf_size_error_mm`, `pdf_pages`,
`pdf_fonts_embedded` (state), `text_pdf_share`, `artifact_fail_ids`.

### `metrics.artifact`

`checks`: the state of every artifact check. The rest are the grader's metrics.

| Check | Passes when |
|---|---|
| `html_exists`, `html_parses` | `poster.html` is there, has elements and a body, and its container tags balance |
| `html_title`, `html_sections` | it has an `<h1>` (or a `<title>`), and three or more `h2`-`h4` headings |
| `html_self_contained` | nothing is loaded from `http(s)://` or `//` (links in text are allowed) |
| `html_images_exist` | every local file it loads exists inside the folder |
| `pdf_exists`, `pdf_header` | `poster.pdf` is there, starts with `%PDF` and ends with `%%EOF` |
| `pdf_pages`, `pdf_mediabox` | one page; the MediaBox is the board within 1 mm on each side (pdfinfo) |
| `pdf_fonts_embedded` | every font is embedded (pdffonts) |
| `pdf_title_text` | the PDF's text holds the poster's title (pdftotext) |
| `text_pdf_consistency` | 90% or more of the HTML's text blocks of 20+ characters are in the PDF's text |

`text_pdf_share` compares letters and digits only. A table cell also counts when each of its words is in the
PDF's text, because `pdftotext` reads wrapped cells line by line across the row. A block with CJK characters
also counts when each of its single-script runs is there, because `pdftotext` can read a line that mixes CJK
and Latin type as separate pieces in another order. `text_pdf_share_strict` is the share without those two
allowances. A share under 1 for a block that is not a table cell can mean two blocks
were printed over each other, but overlapping text is not always read out of order: the check does not
replace a look at the page.

## Stress experiments

Each line has `metrics.task` (the experiment's parameters), `metrics.geometry` (the experiment's own fields,
below) and `metrics.render` (all fields of the two tables above, flat). `case_id` is `null`: the posters are
synthetic filler, not benchmark cases, so these lines do not validate against the result schema and must not
be imported as benchmark results. One render per cell; no repetition.

| Script | Varies | Records |
|---|---|---|
| `stress-wide.mjs` | figure aspect 2, 3, 4, 6, 8 to 1; grid of 2, 3, 4 columns or `--preset best --keep-order`; A0 portrait, A1 landscape (40 renders) | `fig_width_pct_of_page`, `fig_height_pct_of_page`, `fig_area_pct_of_page`, `fig_width_pct_of_panel`, `panel_width_pct_of_page`, `box_fill_pct`, `figure_size_state` and `figure_size_advice` (whether the `figure-size` check was `ADVICE` or `FAIL`), `lettering_pt_est` (12 px lettering of a 1600-unit-wide SVG, as printed), `waste_pct`, `holes_pct`, `min_font_pt`, `overflow` |
| `stress-table.mjs` | table columns 3 to 8; cell length 1, 2, 4, 8, 12 words; five rows; A0 portrait in 2 columns, A1 landscape in 3 (60 renders) | `wrapped_cells`, `max_lines_in_cell`, `cells_text_overflow`, `table_leaves_panel`, `table_into_padding_px`, `table_width_pct_of_panel`, `table_height_pct_of_page`, `table_font_pt`, `overflow_gate`, `min_font_pt`, `body_font_pt`, `type_scale`, `probe_clipped_text_rects` |
| `stress-title.mjs` | title of 8, 16, 24, 32, 48 words; 3, 6, 12, 24 authors from 1, 2, 4, 8 affiliations; English and Chinese; A0 portrait, A1 landscape (80 renders) | `header_height_pct`, `title_lines`, `title_pt`, `byline_lines`, `header_overflows`, `overflow_gate`, `probe_clipped_text_rects`, `probe_text_outside_page`, `grid_overflow_px`, `min_font_pt`, `body_font_pt`, `type_scale`, `glyphs_missing` |
| `stress-density.mjs` | body text for about 200, 400, 600, 800, 1000, 1300 words per m²; A0 and A1 portrait; written grid or `--preset best --keep-order` (24 renders) | `words`, `words_per_m2` (as measured), `verdict`, `overflow_gate`, `overflow_count`, `overflow_px_max`, the states of `figure-size`, `density`, `type`, `whitespace`, `min_font_pt`, `body_font_pt`, `type_scale`, `waste_pct`, `holes_pct`, `min_figure_height_pct`, `min_figure_area_pct`, `min_lettering_pt_est`, `probe_clipped_text_rects` |

A Chinese title of n words is 2n characters, the way `render.mjs` counts words. `stress-density.mjs` records
facts only; it does not say which density is right.

## Reference posters and `--claims`

`build-reference.mjs` writes what the skill documents for a poster: the masthead (`h1`, `p.lead` with the main
finding, `p.byline` with `<sup>` affiliation marks), panels in bands, `figure.fig` with `figcaption`,
`table.data` with a `p.note` caption, lists of statements, a references panel marked `data-noclaim`, and, when
a reference file carries them, `stats` (stat cards) and `flow` (flow nodes) in a section. Every statement
element has `data-sid`. It is a faithful poster in content, not a designed one: one statement per list item,
panels in the order of the reference file.

With `--claims` it also writes `claims.json` and copies the case's `input/` to `sources/`. Each number in a
statement or table cell is bound to a quote that contains it as `claims.mjs` reads numbers: first a quote of
a fact the statement cites, then of any fact, then a line or sentence of the case's text files; a number the
truth file lists under `derived_numbers` becomes a Derived record when its inputs are found. A number with no
such place stays untagged and is listed in the tool's output, and `claims.mjs` then fails on it. The ledger
shows that a number has a place in the source, not that the place means the same thing.

## Limits

- The reference poster is built by a script. These runs measure the renderer and the template on realistic
  content; they say nothing about what an agent would write.
- The DOM probe and `render.mjs` use the same browser engine. The probe is independent of the poster script's
  checks, not of Chromium.
- `effective_dpi` of an SVG is its nominal pixel size over its printed size; it does not limit print quality.
- `lettering_pt_est` uses the smallest `font-size` found in the SVG file; text set by CSS classes is not seen.
- Stress posters use filler sentences without numbers; real text wraps differently.
