# Poster checklist

Go through it before handing a poster over. The script checks the first group by itself; the rest need a reader.

## Measured by render.mjs

- [ ] The body fits the page: nothing is cut at the bottom.
- [ ] No box overflows.
- [ ] No type under the note size (20 px at A1, 28 px at A0).
- [ ] Every image loads, and prints at 150 dpi or more.
- [ ] Every headline number carries `data-src`.
- [ ] No box under 55% full, or the empty space is there on purpose.

## Against the source

- [ ] Every number is in the paper, at the place its `data-src` names, with the same rounding and the same unit.
- [ ] Every comparison keeps its baseline. "0.95" alone is a number; "0.60 → 0.95" is a result.
- [ ] Hedges survive the cut: "suggests", "exploratory", "on two books" stay on the poster where the paper has them.
- [ ] A figure is the paper's own, whole, or redrawn from its printed numbers with the caption saying so. No crop
      drops a baseline, an axis or an error bar.
- [ ] The scope line says what the evidence does not cover, in the paper's own terms.
- [ ] Names, affiliations and the venue match the paper's title page and the venue's own page.

## As a visitor reads it

- [ ] The title can be read from two metres and states the finding.
- [ ] The key-finding sentence alone tells a passer-by what was shown.
- [ ] The eye knows where to start: box 01 top left, numbers in reading order.
- [ ] Each box opens on one sentence that could stand alone.
- [ ] A figure's axis labels and legend are readable at print size (zoom the preview to 100%).
- [ ] Red is used only for what goes wrong; nothing is coloured for decoration.
- [ ] Each QR code decodes from the rendered PNG and opens what its label says.
