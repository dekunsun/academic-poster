# Example: BioEvidenceBench, A1 portrait

The first test of `make-poster`: the BioEvidenceBench poster rebuilt from its own repository
(github.com/dekunsun/BioEvidenceBench, commit c10bf94), not copied from the printed one.

- **Source read:** the repository README (findings 1 to 6, the experiment, scope and limitations). Each headline
  number carries `data-src` naming the README section it is in.
- **Figures:** the repository's own charts and scan strip (`poster/fig/v5/`, MIT, the scan CC BY 3.0 via the
  IMPACT ground-truth set), the two QR codes and a placeholder university logo (`fig/example_university_logo.svg`).
- **Layout:** five boxes. Row heights, box widths and the type scale (`--k:1.34`) come from
  `render.mjs`'s automatic layout, which left 0.9% of the page empty (2.2% before).
- **Check:** PASS. Both QR codes decode at print size. Two warnings remain: the charts print at 124 dpi and the scan
  strip at 90 dpi, because they were drawn 900 and 970 px wide for the smaller boxes of the printed poster. Export
  them again at about 1,400 px from `src/plot_poster_v5.py` before printing this version.

`poster-preview.png` is the half-scale render. Render it again with

```bash
node ../../plugins/academic-poster/skills/make-poster/scripts/render.mjs poster.html
```

## Drafts

`drafts/` holds three drafts of the same poster from the same facts, as the skill now offers them: A · Story (the
layout above), B · Results first and C · Hero figure, each passing the checks. `drafts/gallery.html`
shows them side by side; build it again with

```bash
node ../../../plugins/academic-poster/skills/make-poster/scripts/gallery.mjs a-story.html b-results-first.html c-hero-scan.html --out gallery.html
```

(run from `drafts/`).
