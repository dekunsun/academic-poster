# Building One Scientific Skill Across Three Agent Platforms: A Developer Experience Study

Status: interim. Written 2026-12-23. No directory submission has been accepted on any of the three platforms, and
the benchmark's platform runs are not finished. This report describes what it took to package one skill three
ways. It does not rank the platforms and makes no claim about which is better overall.

## 1. Scope and evidence labels

The product is the Academic Poster skill: instructions plus local Node.js scripts that turn research material
into an editable HTML poster and an exact-size PDF, with each number traced to its source. It is packaged for
Claude Code and OpenAI Codex from this repository, and for Google Antigravity from a sister repository,
`academic-poster-antigravity`, read here at commit `168afaa` (version 1.0.3) and not modified.

Every factual statement carries one label:

| Label | Meaning |
|---|---|
| [Documented] | Stated in official documentation, read on 2026-12-23; the reference (R1 to R11, section 16) is given |
| [Observed] | Seen in this repository, its git history, the sister repository's files, or on the machine this was written on; the file or commit is given. "maintainer" marks what the maintainer reported from their own account, which this study could not re-check |
| [Experimental] | Measured by a benchmark experiment with a results file. None exists for platforms yet |
| [Inference] | A conclusion drawn from the items above |
| [Unknown] | Not established |

## 2. Architecture

All three platforms define a plugin as a folder that bundles skills with optional MCP servers, hooks and agents,
and a skill as a folder holding a `SKILL.md` file. [Documented: R1, R6, R7, R9, R10]

The product is skills-only on all three: one skill, nine or ten scripts, one HTML template, five reference
files, and no MCP server, hook, custom agent or background service. [Observed: `plugins/academic-poster/` in both
repositories; `SECURITY.md` "At a glance" in both]

It was not always so. Version 1.1.0 added a local MCP stdio server (917 lines) and two MCP Apps views (701 and
1,649 lines) for Antigravity, declared in `mcp_config.json`. [Observed: commit `2c55fe2`] Version 1.2.0 removed
the server and both views; their galleries became HTML pages written by scripts, and the poster kept its own
editing toolbar. [Observed: commit `0bf1cc8`; `docs/platforms.md`]

The views served one platform's app while the skill and scripts ran on all three, so the skills-only form is
the part that could be shared. [Inference, from commits `2c55fe2` and `0bf1cc8`]

| Aspect | Claude Code | OpenAI Codex | Google Antigravity | Label |
|---|---|---|---|---|
| Plugin root variable | `${CLAUDE_PLUGIN_ROOT}`; not present in the environment of commands run through the Bash tool | `PLUGIN_ROOT`, with `CLAUDE_PLUGIN_ROOT` also set | `PLUGIN_ROOT`, expanded in MCP `args`, `cwd`, `env` | [Documented: R1, R7, R9] |
| Skill folder variable | `${CLAUDE_SKILL_DIR}`, substituted in skill text | none stated on the skills page | none stated on the skills page | [Documented: R2, R6, R10] |
| Command isolation for the skill's scripts | permission prompts | "its own sandbox, which usually stops Chromium" | "terminal permission" | [Observed: `docs/platforms.md`, current and at `2c55fe2`]; official description not read for any of the three: [Unknown] |

## 3. Packaging

One folder, `plugins/academic-poster/`, holds two manifests side by side: `.claude-plugin/plugin.json` for Claude
Code and a root `plugin.json` in the Agent Plugins 1.0.0 schema for Codex. [Observed: the folder]

Claude Code reads `.claude-plugin/plugin.json`, where the manifest is optional and `name` is the only required
key. [Documented: R1] Codex reads a root `plugin.json` that declares the Agent Plugins schema, with OpenAI
settings under `extensions.com.openai`; `.codex-plugin/plugin.json` remains a fallback and the two are not
merged. [Documented: R7, R8] Antigravity reads `plugin.json` at the plugin root, or
`.antigravity-plugin/plugin.json`, which takes precedence in a repository shared with other tools; it also
accepts Agent Plugins 1.0.0 manifests, detected from the `$schema` URL. [Documented: R9]

