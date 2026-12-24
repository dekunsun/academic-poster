# Layout

## Structure

```html
<body data-board="A1-portrait" data-masthead="band" style="--scale:1">
<article class="poster">
  <header class="masthead">
    <div class="masthead-text">
      <p class="eyebrow">Project · context</p>
      <h1>The title states the finding</h1>
      <p class="lead"><strong>Main finding:</strong> one sentence with its number.</p>
      <p class="byline"><strong>Author Name</strong> · Affiliation</p>
    </div>
    <div class="marks"><figure class="qr"><img src="fig/qr.svg" alt="QR code to the code"><figcaption>Code</figcaption></figure></div>
  </header>
  <main class="grid" style="--rows:1fr 1.3fr">
    <div class="band" style="--cols:1fr 1fr">
      <section class="panel"><h2><span class="num">01</span>Motivation</h2><div class="panel-body">…</div></section>
      <section class="panel"><h2><span class="num">02</span>Method</h2><div class="panel-body">…</div></section>
    </div>
    <div class="band" style="--cols:1fr">…</div>
  </main>
  <footer class="colophon">Demonstration or venue note · licence of figures</footer>
</article>
```

- **`main.grid`** holds bands, each a row; their heights are `--rows`.
- **Each `.band`** holds panels; their widths are `--cols`.
- **Numbering:** panels are numbered in reading order, left to right, then top to bottom. `render.mjs`
  renumbers them after any change.

## Inside a panel

| Element | Use |
|---|---|
| `<p class="lede">` | The panel's point in one sentence, in bold |
| `<div class="stats">` of `<div class="stat"><span class="stat-value" data-claim="C1">0.95</span><span class="stat-label">value F1</span></div>` | Headline numbers. Every `.stat-value` needs `data-claim` |
| `<figure class="fig"><img …><figcaption>…</figcaption></figure>` | A figure; the image fills the space the panel leaves, without distortion. On a panel, `data-figures="small"` keeps its figures to 9% of the page height, for a supporting picture |
| `<div class="fig-row">` of figures | Figures side by side |
| `<div class="split">` with two children | Text beside a figure |
| `<ul>`, `<ol>` | Bullets; prefer them to paragraphs |
| `<p class="note">` | Captions, sources, caveats |
| `<div class="callout">` | One sentence that must be seen |
| `<table class="data">` | A small table (at most about six rows) |
| `<span data-claim="C4">` | Any number inside running text |
| `<math>` | MathML equations (see print.md) |

## Type

There are five sizes and no others:

| Size | Variable | At A1 |
|---|---|---|
| Title | `--t-title` | 66 px |
| Numbers | `--t-stat` | 54 px |
| Panel titles and the main finding | `--t-head` | 30 px |
| Body | `--t-body` | 24 px |
| Notes and captions | `--t-note` | 19 px |

- All five scale with the square root of the board's area, and together with `--scale` on `<body>`.
- Never set a font size anywhere else.

## Words

One range for every board: **400–600 words per square metre**. `render.mjs` gives density advice above 600.

| Board | Area | Words |
|---|---|---|
| A1 | 0.50 m² | 200–300 |
| A0 | 1.00 m² | 400–600 |
| 48 × 32 in | 0.99 m² | 400–600 |
| 48 × 36 in | 1.11 m² | 450–670 |
| 72 × 48 in | 2.23 m² | 900–1,340 |

- Bullets of one line where possible.
- These are advice, not gates: an abstract-only poster may have far fewer words.

## Titles

- Mix one-word panel titles ("Motivation", "Method") with short claims ("Better OCR was not enough").
- Do not put a colon in every title.

## Presets

`render.mjs poster.html --preset <name>` regrids the same panels, then lays them out. Some presets move
panels; `--keep-order` makes them shape the grid around the results panel where it stands instead:

| Preset | Grid |
|---|---|
| `columns-2` | Two panels per band; keeps the panel order |
| `columns-3` | Three panels per band; suits landscape; keeps the panel order |
| `story` | Opening two panels, then the results panel full width, then the rest; moves the results panel |
| `results-first` | Results panel full width at the top; moves it there |
| `hero` | The opening panel beside a large results panel, then the rest; moves the results panel up |
| `side-by-side` | Figure panels alternate with text panels; reorders them to do so |
| `rows` | One panel per band; for text-heavy posters; keeps the panel order |
| `best` | Tries every preset and the current grid; keeps the least empty space, then the largest figures |

