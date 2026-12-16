# academic-poster

An agent plugin that turns a paper into a print-ready academic poster. One skill, `make-poster`. It packages for
Claude Code, OpenAI Codex and Google Antigravity from the same files; see [docs/platforms.md](docs/platforms.md).

The poster is a single HTML file: no build step, no CDN, it opens from disk. Claude first asks the board size and
orientation (A0 or A1, portrait or landscape, the venue's own size, or a common size for now), your colour (a
school's or lab's), and whether you have an earlier poster to follow: give one, and the new poster takes its grid,
header and colours. With your permission it remembers your colour, board, earlier poster and logo for next time, in a file on your
own computer. Then you choose by looking rather than by reading:

1. **Fact sheet.** The agent reads the paper and lists what a poster may claim: the title as a finding, the key
   finding, every number with where it is in the paper, the figures and the stated limits.
2. **Drafts.** Three to five complete posters, each leading with something different (the story, the results,
   one hero figure, the numbers, the method) in its own layout, in your colour, all from the same fact sheet.
   With an earlier poster, draft A follows its format.
   `scripts/gallery.mjs` puts them side by side; you pick one by letter or mix two.
3. **Refine.** The chosen draft becomes `poster.html`; you edit it in the browser or say what to change.
4. **Check.** `scripts/render.mjs` first lays the poster out for the least empty space (row heights, box
   widths, type scale), then prints the PDF at the board's size and a preview PNG, and reports overflow,
   cut-off rows, small type, missing or low-resolution images, missing fonts, boxes under 55% full and numbers
   with no source.

![Three drafts of the BioEvidenceBench poster side by side](examples/bioevidencebench/drafts/gallery.png)

In the browser you can switch between seven preset layouts in one click, edit any text, swap boxes, drag row and
column dividers, scale the type, set your colour, run the same checks, copy the layout back to the agent, or save
the edited HTML. The empty space is re-laid out after each of these by itself; Undo goes back.

## Sizes

A1 and A0, portrait or landscape: set `data-size` on `<body>` (`A1-portrait`, `A0-portrait`, ...).

## Requirements

Node 18 or later for the render script. It uses Playwright when it can import it; otherwise it falls back to a
Chrome, Chromium or Edge on the machine (or `CHROME_PATH`), which makes the PDF and the preview but cannot
measure, so the checks then run from the poster's own **Check** button in a browser.

## Try it

From a clone of this repository:

```bash
claude --plugin-dir .
```

or, once you have access to the repository, as a marketplace:

```
/plugin marketplace add dekunsun/academic-poster
/plugin install academic-poster@academic-poster
```

**Codex** (tested with codex-cli 0.178): Codex reads this repository's marketplace and the root `plugin.json`.

```bash
codex plugin marketplace add dekunsun/academic-poster   # or a local clone: codex plugin marketplace add ./
codex plugin add academic-poster@academic-poster
```

**Antigravity** (validated and installed with agy 1.5.31; no agent session run yet): Antigravity reads the root
`plugin.json`. Install from the repository URL, not the marketplace file.

```bash
agy plugin validate --strict .
agy plugin install https://github.com/dekunsun/academic-poster
```

Codex and Antigravity run commands in a sandbox that usually stops the browser from starting; allow the render
command to run outside it when the agent asks.

Then ask for a poster from a paper. `examples/bioevidencebench/` holds a poster built with it.