Installers copied the whole repository, `.git` and examples included (about 18 MB), until the plugin moved into
a subfolder (about 260 KB then). [Observed: commit `cb7fbba`] The installed folder is now 24 files, 496 KB on
disk. [Observed: `find` and `du` on this machine, 2026-12-23]

The OpenAI directory takes a ZIP of the built package. [Documented: R8] No such artefact exists for the other
two, which read a GitHub repository (Claude) or install from a URL or folder (Antigravity). [Documented: R4, R11]
`scripts/package-openai.py` (150 lines) builds the ZIP with the plugin at its root, leaves `.claude-plugin/` out,
and checks name, version, listing-field lengths, icon shape, skill front matter, symlinks and hidden paths
before writing. [Observed: the script] Its limits were copied by hand from OpenAI's submission pages on 2026-12-17; it allows 1,024 characters for
`description` where the page read for this study gives 4,000. [Observed: the script] [Documented: R8] The script
is the stricter of the two, so nothing fails, but a hand-copied limit has already drifted from its source.
[Inference]

## 4. Skill discovery and triggering

On all three platforms the model sees a list of skill names and descriptions and loads the full `SKILL.md` only
when it selects a skill. [Documented: R2, R6, R10]

| Aspect | Claude Code | OpenAI Codex | Google Antigravity | Label |
|---|---|---|---|---|
| Required front matter | none strictly; `name` defaults to the folder name | `name` and `description` | `description`; `name` defaults to the folder name | [Documented: R2, R6, R10] |
| Listing budget | description text truncated at 1,536 characters | names and locations up to 2% of the context window; since CLI 0.176.0 the initial list omits descriptions by default | not stated | [Documented: R2, R6]; Antigravity [Unknown] |
| Explicit invocation | `/plugin-name:skill-name` | `$` mention or `/skills` in the CLI; `@` in ChatGPT | `/<skill-name>` | [Documented: R2, R6, R10] |
| Size advice | keep `SKILL.md` under 500 lines | not stated on the page read | validation warns when the body exceeds 24,000 bytes | [Documented: R2, R10]; Codex [Unknown] |

The shipped `SKILL.md` is 247 lines and 10,394 bytes, with a 773-character description, inside each stated
limit. [Observed: file, measured 2026-12-23] The description line is identical in the two repositories.
[Observed: `diff` of line 3]

The description states when to use the skill and when not to. [Observed: `SKILL.md` front matter] If Codex's initial list carries only names, a description written to steer
triggering has less effect there than on a platform that shows descriptions. [Inference from R6] How often each
platform triggers the skill on the same prompts is measured for one platform so far: on Claude Code (claude-fable-5-2) the skill started on 10 of 10 requests that should start it and 0 of 10 that should not, one run each. [Experimental: `academic-poster-benchmark-v1/results/triggers-claude-code.jsonl`] Codex and Antigravity: not evaluated.

The earliest portability defect was in this area. `SKILL.md` used `${CLAUDE_SKILL_DIR}`, Codex left it unset, and
a first Codex run guessed a wrong absolute path. [Observed: commit `d79093e`; `docs/platforms.md` at `2c55fe2`,
friction item 1] The skill now says that `SKILL_DIR` is "the folder that holds this file" and leaves the agent to
resolve it. [Observed: `SKILL.md` line 13]

## 5. Installation

| Platform | Install lines | Label |
|---|---|---|
| Claude Code | `/plugin marketplace add dekunsun/academic-poster`, then `/plugin install academic-poster@academic-poster`; or `claude --plugin-dir plugins/academic-poster` | [Observed: `README.md`]; commands [Documented: R3] |
| OpenAI Codex | `codex plugin marketplace add dekunsun/academic-poster`, then `codex plugin add academic-poster@academic-poster` | [Observed: `README.md`]; `marketplace add` [Documented: R7]; `codex plugin add` was not on the page read: [Unknown] |
| Google Antigravity | clone, then `agy plugin install ./plugins/academic-poster` | [Observed: sister `README.md`]; [Documented: R9, R11] |

One marketplace file, `.claude-plugin/marketplace.json`, serves Claude Code and Codex. [Observed: the file;
`docs/platforms.md`] Codex documents that location as "legacy-compatible" beside its own
`.agents/plugins/marketplace.json`, whose entries carry `policy` and `category`. [Documented: R7] The repository's
file has neither field. [Observed: the file] Whether Codex applies defaults for them is [Unknown].

