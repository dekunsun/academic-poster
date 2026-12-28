# Checks and reports

Every check ends in one of four states:

| State | Meaning |
|---|---|
| `PASS` | Ran and passed |
| `ADVICE` | Ran; worth a look; never blocks |
| `FAIL` | Ran and failed; a hard gate blocks print-ready |
| `NOT_VERIFIED` | Could not run (no browser, no source file, no text layer). Never counted as a pass |

## Hard gates

| Gate | Script | Fails when |
|---|---|---|
| `evidence` | `claims.mjs` | A Verified quote is not in its source (in order, for `...` quotes), or does not contain the value, or the value is not in its `cell`; a Derived formula does not reproduce its value; a displayed number differs from its record; any number in the poster's text has no claim; an id is unknown |
| `qualifiers` | `claims.mjs` | A claim's qualifier is not beside its number (same sentence, item, card or row; or the sentence framing the table or cards; or the panel's lead) |
| `overflow` | `render.mjs` | Text is clipped, overflows its panel, or is printed over other text; blocks in a panel overlap; or the grid overflows the page |
| `images` | `render.mjs` | An image fails to load |
| `figure-size` | `render.mjs` | A figure is drawn under 3% of the page height (advice under 8%, or when lettering cropped from a paper, or the smallest text of an SVG figure, would print under about 12 pt) |
| `figure-provenance` | `figures.mjs --check` | An image's SHA-256 differs from `figures.json`, or a paper-derived image is not listed |
| `print-size` | `render.mjs`, `health.mjs` | The PDF page differs from the board (plus bleed) beyond tolerance. In `health.mjs` it passes only for the PDF that `render.mjs` exported, matched by SHA-256, while the poster is unchanged since; otherwise `NOT_VERIFIED` |
| `active-content` | `render.mjs` | The poster holds a script other than the plugin's own, an inline event handler, a `javascript:` link, a frame, an embedded object, a form, a page refresh or a web link in its head. Nothing is rendered |
| `fonts` | `render.mjs` | A character on the poster has no font |

## Advice

| Advice | Raised when |
|---|---|
| `figures` | Fewer than two figures from the work |
| `colours` | More than two main hue families besides neutrals |
| `alignment` | Column bottoms in a band differ by more than 1% of the page height (text and figure panels alike) |
| `whitespace` | More than 12% of the page carries nothing; or blank blocks inside the panels (the largest empty rectangles, measured on the laid-out page) take 6% of the page in all, or one takes 3% |
| `density` | More than 600 words per square metre (aim for 400–600). Or the header takes more than a quarter of the page height; the advice says which part to shorten |
| `type` | Body text under 24 pt × √(board area ÷ A0 area) printed: 24 pt on A0, 17 pt on A1. Or any text under the note size, except maths, subscripts and superscripts |
| `resolution` | An image under 150 ppi at print size |
| `main-finding` | The main finding is missing, or longer than 35 words |
| `contrast` | Text under WCAG AA (4.5:1, or 3:1 for large text), in normal or simulated colour-blind vision |

## Quality score and coverage

`health.mjs` runs the checks above and reports two numbers.

- **Quality score**, 0–100: a weighted share of checks that ran.
  - `PASS` scores 1, `ADVICE` 0.5, `FAIL` 0.
  - `NOT_VERIFIED` checks are left out of the score.
- **Verification coverage**: required checks that ran ÷ all required checks (the 18 in the table below).
- **Optional checks** are reported on their own line and never count towards coverage. Today there is one:
  QR decoding, which needs `jsqr` and `pngjs` (`npm install --prefix ~/.academic-poster jsqr pngjs`). "Coverage 100%" therefore does not say the
  QR code was read; the report's `summary` and `optional` fields say whether it was.
- The report also says how the browser ran (`summary.browserSandbox`).

| Check | Weight |
|---|---|
| evidence | 20 |
| qualifiers | 8 |
| overflow | 10 |
| images, figure size, figure provenance | 4 + 4 + 4 |
| print size | 6 |
| fonts | 4 |
| whitespace, alignment | 4 + 4 |
| active content | 4 |
| density | 4 |
| type | 6 |
| contrast | 10 |
| main finding | 4 |
| figures, colours, resolution | 1.5 + 1 + 1.5 |

A high score with low coverage is not a verified poster; the report says so on its first line.

## Verdict

| Verdict | When |
|---|---|
| `PRINT_READY` | No `FAIL`; coverage 100%; no claim Unverified, Conflicting or User-modified. It describes the exported PDF named in the report, and no other file |
| `DRAFT` | No `FAIL`, but some check was `NOT_VERIFIED` or some claim is not settled |
| `NEEDS_REPAIR` | At least one `FAIL` |

The report also gives three stages: `HTML_VALIDATED` (the page checks ran and none failed), `PDF_EXPORTED`
(`render.mjs` wrote a PDF for this poster) and `PDF_VERIFIED` (that PDF is unchanged and its page size is
right).

## Repair rounds

1. `render.mjs --round <n>` records the round in the report.
2. After round 3 with any `FAIL` left, it stops with `STOP_AFTER_3_ROUNDS`, the remaining failures and one
   suggestion: another preset, a larger board, or less content.
3. It does not try a fourth round.

Prefer fixes that change the structure:
- move a panel;
- change a preset;
- rebalance `--rows` and `--cols`;
- cut words;
- swap in a clearer figure from the same work.

Do not add one-off inline styles or new colours to patch a single panel.

## Report

`health.mjs --json` prints the full report. `render.mjs` writes `<stem>-report.json` with the layout and
print checks only; its verdict is never PRINT_READY, because it does not check the evidence.

```json
{
  "verdict": "DRAFT",
  "why": "1 check(s) could not run (print-size)",
  "stages": { "HTML_VALIDATED": true, "PDF_EXPORTED": false, "PDF_VERIFIED": false },
  "deliverable": null,
  "qualityScore": 94,
  "coverage": 0.944,
  "warning": "Coverage is 94%: the quality score covers only the checks that ran. This poster is not verified.",
  "board": { "name": "A1-portrait", "mm": [594, 841], "bleedMm": 0 },
  "claims": { "verified": 33, "derived": 1, "unverified": 0, "conflicting": 0, "userModified": 0, "notVerified": 0 },
  "checks": [{ "id": "overflow", "state": "PASS", "detail": "…" }],
  "optional": { "qr": { "id": "qr", "state": "NOT_VERIFIED", "detail": "…" } },
  "summary": {
    "requiredChecks": "17/18",
    "numericEvidence": "34/34",
    "figureProvenance": "PASS",
    "pdfDimensions": "not verified",
    "qrDecoding": "not verified",
    "browserSandbox": "on"
  }
}
```
