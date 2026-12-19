# Example: BioEvidenceBench poster

An A1 portrait poster built with the plugin from the author's own open research pilot,
[BioEvidenceBench](https://github.com/dekunsun/BioEvidenceBench) (MIT), at commit `c10bf94`. Everything needed
to repeat the checks is in this folder.

| File | What it is |
|---|---|
| `source/README.md` | The source text the numbers are checked against (the project README at that commit) |
| `claims.json` | One record per number on the poster: value, exact quote, source file |
| `fig/` | The figures, with `figures.json` recording each file's origin and SHA-256 |
| `poster.html` | The editable poster (needs the `fig/` folder beside it) |
| `poster-portable.html` | The same poster with its images inside, as one file |
| `poster.pdf` | The exported PDF, 594 × 841 mm |
| `poster-preview.png` | A preview image |
| `poster-report.json`, `health.json` | The render report and the full check report |

## Result

`PRINT_READY`, quality 92/100.

| Measure | Result |
|---|---|
| Required checks | 18 of 18 ran |
| Numeric evidence | 34 of 34 settled (33 verified against the source, 1 derived) |
| Qualifiers | 6 of 6 kept beside their numbers |
| Figure provenance | Every listed figure matches its recorded SHA-256 |
| PDF dimensions | Verified on the PDF in this folder (its SHA-256 is in `health.json`) |
| QR decoding (optional, not part of coverage) | Not verified: no QR decoder was installed |
| Browser sandbox | On (`browserSandbox: true` in `poster-report.json`) |

Advice only, not failures: alignment, word density, body type size at A1, and image resolution.

## Repeat it

From the repository root, with Node.js, Playwright with Chromium, and Poppler installed:

```bash
S=plugins/academic-poster/skills/academic-poster/scripts
cp -r examples/bioevidencebench /tmp/bio && cd /tmp/bio
node "$OLDPWD/$S/claims.mjs" poster.html              # the recorded numbers against source/README.md
node "$OLDPWD/$S/render.mjs" poster.html --layout keep --portable
node "$OLDPWD/$S/health.mjs" poster.html              # the full report
```

Work on a copy, as above: rendering rewrites the PDF and the report.

## What was done by hand

The poster text, the choice of numbers and the in-page diagrams were written by an agent following the skill
and then reviewed by the author. The three result charts and the QR code come from the BioEvidenceBench
repository. The scan detail is from *Conchologia iconica* (1849) via the Biodiversity Heritage Library and the
IMPACT ground-truth set, CC BY 3.0. The layout is the plugin's `--preset best`; no measurements were adjusted
by hand.

A matching quote shows where a number came from. It does not show that the sentence built on it is right; the
author still reads the poster before printing.
