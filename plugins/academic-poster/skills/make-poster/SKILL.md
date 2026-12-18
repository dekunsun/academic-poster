---
name: make-poster
description: Build a print-ready academic poster (A0, A1, 48 x 36 in or any board size, portrait or landscape) from a paper, a LaTeX or Overleaf project, a preprint, a repository or an existing poster, as one self-contained HTML file that opens in a browser, can be edited there, and prints to PDF. Use whenever someone asks for a research or conference poster, wants a paper turned into a poster, wants a poster's layout fixed (overflow, empty space, small type, blurry figures), or wants a poster exported to PDF, even if they only say "海报", "做个 poster" or "poster for my talk".
---

# Make a poster

A poster is the paper's argument compressed to what a reader takes in standing up: the problem, what was
done, how far the evidence goes, and what to take away. Every number on it comes from the paper, and the
poster says where.

The output is one HTML file built from `assets/template.html`, rendered and checked by `scripts/render.mjs`.

**Paths in this skill** are relative to the folder that holds this SKILL.md (`${CLAUDE_SKILL_DIR}` in Claude
Code; in Codex, Antigravity and other agents, the folder your skill list gives for this file). Work out its
absolute path once, from the skill list rather than by guessing, and call it `SKILL_DIR` below.
Settle the board first (step 0), then: **fact sheet, drafts, refine, check**. The person decides by looking,
not by reading plans: put three to five finished-looking drafts side by side, let them pick one (or mix two),
and refine that one.

## 0. Board: size and orientation, before anything else

First look for settings the person saved last time:

```bash
node "$SKILL_DIR/scripts/prefs.mjs" show
```