Antigravity's validator rejected the same marketplace file because it wants `source` as an object where Claude's
relative form is a string. [Observed: commit `74fa62c`; `docs/platforms.md` at `2c55fe2`, agy 1.5.31] The folder
`.agents/plugins/` holds a marketplace file for Codex and installed workspace plugins for Antigravity.
[Documented: R7, R11]

An install in Codex 0.178.0 and an end-to-end render were recorded early on. [Observed: commit `c29665e`;
`docs/platforms.md` at `2c55fe2`] Installs and agent runs at 1.3.0 or 1.4.0 are "not yet done" for
Claude Code and Codex. [Observed: `docs/submission.md`] End-to-end runs across Antigravity clients are "not yet
documented". [Observed: sister `README.md`]

## 6. Manifest requirements, field by field

Values are from the three manifests as committed. "listing" means the field is read by a directory, not by the
runtime. [Observed: `plugins/academic-poster/.claude-plugin/plugin.json`, `plugins/academic-poster/plugin.json`,
sister `plugins/academic-poster/plugin.json`]

| Field | Claude Code | Codex (Agent Plugins + `com.openai`) | Antigravity | Requirement as documented |
|---|---|---|---|---|
| `$schema` | absent | `agent-plugins.org/schemas/1.0.0/...` | `antigravity.google/schemas/v1/plugin.json` | Claude ignores it; Codex and Antigravity use the Agent Plugins URL to detect the format [Documented: R1, R7, R9] |
| `name` | `academic-poster` | same | same | Claude: only required key. OpenAI: at most 64, lowercase, digits, single hyphens. Antigravity: required, kebab-case [Documented: R1, R8, R9] |
| `version` | 1.4.0 | 1.4.0 | 1.0.3 | Claude: free string, pins users. OpenAI: semver for submissions. Antigravity: required [Documented: R1, R8, R9] |
| `description` | one sentence | same sentence | same sentence | Antigravity: required [Documented: R9] |
| `author` | name, url | name, url | name, url (a different URL) | OpenAI: `author.name` required. Antigravity: required [Documented: R8, R9] |
| Display name | absent (`displayName` exists in the schema) | `interface.displayName` | `displayName` | OpenAI: at most 30 characters. Antigravity: required [Documented: R1, R8, R9] |
| Icon | `icon` | `interface.logo`, `interface.composerIcon` | `logo` | Claude: listing only. OpenAI: square, at least 48 px, at most 5 MiB. Antigravity: required, 1:1, at least 128 px [Documented: R1, R8, R9] |
| Short and long description | absent | `shortDescription` (30), `longDescription` (4,000) | absent | [Documented: R8] |
| Starter prompts | absent (in the plugin README) | `interface.defaultPrompt`, three | `suggestedPrompts`, three, each starting `/academic-poster` | OpenAI: at most three, 128 characters. Antigravity: at most three [Documented: R8, R9] |
| Privacy, terms, support, docs URLs | `privacyPolicyUrl`, `termsOfServiceUrl`, `supportUrl`, `documentationUrl` | `privacyPolicyURL`, `termsOfServiceURL`, `supportURL`, `websiteURL` | none | Claude: listing only, `https://`. OpenAI: required for an MCP app, not for skills-only [Documented: R1, R8] |
| `requires_local_executor` | absent | `true` | absent | Not found on OpenAI's submission page [Documented: R8, by absence]; effect [Unknown] |

The manifests spell the same idea differently: `icon`, `logo`; `privacyPolicyUrl`, `privacyPolicyURL`;
`suggestedPrompts`, `defaultPrompt`. [Observed: the manifests] Antigravity's schema sets
`additionalProperties: false`, Claude strips unknown top-level keys with a warning, so one file cannot serve as
both. [Documented: R1, R9] [Inference]

## 7. Validation tools

