# Draft recipes

Each draft differs from the others in what it leads with, how the board is divided and its colours, so the
person sees real choices side by side, not five shades of one poster. Every draft draws on the same fact
sheet: the same numbers with the same `data-src`, the same figures, the same limits line. A draft may leave a
fact out; it never adds one, rounds one differently or drops a hedge.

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
| **Method** | the pipeline or system diagram | method diagram; motivation \| results; limits \| conclusion | method diagram (2fr) \| results \| conclusion + limits |

One-row layouts cannot be balanced by row heights: size them with `--cols` (a sparse text box gets a narrower
column, a letterboxed wide chart a wider one).

## Colours

Set the colour tokens in a `:root{...}` rule placed **after** the template's `<style>` block (a second
`<style>` just before `</head>`). Placed earlier, the template's own `:root` wins and the draft silently keeps
the navy palette. Keep text contrast at 4.5:1 or more.

| Palette | `--band` | `--accent` | `--soft` | `--warn` |
|---|---|---|---|---|
| Navy (template) | `#0b2a63` | `#0b2a63` | `#f3f5f8` | `#b42318` |
| Teal | `#0f4c5c` | `#0f6a7a` | `#eef6f7` | `#b42318` |
| Plum | `#3b1f4a` | `#5b2a6e` | `#f6f1f8` | `#b42318` |
| Charcoal and orange | `#1f2328` | `#b54708` | `#f7f4f1` | `#b42318` |
| Forest | `#1d3b2a` | `#2b5d3f` | `#f1f6f2` | `#b42318` |

Use the venue's or the lab's colours instead when the person names them.

## Naming a draft

In each draft's `<head>`:

```html
<meta name="poster-variant" content="B · Results first">
<meta name="poster-pitch" content="The finding and its three charts take the top half; the story follows.">
```

`scripts/gallery.mjs` shows these under each preview.
