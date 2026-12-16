# Draft recipes

Each draft differs from the others in what it leads with, how the board is divided and its colours, so the
person sees real choices side by side, not five shades of one poster. Every draft draws on the same fact
sheet: the same numbers with the same `data-src`, the same figures, the same limits line. A draft may leave a
fact out; it never adds one, rounds one differently or drops a hedge.

Pick three to five recipes that suit the paper (a benchmark has numbers for a dashboard; a method paper has a
pipeline figure for a hero), and name each draft by letter and recipe: `A · Story`, `B · Results first`.

## Recipes

| Recipe | Leads with | Portrait grid (rows top to bottom) | Landscape grid (columns left to right) |
|---|---|---|---|
| **Story** | the question, then method, results, takeaway, in reading order | motivation \| method; results (full width); limits \| conclusion | motivation and method stacked as one row of three: motivation \| method \| results (widest) over limits \| conclusion |
| **Results first** | the key finding and its charts | results (full width, tallest); motivation \| method; limits \| conclusion | results (2fr) \| motivation, method stacked as one box \| conclusion, limits |
| **Hero figure** | one figure that carries the paper, at about 40% of the board | hero figure box (full width); three short boxes side by side; conclusion strip | hero figure (2fr) \| a narrow column of short boxes |
| **Numbers** | the headline numbers, large, each with its source | a row of four to six numbers; charts row; motivation \| method \| conclusion, short | numbers row across the top; charts \| text below |
| **Method** | the pipeline or system diagram | method diagram (full width); motivation \| results; limits \| conclusion | method (2fr) \| results \| conclusion |

Rows are `.row` elements in `<main>`; a "stacked" pair is one box with two `h3` parts, since a box cannot span
rows.

## Colours

Set the four colour tokens on `:root` in the draft's own `<style>` block; keep text contrast at 4.5:1 or more.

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