| Platform | Tool | What it covers | Label |
|---|---|---|---|
| Claude Code | `claude plugin validate [--strict] [--profile directory] [--json]` | manifest schema and paths; with the profile, "a subset of the checks" the directory runs | [Documented: R3, R4] |
| OpenAI Codex | none on the pages read; checks run on upload | metadata and skills; a skill scan must pass before submission | [Documented: R8]; a local validator: [Unknown] |
| Google Antigravity | `agy plugin validate [--strict] [--json]` | `plugin.json`, MCP servers, hooks, component discovery | [Documented: R9] |

On this machine `claude plugin validate plugins/academic-poster --profile directory --strict` (CLI 2.1.357)
printed "These checks found nothing to report", then "The directory also runs a safety scan and a policy review
that this command does not", then "Validation passed". [Observed: run on 2026-12-23]

Two Claude documentation pages describe the command differently: one says it runs a subset of the directory
checks, the other that it "only checks that your files are well-formed". [Documented: R3, R5] The first matches
the output above. [Inference]

The sister repository records no findings from `agy plugin validate --strict` under agy 1.5.31 and 1.6.1.
[Observed: sister `SECURITY.md`, as a maintainer report] `agy` and `codex` are not installed on this machine, so
neither was run for this study. [Observed: `which`]

Both test suites call the platform validator when the CLI is present and skip that assertion when it is not.
[Observed: `evals/run.mjs` line 790; sister `evals/run.mjs` lines 662-663] Neither CI workflow installs a
platform CLI, so in CI the platform validator does not run. [Observed: both `.github/workflows/ci.yml`]

## 8. Debugging

Claude Code documents a `/plugin` Errors tab, `/reload-plugins`, `--plugin-dir` for loading a checkout for one
session, and a JSON validation report. [Documented: R1, R3] Codex's build page says to restart the desktop app
after changing a plugin and describes no other debugging aid. [Documented: R7] Antigravity's build page has no
debugging section; `agy plugin validate --json`, `agy plugin list --json` and `/skills reload` are what it
offers. [Documented: R9, R10]

The failures that cost this project time were not load failures but runtime ones, found only by running an
agent:

- A Codex run rewrote a template comment that mentioned `<body>`, leaving a second size attribute inside a
  comment; the size parser now ignores comments. [Observed: commit `d79093e`]
- The browser could not start inside an agent's command sandbox and the script printed a stack trace; it now
  exits with one paragraph naming the sandbox. [Observed: commit `d79093e`]

No platform validator would have reported either. [Inference]

## 9. Privacy and security requirements

The product's position is the same on all three: no network requests, no account, no telemetry, and Chromium's
sandbox required. [Observed: `PRIVACY.md` and `SECURITY.md` in both repositories]

| Requirement | Claude directory | OpenAI directory | Antigravity marketplace | Label |
|---|---|---|---|---|
| Automated security scan | yes, after submission and on every new commit; looks for undisclosed behaviour "such as sending data elsewhere, running hidden code, or changing Claude's permission settings" | "required skill scans must pass before submission" | not stated | [Documented: R5, R8]; Antigravity [Unknown] |
| Data-handling questions | personal data, other destinations, retention, under-18 use | policy attestations | not stated | [Documented: R4, R8]; Antigravity [Unknown] |
| Privacy policy URL | listing field | required for MCP apps, not skills-only | no manifest field | [Documented: R1, R8, R9] |
| Licence and README | both required; README at least 40 words | not stated on the page read | README required | [Documented: R5, R9] |

The Claude portal's scan held earlier versions for reading what it took to be credentials; none was one.
[Observed: `docs/submission.md`; maintainer] It flagged environment variable reads, `#!/usr/bin/env node` first
lines, `os.tmpdir()` and `os.homedir()`, a loop variable named `pass`, variables named `key` and `tokens`,
`Object.keys`, and an optional `$schema` URL in another platform's manifest. [Observed: commits `2bdeb5b`,
`ccf1cbc`, `a34292b`, `7c2bc36`, `c7769ff`, `d9d06e1`, `46f0948`]

The public checklist describes the scan by category and lists reading "a credential that is already set in the
user's environment" and sending it to a server as a held finding; it does not list the patterns above.
[Documented: R5] The scan cannot be run outside the portal, and the CLI says so. [Observed: validator output,
section 7; maintainer] So each attempt was a push, a portal validation, and a reading of a category-level
finding. [Inference] Whether 1.3.0 or 1.4.0 clears the scan is [Unknown]: it has not been run on them.
[Observed: `docs/submission.md`]

