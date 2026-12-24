# Submission sheet

What the Claude and OpenAI plugin directories ask for, filled in from the manifests. Nothing here has been
submitted; the author submits.

| Field | Value |
|---|---|
| Name (id) | `academic-poster` |
| Display name | Academic Poster |
| Version | 1.5.1 (not submitted, not released) |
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

- Claude: the developer portal at claude.ai/directory/manage, Submit new, Plugin bundle, pointing at this
  repository and `plugins/academic-poster`. Pull requests to Anthropic's plugin repository are not read. The
  portal's Validate step runs a safety scan that `claude plugin validate` does not; see below.
- OpenAI: the Plugins dashboard (developers.openai.com/plugins/deploy/submission), as a skills-only plugin: no
  MCP server, apps or hooks, so no review cases or demo recording are needed. The upload is a ZIP of
  `plugins/academic-poster/` with the plugin at the ZIP's root: `python3 scripts/package-openai.py` builds it as
  `dist/academic-poster-<version>-openai.zip`, after checking the limits OpenAI's submission pages state. Needs a verified developer identity and an
  organization owner or a member with Apps Management Write.

## Checked before submitting

| Check | Result |
|---|---|
| `claude plugin validate plugins/academic-poster --profile directory --strict` and `claude plugin validate .` | pass (2026-12-24, 1.5.1, CLI 2.1.358) |
| The Claude directory's safety scan (portal, Validate) | not run at 1.3.0 to 1.5.1; only the portal can run it |
| `plugins/academic-poster/plugin.json` against the Agent Plugins 1.0.0 schema | valid (2026-12-19) |
| Offline test suite (`node evals/run.mjs`) | see [workflow runs](https://github.com/dekunsun/academic-poster/actions/workflows/ci.yml) |
| Agent runs in Claude Code | 72 runs with 1.4.0 loaded from a folder ([report](benchmark/REPORT.md)); 3 runs with 1.5.0 loaded from a folder (2026-12-24, one each of three tasks); not repeated at 1.5.1 |
| Install from the marketplace in Claude Code | done (2026-12-24, CLI 2.1.357): 1.5.0, files identical to `main` at `d8a0184`. 1.5.1: from a local copy of its branch only (CLI 2.1.358), files identical; to repeat from the public repository after merging |
| Install from the marketplace in Codex | done with the CLI (2026-12-24, codex-cli 0.180.0, not signed in): 1.5.0, files identical to `main` at `d8a0184`, skill offered to the model; the desktop app is not tested; to repeat at 1.5.1 |
| Agent run in Codex | not yet done |
| `requires_local_executor` | kept from 1.1.0; OpenAI's submission pages read on 2026-12-17 do not list it, so check it against the upload's findings |

## The Claude directory's safety scan

In December 2026 the portal's scan held earlier versions for reading what it took to be credentials. None was
one. What it flagged, and what 1.3.0 and later do about each:

| Flagged | Since 1.3.0 |
|---|---|
| Environment variable reads | none: `--chrome`, `--file` and `--allow-unsandboxed` are command-line options. Since 1.5.1 `lib.mjs` sets three for the programs it starts (`WS_NO_BUFFER_UTIL`, `WS_NO_UTF_8_VALIDATE`, `NoDefaultCurrentDirectoryInExePath`) and reads none; the scan may still ask about them |
| `#!/usr/bin/env node` first lines | removed; the skill runs every script with `node` |
| `os.tmpdir()` | not used; scratch folders are hidden folders beside the output or the reference |
| `os.homedir()` | used once, in `lib.mjs`, for the default settings file and the folder the person installs Playwright into |
| Loop variables named `pass`, names such as `key` and `tokens`, `Object.keys` | renamed; "key finding" is now "main finding" (check id `main-finding`, class `.node.main`). The word is left only in the manifests' `keywords` field |

The scan itself cannot be run outside the portal, so whether this version clears it is not known until Validate is
run there. A finding that is wrong can be appealed under Help and appeals; that is separate from a Verified
request, which is for registered businesses.

## Data handling: answers to draw on

The portal's data-handling step asks its own questions; these are the facts to answer them with. Each is stated
in [PRIVACY.md](../PRIVACY.md) or [SECURITY.md](../SECURITY.md).

| Question | Answer |
|---|---|
| What does the plugin read? | Files the person points the agent at: a paper, a LaTeX folder, a repository's README, results and figures |
| Does the plugin send data anywhere? | No. Its scripts make no network requests, and the browser they drive refuses every web request while rendering |
| Does it collect or store personal data? | No analytics, telemetry or logs. One optional settings file on the person's own computer (colour, board size, logo path), removed with `settings.mjs forget` |
| Accounts, keys, credentials? | None. No sign-in, no API key, no environment variable is read |
| Server or third-party service? | None operated by the developer. What the person shares in a session is processed by their agent and its model provider under those terms |
| What does it write? | The poster HTML, PDF, preview, reports and figure crops, in the folder the person works in. A file it did not write is backed up before it is replaced |
| What does it run? | Node.js scripts shipped in the plugin, started by the agent; Playwright's Chromium with its sandbox on; Poppler for PDF inputs. It installs nothing |
| Support contact | https://github.com/dekunsun/academic-poster/issues |
