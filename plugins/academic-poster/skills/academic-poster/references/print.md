# Print

## Boards

| Name | Size |
|---|---|
| `A1-portrait` / `A1-landscape` | 594 × 841 mm / 841 × 594 mm |
| `A0-portrait` / `A0-landscape` | 841 × 1189 mm / 1189 × 841 mm |
| Any other size | width × height with a unit: `48x36in`, `36x48in`, `72x48in`, `140x90cm`, `1000x700mm` |

- Set it on `<body data-board="…">`. `render.mjs --size` overrides it for one render.
- **Exact size.** The PDF comes out at exactly the board's size: inch boards to Chromium's 0.01 in grid,
  metric boards within 0.2 mm. The check fails otherwise.
- **Type** scales with the square root of the board's area relative to A1.
- **Check the venue.** Ask the person to check the call for posters: a wrong size wastes a print.

## Bleed

`--bleed 3mm` (or `5mm`, `0.125in`) when the print shop asks for it.

- The PDF grows by the bleed on every side.
- The page background and the masthead colour run out to the edge.
- The shop trims it back to the board.
- The preview stays at board size.

## Browser

- `render.mjs` renders with Playwright and Chromium, with web requests blocked and Chromium's sandbox on.
  `--chrome <path>` makes Playwright drive another Chrome, Chromium or Edge.
- **If the sandbox cannot start** (the process is root, or the system refuses it), nothing is rendered: same
  result as having no browser. The person can run as a normal user, or point `--chrome` at a browser installed
  from their system's packages. Only the person may decide to render without the sandbox, by asking for
  `--allow-unsandboxed` in an environment that is already isolated; the report then records
  `browserSandbox: false`. Never add it for them.
- **Without Playwright:**
  - nothing is rendered and no existing file is changed;
  - every measured check is reported **NOT VERIFIED**;
  - the exit code is 3.

  Tell the person, and suggest `npm install --prefix ~/.academic-poster playwright && npm exec --prefix ~/.academic-poster -- playwright install chromium`.
  Packages are never loaded from the current folder or the poster's folder, so installing them there has no effect.

## Fonts

- **Body:** a system sans-serif stack. No font is downloaded.
- **Chinese, Japanese or Korean text** needs a CJK font on the machine that renders it. The render checks
  every character and fails if one has no font.
- **Maths:** write MathML (`<math>`), converted from the source's LaTeX, for example
  `pandoc -f latex -t html --mathml`. Never use images of equations.
  - The template asks for a maths font: STIX Two Math, Cambria Math or Latin Modern Math.
  - On Linux without one, the render warns: `apt install fonts-stix`.

## Images

- A figure should have about 150 pixels per inch at its printed width.
- The render reports each image's effective resolution and flags any under 150 ppi as advice.
- Use vector (SVG, PDF converted to SVG) where the source has it.

## Files

- `render.mjs` changes nothing until the render is done and its checks have passed. Then it updates the
  poster's layout, and puts `<name>.pdf`, `<name>-preview.png` and `<name>-report.json` beside it (or in
  `--out`).
- **When a check fails**, those files are left as they were. The failed version is saved as
  `<name>-draft.pdf`, `<name>-draft-preview.png`, `<name>-draft-report.json` and, if the layout changed,
  `<name>-draft.html`. Look at the draft preview, repair `<name>.html`, and render again; a run that passes
  removes the drafts.
- With `--out <folder>`, tell `health.mjs` where the report is: `--report <folder>/<name>-report.json`.
- A file with one of those names that it did not write itself is kept as `<name>.pdf.bak` first.
- `--dry-run` checks only: no file is changed or written.
- `--portable` also writes `<name>-portable.html`, one file with its images embedded, for sending or
  archiving. The checked poster is still `poster.html` beside its `fig/` folder.
- A poster may contain one script only: the template's own. A file with other scripts, event handlers,
  frames or forms is not rendered (`active-content` fails). Never add a script to a poster.
- `health.mjs` gives PRINT_READY only for the PDF that `render.mjs` exported, and only while neither that PDF
  nor the poster has changed since. After any edit: render again, then check again.