The fixes changed behaviour, not just names: options replaced environment variables, scratch folders moved
beside the output, and a renamed CSS class means a poster made earlier loses one box's accent until edited. [Observed: commits `d9d06e1`, `46f0948`; `docs/platforms.md`] The Antigravity edition
still has the shebangs, the environment reads and `tmpdir()`. [Observed: `grep` of the sister repository's
`scripts/`] The two codebases therefore differ in every script for a reason unrelated to what the scripts do.
[Inference]

## 10. Distribution, submission and review

| Aspect | Claude | OpenAI | Antigravity | Label |
|---|---|---|---|---|
| Self-hosted route | a `marketplace.json` in a git repository; "no submission form" | marketplace file in a repository | install from a GitHub URL or local path | [Documented: R4, R7, R11] |
| Directory entry point | developer portal at claude.ai/directory/manage, "Plugin bundle" | platform.openai.com/plugins, "Upload new or existing plugin" | partner intake form | [Documented: R4, R8, R9] |
| What is submitted | a GitHub repository, optional plugin path and tracked branch or tag | a ZIP | not stated beyond the form | [Documented: R4, R8]; Antigravity [Unknown] |
| Who can submit | paid claude.ai plan; on Team and Enterprise, a role such as Owner | organisation owner or Apps Management Write; individual or business verification | not stated | [Documented: R4, R8]; Antigravity [Unknown] |
| Outcomes | blocks, refused, policy hold, warning, note; one appeal per decision | one active review per plugin; feedback by email; appeal by reply | not stated | [Documented: R4, R5, R8] |
| Review time | not stated on the pages read | "The source doesn't state a review timeline" | not stated | [Unknown] for all three |

A "Verified" organisation request made by the maintainer was not granted, because that status is for registered
businesses. [Observed: maintainer; `docs/submission.md`] Verified status is what allows a plugin to run packages
from npm or PyPI. [Documented: R5] The skill installs nothing, so the product does not depend on it.
[Observed: `SECURITY.md`]

As of 2026-12-23 neither the Claude nor the OpenAI directory submission has been accepted. [Observed: maintainer;
`docs/submission.md` states "Nothing here has been submitted" for the current version] Whether the Antigravity
edition has been submitted through the intake form is [Unknown].

## 11. Version management

Claude Code pins users to the manifest `version`; pushing commits without changing it leaves users on the old
copy. [Documented: R4] In its directory, each scanned commit of the tracked branch is a version, and a passing
version goes live under the plugin's publish setting. [Documented: R4] OpenAI creates a package version per
uploaded ZIP, each with its own checks and review. [Documented: R8] Antigravity asks for a `version` increment on
every release so clients detect updates. [Documented: R9]

The same files were 1.0.2 in the Antigravity repository and 1.2.0 here, numbered above the 1.1.0 already
published from here. [Observed: commit `0bf1cc8`] This repository has
since moved to 1.4.0 with behaviour the Antigravity edition lacks, such as `tables.mjs`. [Observed:
`docs/platforms.md`; `diff -rq` of the two plugin folders] A version number therefore identifies a build only
together with the platform. [Inference] The benchmark records plugin version and commit per platform for that
reason; see `docs/benchmark/`. [Observed: `academic-poster-benchmark-v1/SPEC.md` exists; results for Claude Code only, see REPORT.md]

A test checks that both manifests in this repository carry the same version. [Observed: `evals/run.mjs` line 68]

## 12. Technical portability

Shared across the three, in intent: `SKILL.md`, the scripts, the HTML template, the reference files, the icon,
the offline test suite and the CI job. [Observed: `0bf1cc8`, which copied them from the sister repository at
`b809c1d`]

Shared in fact today: little, byte for byte. Of the files present in both plugin folders, every script, the
template, `SKILL.md` and all five references differ. [Observed: `diff -rq`, 2026-12-23] Part of the difference
is feature work since the port and part is the scan-driven rewrite. [Observed: section 9; `docs/platforms.md`]

