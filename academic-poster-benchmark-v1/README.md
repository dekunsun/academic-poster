# Academic Poster Benchmark v1

Tests whether an agent, usually with a poster skill or plugin, turns research material into a poster that is technically
valid and scientifically faithful. The folder stands alone: copy it anywhere. It needs Node.js 22; Poppler and a browser
(through Playwright) are used when present, and what cannot be measured without them is reported as unknown.

## What is in it

| | |
|---|---|
| Base cases | 42 invented studies, 6 in each of 7 fields: materials science, machine learning, biology, chemistry, scientific instrumentation, computer science, interdisciplinary research |
| Forms | full papers in Markdown and LaTeX, abstracts, lab notes with unfinished results and CSV data, null results, Chinese and bilingual papers |
| Ground truth | per case: facts with their source quote, qualifiers that must stay attached, statements a poster must not make, what was not measured, strings that identify the authors |
| Shared tasks | 12 (AP-001 to AP-012), each a fixed prompt on one case |
| Known errors | 546 rewrites of reference statements: 336 wrong, 210 fair, written without sight of the graders' rules |
| Scenarios | 844 in `scenarios.jsonl`, derived from the cases (generate, render, anonymize, known error) |
| Sets | 28 development cases, 14 holdout; everything derived from a case stays in its set |

`SPEC.md` defines every file. `graders/README.md` defines the scores and says what the rules cannot see.

## Quick start

```bash
node tools/validate.mjs                    # files, quotes, patterns, reference posters
node tools/checksums.mjs --check           # nothing changed since the release (results/ and report/ are not covered)
node --test tests/*.mjs                    # graders and runner
node tools/mutate.mjs --all | tail -40     # the rules against the known errors
node runners/run.mjs --platform mock --tasks AP-001 --reps 1 --results /tmp/apb-mock/r.jsonl --work /tmp/apb-mock/w   # no agent; the canned poster is marked failed, which is expected
node runners/run.mjs --platform claude-code --tasks AP-001 --reps 1 \
  --plugin /path/to/plugin --results /tmp/apb/results.jsonl --work /tmp/apb/work
```

`--platform` is `claude-code`, `codex` or `antigravity`; `runners/README.md` has the exact command and requirements for each. Only the
Claude Code adapter has been run for real. The other two were written from documentation and need a first check.
`--no-plugin` runs the same tasks without a plugin, for comparison.

## Handing results over

A results file is JSON Lines (`schemas/result.schema.json`, schema_version 1.0). In the repository that collects them:

```bash
node tools/import-results.mjs results.jsonl --into results
node tools/report.mjs                      # report/index.html and report/summary.json
```

Import checks each line against the schema and against this package's hashes. Results made with other inputs or prompts are
kept, marked, and left out of the rates.

## Rules of use

- Give an agent only a workspace made by the runner. `truth/`, `reference/` and `mutations/` hold the answers.
- Do not tune a skill or a grader on holdout cases. Say so if you looked.
- Report the platform, client version, model, plugin version and environment together. A difference between two
  configurations is not a difference between platforms unless everything else is equal.
- Report every run, including failures. `not_run` is not a failure and not a zero.

## Limits

The studies are synthetic: cleaner and shorter than real papers. The graders match patterns: they miss about half of the known
errors and flag some sound text (`graders/README.md`), so a clean score is not proof of a faithful poster. The ground truth was written
with the help of a language model and checked by program and by model, not by field experts. The 12 shared tasks all use
development cases.

Licences: `LICENSE.md`.
