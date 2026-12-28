# Inputs

Read sources; do not compile LaTeX or run code to get numbers: running someone's code runs whatever it
contains. Record every file you take a number from in `claims.json`.

## Paper PDF
- Take the text with `pdftotext -layout paper.pdf paper.txt`, saved beside `claims.json`: `claims.mjs` reads
  text, not PDF, so `paper.txt` is the file the claims cite. Wrapped lines and table rows can interleave in
  it; quote a run of words that sits on one line.
- For numbers that sit in tables, take the tables out as well: `tables.mjs paper.pdf --out tables.txt`, saved
  beside `claims.json`. Each row is one line with ` | ` between cells, so a claim can cite `tables.txt` and
  pin its value to a column with `"cell": n`. Compare a table with the paper before citing it. The script
  names the tables it did not take out: one that shares its lines with running text, two side by side, or an
  image of a table. It leaves those out so that no row is filed under the wrong table; quote `paper.txt` for them.
- Take the figures with `figures.mjs paper.pdf --out fig`. Open each crop before using it: a figure that
  text wraps around, or one beside a table, can come out wrong or be missed.
- Crops are drawn at 600 dpi. For a figure printed across a large board, raise it with `--dpi 900` when the
  render reports the image under 150 ppi (`--dpi` works with `--crop` too).
- `figures.mjs` lists the figures the text mentions but it could not find, and Poppler font errors that can
  leave labels blank. Crop a missing one by hand, with its provenance recorded:
  `figures.mjs paper.pdf --crop <page>:<x0>,<y0>,<x1>,<y1> --name fig-3 --out fig` (PDF points from the
  top-left; `pdftotext -bbox-layout` gives the caption's position). Reruns add to `figures.json`; they never
  erase other records.
- Cite tables and figures by their printed numbers ("Table 2", "Fig. 3b").
- A scanned PDF has no text layer. Its numbers are Unverified unless the person gives a text source.

## LaTeX or Overleaf folder
- Read the `.tex` files. `figures.mjs <folder>` follows each `\includegraphics` to its file and keeps PDF
  figures as vector.
- **Macros:** results are often stored in `\newcommand` macros. Resolve each to its value and quote the
  definition line.
- **Without a compiled PDF**, table and section numbers are unknown. Use the section title and `\label`
  instead of a guessed number.
- **TikZ figures** have no image file. Use the compiled PDF if there is one; otherwise leave the figure out and
  say so.

## Research workspace, no paper

This is a README, results files (`.json`, `.csv`), figure files and notes.
- Numbers come from results files or the README.
- For JSON, the locator is the field path (`results.test.f1`), and the quote is the exact text of that line.
- `figures.mjs <folder>` collects PNG, JPEG, SVG and PDF figures with their hashes.
- Say on the poster which run, commit or date the results are from, if the files say.
- Missing parts (no related work, no limitations) are left out, not invented.

## Abstract only
- Use only what the abstract states. A poster from an abstract has few numbers and may have no figures.
- That is fine; say so. Do not pad boxes.

## An earlier poster to follow
```bash
node "$SKILL_DIR/scripts/style.mjs" references/old-poster.pdf
```
It suggests a palette, a masthead style and a column count, with the `render.mjs` options to apply them.
The column count is a rough guess on posters with mixed grids; look at the old poster before using it. Carry
over the style only: none of the old poster's content goes on the new
one.

## Logos and QR codes
- **Logos:** only files the person supplies and may use. Never fetch or draw a university or conference logo.
- **QR codes:** generate them offline (for example with the `qrcode` npm package), never through a web
  service. `render.mjs` decodes them from the preview when `jsqr` and `pngjs` are installed (see [checks](checks.md)). Otherwise it
  reports them as NOT VERIFIED.