Had to differ by design: the manifest per platform, the marketplace file, the ZIP builder, the validator the
tests call, install lines, the privacy text naming each provider, and prompts (Antigravity's start with
`/academic-poster`). [Observed: the manifests; `evals/run.mjs` in both; `PRIVACY.md` in both]

### What changed in the code for each platform

| Commit | Date | Platform that prompted it | Change | Label |
|---|---|---|---|---|
| `d79093e` | 2026-12-16 | Codex | Root `plugin.json` in Agent Plugins 1.0.0; `SKILL.md` paths relative to its own folder; size parser ignores comments; sandbox failure explained | [Observed] |
| `74fa62c` | 2026-12-16 | Antigravity | Recorded `agy` validate and install results and the marketplace `source` mismatch | [Observed] |
| `cb7fbba` | 2026-12-16 | all three | Plugin moved to `plugins/academic-poster/`; three manifests; icon, privacy, terms | [Observed] |
| `584d1ba` | 2026-12-16 | OpenAI directory | Listing fields within stated limits; `requires_local_executor: true` | [Observed] |
| `2bdeb5b` | 2026-12-16 | Claude directory scan | No environment variable reads; `--chrome`, `--file` options instead | [Observed] |
| `ccf1cbc` | 2026-12-16 | Claude directory scan | Loop variable `pass` renamed; `$schema` URL dropped from the Antigravity manifest | [Observed] |
| `a34292b` | 2026-12-16 | Claude directory scan | `key` renamed to `field`; `e.code` for `e.key`; `Object.keys` removed | [Observed] |
| `7c2bc36` | 2026-12-16 | Claude directory scan | No shebangs; no `os.tmpdir()`; `os.homedir()` kept once | [Observed] |
| `c7769ff` | 2026-12-16 | Claude directory scan | Options read from a `Map`, not a lookup keyed at run time | [Observed] |
| `2c55fe2`, `c755c04` | 2026-12-15, 16 | Antigravity app | MCP server and two MCP Apps views added, then fixed | [Observed] |
| `0bf1cc8` | 2026-12-19 | Claude Code, Codex | Port from the Antigravity edition; MCP server, views and Antigravity manifests removed; `package-openai.py` added; tests call `claude plugin validate` | [Observed] |
| `d9d06e1` | 2026-12-22 | Claude directory scan | The port had restored the flagged patterns; removed again; Claude listing fields added | [Observed] |
| `46f0948` | 2026-12-22 | Claude directory scan | "Key finding" renamed "main finding" in template, check id and CSS class | [Observed] |

Seven of these commits answer one scan, and one (`d9d06e1`) repeats earlier work because the port reintroduced
the patterns. [Observed: the commit messages] Two repositories under different constraints carry a recurring
merge cost. [Inference]

## 13. Summary by label

**Documented.** All three read `SKILL.md` on selection (R2, R6, R10). Manifest locations and required fields
differ (R1, R7, R9). Claude and Antigravity ship a validator (R3, R9). Claude's directory scans every commit of a
GitHub repository; OpenAI's takes a ZIP per version; Antigravity's uses an intake form (R4, R8, R9).

**Observed.** One folder serves Claude Code and Codex with two manifests and one marketplace file. Seven commits
answer the Claude portal's scan. The MCP server and views were added for one platform and removed. The two
codebases have diverged in every shared script. No platform CLI runs in CI. No directory has accepted the plugin.

**Experimental.** Claude Code only: 20 trigger prompts, and 72 runs with the plugin loaded from a folder, in all of which the client's record shows it loaded and the skill invoked. Install from a marketplace, and everything on Codex and Antigravity: not evaluated. See
`docs/benchmark/`.

**Inference.** The skills-only form is the portable core. The scan's public description is coarser than its
behaviour. Hand-copied limits drift. A version number is meaningful only with its platform.

**Unknown.** Whether 1.4.0 clears the Claude scan. Review times on all three. A local validator for Codex. The
effect of `requires_local_executor`. Codex's handling of a marketplace entry without `policy` and `category`.
Official statements of each platform's command sandbox. Antigravity's security scan and privacy requirements.

## 14. What needs to be filled in by the Antigravity team

1. Whether the plugin has been submitted through the intake form, on what date, and any reply.
2. What the marketplace review checks beyond `agy plugin validate`: any security scan, data-handling questions,
   or privacy-policy requirement.
