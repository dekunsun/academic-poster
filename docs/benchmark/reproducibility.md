# Reproducibility

How to rerun each level of the benchmark defined in [protocol.md](protocol.md), what is pinned, and what cannot
be reproduced exactly. No results are stated here. All commands run from the repository root.

## 1. What is pinned

| Item | Where it is recorded | How to check |
|---|---|---|
| Benchmark package version | `academic-poster-benchmark-v1/VERSION` | read the file |
| Package content | `academic-poster-benchmark-v1/CHECKSUMS.sha256` (sha256 of every package file). The **package digest** is the sha256 of that file itself and is quoted with every table of results | `node academic-poster-benchmark-v1/tools/checksums.mjs --check` |
| Plugin version and commit | `plugin_version` and `commit_sha` in every result line; the skill folder's content hash in `evidence` | `git rev-parse HEAD`; the plugin manifest |
| Inputs and prompts | `source_hash` and `prompt_hash` in every result line | recomputed by the runner; a mismatch excludes the run |
| Platform client | `client_version` | the client's `--version` |
| Model | `model`: the exact id the client reports, `null` if it reports none | client transcript |
| OS, architecture, sandbox mode | `execution_environment` | written by the runner |
| Node.js | `execution_environment` (22 is required by the package tools) | `node --version` |
| Browser | `execution_environment`: Chromium build. The repository's test dependency pins Playwright 1.63.0 in `evals/package.json` | `evals/package.json` |
| Poppler | `execution_environment`; optional, used for PDF text, fonts and page boxes | `pdftoppm -v` |
| Fonts | `execution_environment`: the font families the browser resolved for the poster | written by the render benchmark |

Client versions and model ids cannot be pinned by this repository: vendors update them. They are recorded, and a
result is valid for the recorded pair only. A model id may also keep its name while the served model changes;
this cannot be detected from the outside.

## 2. What a reader needs installed

| Level | Needs |
|---|---|
| L0, and L1 package checks | Node.js 22. Nothing else: the package has no npm dependencies and makes no network calls |
| L1 offline test suite | Node.js, plus the test-only dependency in `evals/` (Playwright with Chromium) for the tests that render; Poppler for the tests that read PDFs |
| L2 | Node.js, Chromium, Poppler, and the fonts the template names. A missing font changes line breaks and therefore the geometry |
| L3 | The platform's client, signed in by its owner, with the plugin installed; plus everything for L2, because the skill renders |
| Statistics and report | Node.js |

Where Chromium's sandbox cannot start (for example in a container running as root), the plugin's renderer stops
unless it is given `--allow-unsandboxed`. Whether a run used that flag is recorded in `execution_environment`.

## 3. Commands

| Level | Purpose | Command |
|---|---|---|
| L0 | Validate schemas, quotes, patterns and references of the package | `node academic-poster-benchmark-v1/tools/validate.mjs` |
| L0 | Verify that no package file changed | `node academic-poster-benchmark-v1/tools/checksums.mjs --check` |
| L1 | The repository's offline test suite | `node evals/run.mjs` |
| L1 | Checker evaluation: apply every mutation and score both checkers | `node academic-poster-benchmark-v1/tools/mutate.mjs --all` |
| L2 | Render reference posters across boards, orientations and columns; measure geometry and PDF properties | `node evals/benchmark/render-bench.mjs` |
| L3 | Agent runs on one platform | `node academic-poster-benchmark-v1/runners/run.mjs --platform <p> --tasks all --reps 3 --plugin <dir> --results <file>` |
| all | Bring result files from another repository or machine into `results/` after validating them | `node academic-poster-benchmark-v1/tools/import-results.mjs` |
| all | Compute the pre-specified statistics from `results/*.jsonl` | `node academic-poster-benchmark-v1/tools/stats.mjs` |
| all | Generate the report from the statistics | `node academic-poster-benchmark-v1/tools/report.mjs` |

`<p>` is one of `claude-code`, `codex`, `antigravity`, `script` or `mock`. `mock` and `script` exercise the
harness without an agent and cost nothing; their lines are never reported as platform results. An L3 run on a
real platform uses the owner's account with that vendor and may be billed; it is never started by ordinary CI.

**Status at the time this document was frozen (2026-12-23).** Checked against the working tree:

