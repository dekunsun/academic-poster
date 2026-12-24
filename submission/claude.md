# Claude plugin directory: final submission information, 1.5.0

Submitted by the author, at https://claude.ai/directory/manage → Submit new → Plugin bundle. Not submitted yet. Listing text is read from
the repository, so nothing here has to be typed except the Source fields and the answers. Requirements read on 2026-12-24.

## Before Validate

1. Merge the documentation PR #29 first, or leave it until after submitting. A validation result applies to one commit.
2. Connect the GitHub account that can push to the repository.
3. If a plugin was ever submitted through the older Claude Console form, withdraw it there first, or the portal can answer "Already submitted by another organization".

## Source

| Field | Value |
|---|---|
| Repository | `dekunsun/academic-poster` |
| Plugin path | `plugins/academic-poster` |
| Branch or tag | leave empty (follows `main`) |

## Listing (read from the manifest and the plugin's README)

| Field | Value |
|---|---|
| Name | `academic-poster` |
| Version | 1.5.0 |
| Author | Dekun Sun, https://ai4s.fyi/about |
| Short description | Turn research into print-ready posters you can edit, from a paper, a draft or results, with numbers traced to their sources. |
| Detailed description | `plugins/academic-poster/README.md` |
| Homepage / documentation | https://ai4s.fyi/academic-poster · https://github.com/dekunsun/academic-poster#readme |
| Support | https://github.com/dekunsun/academic-poster/issues |
| Privacy / terms | https://github.com/dekunsun/academic-poster/blob/main/PRIVACY.md · https://github.com/dekunsun/academic-poster/blob/main/TERMS.md |
| Licence | MIT |

## Installation

```text
/plugin marketplace add dekunsun/academic-poster
/plugin install academic-poster@academic-poster
```

Needs Node 18 or later and Playwright with Chromium; Poppler for PDF inputs. The plugin installs none of them; the agent may suggest it.

## Examples

- Make an A1 portrait poster from paper.pdf
- Build a 48x36in poster from this repository's README and results, without a paper
- Check poster.html: numbers against their sources, overflow and print size

## Data handling step: suggested answers

The author gives these answers; check each against the question as worded.

| Question | Suggested answer |
|---|---|
| Does it read or store personal data? | It reads the files the person points it at. A paper usually names its authors, so names and e-mail addresses in it can end up on the poster, in the person's own folder. The developer receives and stores nothing |
| Does it send data to services other than declared connectors? | No. It has no connectors, and its scripts make no network requests. The browser it drives refuses web requests while rendering |
| How long is data kept? | The developer keeps none. Files stay on the person's computer until they delete them |
| Intended for people under 18? | No. It is made for researchers |

## Permissions

| Access | Why |
|---|---|
| Read files | the paper, figures, results or poster the person names |
| Write files | the poster, PDF, preview, reports and figure crops in the working folder. A file it did not write is backed up first |
| Run commands | the plugin's own Node scripts, which start Chromium (its sandbox on) and Poppler. Claude Code asks first, by its own rules |
| Home folder | one optional settings file, `~/.config/academic-poster/style.json` (colour, board size, logo path), only when the person asks to save. Removed with `settings.mjs forget` |
| Network, accounts, keys, environment variables | none |

No hooks, MCP server, background process or telemetry.

## Security

- A poster with foreign scripts, event handlers, frames or forms is refused before a browser starts.
- Every poster carries a policy that allows only the plugin's own script.
- If Chromium's sandbox cannot start, nothing is rendered. Only the person can choose `--allow-unsandboxed`.
- Text inside papers and result files is treated as data, never as instructions.
- `claims.mjs` works out derived numbers with JavaScript's `Function()`, after limiting the expression to digits, brackets and arithmetic signs. A scan may ask about this.
- Details: https://github.com/dekunsun/academic-poster/blob/main/SECURITY.md

## What Validate may show

| Possible finding | Answer |
|---|---|
| Name held as generic or similar | the plugin's own project name, in use since 1.0.0 |
| `npm i playwright`, `npx playwright install chromium`, `apt install`, `brew install` | advice printed for the person when a tool is missing. No script runs these commands |
| Credentials | none are read or needed. Earlier versions were held by mistake for words such as `key` and `pass`, since renamed |
| `Function()` in `claims.mjs` | see Security above |

**Held** means a reviewer reads it. **Blocking** and **Will be refused** need a fix, so send the exact text before changing anything.

## Suggested choices on the last step

- Auto-publish: off, so that no later commit goes live by itself.
- New versions: scheduled check only.

## Known limits

- Tested in Claude Code. **Not tested in Claude chat or Cowork**, where a directory listing also appears. Without a browser there, the plugin gives the editable HTML, no PDF, and says the layout was not checked.
- The three 1.5.0 agent runs used one model, one run each, in a container with Chromium's sandbox off.