3. An end-to-end agent run in the Antigravity app and in `agy`, at a stated plugin version and client version,
   with the transcript location.
4. How the app and CLI isolate commands a skill runs, and whether Chromium's sandbox starts inside it.
5. Current `agy plugin validate --strict --json` output for 1.0.3, with the `agy` version.
6. Whether the Agent Plugins flag noted on 2026-12-16 still exists, and which mode the shipped manifest loads in.
7. Whether the skill is triggered without `/academic-poster`, on the benchmark's trigger prompts.
8. How an installed copy updates when `version` changes, for a plugin installed from a GitHub URL.
9. Whether the documentation disagreement recorded on 2026-12-16 (`disable-model-invocation` on one page,
   `disable-slash-command` on another) still stands.
10. Results files in the benchmark's import format, so the platform column stops reading "Not evaluated".

## 15. Implications for a platform team

1. **Make the review scan runnable before submission.** Seven commits came from a scan that only a portal can
   run. A local command returning the matched line would have turned several push-and-wait rounds into one. [Observed: section 12 table] [Inference]
2. **Report the pattern, not only the category.** A loop variable named `pass` and the word `key` were read as
   credential access. A developer cannot tell a naming match from a real finding without the matched text.
   [Observed: commits `ccf1cbc`, `a34292b`, `46f0948`]
3. **Count the cost of false positives in other people's code.** Clearing the scan changed command-line options,
   a CSS class and a check id, and split one codebase into two. [Observed: commits `d9d06e1`, `46f0948`]
4. **Say in one place what the local validator covers.** Two official pages describe the same command
   differently, and the CLI's own output is the clearest of the three statements. [Documented: R3, R5]
   [Observed: section 7]
5. **Give skills a documented way to find their own folder.** The first cross-platform failure was a path
   variable that exists on one platform. A shared convention would remove a class of first-run errors.
   [Observed: commit `d79093e`] [Documented: R2]
6. **Publish limits as a schema, not as prose.** The project hand-wrote 150 lines to check an upload, and one
   limit already differs from the page. [Observed: `scripts/package-openai.py`] [Documented: R8]
7. **Converge listing fields.** The same listing facts are spelled three ways across three manifests, and one
   platform's validator rejected another's marketplace file. [Observed: section 6; commit `74fa62c`]
8. **State review times and what an individual developer can obtain.** No page read gives a timeline, and one
   status was requested before learning it is for registered businesses. [Unknown: section 10]
   [Observed: maintainer]

## 16. References (all read 2026-12-23)

- R1. Claude Code, Plugin manifest reference. https://code.claude.com/docs/en/plugins-reference
- R2. Claude Code, Skills. https://code.claude.com/docs/en/skills.md (first 100,000 characters read)
- R3. Claude Code, Plugin commands reference. https://code.claude.com/docs/en/plugins/cli-reference.md
- R4. Claude Code, Publish and distribute a plugin. https://code.claude.com/docs/en/plugins/publish.md ; Claude,
  Submit your plugin. https://claude.com/docs/plugins/submit
- R5. Claude, Plugin pre-submission checklist. https://claude.com/docs/plugins/pre-submission-checklist.md
- R6. OpenAI, Build skills. https://learn.chatgpt.com/docs/build-skills (redirect from
  developers.openai.com/codex/skills)
- R7. OpenAI, Build plugins. https://developers.openai.com/codex/plugins/build
- R8. OpenAI, Plugin submission. https://developers.openai.com/plugins/deploy/submission
- R9. Google Antigravity, Build plugins. https://antigravity.google/docs/build-plugins
- R10. Google Antigravity, Skills. https://antigravity.google/docs/skills
- R11. Google Antigravity, Plugins. https://antigravity.google/docs/plugins

R6 to R11 were read through a summarising fetch tool, so a detail missing here may still be on the page; such
items are marked [Unknown]. AGENTS.md documentation and Antigravity's permissions and terminal-sandbox pages were
not read.

## 17. Limitations

One product, one maintainer, one month of history. The Claude scan's behaviour is known from commit messages and
the maintainer's account, not from portal output kept in the repository. Only the `claude` CLI was run here.
