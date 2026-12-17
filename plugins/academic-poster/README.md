# Academic Poster

Turn a paper into a print-ready academic poster, in Claude Code, OpenAI Codex or Google Antigravity.

- **Settle the board once, then one pass.** Confirm board size, colour and any reference poster up front; reading the
  paper and building all drafts then run in one go.
- **Three to five finished drafts side by side.** Compare story-led, results-first and figure-led posters visually —
  pick a letter or mix two (*"B's layout with D's title"*).
- **Follow a poster you made before.** Point at an earlier PDF or image to inherit its header band, palette and grid —
  visual style only, never old text.
- **Every number traced to the paper.** Each headline metric links to its source (`Table 2`, `Fig. 3b`), and any
  number edited by hand stays flagged until verified.
- **Automatic layout, no empty boxes.** Solves row heights, column widths and five fixed type sizes (even swapping
  adjacent boxes to cut wasted space) for A0 or A1, portrait or landscape.
- **Edit in any browser — or Poster Studio in Antigravity.** One offline HTML file with seven layout presets, draggable
  dividers and inline editing, plus inline **Poster Drafts** and **Poster Studio** in the Antigravity App.
- **Print-flight checks and exact-size PDF.** Catches overflow, `<150 dpi` figures, missing CJK fonts, bad QR codes
  and unsourced numbers, then exports a PDF within `0.1 mm` of board size.
- **Remembers your lab's defaults.** With your permission, saves colour, board size, reference poster and logo locally
  on your computer for next time.
- **One plugin across three agents, local by design.** Same package for Claude Code, OpenAI Codex and Google
  Antigravity — MIT-licensed, no server and zero data collection.

The bundled local stdio MCP server (declared in mcp_config.json) runs locally over standard input and output,
reads and writes only poster HTML files, figures, and previews inside your workspace, and makes no network
requests. The plugin itself has no remote server and collects no data; the paper and requests you give your
AI agent are handled by that agent's provider under its own privacy policy.
Privacy and terms: https://ai4s.fyi/academic-poster.
Source, examples and notes: https://github.com/dekunsun/academic-poster.