If there are some, offer them in one line ("Use your saved settings: #1a5c38, A0 portrait, following
old-poster.pdf, your lab logo?") and skip the questions they answer. Anything marked missing is asked again.

The board sets the word budget and the grid (landscape suits three or four columns, portrait two columns and a
tall results box), so ask before reading the paper, unless the person has already said. Offer these choices:

- **A0 portrait** (841 x 1189 mm) or **A0 landscape** (1189 x 841 mm)
- **A1 portrait** (594 x 841 mm) or **A1 landscape** (841 x 594 mm)
- **North American boards**, width x height: **48 x 36 in** (the most common landscape board), **36 x 48 in**
  portrait, **60 x 36 in**, **72 x 48 in**, or **24 x 36 in** (a small portrait print)
- **The venue's own size**: ask them to check the call for posters, since a wrong guess wastes a print. Any
  size works: write it as width x height with a unit, `48x36in`, `140x90cm` or `1000x700mm`. The PDF comes out
  at exactly that size (inch sizes to the 0.01 inch) and the type scales with the board's area
- **Start with a common size for now**: build at A1 portrait and say so; changing it later is one attribute,
  but the rows and columns then need laying out again

In the same message, ask whether they have a poster they made before (a PDF or an image) to follow in format
and style, and which colour to use: their school's or lab's colour, a hex value, or none (then the template's
navy). Colours come from the person, never from you: every draft uses that one colour. If they give
none, use the navy; do not work out a school or its colour from the paper's affiliations. For a named school, use its colour from the school's own brand or identity page and say where it came
from; if you cannot find it there, say so and ask for the hex value rather than guessing one.

If they give an earlier poster, put it in `references/` and read its style:

```bash
node "$SKILL_DIR/scripts/style-from.mjs" references/old-poster.pdf
```

It measures the board's shape, the header band's colour and height, the box-title tint, the accent (the box
titles' text colour), the background and the grid (rows of boxes, with heights and widths in `--rows` and
`--cols` units), and prints the `--palette` value and grid lines to carry them over. Pixels can mislead (a
tinted card inside a box can pass for a box title), so open the reference yourself, compare, and note what
pixels cannot say: the header's arrangement, the box-title style, how large the figures are, the tone. The
reference gives style only: nothing from its content goes on the new poster.

Write the answer into `data-size` on the body tag (`A0-portrait`, `48x36in`, ...) and repeat it at the top of
the fact sheet. Render at the same size with `--size`. A landscape board takes a landscape preset: three
columns, story or hero.

## 1. Fact sheet: read the source and write down what a poster may claim

Read the paper itself (the `.tex` files, the PDF, or the repository's README and results), not a summary of it.
Then write a fact sheet. Every draft is built from it and from nothing else:

- **Title as a finding.** "From historical page to database record: where do AI agents lose evidence?" says
  what the poster answers; "BioEvidenceBench" alone does not.
- **One key-finding sentence** with the number that carries it.
- **The parts a poster can have**, one line each: motivation, method, results, one box a visitor can try or a
  limit, framework or takeaway, conclusion. Five or six of them make a poster; drafts choose and order them.
- **Every number that will appear**, each with where it is in the paper ("Table 2", "Fig. 3b", "§4.2",
  "results/summary.json"). A number with no place in the source does not go on the poster.
- **The figures**, each with its file and its aspect ratio (pixel width and height). Use the paper's own figures;
  redraw a chart only from the paper's printed numbers, and say so in its caption.
  Pull them out at print quality with `node "$SKILL_DIR/scripts/figures.mjs" <paper.pdf | latex-folder> --out fig`.
  From LaTeX it follows each `\includegraphics` to its file (PDF figures kept as SVG and drawn at 300 dpi), with
  caption and label. From a PDF it crops the region above each "Figure N" caption at 300 dpi and also pulls the
  embedded images at their own resolution. It lists everything in `fig/figures.json`; open each crop before
  using it, since a crop is a guess at where the figure starts (figures with text wrapped beside them are the
  usual misses).
- **What is not shown**: the scope and the limits the paper itself states. One line on the poster carries them.
- **The board** from step 0, and whether it is the venue's size or a placeholder still to confirm.

LaTeX sources, read rather than compiled (compiling someone's LaTeX runs their code):

- **Numbers in macros.** arXiv sources often keep results in `\newcommand` macros (`\fmaxAllK`); resolve each
  one to its value and keep the macro name in the fact sheet, so the number can be checked against the source.
- **Places without a PDF.** With no compiled PDF, table and section numbers are unknown: cite the section title
  and the label (`§ Results, tab:flashmax`) rather than guessing a number. With the PDF, use its numbers.
- **Figures drawn in TikZ** have no image file. Use the paper's PDF if there is one (`figures.mjs paper.pdf`
  crops it at print resolution); otherwise leave that figure out and say so, rather than redrawing it.
- **Resolution.** A figure needs about 150 pixels per inch of printed width: a box 40 cm wide needs about
  2,400 px. Convert PDF figures at a resolution that gets there (`pdftoppm -png -r 600` is not always enough
  for a wide figure on A0).

Show the fact sheet in a few lines (the title, the key finding, the numbers with their sources) so a wrong
number can be caught early, and go on to the drafts without waiting for a sign-off. If the board or a number is
uncertain, ask that one question.

## 2. Drafts: three to five posters to choose from

Build three to five complete drafts from the fact sheet, each from a different recipe in
`references/variants.md` (what it leads with, how the board is divided, its colours). Put them in `drafts/`
beside `fig/`, named by letter and recipe (`drafts/a-story.html`, `drafts/b-results-first.html`), each started
from the template (`node "$SKILL_DIR/scripts/render.mjs" --init drafts/a-story.html`), with `data-size` set on the
body tag and figures referenced as `../fig/...`. Give each a `poster-variant` and a `poster-pitch` meta tag. Build
each draft to pass the checks (step 4's rules apply to every draft), then put them side by side.

The quick way to more drafts: build one complete draft, copy it, and give each copy a preset layout; each
preset regrids the same boxes and sizes them in one step:

```bash
cp drafts/a-story.html drafts/b-results-first.html
node "$SKILL_DIR/scripts/render.mjs" drafts/b-results-first.html --preset results-first --no-pdf --no-png
```

Presets: `two-columns`, `three-columns`, `story`, `results-first`, `hero` (the results figure large), `zigzag`
(each figure beside a text box), `full-width` (one box a row, for text-heavy posters). Different content per draft
(what it leads with, which numbers are large) still needs its own edits. Then:

```bash
node "$SKILL_DIR/scripts/gallery.mjs" drafts/a-story.html drafts/b-results-first.html drafts/c-hero-figure.html --out drafts/gallery.html
```

It renders each draft (laying it out for the least empty space and letting it swap two boxes where that saves
real space, as below), writes `drafts/gallery.html` (cards with each preview, its name, its pitch and its check
result; a card opens that draft in the editor) and `drafts/gallery.png`. If the `show_poster_drafts` MCP tool is
available, call it with the draft HTML file paths so the person can inspect previews and pick or mix drafts
directly in an interactive card; otherwise show them `gallery.png` or point them to `gallery.html`, and ask
them to pick a letter or mix ("B's layout with D's title"). Do not write paragraphs comparing the drafts: the
pictures are the comparison.

For a poster in Chinese, Japanese or Korean, set `lang` on `<html>` (`zh-CN`, `ja`, `ko`) so the right
glyph forms are chosen; the check fails if the machine that renders has no font for some characters.

Each draft's grid: each `.row` sets its box widths in `--cols`, and `<main>` sets the row heights in `--rows`.
Give each box a `data-plan` naming its content and word budget. When the paper's text is not ready, or the person
asks to see layouts first, the drafts can be plans only: open them with `#mock` (or press **Mock**) and the gallery
shows the grids with each box's plan and no text.

Rules for the grid:

- A wide figure goes in a wide box, a tall figure in a narrow one. Measure each figure first (its pixel width
  and height) and place by aspect ratio: most empty space on posters is a wide figure in a narrow box.
- Reading order runs left to right, then down. Number the boxes in that order.
- Results get the most area. A method diagram can be smaller than it is in the paper.
- No box inside a box for decoration.

## 3. Refine the chosen draft

Copy the chosen draft to `poster.html` beside `fig/` (fix its figure paths back to `fig/...`), make the mix the
person asked for, and keep the other drafts in `drafts/` in case they change their mind. From here the person
edits in the browser (below) or tells you what to change; send the result through step 4 after each round.

The template's conventions, for every draft and for the final poster:

- `.lede` opens a box with one bold sentence a reader could stop at.
- `.kpis` holds two to four headline numbers: `<div class="kpi"><span class="v" data-src="Table 2">0.60 → 0.95</span><span class="l">value F1, library OCR to modern OCR</span></div>`.
  Every headline number carries `data-src`; the checker lists any that do not.
- `<figure class="fig"><img src="fig/x.png" alt="..."><figcaption>...</figcaption></figure>` for a figure. The
  image fills the space its box leaves (`object-fit: contain`), so a figure never forces overflow. Put several
  figures side by side in `<div class="figs">` (three square charts in one wide box).
- `.note` for scope, credits and asterisks; `.lost` (red) only for what the poster says goes wrong.
- Five type sizes and no others: title, numbers, box titles, body, notes. At A1 they are 64, 52, 28, 24 and
  20 px (A0 scales them by 1.414). Do not set a font size anywhere else; the checker flags text under the
  note size.
- Words: about 300 to 450 on an A1 poster, 400 to 600 on A0. Bullets over paragraphs. If a box needs more
  than about 80 words, it is two boxes or it is carrying something that belongs in the paper.
- Logos go in the header band; QR codes for the paper and the code go there too, labelled. Generate QR codes
  locally (for example the `qrcode` npm package) rather than through a web service, and decode each one from
  the rendered PNG before calling the poster done (`render.mjs` decodes them when `jsqr` and `pngjs` are
  installed beside the poster: `npm i jsqr pngjs`).
- Two parts in one box (when a recipe stacks two topics) each start with an `h3`; it takes the box-title size.
- Equations are MathML, never images: copy the LaTeX from the source and convert it (`echo '$$...$$' | pandoc
  -f latex -t html --mathml`, or write the MathML directly). Inline maths goes in the sentence; a key equation
  gets `<math display="block">`. The template sets the maths font and size; at most one or two equations per
  poster, each with its symbols explained in words. `render.mjs` warns when the machine has no maths font.

## 4. Check: render, measure, look

Run the script that sits beside this file (Node 18 or later):

```bash
node "$SKILL_DIR/scripts/render.mjs" poster.html
```

It writes `poster.pdf` (at the board's exact size) and `poster-preview.png` (half scale). If the print shop asks
for bleed, add `--bleed 3mm` (or what they ask for): the PDF grows by that much on every side, with the page
background and the header band running out to the edge, to be trimmed back to the board's size. It reports:

- **body fits the page**: the rows end above the bottom edge. A failure means the bottom of the poster is cut.
- **no box overflows**: each box's content fits the box. Cut words or shrink a figure's row; never lower
  the type below the five sizes.
- **no type under the note size.**
- **every image loads.**
- **sparse boxes** (warning): a box less than 55% full. The script then prints suggested row heights: each row
  as tall as its fullest text box needs, the rest given to the rows with figures (the page's **Balance rows**
  button does the same). Apply them, then fill what is still empty with content from the fact sheet (a larger figure,
  a number the paper reports, a limit). Never pad with generic text. With a single row, row heights cannot help:
  narrow the sparse box in `--cols` instead.
- **figures fill their frames** (warning): an image drawn in under 70% of its frame, which leaves bands of empty
  space around it. Give that figure a frame closer to its shape (a wider box for a wide chart).
- **empty space** is adjusted on every render, before the checks: row heights, box widths and the type scale
  (never below the five sizes) are set for the least empty space, counting unused box space and the bands around
  figures that do not fill their frames, with nothing overflowing and no figure squeezed small, and the result is
  saved into the HTML (`--dry-run` writes nothing; `--keep-layout` skips the step, for a layout the person set by
  hand and wants kept). With `--reorder` (the gallery passes it for drafts) it may also swap two boxes (in one row,
  or next to each other in reading order; never the first) when that saves at least 2% of the page, such as a
  wide chart stuck in a narrow column, and says which; the box numbers follow. Tell the person about any swap,
  and read the preview: it balances space, not meaning.
- **spare page**: when much of the page is spare, `--fit-type` reports the largest type scale (all five sizes,
  never below them) at which everything still fits, with its rows (the page's **Fit type** button does the
  same). Larger type shrinks the figures' frames, so look at the figures in the preview before keeping it.
- **images print at 150 dpi or more** (warning): export the figure larger from its source.
- **every headline number names its source** (warning).

Then read the preview PNG yourself and look at it as a visitor would: is the title readable from two metres,
does the eye know where to start, is any figure too small to read its axis labels? The numbers pass before
the look does; a poster that passes the script can still be badly composed.

Repeat build and check until the script prints PASS and the preview reads well. Report the check's result and
the files' paths; do not call the poster done without having looked at the render.

Before handing over, run the health check, which scores the poster from 0 to 100 against measurable rules: words
per square metre (300 to 400 is the aim), body type at print size (24 pt or more), the smallest and the title
type, text contrast (WCAG AA), contrast under simulated colour blindness, one key-finding sentence larger than
body text, every number's source, overflow and image resolution:

```bash
node "$SKILL_DIR/scripts/eval.mjs" poster.html
```

Give the person the score and each line that is not a pass, with its fix. It also checks a PDF of any poster,
one made in PowerPoint, LaTeX or Canva included (`eval.mjs their-poster.pdf`; needs poppler-utils): words, type
sizes, contrast and image resolution from page 1. When someone asks you to check or improve a poster they
already have, run it first.

### Without Playwright

`render.mjs` uses Playwright when it can import it (from the project, the poster's folder or a global
install). Without it, it falls back to a Chrome, Chromium or Edge on the machine (or `--chrome <path>`), which
prints the PDF and the preview but cannot measure, so the checks are skipped and the script says so. In that
case open the poster in a browser and press **Check**: the page runs the same checks itself. With no browser
binary at all (some sandboxes), the person can open the HTML and print it (margins none, background graphics
on) at the poster's paper size.

Agents that run commands in a sandbox (Codex's default, for one) usually stop the browser from starting; the
script then exits 2 and says so. Ask for that one command to run outside the sandbox rather than working
around it, and keep working on the HTML meanwhile.

## Editing in the browser

If the `open_poster_studio` MCP tool is available (in the Antigravity App), call it with the poster's path
(`poster.html`) to open **Poster Studio** beside the chat: it exposes the same presets, auto-layout, inline text
editing, drag handles, box swap, brand colour picker, live check and PDF export inside the app and saves edits
directly back to `poster.html` on disk.

The standalone HTML page also has a small toolbar (hidden in print):

- **Edit text**: every title, sentence, list item, caption, number and table cell becomes editable, and drag
  handles appear between rows and between boxes. In a list, Enter starts a new item and Backspace in an empty
  item removes it; elsewhere Enter finishes the edit (Shift+Enter breaks the line).
- **Layout…** (a menu) regrids the boxes to a preset in one click and sizes them; **Undo** goes back.
- **Auto layout** does what `--auto-layout` does; **Swap boxes** swaps the next two boxes clicked; **Balance
  rows** and **Fit type** are the older, partial versions; **A− / A+** scale all type; **Fit** fits the poster
  to the window; **Mock** toggles the plan view.
- **Colour** takes the person's colour (a school's or lab's) and derives the rest: titles darkened until they
  read on white, a pale tint behind box titles, white or near-black header text.
- Leaving **Edit text**, swapping boxes and choosing a layout each re-lay out the empty space by themselves.
- **Check** runs the checks; **Copy layout** copies sizes, order and colours as JSON (not text edits);
  **Save HTML** saves the edited page, text included: in Chrome and Edge the first save asks for the file
  (pick the poster's own file and later saves overwrite it, so the edits land in the project); elsewhere it
  downloads a copy to the downloads folder, which the person moves back or points you to.

If your platform has a browser you can drive (Antigravity's browser agent, a built-in browser or a Chrome
extension), you can open the poster and use these controls yourself, then read the result with `render.mjs`.

Tell the person: after editing text, press **Auto layout** and **Check**; to keep text edits, use **Save HTML**
and send the file; for layout and colours alone, **Copy layout** is enough.

When the person pastes a copied layout back, apply it with `posterAPI.setLayout` semantics: `rows` into
`<main style="--rows:...">`, each `cols` into that row's `--cols`, `fontScale` into `<body style="--k:...">`,
`palette` into the body's `--band`, `--accent`, `--soft`, `--band-ink`, and `order` (boxes by their original
index) by moving the `<section>`s and renumbering them.

When they send a saved HTML file, use it as the new source and render it first. Each text element carries the
numbers it had when the poster was built (`data-nums`), so any number edited by hand is listed under "numbers
edited by hand". Check each against the fact sheet and the paper before anything else. If it is in the paper,
set that element's `data-nums` to its new numbers (and its `data-src` if the source changed). If it is not,
say so plainly and do not print the poster until the person has decided: a hand-edited number is the one
place a wrong figure can get onto the poster.

## Saving settings for next time

When the poster is done, ask once whether to keep its settings for the next poster: the colour (and accent),
the board, the earlier poster followed, the logo files, and, only if the person says yes to those separately,
their name and affiliation. Save only what they agree to:

```bash
node "$SKILL_DIR/scripts/prefs.mjs" save --colour "#1a5c38" --size A0-portrait --reference references/old-poster.pdf --logo fig/logo.png
```

The file stays on their computer (`prefs.mjs path` prints where); never copy it into the poster's folder or a
repository. `prefs.mjs forget [key]` removes one setting or all of them. In a sandbox that starts empty each
time, saving does nothing useful: say so instead of saving.

## What to check before handing over

Read `references/checklist.md` and go through it. The two failures that matter most are a number that is not
in the paper and a figure whose meaning changed in the cut: a crop that drops a baseline, a chart redrawn with
a different axis, a claim turned from "suggests" into "shows".
