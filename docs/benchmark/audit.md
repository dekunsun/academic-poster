# Audit of earlier evaluation and research work

Date: 2026-12-23. Scope: `dekunsun/academic-poster` (all remote branches; open PRs #12, #18, #22, #25), a
read-only clone of `academic-poster-antigravity`, and the agent CLIs in this container. Nothing was merged or
changed. No model call was made: only `--help`, `--version`, `claude plugin validate` and offline Node scripts
ran, in scratch copies made with `git archive`.

Classes: **(a)** runnable today against the skills-only 1.4.0 plugin; **(b)** implemented, but tied to the
removed MCP server, Poster Studio, the old skill name `make-poster` or old scripts and flags; **(c)** document
or intention only; **(d)** CLI or SDK claim to re-check.

## 1. Version baseline

| Ref | Commit | Plugin | Architecture | Tests |
|---|---|---|---|---|
| `main` | `58c2e874d663` | 1.3.0 | skill `academic-poster` | `evals/run.mjs`: 92 tests; ran 91 passed, 1 failed (note) |
| `claude/next` (PR #25, draft) | `57054d4057ef` | 1.4.0 | same | 99 tests; ran 98 passed, 1 failed (note) |
| `claude/benchmark-v1` | `e85813df6b76` at audit time | 1.4.0 | `plugins/` and `evals/` identical to `claude/next` | as `claude/next` |
| `feat/roadmap-and-evals` (PR #18) | `d01401356e6d` | 1.1.0 | skill `make-poster` + MCP server | 7 deterministic checks, 8 agent cases |
| `chore/anonymize-example-poster` (PR #22) | `8e0a64492223` | 1.1.0 | as PR #18 | none |
| `studio-ui-fix` (PR #12) | `c755c043160f` | 1.1.1 | as PR #18 | none |
| Antigravity repository `main` | `168afaabc120` | 1.0.3 | skill `academic-poster` | 66 `test(` calls; NOT RUN |

Note: the one failure (`docs: no dead local links ...`, `ENOENT README.md`) comes from the scratch copy, which
held only `plugins/`, `examples/` and `evals/`. Command: `node evals/run.mjs`, as root, so unsandboxed; 233 s
(1.4.0) and 196 s (1.3.0).

PRs #12, #18 and #22 branch from before the 1.2.0 port (`0bf1cc8`), which removed `scripts/mcp-server.mjs`,
`mcp_config.json`, `ui/*.html` and the Antigravity manifest and renamed the skill. Each is one commit ahead of
its base and 25 to 33 commits behind `main`.

## 2. Other branches

| Branch | Merged | What it holds |
|---|---|---|
| `pain-points` | no | `docs/pain-points.md`: three pain points with sources |
| `poster-eval` | yes | `eval.mjs`, a 0-100 health score; its successor is `scripts/health.mjs` |
| `docs-prd` | yes | `docs/prd.md` and `docs/evals.md`; the latter was deleted by `0bf1cc8` |
| `feat/multi-platform` | yes | First Codex and Antigravity packaging (0.1.0) |
| 17 others (`scanner-*`, `feat/variants`, `print-features`, ...) | yes | Product and scanner fixes; no evaluation assets |

PR #22's diff targets lines that the port rewrote; the current example's byline (`poster.html` L262) still
names the author and a real university. PR #12 changes only files that no longer exist.

## 3. PR #18 assets

| Command (scratch copies) | PR #18 tree (1.1.0) | PR #18 `evals/` over the 1.4.0 plugin |
|---|---|---|
| `node evals/run-deterministic.mjs` | 7/7 passed | 0/7 passed |
| `node evals/run-agent-evals.mjs --dry-run` | 8/8 ready | 7/8 (case 04 scaffold fails) |
| `--agent claude\|codex\|agy` | NOT RUN (model calls) | NOT RUN |

| Asset | Class | Evidence |
|---|---|---|
| `run-deterministic.mjs` D1 manifests, budgets | b | L24 `skills/make-poster`; L210 `.antigravity-plugin/plugin.json`; L240 name `make-poster` |
| D2 PDF size, D3 overflow, D4 unsourced and edited numbers | b | L273-338: `render.mjs --init`, `--keep-layout` under the old path. `evals/run.mjs` covers the same ground today |
| D5 presets and gallery, D6 MCP protocol, D7 golden example | b | L26-28, L369-440: `prefs.mjs`, `gallery.mjs`, `mcp-server.mjs`; all gone or renamed |
| `cases.json` (5 positive, 3 negative) | b | Expects `Skill(make-poster)`, `gallery.mjs`, `style-from.mjs`; `version` 1.1.0. Designs are sound |
| `cases/*/prompt.md`, `case.yaml`, `graders/*.md` | b, d | Layout matches what `claude plugin eval` describes; every `skill-fired.md` matches `make-poster` (now `academic-poster:academic-poster`) |
| `cases/*/fixture.sh` | a, except 04 | Seven copy `fixtures/mini-paper`; 04 patches a string in `make-poster/assets/template.html` |
| `fixtures/mini-paper`, `fixtures/old-poster` | a as files | Synthetic, but names two real universities; case 08 names a real benchmark; case 07 holds two real citations |
| `rubric.schema.json` | a as schema | `overall_pass`, `score`, `skill_triggered`, `summary`, `checks[{id, pass, notes}]` |
| `run-agent-evals.mjs --dry-run`, `--export-openai-review` | a | Offline; ran |
| `run-agent-evals.mjs --agent ...` | d | Section 4. No `evals/results/` on the branch: no evidence of any live run |
| `docs/roadmap.md` 1, `docs/pain-points.md` | c | Research notes; citations not re-verified here |
| `docs/roadmap.md` 2 (sizes, figure extraction, bleed, MathML) | c | Arbitrary sizes have since shipped (`48x36in` in SKILL.md); named target files are gone |
| `docs/evals.md` (`git show origin/docs-prd:docs/evals.md`) | c | Four-layer plan and release gate; the ancestor of L0-L3. Layers 3 and 4 were never built |

Runner defects that do not depend on the architecture:

- L76: skill detection also accepts the bare string `make-poster` anywhere in the trace; case 01's prompt
  contains it.
- L233-252: for `--agent claude` the wrapper never applies `cases.json` checks, so the two definitions of a
  case can drift.
- L282: the judge sees the final message and a file list, not file contents; it cannot verify numbers.
- Case 08 is `polarity: negative` with `should_trigger: true`; it must not count as a non-trigger case.
- One run per case; no version, model or environment in `summary.json`.

## 4. CLI and SDK claims

Installed: `claude` 2.1.357. `which codex agy gemini`: none.

| Assumed by PR #18 | Status |
|---|---|
| `claude plugin eval` (README: "v2.1.269+") | Confirmed: `claude plugin eval [options] [target]`, and `eval init [--bare]` |
| `--scaffold`, `--allow-tools`, `--json [path]`, `--max-cost-usd` | All in `--help` |
| Several `prompt.md` paths as targets (L234-239) | `--help` shows one `[target]` (path, plugin name or `plugin@marketplace`); cases are chosen with `--case <glob>` or `--tag`. Re-check; NOT RUN |
| With-plugin against no-plugin baseline | Confirmed: `--ablation none\|with-without`; `tool_used: Skill` graders then indicate plugin use and are not scored |
| Grader types `llm`, `file_exists`, `tool_used`, `regex` | Not in `--help`; unverified |
| `codex exec --json --sandbox workspace-write`, `--output-schema`, `-o` | Unverifiable here |
| `agy -p --output-format stream-json`, `--json-schema`, `agy plugin validate --strict`, SDK `LocalAgentConfig(...).eval()` | Unverifiable here; no SDK code in the repository |

What the installed CLI offers a runner:

- Headless: `claude -p` with `--output-format text|json|stream-json`, `--json-schema`, `--max-budget-usd`,
  `--model`, `--permission-mode`, `--allowed-tools`, `--no-session-persistence`.
- Plugin loading for one session: `--plugin-dir <dir or .zip>` (repeatable), `--plugin-url`.
- `claude plugin eval`: `--runs` (default 3), `--model`, `--judge-model` (default haiku), `--concurrency`,
  `--threshold`, `--trust-plugin`, `--output-dir`, `--report`. The HTML report is published to claude.ai unless
  `--no-publish` is passed.
- `claude plugin validate <path> [--json] [--strict] [--profile directory]`, no model call. Ran on
  `plugins/academic-poster`: `success: true`, no warnings, one skill, no MCP servers or hooks.

## 5. Antigravity repository

Plugin 1.0.3, one manifest in Antigravity's schema, same skill name and layout. No `tables.mjs`; every other
script, the template and all five reference files differ from 1.4.0. `evals/run.mjs` uses the same `bio`
fixture, and CI is the same offline job. No agent evals, benchmark or results. As shipped, the two repositories
do not share a core (1.0.3 against 1.4.0), so a matched-core comparison needs the same skill files on both.

## 6. Pain points and coverage

| Pain point | Source given | Covered by |
|---|---|---|
| Layout takes days | Jambor 2023 survey | AP-001, 004, 005, 011; `overflow`. Time is not measured |
| Every venue has a different board | 2026 venue pages | `wrong_board`, AP-012 |
| AI generators overflow, leave gaps | PosterMELD, Paper2Poster | L2 artifact grader |
| Numbers and claims drift or are invented | Paper2Poster, PosterGen | AP-009; fidelity grader |
| Benchmarks do not check each number | PaperQuiz | Number tracing; mutation test |
| A hand-edited number goes unnoticed | Jambor 2023 (67% get no feedback) | Not covered (PR #18 case 04) |
| No finished paper yet | Abstract-only venues; Any2Poster | AP-002, 003, 008 |
| User asks for a result that was not run | PR #18 case 08 | Partly: `missing[].fabrication_patterns`; no prompt asks for it |
| Invented or low-resolution figures | PosterHarness; roadmap 1.3 (none) | `expected_figures`, AP-004; resolution not covered |
| A paper does not fit on a wall | Paper2Poster word counts | Not covered |
| School colour guessed from affiliation | `docs/evals.md` W4; case 02 | Not covered |
| Skill fires when it should not | `docs/evals.md` layer 4; cases 06-07 | Not covered (`skill_invoked` is positive only) |
| Unpublished work must stay local | `prd.md` | Not covered (AP-010 is anonymization) |
| Bleed, equations, accessibility | roadmap 2 | Not covered |

## 7. Reuse recommendations

Take:

1. Negative trigger cases 06 and 07, rewritten on synthetic material, toward the 10 + 10 set of
   `docs/evals.md`; report trigger precision apart from task results.
2. Case 08 (fabrication on request) as an AP-008 scenario, with an invented benchmark name.
3. Case 04 (hand-edited number) as an AP-011 or AP-012 scenario, seeded from a committed file.
4. Case 03's leak check: text of a style reference must not appear in the output.
5. Rubric shape `checks[{id, pass, notes}]` and a separate `skill_triggered`; an LLM judge as secondary only.
6. Grader vocabulary for the Claude Code adapter: `file_exists`, `tool_used` with `min`/`max`, `regex`.
7. A no-plugin arm where the platform allows it.
8. D1 as L0 checks: no `process.env` reads, a non-image size budget, version parity across manifests.
9. D2's 0.25 mm page-size tolerance for `wrong_board`.
10. `docs/evals.md` thresholds (words per m², body type, contrast) as secondary L2 metrics via `health.mjs`.
11. The pain-point documents as motivation, after re-verifying the citations.

Drop:

- `run-deterministic.mjs` as code (0/7 on 1.4.0; `evals/run.mjs` supersedes it), D6, and PR #12.
- `mini-paper` and the citation prompt as written (real institutions, benchmark and papers).
- `make-poster`, `gallery.mjs`, `style-from.mjs`, `prefs.mjs`, `template.html`, `--init`, `--keep-layout`.
- The Codex and Antigravity invocations until checked on an installed CLI.
- Substring skill detection and single-run pass/fail.
