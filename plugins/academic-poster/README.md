# Academic Poster

Turn a paper into a print-ready academic poster, in Claude Code, OpenAI Codex or Google Antigravity.

- **Every number traced to the paper.** The agent first writes a fact sheet: each number with where it is in the
  paper. Every poster is built from it, each headline number names its source, and numbers you edit by hand
  are flagged for checking.
- **Drafts to pick from.** Three to five finished drafts side by side, in your colour; pick one by its letter,
  or ask for one that follows a poster you made before.
- **No empty boxes.** Row heights, box widths and type size are laid out automatically, at five fixed type
  sizes, A0 or A1, portrait or landscape.
- **Interactive UI and browser editing.** In the Antigravity App, a bundled MCP App opens an inline Drafts
  picker card and a side-panel or full-page Poster Studio editor that writes edits back to disk. In any
  browser, the standalone poster HTML file includes the same toolbar (seven layouts, inline editing, box
  swaps, brand colour picker, layout checks, and PDF export at the board's exact size).

The bundled local stdio MCP server (declared in mcp_config.json) runs locally over standard input and output,
reads and writes only poster HTML files, figures, and previews inside your workspace, and makes no network
requests. The plugin itself has no remote server and collects no data; the paper and requests you give your
AI agent are handled by that agent's provider under its own privacy policy.
Privacy and terms: https://ai4s.fyi/academic-poster.
Source, examples and notes: https://github.com/dekunsun/academic-poster.
