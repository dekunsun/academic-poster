# Submission sheet

What the Claude and OpenAI plugin directories ask for, filled in from the manifests. Nothing here has been
submitted; the author submits.

| Field | Value |
|---|---|
| Name (id) | `academic-poster` |
| Display name | Academic Poster |
| Version | 1.2.0 |
| Description | Turn research into print-ready posters you can edit, from a paper, a draft or results, with numbers traced to their sources. |
| Short description (OpenAI, at most 30 characters) | Research to print-ready poster |
| Long description (OpenAI) | in `plugins/academic-poster/plugin.json`, `extensions."com.openai".interface.longDescription` |
| Developer | Dekun Sun (https://ai4s.fyi/about) |
| Homepage | https://ai4s.fyi/academic-poster |
| Privacy policy | https://github.com/dekunsun/academic-poster/blob/main/PRIVACY.md |
| Terms | https://github.com/dekunsun/academic-poster/blob/main/TERMS.md |
| Security and architecture | [SECURITY.md](../SECURITY.md) |
| Support | https://github.com/dekunsun/academic-poster/issues |
| Licence | MIT (`LICENSE`, also inside the plugin folder) |
| Icon | `plugins/academic-poster/assets/icon.png` (SVG beside it) |
| Screenshots | `docs/images/` (looks, numbers, figures, layout, verdict, sizes, edit) |
| Category (OpenAI) | Education & Research |
| Capabilities (OpenAI) | Academic poster generation · Evidence traceability · Automatic layout · PDF export |
| Starter prompts | Make an A1 portrait poster from paper.pdf · Build a 48x36in poster from this repository's README and results, without a paper · Check poster.html: numbers against their sources, overflow and print size |
| OpenAI availability | Desktop only (`requires_local_executor: true`): the PDF and the checks run Node and a browser locally |
| Data collected | none by the plugin; what the person shares with their agent is handled by that agent's provider |
| Needs | Node 18+; Playwright with Chromium (sandbox on); Poppler for PDF inputs |

## Install lines

- Claude Code: `/plugin marketplace add dekunsun/academic-poster`, then `/plugin install academic-poster@academic-poster`
- Codex: `codex plugin marketplace add dekunsun/academic-poster`, then `codex plugin add academic-poster@academic-poster`

## Where to submit

- Claude: Anthropic's plugin directory submission.
- OpenAI: the Plugins dashboard (developers.openai.com/plugins/deploy/submission), as a skills-only plugin: no
  MCP server, apps or hooks, so no review cases or demo recording are needed. The upload is a ZIP of
  `plugins/academic-poster/` with the plugin at the ZIP's root: `python3 scripts/package-openai.py` builds it as
  `dist/academic-poster-<version>-openai.zip`, after checking the limits OpenAI's submission pages state. Needs a verified developer identity and an
  organization owner or a member with Apps Management Write.

## Checked before submitting

| Check | Result |
|---|---|
| `claude plugin validate .` and `claude plugin validate plugins/academic-poster` | see the pull request that ports 1.0.2 |
| `plugins/academic-poster/plugin.json` against the Agent Plugins 1.0.0 schema | valid (2026-12-19) |
| Offline test suite (`node evals/run.mjs`) | see [workflow runs](https://github.com/dekunsun/academic-poster/actions/workflows/ci.yml) |
| Install in Claude Code and Codex, and an agent run in each, at 1.2.0 | not yet done |
| `requires_local_executor` | kept from 1.1.0; OpenAI's submission pages read on 2026-12-17 do not list it, so check it against the upload's findings |
