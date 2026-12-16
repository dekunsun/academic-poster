# One plugin, three agents

How `academic-poster` packages for Claude Code, OpenAI Codex and Google Antigravity from one set of files, what
was tested, and what got in the way. Checked December 2026 against the vendors' docs and, where a CLI could be
run, against the CLI itself.

## Layout

```
.claude-plugin/marketplace.json                      marketplace for Claude Code and Codex: one plugin, ./plugins/academic-poster
plugins/academic-poster/                             the plugin: all that gets installed (about 358 KB)
  .claude-plugin/plugin.json                         Claude Code manifest (+ icon.png)
  plugin.json                                        Agent Plugins 1.0.0 manifest (Codex), OpenAI settings under extensions.com.openai
  .antigravity-plugin/plugin.json                    Antigravity's own manifest (display name, logo, prompts); it takes precedence there
  mcp_config.json                                    Antigravity native MCP config (local stdio server for MCP Apps UI)
  assets/icon.png, icon.svg                          the icon
  scripts/mcp-server.mjs                             zero-dependency MCP stdio server (drafts + studio resources & tools)
  ui/drafts.html, ui/studio.html                     MCP Apps (2026-01-26) single-file interactive views
  skills/make-poster/                                SKILL.md, scripts/, assets/template.html, references/
examples/, docs/, PRIVACY.md, TERMS.md               not installed
```

Moving the plugin into a subfolder fixed item 4 below: installs used to copy the whole repository, `.git` included
(about 18 MB).

## Compatibility

| | Claude Code | OpenAI Codex | Google Antigravity |
|---|---|---|---|
| Manifest it reads | `.claude-plugin/plugin.json` | root `plugin.json` (Agent Plugins); legacy `.codex-plugin/plugin.json`; "Claude-compatible" manifests | `.antigravity-plugin/plugin.json`, else root `plugin.json` (native or Agent Plugins 1.0.0/1.1.0) |
| Marketplace file | `.claude-plugin/marketplace.json` | `.agents/plugins/marketplace.json`; also `.claude-plugin/marketplace.json` | partner intake form; `agy plugin install <github url>` |
| Skill location | `skills/<name>/SKILL.md` | same | same; frontmatter `name` must equal the folder name |
| Interactive UI | — | — | MCP Apps (`io.modelcontextprotocol/ui` `2026-01-26` + `com.google.antigravity/ui` `aux_pane`/`global`) via `mcp_config.json`; CLI falls back to plain-text tool outputs |
| Skill folder variable | `${CLAUDE_SKILL_DIR}` | none (unset; tested) | none documented |
| Hook/MCP root variable | `${CLAUDE_PLUGIN_ROOT}` | `PLUGIN_ROOT`, plus `CLAUDE_PLUGIN_ROOT` for compatibility | `PLUGIN_ROOT` |
| SKILL.md size | not stated | not stated | body over 24,000 bytes flagged |
| Validator | `claude plugin validate .` | none documented | `agy plugin validate --strict .` (also takes a `marketplace.json`) |
| Directory listing needs | license, icon | submission portal; no lifecycle hooks | logo (square, 128 px+), author, version, README, zero validation errors |
| Command sandbox | permission prompts | bubblewrap sandbox by default | terminal permission |

## What was tested

