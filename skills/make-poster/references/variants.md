# Draft recipes

Each draft differs from the others in what it leads with, how the board is divided and its colours, so the
person sees real choices side by side, not five shades of one poster. Every draft draws on the same fact
sheet: the same numbers with the same `data-src`, the same figures, the same limits line. A draft may leave a
fact out; it never adds one, rounds one differently or drops a hedge.

When the person gave an earlier poster, make **Your style** draft A: its grid, its colours (`--palette` with
the band and accent `style-from.mjs` printed), its header height and density, with this paper's content. The
other drafts keep their own layouts in the same colours, so the person compares layouts in their own style.

Most recipes have a matching layout preset (`render.mjs --preset story|results-first|hero|two-columns|
three-columns|zigzag|full-width`): build one draft fully, copy it, and regrid each copy with a preset; then
edit what each copy leads with.

Pick three to five recipes that suit the paper (a benchmark has numbers for a dashboard; a method paper has a
pipeline figure for a hero), and name each draft by letter and recipe: `A · Story`, `B · Results first`.

## Recipes

Grids are rows of boxes, top to bottom; `|` separates boxes in a row, with their `--cols` widths. A box cannot
span rows: where a recipe puts two topics in one place, they share one box, each opening with an `h3`.

| Recipe | Leads with | Portrait (rows) | Landscape (rows) |
|---|---|---|---|
| **Story** | the question, then method, results, takeaway, in reading order | motivation \| method; results; limits \| conclusion | motivation \| method \| results (1fr 1fr 2fr); limits \| conclusion |
| **Results first** | the key finding and its charts | results (tallest); motivation \| method; limits \| conclusion | results \| motivation + method (h3 parts) \| conclusion + limits (2fr 1fr 1fr), one row |
| **Hero figure** | one figure that carries the paper, at about 40% of the board | hero figure; three short boxes side by side; conclusion | hero figure \| motivation + method \| results + conclusion (2.4fr 1fr 1fr), one row |
| **Numbers** | the headline numbers, large, each with its source | four to six numbers; charts; motivation \| method \| conclusion | four to six numbers; charts (2fr) \| motivation + method \| conclusion + limits |
| **Your style** | whatever the person's earlier poster led with (only when they gave one) | the reference's grid from `style-from.mjs`, filled with this paper's parts | the same |
| **Method** | the pipeline or system diagram | method diagram; motivation \| results; limits \| conclusion | method diagram (2fr) \| results \| conclusion + limits |

One-row layouts cannot be balanced by row heights: size them with `--cols` (a sparse text box gets a narrower
column, a letterboxed wide chart a wider one).

## Colours

Colours come from the person: their school's or lab's colour, a hex value they give, or the colours
`style-from.mjs` read from their earlier poster. With none, keep the template's navy. Every draft uses the same
colour, so the person compares layouts and content, not paint. Set it with the render script, which writes it
into the body tag:

```bash
node "$SKILL_DIR/scripts/render.mjs" drafts/a-story.html --palette "#011F5B" --no-pdf --no-png
node "$SKILL_DIR/scripts/render.mjs" drafts/a-story.html --palette "#011f5b,#1a356b" --no-pdf --no-png   # band, accent
```

From one colour it sets the header band to it, darkens box titles and numbers until they read on white (4.5:1),
tints box-title backgrounds, and picks white or near-black header text. The colours live in the body tag's
`style` (`--band`, `--accent`, `--soft`, `--band-ink`); the person can change them in the editor (**Colour**).

## Naming a draft

In each draft's `<head>`:

```html
<meta name="poster-variant" content="B · Results first">
<meta name="poster-pitch" content="The finding and its three charts take the top half; the story follows.">
```

`scripts/gallery.mjs` shows these under each preview.
