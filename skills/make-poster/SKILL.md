---
name: make-poster
description: Build a print-ready academic poster (A0 or A1, portrait or landscape) from a paper, a LaTeX or Overleaf project, a preprint, a repository or an existing poster, as one self-contained HTML file that opens in a browser, can be edited there, and prints to PDF. Use whenever someone asks for a research or conference poster, wants a paper turned into a poster, wants a poster's layout fixed (overflow, empty space, small type, blurry figures), or wants a poster exported to PDF, even if they only say "海报", "做个 poster" or "poster for my talk".
---

# Make a poster

A poster is the paper's argument compressed to what a reader takes in standing up: the problem, what was
done, how far the evidence goes, and what to take away. Every number on it comes from the paper, and the
poster says where.

The output is one HTML file built from `assets/template.html`, rendered and checked by `scripts/render.mjs`.

**Paths in this skill** are relative to the folder that holds this SKILL.md (`${CLAUDE_SKILL_DIR}` in Claude
Code; in Codex, Antigravity and other agents, the folder your skill list gives for this file). Work out its
absolute path once, from the skill list rather than by guessing, and call it `SKILL_DIR` below.
Settle the board first (step 0), then work in four passes and show the person the result of each before the
next: **brief, mockup, build, check**.

## 0. Board: size and orientation, before anything else

The board sets the word budget and the grid (landscape suits three or four columns, portrait two columns and a
tall results box), so ask before reading the paper, unless the person has already said. Offer these choices:

- **A0 portrait** (841 x 1189 mm) or **A0 landscape** (1189 x 841 mm)
- **A1 portrait** (594 x 841 mm) or **A1 landscape** (841 x 594 mm)
- **The venue's own size**: ask them to check the call for posters, since a wrong guess wastes a print. The
  template has only the four sizes above; for any other (48 x 36 in, say), tell the person so and use the one
  with the same orientation and the closest shape
- **Start with a common size for now**: build at A1 portrait and say so; changing it later is one attribute,
  but the rows and columns then need laying out again

Write the answer into `data-size` on the body tag and repeat it at the top of the brief.

## 1. Brief: read the source and write down what the poster will claim

