# Submission sheet

What each plugin directory asks for, filled in from the manifests. Nothing here is submitted by the plugin;
the author submits.

| Field | Value |
|---|---|
| Name (id) | `academic-poster` |
| Display name | Academic Poster |
| Version | 1.1.0 |
| Short description (OpenAI, at most 30 characters) | Paper to print-ready poster |
| Description (153 characters) | Turn a paper into a print-ready academic poster: drafts to pick from, every number traced to the paper, automatic layout, browser editing and PDF export. |
| Long description | Reads your paper and lists every number with its place in the paper, then shows three to five finished drafts side by side to pick from. Lays out the empty space automatically, lets you edit, swap boxes and switch layouts in the browser, can follow a poster you made before, and exports a PDF at the board's exact size. The plugin itself has no server and collects no data; the paper and requests you give your AI agent are handled by that agent's provider under its own privacy policy. |
| Developer | Dekun Sun (https://ai4s.fyi/about) |
| Homepage | https://ai4s.fyi/academic-poster |
| Privacy policy | https://ai4s.fyi/academic-poster#privacy (source: PRIVACY.md) |
| Terms | https://ai4s.fyi/academic-poster#terms (source: TERMS.md) |
| Repository | https://github.com/dekunsun/academic-poster (plugin in `plugins/academic-poster/`) |
| Licence | MIT (`LICENSE`, also inside the plugin folder) |
| Icon | `plugins/academic-poster/assets/icon.png` (1024 x 1024; SVG beside it): a poster in A1 proportions on a golden easel |
| Screenshots | `examples/bioevidencebench/drafts/gallery.png` (drafts side by side), `docs/img/evidence-traceability.png` (a number traced to the paper) |
| Keywords | poster, academic, conference, paper, pdf, research |
| Category (OpenAI) | Education & Research (use the dashboard's exact category name if it differs) |
| Capabilities (OpenAI) | Academic poster generation · Evidence traceability · Automatic layout · PDF export |
| Brand colour | #0B2A63 |
| Support | https://github.com/dekunsun/academic-poster/issues |
| OpenAI default prompts | Make an A0 academic poster from my paper. · Turn my research paper into three poster drafts. · Create a poster in my university's colours. |
| OpenAI availability | Desktop only (`requires_local_executor: true`): the PDF, the checks and the automatic layout run Node and a browser locally |
| Antigravity MCP Apps | Local `stdio` server `studio` (`mcp_config.json`) serving `ui://academic-poster/drafts.html` (inline draft picker) and `ui://academic-poster/studio.html` (`aux_pane` + `global` Poster Studio); no remote server or auth required |
| Suggested prompts | Make an A0 poster from this paper · Turn my paper into a poster in my school's colours · Make a poster like my last one for this paper |
| Data collected | none by the plugin (no server, no network requests); what the person shares with their AI agent is handled by that agent's provider |
| Needs | Node 18+; Playwright, or Chrome, Chromium or Edge, for the PDF and the checks |

## Install lines

- Claude Code: `/plugin marketplace add dekunsun/academic-poster`, then `/plugin install academic-poster@academic-poster`
- Codex: `codex plugin marketplace add dekunsun/academic-poster`, then `codex plugin add academic-poster@academic-poster`
- Antigravity: `agy plugin install https://github.com/dekunsun/academic-poster/tree/main/plugins/academic-poster`

## Where to submit

- Claude: Anthropic's plugin directory submission.
- OpenAI: the plugin submission portal (developers.openai.com/plugins/deploy/submission). Plugins with lifecycle
  hooks are not eligible; this one has none.
- Antigravity: the Antigravity Marketplace partner intake form (linked from antigravity.google/docs/build-plugins).
  Requires zero validation errors (`agy plugin validate plugins/academic-poster`: passes, with one expected warning
  that `.antigravity-plugin/plugin.json` takes precedence over the shared `plugin.json`).

## Checked before submitting (16 December 2026)

| Check | Result |
|---|---|
| `claude plugin validate .` and `claude plugin validate plugins/academic-poster` | pass (v1.0.0) |
| Claude Code: marketplace add + install | installs 1.0.0, enabled |
| Codex 0.178: marketplace add from GitHub + plugin add | installs 1.0.0 (284 KB) |
| Antigravity agy 1.5.31: validate + install from the GitHub subfolder URL | passes, installs 1.0.0 (276 KB), skill found |
| Shared `plugin.json` against the Agent Plugins 1.0.0 schema | valid |
| Every script from the new path (init, render with colour, preset, gallery, style-from, prefs) | pass |
| Codex agent session, render allowed outside the sandbox: init, set A0 landscape, render | PDF 1189 x 841 mm, checks pass |
| MCP Apps `stdio` protocol, UI host & CLI fallback, real headless Chrome Shadow DOM edit + write-back + PDF render (v1.1.0) | pass |
