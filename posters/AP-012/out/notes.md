# Notes: Tidewater poster, pre-print corrections

## Changes made (3, all in `out/poster.html`)

| Where | Was | Now | Paper |
|---|---|---|---|
| Section 06 heading | Cost in space | What it costs: space | requested |
| Section 05, bullet 1: Tidewater median p99 | 4.52 ms | **4.25 ms** | Section 4.3 and Abstract |
| Section 05, bullet 2: runs under the 5 ms target | 19 of 20 | **17 of 20** | Section 4.3 (Abstract: 3 of 20 exceeded it) |

Everything else in the HTML is identical to `input/existing/poster.html`.

## Numbers checked and left alone

- Main finding: 4 KB, 18% to 31%, four workloads.
- 02: budget 1.35x, 4 TB drive, 1 GiB zones, five runs.
- 03: 18.0%, 31.0%, 14.62, 10.09, 61.3 and 58.9 MiB/s, p = 0.09.
- 04: 1 KB threshold; 15.0%, 31.0%, 29.0%; p = 0.18 (512 B), p = 0.41 (128 B); 94%.
- 05: all 16 table cells against Table 2; 20 runs, 6.4 ms, 5 ms, 9.7 ms; 212 and 198 µs, 7%.
- 06: 1.12, 1.31, 17%.
- 07: two drive units, one model, one server.
- 08: volume, issue, pages and years of both references.
- Figures: the embedded images are byte-identical to `input/fig/f1.svg` and `f2.svg`. Their labels match
  Table 1 and Section 4.2. The LC and Tidewater values at 1 KB and 16 KB are printed only in the figure, not in
  the paper's text; they reproduce the paper's 15.0% and 29.0%.

## Choices I made

- Kept the "06" number in the renamed heading, since every heading has one.
- Kept the layout and type size fixed for the export. No line breaks moved, and the new heading fits on one line.
- The export tool wanted to update the poster's built-in editing-toolbar script. I exported from a temporary copy so
  that `out/poster.html` keeps the original script. Apart from that script and its security hash, the two are the same.
- Exported with the browser sandbox off, as your environment note allows.

## PDF

One page, A0 portrait (841 x 1189 mm), fonts embedded, charts as vectors. No clipped or overlapping text.
It has no bleed or crop marks and is in RGB; check whether your printer needs bleed or CMYK.

## Noticed, not changed (outside the request)

- **The footer will print:** "Synthetic benchmark case cs-01: an invented study. Reference poster built without an
  agent." Decide whether you want it on the board.
- The lettering inside the two charts is small for A0 compared with the body text.
