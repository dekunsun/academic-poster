# academic-poster

An agent plugin that turns a paper into a print-ready academic poster. One skill, `make-poster`. It packages for
Claude Code, OpenAI Codex and Google Antigravity from the same files; see [docs/platforms.md](docs/platforms.md).

The poster is a single HTML file: no build step, no CDN, it opens from disk. Claude builds it in four passes and
shows you each one:

1. **Brief.** Claude reads the paper and writes down the title (as a finding), the key-finding sentence, the
   boxes in reading order, every number with where it is in the paper, the figures and the stated limits. You
   confirm it before anything is laid out.
2. **Mockup.** The layout as labelled boxes, each with its plan and word budget (open the file with `#mock`).
3. **Build.** The content goes in, at five fixed type sizes, with each headline number tagged with its source.
4. **Check.** `scripts/render.mjs` prints the PDF at the board's size and a preview PNG, and reports overflow,
   cut-off rows, small type, missing or low-resolution images, boxes under 55% full and numbers with no source.

In the browser you can edit text, drag row and column dividers, scale the type, run the same checks, copy the
layout back to Claude, or save the edited HTML.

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

## Credits

Two projects showed the way, and this plugin is written new rather than copied from either:

- [posterskill](https://github.com/ethanweber/posterskill) by Ethan Weber: the poster as a live editor, a
  programmatic API the checks run through, and measuring the render to remove empty space.
- [Skill2Poster](https://github.com/LEON-gittech/Skill2Poster) by LEON-gittech: settle the content and a layout
  mockup before building, rebuild from the paper's own text, and a QA checklist for source fidelity and layout.
