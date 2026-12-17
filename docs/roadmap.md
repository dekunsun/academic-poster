# Why Academic Poster: Pain Points and Next Capabilities

Researchers regularly lose days to manual poster layout, have no built-in way to verify that numbers on a poster match the underlying paper, and face incompatible conference board specifications every season. **Academic Poster** (`v1.1`) addresses the layout, multi-draft selection, and evidence-traceability problems as a single offline HTML file; this document summarizes the primary evidence and specifies the next four engineering capabilities in rollout order.

---

## 1. Evidence-Backed Pain Points (What `v1.1` Solves vs. What Remains)

### 1.1 Layout and board fragmentation consume most of the effort

**Evidence**

- **Survey data:** In a survey of 90 life-science researchers, the modal preparation time per poster is **2–3 days** (`42/90`), while `29/90` spend **a week or more**. About **71%** spend at least half of that time on visual design, only `6/90` report any design training, and `17/23` interviewees start by cloning an old poster—usually a PowerPoint file ([Jambor et al. 2023, *Frontiers in Bioinformatics*](https://pmc.ncbi.nlm.nih.gov/articles/PMC10646475/)).
- **General-purpose tools fight poster geometry:** PowerPoint caps slide dimensions at **56 in** (`142.24 cm`, forcing half-scale workarounds for 72 in / 84 in / 190 cm boards) and silently shrinks overflowing text; LaTeX poster classes (`tikzposter`, `beamerposter`, `baposter`) do not rebalance row heights or column widths across boxes ([Better Posters, Dec 2024](https://betterposters.beehiiv.com/p/how-powerpoint-sabotages-your-poster)).
- **Every venue changes the canvas:** Resizing a finished poster breaks aspect ratios, box balance, and readability. In 2026 alone, major AI/vision venues span metric non-ISO sheets, North American inch boards, and ISO A0 portrait:

| Venue (2026) | Track | Dimensions | Aspect / Orientation | Source |
|---|---|---|---|---|
| **NeurIPS 2026** | Main / Workshop | `140 × 90 cm` / `61 × 85 cm` | `1.56:1` landscape / portrait | [NeurIPS 2026](https://neurips.cc/Conferences/2026/PosterInstructions) |
| **ICML 2026** | Main / Workshop | `48×36`, `60×36`, `72×36 in` / portrait | `1.33–2.00:1` landscape / portrait | [ICML 2026](https://icml.cc/Conferences/2026/PosterInstructions) |
| **ICLR 2026** | Main / Workshop | `190 × 90 cm` (`76.4 × 37.4 in`) / `24 × 36 in` | `2.11:1` landscape / portrait | [ICLR 2026](https://iclr.cc/Conferences/2026/PosterInstructions) |
| **CVPR 2026** | Main & Findings | `84 × 42 in` (`213 × 107 cm`) | `2.00:1` landscape | [CVPR 2026](https://cvpr.thecvf.com/Conferences/2026/PosterPrinting) |
| **AAAI-26 / MICCAI 2026** | Main | `A0` (`841 × 1189 mm`) | `1:1.414` portrait | [AAAI-26](https://aaai.org/wp-content/uploads/2025/11/A0-Poster-Order-Forms-@-AAAI-2026.pdf) · [MICCAI 2026](https://conferences.miccai.org/2026/en/MAIN-CONFERENCE-PRESENTATION-INSTRUCTIONS.html) |

- **First-generation AI generators still fail print geometry:** Across 621 papers, `PosterMELD` ([arXiv:2608.02218](https://arxiv.org/abs/2608.02218)) reports `81.3%` print-ready output (`3.4×` `Paper2Poster` and `5.2×` `PosterGen` [arXiv:2508.17188](https://arxiv.org/abs/2508.17188)), leaving overflow, clipped panels, and uneven whitespace in earlier systems.

**What `v1.1` solves today:** Sets board geometry before reading the paper, generates **3–5 complete drafts side by side** (`gallery.mjs` + inline **Poster Drafts** in Antigravity), extracts palette and grid proportions from an earlier poster (`style-from.mjs`), automatically optimizes row heights, column widths, five fixed type sizes, and 2-box swaps (`--reorder`), and lets the author refine offline in any browser or Antigravity's **Poster Studio**.

**Gap:** Currently restricted to ISO `A0` and `A1` (`portrait` / `landscape`), forcing nearest-aspect approximations on North American and custom boards.

### 1.2 Scientific claims and numbers drift silently

**Evidence**

- End-to-end image/diffusion poster generators frequently hallucinate or garble rendered text ([Paper2Poster, arXiv:2505.21497](https://arxiv.org/abs/2505.21497); [PosterGen](https://arxiv.org/html/2508.17188v1)).
- Academic benchmarks such as `PaperQuiz` ([Paper2Poster](https://arxiv.org/abs/2505.21497); [Any2Poster, arXiv:2606.02915](https://arxiv.org/abs/2606.02915)) score high-level comprehension via VLM Q&A rather than auditing every printed statistic against its table or figure.
- Meanwhile, **67%** of surveyed researchers receive **no feedback from co-authors** before printing ([PMC10646475](https://pmc.ncbi.nlm.nih.gov/articles/PMC10646475/)), so manual typos or copied placeholder figures go unnoticed onto the conference floor.

**What `v1.1` solves today:** Builds an explicit fact sheet before any HTML layout; mandates `data-src` provenance tags on every headline KPI (`unsourcedNumbers`); and embeds initial numeric baselines (`data-nums`) in editable elements so any hand-edited figure stays flagged under `changedNumbers` until checked against the source.

### 1.3 Source fidelity, pre-press rules, and zero-dependency bundle limits

**Evidence**

- Screenshot-cropped paper figures often drop below `150 dpi` when enlarged onto `A0` or `84 × 42 in` boards, while the original LaTeX archives or PDF vector drawings contain lossless graphics.
- Commercial and cloth poster printers commonly request `3 mm` bleed and trim/crop marks (except where explicitly disallowed, e.g., CVPR on-site satin roll printing).
- Plugin directories enforce strict size and supply-chain limits (Claude's directory caps non-image plugin payloads under `500 KiB`; third-party npm packages increase review surface), ruling out heavy client libraries like bundled `KaTeX` or `MathJax`.

---

## 2. Next Capabilities Specification (PRD)

Prioritized engineering roadmap outside the existing `v1.1` core, ordered by conference coverage vs. implementation cost and keeping [`plugins/academic-poster/`](file:///home/antigravity/dekunsun/academic-poster/plugins/academic-poster/) strictly dependency-free and within directory size limits.

| Order | Capability | Priority | Effort | Bundle Impact | Target Files |
|---|---|---|---|---|---|
| **1** | Arbitrary dimensions + North American / venue presets | `P1` | Medium | ~3–5 KiB | `render.mjs`, `template.html`, `prefs.mjs`, `mcp-server.mjs`, `studio.html`, `SKILL.md` |
| **2** | Automatic lossless / `≥300 dpi` figure extraction (Poppler) | `P2` | Medium | ~4–6 KiB (CLI script; Poppler already optional dep) | New `scripts/extract-figs.mjs` (or `.py`/`.mjs`), `SKILL.md` |
| **3a** | Pre-press bleed (`--bleed 3mm`) + optional crop marks | `P2` | Small | ~1–2 KiB | `render.mjs`, `template.html` |
| **3b** | Native MathML + optional `latex`/`dvisvgm` equations | `P3` | Small–Medium | **0 KiB** third-party JS/fonts | `template.html` CSS/check rules, `SKILL.md` |

### Requirement 1 — Arbitrary Board Dimensions & North American / Venue Presets (`P1`)

- **Why first:** Unlocks **NeurIPS**, **ICML**, **ICLR**, **CVPR**, and all US/workshop inch boards (`48×36`, `60×36`, `72×48`, `24×36`, `84×42`) in one pass.
- **Exact CLI & attribute interface:**
  - Extend `--size` (in `render.mjs` and `prefs.mjs`) and `<body data-size="...">` (in `template.html`, `mcp-server.mjs`, and `ui/studio.html`) to accept both named presets and arbitrary `<W>x<H><in|cm|mm>` dimensions (for example, `--size 140x90cm` or `--size 76.4x37.4in`).
  - Built-in presets alongside `A0-{portrait,landscape}` and `A1-{portrait,landscape}`:
    - North American / conference boards: `48x36in`, `36x48in`, `60x36in`, `72x48in` (plus `72x36in` alias/support), `84x42in` (`CVPR`), and `24x36in` (`workshop portrait`).
    - Metric venue presets (or direct `--size` examples): `140x90cm` (`NeurIPS`), `190x90cm` (`ICLR`).
- **Chromium `0.01 in` zero-error advantage:**
  - Chromium prints PDF page dimensions snapped to `0.01 in` ticks (which creates `0.1–0.2 mm` rounding on ISO metric `A0`/`A1`).
  - Inch-based sizes (`48×36 in`, `84×42 in`, `76.4×37.4 in`) divide cleanly onto `0.01 in` boundaries, giving **0.00 mm geometric error** in the exported PDF.
- **Continuous type scale & pre-flight calibration:**
  - Replace the binary `A1` (`1`) / `A0` (`1.414`) `--base` coefficient with a continuous function of the parsed board physical dimensions (e.g., scaled smoothly against reference short/long side `594 × 841 mm` with safe aspect clamps for ultra-wide `2:1` boards like `84 × 42 in`).
  - Preserve the **five-type-size invariant** (`title`, `numbers`, `box titles`, `body`, `notes`) and update DPI / overflow checks (`pxPerMm`) to compute from the parsed physical `--pmw` / `--pmh` width.
- **Acceptance criteria:** `render.mjs poster.html --size 48x36in` and `--size 140x90cm` pass `check()`, emit PDFs matching exact target MediaBox dimensions (`0.00 in` error on inch boards, `≤ 0.2 mm` on metric), and round-trip cleanly through `prefs.mjs` and `studio_save`.

### Requirement 2 — Automatic High-Resolution & Vector Figure Extraction (`P2`)

- **Why next:** Eliminates `<150 dpi` blurred screenshots and manual cropping friction without adding any external binary dependencies beyond **Poppler** (already listed in `style-from.mjs` as an optional dependency for PDF ingestion).
- **Two extraction modes:**
  1. **LaTeX / Overleaf project available:** Parse `\includegraphics{...}` paths (resolving `\graphicspath` and omitted extensions). Convert vector `.pdf` figures directly to lossless `.svg` via `pdftocairo -svg`; convert EPS/high-res bitmaps to `≥300 dpi` `.png` when needed by the browser.
  2. **Paper PDF only:**
     - Run `pdfimages -png` to extract embedded raster photographs and microscopy panels at native sensor/asset resolution (avoiding PDF viewer downsampling).
     - Because line plots, architecture diagrams, and TikZ charts are PDF vector path operations rather than embedded bitmaps, `pdfimages` cannot "extract" them; instead, the agent inspects rendered page thumbnails, supplies normalized `(page, x, y, w, h)` crop coordinates, and a helper script crops the target region with `pdftocairo -svg` (lossless vector) or `pdftocairo -png -r 300` (scaled high-DPI fallback when PDFs contain heavy transparency/fonts).
- **Acceptance criteria:** Extracted figures preserve original typography/lines at `≥150 dpi` (or `.svg` `Infinity` dpi in `check()`), never clip subplot labels, and integrate into the fact sheet's `(path, width, height)` figure inventory.

### Requirement 3a — Pre-Press Bleed & Optional Crop Marks (`--bleed 3mm`, `P2`)

- **Scope:** Small, high-utility upgrade for commercial print shops and fabric poster vendors (opt-in flag so venues that forbid bleed like CVPR on-site printing stay clean).
- **Behavior:**
  - `render.mjs --bleed 3mm [--crop-marks]`: expands output PDF page dimensions by `2 × bleed` on both axes (e.g., `+6 mm` width and height for `3 mm` bleed).
  - Extends `--band` header color and poster background color cleanly out to the bleed edge while keeping the `<main>` content grid anchored strictly inside the trim box (`inset: bleed`).
  - Optional `--crop-marks` draws hairline corner trim marks in the bleed margin outside the live poster area.
- **Acceptance criteria:** Exported PDF MediaBox equals `trim + 2 * bleed` within `0.2 mm`; no text or box border crosses inside the unsafe trim margin; default render without `--bleed` remains unchanged.

### Requirement 3b — Zero-Dependency Equations: Native MathML + Optional TeX-to-SVG (`P3`)

- **Architecture decision (reject bundled KaTeX / MathJax):**
  - Bundling `KaTeX` or `MathJax` plus its font files would push the plugin's non-image asset total well past Claude Directory's **500 KiB** ceiling (currently ~243 KiB), violate the zero-third-party-library design, and introduce external JS security scan overhead.
- **Primary path (0 KiB): Browser-native MathML Core:**
  - Chromium 109+ renders `<math>` natively using system math fonts (`STIX Two Math` on macOS, `Cambria Math` on Windows, `Noto Sans Math` / `Latin Modern Math` on Linux) and exports equations to PDF as crisp vector glyphs.
  - Extend `template.html` font stack and `check()` so `<math>` sub-elements (such as `<msub>`, `<msup>`, `<mfrac>`) use legible display sizing relative to `--t-body` without tripping false-positive `smallText` warnings on intentional subscripts/superscripts, and flag missing math fonts cleanly on Linux.
- **Optional exact-TeX path (host opt-in):**
  - When `latex` and `dvisvgm` are already installed on the user's computer, provide an optional helper to compile display equations straight from the paper's `.tex` macros into standalone inline `.svg` files—yielding paper-identical typography with zero runtime overhead.
- **Acceptance criteria:** Complex equations (`\sum`, `\frac`, `\arg\max`, aligned terms) render cleanly in `poster.html` and `poster.pdf` with zero bundled JS/font dependencies, no false-positive `smallText` failures, and `plugins/academic-poster/` non-image size kept well below `500 KiB`.