| File | Present |
|---|---|
| `evals/run.mjs` | yes |
| `academic-poster-benchmark-v1/tools/validate.mjs` | not yet |
| `academic-poster-benchmark-v1/tools/checksums.mjs` | not yet |
| `academic-poster-benchmark-v1/tools/mutate.mjs` | not yet |
| `academic-poster-benchmark-v1/tools/import-results.mjs` | not yet |
| `academic-poster-benchmark-v1/tools/stats.mjs` | not yet |
| `academic-poster-benchmark-v1/tools/report.mjs` | not yet |
| `academic-poster-benchmark-v1/runners/run.mjs` | not yet |
| `evals/benchmark/render-bench.mjs` | not yet |
| `academic-poster-benchmark-v1/CHECKSUMS.sha256`, `VERSION` | not yet |

A command whose file is marked "not yet" is specified by SPEC and was still being written; its options may
differ from what is shown here until this table is updated. Each tool prints its usage with `--help`.

## 4. What is deterministic and what is not

| Step | Deterministic? | Notes |
|---|---|---|
| L0 validation, checksums | Yes | Same files, same output |
| Fidelity grading of a given HTML file | Yes | Rules only, no model; the same poster always gets the same grade |
| Mutation application and checker scoring | Yes | Mutations are stored in the package, not generated at run time |
| Scenario generation | Yes | `scenarios.jsonl` is committed; regenerating it must give the same file |
| L2 rendering | Within one environment, expected to be; this is itself measured (layout stability in metrics.md) | Across machines it depends on the Chromium build and installed fonts. PDF bytes are not expected to be identical (timestamps, object ids); measured geometry is the comparison |
| Statistics | Yes | The bootstrap uses 10,000 draws and a fixed seed; the seed is printed in the output |
| L3 agent runs | No | Model output varies between runs, and no seed is available to the user on these platforms. Three repetitions are run; the spread is reported, not removed |
| Latency, token usage, cost | No | Depend on machine, network and service load |

Rerunning L3 will therefore not reproduce individual posters. What should be reproducible is the grading of the
stored result lines, and, within the stated intervals, the aggregate rates for the same recorded versions.

## 5. Where results live

- `academic-poster-benchmark-v1/results/*.jsonl` is committed: one JSON object per line, schema in SPEC section
  9 and `schemas/`. These files are the only source of every number in the reports; the report generator reads
  nothing else.
- Poster PDFs, screenshots, HTML output and agent transcripts are **not** committed. `artifact_paths` in a result
  line points to where they were on the machine that ran them. A small number of representative posters and
  failures are committed for illustration and are labelled as selected, not as a sample.
- Result lines are append-only. A corrected grading produces new lines with a new `run_id` and a note in
  `limitations`; old lines are not rewritten.
- Harness errors and `not_run` lines stay in the files, so that every denominator can be recounted.

## 6. Contributing results from another repository

The package is one self-contained folder. Another repository (the Antigravity edition's, for instance) uses a
copy of it:

1. Copy `academic-poster-benchmark-v1/` unchanged and run `tools/checksums.mjs --check`. Record the package
   digest.
2. Run `runners/run.mjs` with that platform's adapter and `--plugin` pointing at the edition under test.
3. Send back the resulting `.jsonl` file. Nothing else is needed; artifacts stay with the team that ran them.
4. Here, `tools/import-results.mjs` validates every line against the result schema, checks `source_hash` and
   `prompt_hash` against this package, and refuses lines produced with a different package digest unless told
   which version they belong to.

Imported lines keep their own `platform`, `client_version`, `model`, `commit_sha` and `execution_environment`.
A platform with no imported or local lines is shown as "not evaluated".

## 7. Limits of this reproducibility

- A third party can rerun L0 to L2 fully. L3 needs accounts with each vendor and the client versions of the
  time, which may no longer be obtainable.
- The repository's earlier runs on real conference papers are private and are not part of this dataset; nothing
  in the reports depends on them.
- Grader-only files (`truth/`, `reference/`, `mutations/`) are public in the repository. A model trained on, or
  an agent given access to, the repository could read them. The runner copies only `input/` into a workspace,
  but it cannot prevent an agent with network access from finding the repository; whether a client had network
  access is recorded in `execution_environment`.
