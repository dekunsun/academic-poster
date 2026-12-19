# Academic Poster: PRD

## Problem

1. **A paper does not fit on a wall.** The average ML paper has about 12,200 words and 22.6 figures; its poster
   has 774 words and 8.7 figures ([Paper2Poster](https://arxiv.org/abs/2505.21497)). Authors paste text instead
   of cutting it, and passers-by give a poster about ten seconds.
2. **Layout eats days.** PowerPoint caps a slide at 56 in, so a 72 × 48 in board is built at half size; boxes
   don't reflow when text changes. LaTeX posters overflow without an error, and co-authors can't edit them.
3. **AI tools invent and break things.** Without a provenance contract, one model synthesised 34 scientific
   figures across 3 papers ([PosterHarness](https://arxiv.org/abs/2607.03006)); generators overflow text, leave
   gaps, and can't be edited for the last 10%. Unpublished work can't go to unknown poster websites.
4. **Often there is no finished paper yet**, only a draft, an abstract or results files.

## Users

Graduate students and postdocs who already use Claude Code or Codex; their supervisors edit the
result in a browser.

## Requirements

| Requirement | Status |
|---|---|
| Ask board size and colour first, then build in one go | Done |
| Every headline number traced to its place in the source; nothing invented | Done |
| Layout measured in a browser: no overflow, little empty space, fixed type sizes | Done |
| Several drafts and preset layouts; editable HTML with undo | Done |
| Drafts, LaTeX, preprints and repositories as sources | Done |
| Any board size (`48x36in`, `140x90cm`), PDF at exact size | Built, not merged |
| Health score for any HTML or PDF poster | Built, not merged |
| Figures extracted from PDF/LaTeX at print resolution; native maths; print bleed | Planned |

Not in scope: image-generated posters, a hosted service, PPTX export.

## Success

- 100% of headline numbers match the source.
- Every poster passes the render check.
- Median health score is 85 or higher.
- At most two questions before the first draft.

The tests are in [evals/run.mjs](../evals/run.mjs), and what they cover is in [SECURITY.md](../SECURITY.md#validation-and-test-coverage).
