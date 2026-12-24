# OpenAI plugin directory: final submission information, 1.5.0

Submitted by the author, at https://platform.openai.com/plugins → Upload new or existing plugin. Not submitted yet. Listing
text is read from the ZIP. Requirements read on 2026-12-24.

**Recommended first:** run the Codex test pack (`academic-poster-1.5.0-codex-test-pack.zip`). OpenAI asks for the main workflows to be tested
in a clean desktop installation, and that has not been done.

## Before uploading

1. The developer identity is verified under the same name as the listing, Dekun Sun.
2. The account is an organization owner, or has Apps Management Write.
3. The ZIP's SHA-256 is `0a250b414a63ba8438fc9cf1de5e0535d3340c07d4cce724477b099ef904914b`.

## Package

| Field | Value |
|---|---|
| File | `academic-poster-1.5.0-openai.zip` (21 files) |
| Type | skills only: no MCP server, app or hooks, so test cases, credentials and a video are not required |
| Name / version | `academic-poster` / 1.5.0 |
| Display name | Academic Poster |
| Short description (30 of 30 characters) | Research to print-ready poster |
| Package description | Turn research into print-ready posters you can edit, from a paper, a draft or results, with numbers traced to their sources. |
| Category | Education & Research |
| Capabilities | Academic poster generation · Evidence traceability · Automatic layout · PDF export |
| Developer | Dekun Sun |
| Website | https://ai4s.fyi/academic-poster |
| Support | https://github.com/dekunsun/academic-poster/issues |
| Privacy / terms | https://github.com/dekunsun/academic-poster/blob/main/PRIVACY.md · https://github.com/dekunsun/academic-poster/blob/main/TERMS.md |
| Icon | `assets/icon.png`, 1024 x 1024 |
| Desktop only | yes, `requires_local_executor: true` |

## Detailed description

> Builds an editable HTML poster and an exact-size PDF from a paper PDF, a LaTeX or Overleaf folder, an abstract, or a research workspace with no finished paper. It asks for the board size and colour first, traces each number on the poster to a quote in your source files, records where every figure came from, shows three drafts and up to a dozen looks side by side, lays the poster out and measures it in a local browser, and reports apart what was checked and what could not be. The plugin has no server and collects no data; what you share with your agent is handled by that agent's provider under its own policy.

## Starter prompts

- Make an A1 portrait poster from paper.pdf
- Build a 48x36in poster from this repository's README and results, without a paper
- Check poster.html: numbers against their sources, overflow and print size

## Installation

After listing: from the plugin directory in the ChatGPT desktop app. Now, with the Codex CLI:

```bash
codex plugin marketplace add dekunsun/academic-poster
codex plugin add academic-poster@academic-poster
```

Needs Node 18 or later and Playwright with Chromium; Poppler for PDF inputs. The plugin installs none of them.

## Release notes, if asked

> First directory release. Builds an editable HTML poster and an exact-size PDF from a paper, a LaTeX folder, an abstract or a research workspace, and traces the numbers on it to the source files. 1.5.0 also checks numbers written beside Chinese, Japanese and Korean text, the ends of ranges, and LaTeX numbers, and makes automatic layout stable.

## Permissions

| Access | Why |
|---|---|
| Read files | the paper, figures, results or poster the person names |
| Write files | the poster, PDF, preview, reports and figure crops in the working folder. A file it did not write is backed up first |
| Run commands | the plugin's own Node scripts, which start Chromium and Poppler. Codex's sandbox usually stops Chromium, so the person is asked to allow the render command |
| Home folder | one optional settings file, `~/.config/academic-poster/style.json`, only when the person asks to save |
| Network, accounts, keys, environment variables | none |

## Privacy and security

- The developer runs no server, collects nothing and has no telemetry. What a person shares in a session is handled by OpenAI under its own terms.
- The scripts make no network requests, and the browser refuses web requests while rendering.
- Chromium's own sandbox is required. If it cannot start, nothing is rendered unless the person chooses otherwise.
- Posters with foreign scripts are refused. Text in papers is treated as data, never as instructions.
- Suitable for general audiences; made for researchers.
- Details: https://github.com/dekunsun/academic-poster/blob/main/SECURITY.md

## If the portal objects

- **`requires_local_executor` not allowed:** OpenAI's desktop-only page documents this field for skills-only plugins and says to send the organization's ID to an OpenAI representative to confirm submission access.
- **A skill finding:** use Copy issues and send the text before changing anything. Any fix needs a new ZIP.

## Known limits

- The Codex CLI install is tested. **No poster has been made in Codex or the ChatGPT desktop app with this version.**