| Test | Result |
|---|---|
| `claude plugin validate .` | passes |
| Root `plugin.json` against the Agent Plugins 1.0.0 JSON schema | valid |
| `codex plugin marketplace add ./` then `codex plugin add academic-poster@academic-poster` (0.178.0) | installs; the skill appears as `academic-poster:make-poster` |
| Codex agent: `--init` a poster, set A0 landscape, render | finds the skill folder and the script, edits the size; the render stops in Codex's sandbox (Chrome cannot start) and the script now says why and what to do |
| Render outside Codex's sandbox | passes on this machine with Playwright and with the Chrome command line (PDF 1189 x 841 mm) |
| `agy plugin validate --strict .` (agy 1.5.31) | passes on `plugins/academic-poster/` with `.antigravity-plugin/plugin.json` logo and metadata |
| `agy plugin install ./`, `agy plugin list --json` | installs to `~/.gemini/config/plugins/academic-poster`, skill `make-poster` found |
| `agy plugin validate .claude-plugin/marketplace.json` | fails: Antigravity wants `source` as an object; Claude's relative-path form is a string |
| MCP App stdio server & headless Chrome host-harness test (v1.1.0) | `initialize` capability negotiation (UI vs CLI), `ui://drafts.html` & `ui://studio.html`, Shadow DOM layout + edit + `studio_save` write-back, and `render.mjs` PDF check all pass |
| Antigravity agent session | pending live App test with a signed-in Google account |

## Friction found, and what changed

1. **`${CLAUDE_SKILL_DIR}` is Claude-only.** Codex leaves it unset, and its skill list gives the agent a short
   alias path; the first model run guessed a wrong absolute path. SKILL.md now states every path relative to its
   own folder, and `render.mjs --init` copies the template, so the agent needs only the script's path.
2. **Agents edit comments too.** Asked to set the size "on `<body>`", one Codex run also rewrote the template's
   comment that mentioned `<body>`, leaving a second `<body data-size=...>` inside a comment. The size parser
   now ignores comments, and the template's comments no longer contain the literal tag.
3. **Sandboxes stop the browser.** Playwright's launch failure used to surface as a stack trace. The script now
   falls back to the Chrome command line, and if that fails too it exits 2 with one paragraph naming the sandbox.
4. **Codex and Antigravity copy the whole repository into their plugin folders**, `.git` and `examples/`
   included (about 18 MB for an 80 KB skill). Moving the plugin into `plugins/academic-poster/` fixed this across
   all three platforms (about 340 KB installed).
5. **`.agents/plugins/` means two things.** For Codex it holds a repository's marketplace file; for Antigravity
   it is the workspace's installed-plugins folder. This repository uses `.claude-plugin/marketplace.json`,
   which Codex also reads, rather than risk Antigravity reading a marketplace file as a plugin.
6. **Docs that disagree.** Antigravity's build-plugins page uses `disable-model-invocation` and makes `name`
   required; its skills page uses `disable-slash-command` and makes `name` optional. Its docs cite the Agent
   Plugins 1.1.0 schema, whose URL returned 404 when checked; 1.0.0 resolves, so the manifest uses 1.0.0.
7. **No marketplace file fits all three.** Claude Code needs a plugin at the marketplace root to be a string
   (`"source": "./"`); Antigravity's validator rejects a string `source`. Antigravity users install from the
   repository URL instead, which needs no marketplace file.
8. **Agent Plugins support sits behind a flag in Antigravity.** With the flag off, the same `plugin.json` loads
   as a native manifest; it validates either way, but the two modes read skills from different places
   (Agent Plugins: `skills/` only), so this layout keeps everything in `skills/`.
9. **MCP Apps isolation across directories.** Declaring the local `stdio` server in `mcp_config.json` (and
   keeping `.mcp.json` absent) equips Antigravity App with inline Drafts and side-panel/global Poster Studio
   while keeping Claude Directory and OpenAI Universal Directory submissions cleanly Skills-only, and hiding
   app-only helper tools when `io.modelcontextprotocol/ui` is not advertised (e.g. `agy` CLI).

## Still open

- An Antigravity App agent session end to end (needs a signed-in Google account).

Done since: the Codex render with the sandbox lifted (PDF at A0 landscape, checks pass); licence (MIT) and icon;
OpenAI listing metadata, marked Desktop only (`requires_local_executor`), since the PDF, the checks and the
automatic layout run Node and a browser on the person's machine; and the v1.1.0 MCP App UI (`ui/drafts.html` +
`ui/studio.html`).