Read the paper itself (the `.tex` files, the PDF, or the repository's README and results), not a summary of it.
Then write a short brief in the chat:

- **Title as a finding.** "From historical page to database record: where do AI agents lose evidence?" says
  what the poster answers; "BioEvidenceBench" alone does not.
- **One key-finding sentence** with the number that carries it.
- **The boxes, in reading order**, one line each on what the box shows. Five or six boxes is usual:
  motivation, method, results, one box a visitor can try or a limit, framework or takeaway, conclusion.
- **Every number that will appear**, each with where it is in the paper ("Table 2", "Fig. 3b", "§4.2",
  "results/summary.json"). A number with no place in the source does not go on the poster.
- **The figures**, each with its file, its aspect ratio and the box it goes in. Use the paper's own figures;
  redraw a chart only from the paper's printed numbers, and say so in its caption.
- **What is not shown**: the scope and the limits the paper itself states. One line on the poster carries them.
- **The board** from step 0, and whether it is the venue's size or a placeholder still to confirm.

Ask the person to confirm the brief before laying anything out. Content decided here is cheap to change;
content changed after layout means relaying out.

## 2. Mockup: the layout as labelled boxes

Copy `assets/template.html` next to the figures (`poster.html`, with figures in `fig/`; `node "$SKILL_DIR/scripts/render.mjs" --init poster.html` makes the copy) and set `data-size` on
`<body>`. For a poster in Chinese, Japanese or Korean, set `lang` on `<html>` (`zh-CN`, `ja`, `ko`) so the right
glyph forms are chosen; the check fails if the machine that renders has no font for some characters. Lay out rows and boxes for the brief: each `.row` sets its box widths in `--cols`, and `<main>` sets
the row heights in `--rows`. Give each box a `data-plan` naming its content and word budget. Open it with
`#mock` (or press **Mock**) and show the person the render: they see the grid with each box's plan and no text yet.

Rules for the grid:

- A wide figure goes in a wide box, a tall figure in a narrow one. Measure each figure first (its pixel width
  and height) and place by aspect ratio: most empty space on posters is a wide figure in a narrow box.
- Reading order runs left to right, then down. Number the boxes in that order.
- Results get the most area. A method diagram can be smaller than it is in the paper.
- No box inside a box for decoration.

## 3. Build: put the content in

Fill the boxes from the brief. The template's conventions:

- `.lede` opens a box with one bold sentence a reader could stop at.
- `.kpis` holds two to four headline numbers: `<div class="kpi"><span class="v" data-src="Table 2">0.60 → 0.95</span><span class="l">value F1, library OCR to modern OCR</span></div>`.
  Every headline number carries `data-src`; the checker lists any that do not.
- `<figure class="fig"><img src="fig/x.png" alt="..."><figcaption>...</figcaption></figure>` for a figure. The
  image fills the space its box leaves (`object-fit: contain`), so a figure never forces overflow. Put several
  figures side by side in `<div class="figs">` (three square charts in one wide box).
- `.note` for scope, credits and asterisks; `.lost` (red) only for what the poster says goes wrong.
- Five type sizes and no others: title, numbers, box titles, body, notes. At A1 they are 80, 52, 32, 24 and
  20 px (A0 scales them by 1.414). Do not set a font size anywhere else; the checker flags text under the
  note size.
- Words: about 300 to 450 on an A1 poster, 400 to 600 on A0. Bullets over paragraphs. If a box needs more
  than about 80 words, it is two boxes or it is carrying something that belongs in the paper.
- Logos go in the header band; QR codes for the paper and the code go there too, labelled. Generate QR codes
  locally (for example the `qrcode` npm package) rather than through a web service, and decode each one from
  the rendered PNG before calling the poster done.

## 4. Check: render, measure, look

Run the script that sits beside this file (Node 18 or later):

```bash
node "$SKILL_DIR/scripts/render.mjs" poster.html
```

It writes `poster.pdf` (at the board's exact size) and `poster-preview.png` (half scale), and reports:

- **body fits the page**: the rows end above the bottom edge. A failure means the bottom of the poster is cut.
- **no box overflows**: each box's content fits the box. Cut words or shrink a figure's row; never lower
  the type below the five sizes.
- **no type under the note size.**
- **every image loads.**
- **sparse boxes** (warning): a box less than 55% full. The script then prints suggested row heights: each row
  as tall as its fullest text box needs, the rest given to the rows with figures (the page's **Balance rows**
  button does the same). Apply them, then fill what is still empty with content from the brief (a larger figure,
  a number the paper reports, a limit). Never pad with generic text.
- **images print at 150 dpi or more** (warning): export the figure larger from its source.
- **every headline number names its source** (warning).

Then read the preview PNG yourself and look at it as a visitor would: is the title readable from two metres,
does the eye know where to start, is any figure too small to read its axis labels? The numbers pass before
the look does; a poster that passes the script can still be badly composed.

Repeat build and check until the script prints PASS and the preview reads well. Report the check's result and
the files' paths; do not call the poster done without having looked at the render.

### Without Playwright

`render.mjs` uses Playwright when it can import it (from the project, the poster's folder or a global
install). Without it, it falls back to a Chrome, Chromium or Edge on the machine (or `CHROME_PATH`), which
prints the PDF and the preview but cannot measure, so the checks are skipped and the script says so. In that
case open the poster in a browser and press **Check**: the page runs the same checks itself. With no browser
binary at all (some sandboxes), the person can open the HTML and print it (margins none, background graphics
on) at the poster's paper size.

Agents that run commands in a sandbox (Codex's default, for one) usually stop the browser from starting; the
script then exits 2 and says so. Ask for that one command to run outside the sandbox rather than working
around it, and keep working on the HTML meanwhile.

## Editing in the browser

The page has a small toolbar (hidden in print): **Edit text** makes the text editable and shows drag handles
between rows and between boxes; **Mock** toggles the plan view; **A− / A+** scale all type; **Fit** fits the
poster to the window; **Balance rows** sets row heights to the content; **Check** runs the checks; **Copy layout** copies the layout as JSON; **Save HTML**
downloads the edited page.

When the person pastes a copied layout back, write its `rows` into `<main style="--rows:...">`, each `cols`
into that row's `--cols`, and `fontScale` into `<body style="--k:...">`. When they send a saved HTML file, use it as
the new source.

## What to check before handing over

Read `references/checklist.md` and go through it. The two failures that matter most are a number that is not
in the paper and a figure whose meaning changed in the cut: a crop that drops a baseline, a chart redrawn with
a different axis, a claim turned from "suggests" into "shows".

## Credits

The live editor and the measure-then-fix loop follow Ethan Weber's posterskill
(github.com/ethanweber/posterskill); the brief-and-mockup-before-HTML order and the source-fidelity
checklist follow LEON-gittech's Skill2Poster (github.com/LEON-gittech/Skill2Poster). The code here is
written new; neither project's code is copied.