The results panel is the one marked `data-role="results"` on its `<section class="panel">`; failing that,
the one titled as results or findings; failing that, the one with the most figures and numbers. Mark it
whenever its title is a claim ("Better OCR was not enough"), or a preset may promote the wrong panel.

## Diagrams drawn in the page

Explain with diagrams, not only bullets. They print sharp, stay editable, and any number in them is checked.

| Component | Markup | Use for |
|---|---|---|
| Flow | `<div class="flow">` with `<div class="node">` children; `.flow.down` runs top to bottom | a pipeline or method; `.node.bad` marks a failure, `.node.good` the target, `.node.main` the outcome |
| Parallel set | `<div class="flow set">` | inputs side by side, with no arrows |
| Step chain | `<ol class="chain">` with `<li>`; `<li class="lost">` in red | where something breaks along a sequence |
| Bars | `<div class="bars">`: label, `<i class="bar" style="--v:0.87"></i>`, value | a short comparison; `--v` is the value on a 0–1 scale |
| Code | `<pre class="code" data-noclaim>` | a short output or format example |
| Stat kicker | `<span class="stat-kicker">` inside a `.stat` | a small label above a headline number |

## Styles

`render.mjs poster.html --style <name>` sets four things at once. Each can also be set alone with
`--masthead`, `--panels`, `--type` or `--paper`.

| Style | Masthead | Panels | Type | Page |
|---|---|---|---|---|
| `classic` | coloured band | cards with a tinted title | sans | white |
| `editorial` | white, coloured title, rule below | no boxes; ruled titles | serif titles, sans text | white |
| `bold` | coloured band | solid title bars | sans | tinted |
| `minimal` | centred, white | an accent rule down the left | sans | white |
| `scholarly` | centred, white | no boxes; ruled titles | serif | white |
| `split` | band beside the main finding | cards | serif titles, sans text | tinted |

- Pick a style for the content, not at random: `scholarly` or `editorial` suits theory and position papers;
  `bold` or `classic` suits benchmarks with headline numbers; `minimal` suits figure-led posters.
- **Palettes** by name: `navy` (default), `teal`, `forest`, `plum`, `ember`, `slate`, `ochre`, `ink`. Or any hex
  colour, such as the lab's own. The script keeps every title at 4.5:1 contrast.
- **The research question.** A `<p class="question">` right after the masthead puts one question across the
  full width in large type. Use it when the work answers one clear question; keep it to one line, with no
  number in it unless that number has a claim.
- No style changes the content, and all of them pass the same checks.

## Many looks at once

`variants.mjs poster.html --count 12` renders about twice as many combinations of style, palette and grid as
asked, drops those that fail a hard layout gate, ranks the rest (small figures and empty space count most
against a look), and shows the best, round-robin by style, lettered in `variants/index.html` and `index.png`.
`--keep-grid` changes only style and palette; `--colour "#hex"` puts the person's own colour first.
`variants.mjs pick poster.html C` applies look C and keeps the previous file as `poster.before-C.html`; then
render with `--layout keep` and run `health.mjs` again.

## Drafts

- Make each of the three drafts from a **different preset, a different style and a different opening panel**.
  Recolouring one grid is not a draft.
- `drafts.mjs --require-distinct` fails when two drafts share the same grid.

## Figures

- `render.mjs` fails a poster on which a figure is squeezed under 3% of the page height (`figure-size`), and
  advises when one is under 8%, or when lettering cropped from the paper, or the smallest text of an SVG
  figure, would print under about 12 pt.
- Automatic layout keeps the bands as they are. Only when no rows, columns or type size of that grid give every
  figure its room does it put the same panels, in the same order, into other bands; the output says so.
  `--layout keep` and a named `--preset` never do this.
- Layout grows the type only while no figure shrinks: when figures are small, cut words before anything else.

- Measure each figure's aspect ratio first.
  - A wide figure goes in a wide panel; a tall one in a narrow panel.
  - Most empty space on posters comes from a wide figure in a tall box.
- Plan the content for the board from the start. A portrait poster's content does not fit a landscape board
  by changing the size.

## Colour

- `--palette "#band,#accent"` sets:
  - the masthead colour;
  - the panel-title colour;
  - a matching tint.
- Header text turns dark on a light band.
- Keep to one or two main colours. The checker reports more as advice.

## Masthead styles

`data-masthead` on `<body>`:

| Value | Look |
|---|---|
| `band` | Solid colour band |
| `plain` | White, with a coloured rule |
| `split` | Colour block with the title, and a white side for the main finding |
