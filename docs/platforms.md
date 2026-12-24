# Claude Code and OpenAI Codex

How `academic-poster` packages for Claude Code and OpenAI Codex from one set of files. The Google Antigravity
edition is a separate repository, [academic-poster-antigravity](https://github.com/dekunsun/academic-poster-antigravity);
this one carries that plugin code (its 1.0.2), at version 1.5.0 with the differences below.

## Layout

```
.claude-plugin/marketplace.json               marketplace for Claude Code and Codex: one plugin, ./plugins/academic-poster
plugins/academic-poster/                      the plugin: all that gets installed
  .claude-plugin/plugin.json                  Claude Code manifest (+ icon.png)
  plugin.json                                 Agent Plugins 1.0.0 manifest (Codex), OpenAI settings under extensions."com.openai"
  assets/icon.png, icon.svg                   the icon
  skills/academic-poster/                     SKILL.md, scripts/, assets/poster.html, references/
evals/, examples/, docs/                      not installed
```

## Differences from the Antigravity edition

| | Antigravity edition 1.0.2 | This repository, 1.5.0 |
|---|---|---|
| Skill, scripts, template, references | as published there | the same, except: no environment variables are read (`--allow-unsandboxed` and `settings.mjs --file` replace `ACADEMIC_POSTER_ALLOW_UNSANDBOXED` and `ACADEMIC_POSTER_SETTINGS`; `settings.mjs forget --field` replaces `--key`), no `#!` first lines, scratch folders sit beside the output instead of the system's temporary folder, and the poster's "key finding" is the "main finding" (check id `main-finding`, class `.node.main`; a poster made earlier that uses `class="node key"` loses that box's accent until the class is renamed) |
| Figures and checks | as published there | `figures.mjs` finds the region above a caption differently and draws at 600 dpi; figures are not capped at 9% of the page height unless the panel says `data-figures="small"`; `figure-size` also advises under 2.5% of the page area; text running out of a flow node, a stat card or a split half is overflow; affiliation marks, label lists ("Tables 1 and 2") and names with a slash (ViT-B/16) are not untraced numbers; ∼ before a number is read as ≈; `variants.mjs` scores each look and the current poster, counts small figures and reordered panels against a look, and takes `--keep-colour`; empty width in a text-only panel counts as empty space, and one part-empty panel raises the whitespace advice; `render.mjs` says when a layout changed the panel order. Added in 1.4.0: automatic layout keeps a layout that fits unless a new one gains 1% of the page; blank blocks inside panels are measured and advised on; `--keep-order` for presets and looks; `tables.mjs` writes a paper's tables as rows of cells; one-page PDF figures in a workspace are drawn as SVG and PNG; a figure whose lettering would print under 12 pt is advised on; `claims.mjs` lists untagged numbers that pass only because a claim has the same value. Added in 1.5.0: numbers beside Chinese, Japanese or Korean text, the upper end of a range, LaTeX numbers and numbers written against a unit (500ms, 300K) are checked; automatic layout gives the same result when repeated and does not settle on a collapsed figure or an overflow; text printed over text is overflow; advice for a header over 25% of the page and for small lettering in SVG figures |
| Manifests | `plugin.json` in Antigravity's own schema | `.claude-plugin/plugin.json`, and `plugin.json` in the Agent Plugins 1.0.0 schema with OpenAI's listing under `extensions."com.openai"` |
| Install | `agy plugin install ./plugins/academic-poster` | Claude Code and Codex marketplaces (`.claude-plugin/marketplace.json`) |
| Validator in the tests | `agy plugin validate --strict` | `claude plugin validate` |
| Version | 1.0.2 | 1.5.0. 1.2.0 was the same files as 1.0.2; 1.3.0 to 1.5.0 add the differences in this table |

What 1.2.0 drops from this repository's 1.1.0: the `make-poster` skill (now `academic-poster`), the local MCP
server and its two MCP Apps views (Poster Drafts, Poster Studio), and the Antigravity manifests. The drafts and
looks galleries are now HTML pages and images made by `drafts.mjs` and `variants.mjs`, and the delivered poster
keeps its own editing toolbar in any browser.

## Notes per agent

| | Claude Code | OpenAI Codex |
|---|---|---|
| Manifest it reads | `.claude-plugin/plugin.json` | `plugin.json` (Agent Plugins) |
| Skill name | `academic-poster:academic-poster` | `academic-poster:academic-poster` |
| Skill folder | the skill finds its scripts relative to its own `SKILL.md` (`SKILL_DIR`), so no client variable is needed | same |
| Command sandbox | permission prompts | its own sandbox, which usually stops Chromium; the render command has to be allowed to run outside it, and Chromium's own sandbox is still required |
| Validator | `claude plugin validate` | none documented; OpenAI's upload checks |
