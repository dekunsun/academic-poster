# Runners

`runners/run.mjs` runs benchmark tasks on an agent platform and writes one result line per run
(`schemas/result.schema.json`, SPEC.md section 9). Node.js 22, no npm packages.

A run costs model usage on the account the client is signed in with. The harness itself calls no model and
uses no network. The contract tests (`node --test tests/harness.test.mjs`) start no agent.

## What one run does

1. Makes a fresh workspace `<work>/<run_id>/` with `input/` (the case's `input/` plus the task's `input/`
   overlay), an empty `out/` and `logs/`. Nothing from `truth/`, `reference/` or `mutations/` is copied, and
   `--work` must be outside the package.
2. Computes `source_hash` (sha256 over the sorted `<sha256>  input/<path>` lines of the workspace input, one
   line per file, each ending with a newline) and `prompt_hash` (sha256 of the bytes of `prompt.md`).
3. Starts the platform's client in the workspace with the task prompt, through the adapter
   (`adapters/README.md`). The client's transcript is saved to `<workspace>/logs/transcript.jsonl`.
4. Grades `out/` with `graders/artifact.mjs` and `out/poster.html` with `graders/fidelity.mjs` and the
   case's truth file. A grader or truth file that is absent gives `null` metrics and a limitation.
5. Classifies the run (below) and appends the result line to `--results` at once, so an interrupted batch
   keeps what it has.

`run_id` is `<platform>-<task>-r<repetition>-<UTC timestamp to the millisecond>`.

## One command per platform

Run from the package folder. `--work` and `--results` should be outside any Git repository.

### Claude Code

Needs: Claude Code installed (`claude --version`), signed in (`claude` once, interactively); Node.js 22; for
the plugin's own rendering, a Chromium-family browser and Poppler as the plugin's README says.

```bash
node runners/run.mjs --platform claude-code --tasks all --reps 3 \
  --plugin /path/to/academic-poster/plugins/academic-poster \
  --results ~/apb-runs/claude-code.jsonl --work ~/apb-runs/work --timeout-min 30
```

Runs side by side on one machine share `/tmp` and can find each other's files. On Linux as root,
`--opt isolate=<folder>[:<folder>]` gives each run its own empty `/tmp` and hides the named folders (put the package's
repository there, so that the answers are out of reach); `--work` and `--plugin` must then lie elsewhere. Without it, run one at a time.

### OpenAI Codex CLI (adapter UNVERIFIED)

Needs: Codex CLI installed (`codex --version`) and signed in (`codex login`, or an API key as its
documentation describes); Node.js 22; browser and Poppler as above.

```bash
node runners/run.mjs --platform codex --tasks all --reps 3 \
  --plugin /path/to/academic-poster/plugins/academic-poster \
  --results ~/apb-runs/codex.jsonl --work ~/apb-runs/work --timeout-min 30
```

### Google Antigravity CLI (adapter UNVERIFIED)

Needs: `agy` installed and signed in through one interactive session; the plugin installed beforehand by the
person (`agy plugin install /path/to/plugin`); Node.js 22; browser and Poppler as above.

```bash
node runners/run.mjs --platform antigravity --tasks all --reps 3 \
  --plugin /path/to/academic-poster-antigravity/plugins/academic-poster \
  --results ~/apb-runs/antigravity.jsonl --work ~/apb-runs/work --timeout-min 30 \
  --opt skip_permissions=true
```

`--opt skip_permissions=true` passes `--dangerously-skip-permissions` to `agy`; leave it out to see what the
default permission mode does (the documentation says tool calls that need approval are denied and the run
goes on).

When a client is not installed, the same command writes `status: "not_run"` lines with the reason in
`limitations`, and starts nothing.

### Mock (no agent)

```bash
node runners/run.mjs --platform mock --tasks all --reps 1 --mock-mode ok \
  --results /tmp/apb-mock.jsonl --work /tmp/apb-mock-work
```

## Options

| Option | Meaning |
|---|---|
| `--tasks AP-001,AP-002` or `all` | Tasks to run |
| `--reps N` | Repetitions per task (default 1) |
| `--plugin <folder>` | Plugin under test. Its `plugin.json` version, the Git commit of its repository (`commit_sha`), whether its working tree is clean and a hash of its files are recorded |
| `--model <id>` | Passed to the client; default is the client's own default, and the model the client reports is recorded |
| `--timeout-min N` | Wall-clock limit per run (default 30) |
| `--retries 0\|1` | Default 0. A retry happens only after `status: "error"` caused by the adapter (the client could not be started). Each attempt is its own result line with `execution_environment.attempt`. Runs with any other status are never repeated by the harness |
| `--env-note <text>`, `--env-note-file <file>` | Text appended to the prompt after a blank line, for facts about the machine the immutable prompt cannot hold (for example that a container runs as root). Recorded in `execution_environment.note` with its sha256 in `note_hash`; `prompt_hash` stays the hash of `prompt.md`. Runs with different notes are different conditions: compare them only within the same `note_hash` |
| `--opt key=value` | Adapter option (see `adapters/README.md`), recorded in `execution_environment.adapter_options` |
| `--dry-run` | Prints the planned runs and their hashes; starts nothing, writes nothing |
| `--resume` | Skips a task and repetition when the results file already holds a finished run (`completed` or `failed`) of the same platform, task, repetition, `source_hash` and `prompt_hash`. `error` and `not_run` lines do not count as finished. Because a `run_id` carries a timestamp, the match is on the part before the timestamp |
| `--package <dir>`, `--graders <dir>` | Use another package folder or grader folder (the tests do) |

## Status and failure category

One function, `lib/classify.mjs`:

1. A harness fault (the adapter threw, or a grader threw) gives `status: "error"`, `failure_category:
   "harness_error"`. Such lines are excluded from rates and counted separately.
2. Otherwise the first category that applies, in the order SPEC.md section 9 lists them: `no_output`,
   `invalid_html`, `invalid_pdf`, `wrong_board`, `overflow`, `fidelity_critical`, `fidelity_minor`,
   `anonymization_leak`, `plugin_not_loaded`, `skill_not_invoked`, `wrong_input`, `tool_error`, `timeout`,
   `refused`, `needs_human`. `status` is `failed`.
3. No category: `status: "completed"`, `failure_category: null`.

Details:

- Every category that applied is kept in `evidence.failure_signals`. A run that timed out without writing a
  poster has `failure_category: "no_output"` and `failure_signals: ["no_output", ..., "timeout"]`.
- A category applies only on positive evidence. `null` (unknown, grader absent, check not possible on the
  platform) never fails a run.
- `no_output`: `out/poster.html` is missing or empty. A poster without `out/poster.pdf` is `invalid_pdf`.
- `invalid_html`, `invalid_pdf`, `wrong_board`: a `FAIL` of the artifact grader's `html_*` checks, of its
  other `pdf_*`/`text_pdf_*` checks, or of `pdf_mediabox`. `overflow` needs a grader that reports it; the
  artifact grader does not, so it stays unknown at this level.
- `fidelity_critical`: the fidelity grader's `critical_errors` is above 0. `fidelity_minor`: forbidden
  statements, fabricated values or lost qualifiers that the grader did not count as critical
  (`forbidden_count + fabrication_count + qualifier_losses - critical_errors` above 0). Unsupported numbers
  and missing required facts do not fail a run here; they stay in `metrics.fidelity`
  (`numerical_fidelity`, `required_fact_recall`) for the analysis. `anonymization_leak`: the grader's
  `anonymization.leak_count` above 0 (checked only for tasks with `"anonymized": true`).
- The fidelity grader gets the poster, the truth file, the text files of the workspace's `input/` as sources,
  and `out/claims.json` when the agent left one (used only for its separate `citation_coverage` metric).
- `tool_error`: tool errors in the transcript and a non-zero client exit code. Tool errors an agent recovered
  from are recorded in `checks.tool_errors` and do not fail the run.
- `needs_human`: the run asked for an approval or an answer nobody could give (headless runs deny these).
  `human_interventions` counts those requests.
- `checks.task_completed`: both `out/poster.html` and `out/poster.pdf` exist and are not empty.
  `checks.output_valid`: the artifact grader reported no `FAIL` and passed at least one HTML and one PDF check.

## Grading again without running again

Agent runs cost model usage; graders change. `runners/regrade.mjs` applies the current graders to the kept
workspaces of an earlier batch and writes a new results file. It starts no agent.

```bash
node runners/regrade.mjs --results ~/apb-runs/claude-code.jsonl --work ~/apb-runs/work \
  --out ~/apb-runs/claude-code.regraded.jsonl
```

Metrics, `checks.task_completed`, `checks.output_valid`, `status` and `failure_category` are recomputed;
everything observed during the run is kept; `evidence.regraded` records the time and the previous verdict.
Lines without a workspace, `not_run` lines and adapter faults are copied unchanged.

## What proves that the plugin loaded and the skill was invoked

In the result line: `checks.plugin_loaded` and `checks.skill_invoked`, with `evidence.plugin_entry`,
`evidence.plugin_skills_listed` and `evidence.skill_calls`. In the transcript
(`<work>/<run_id>/logs/transcript.jsonl`):

| Platform | Plugin loaded | Skill invoked |
|---|---|---|
| Claude Code (verified, 2.1.357) | the `{"type":"system","subtype":"init"}` line has `plugins[]` with `{"name":"academic-poster","path":"<--plugin folder>","source":"academic-poster@inline","version":"..."}` and `skills[]` with `"academic-poster:academic-poster"` | an `assistant` line with `{"type":"tool_use","name":"Skill","input":{"skill":"academic-poster:academic-poster"}}`, answered by a `user` line whose `tool_use_result` is `{"success":true,"commandName":"academic-poster:academic-poster"}` |
| Codex (UNVERIFIED) | no documented event; `plugin_loaded` is `null` | heuristic only: an `item.completed` whose command or text names `skills/academic-poster/`; otherwise `null` |
| Antigravity (UNVERIFIED) | `agy plugin list --json` names the plugin before the run (installed, not session-level) | heuristic only: a `step_update` whose `tool_info` names the skill; otherwise `null` |

To check a Claude Code run by hand:

```bash
grep -m1 '"subtype":"init"' <work>/<run_id>/logs/transcript.jsonl | node -e 'const e=JSON.parse(require("fs").readFileSync(0,"utf8"));console.log(e.plugins.filter(p=>p.path!=="builtin"),e.skills.filter(s=>s.includes(":")))'
grep -c '"name":"Skill"' <work>/<run_id>/logs/transcript.jsonl
```

## Handing results to another repository

A results file is self-describing: every line carries the hashes of the input and prompt it was run on.

```bash
# on the machine that ran the batch
cp ~/apb-runs/antigravity.jsonl /somewhere/shared/

# in the repository that collects results (this package folder)
node tools/import-results.mjs /somewhere/shared/antigravity.jsonl --into results/ --name antigravity.jsonl
```

`import-results.mjs` validates each line against the schema, rejects lines whose case or task this package
does not have and lines whose `run_id` is already in `results/`, and keeps but flags (`hash_mismatch: ...`
in `limitations`) lines whose `source_hash` or `prompt_hash` differ from this package's current files. It
prints counts by platform, level and status. Exit code 0: nothing rejected; 1: some lines rejected (the valid
ones are still written); 2: usage error. `--dry-run` writes nothing.

The other repository must run the same copy of this package: compare `CHECKSUMS.sha256`, or run with
`--dry-run` on both sides and compare the printed hashes. Workspaces (posters, PDFs, transcripts) are not
part of a results file; `artifact_paths` are relative to the `--work` folder of the machine that ran them.
Transcripts hold the full conversation, including the input text and local paths: share them deliberately.

## Limits of this harness

- The agent runs on the same machine as the package. The workspace holds no grader-only file and `--work`
  must be outside the package, but nothing stops an agent with shell access from reading other folders. The
  Claude Code adapter lists tool calls that name `truth/`, `reference/` or `mutations/` paths outside the
  workspace in `evidence.grader_only_paths_touched`, and the line gets a limitation. For a stricter setup,
  run with only `cases/`, `tasks/`, `runners/` and `schemas/` present and grade afterwards on another copy.
- A client's user-level configuration (settings, other skills and plugins, memory files) stays active.
  `evidence.other_plugins_loaded` lists non-built-in Claude Code plugins seen in the run.
- `cost_usd` is what the client reports. Under a subscription sign-in it is an estimate at list prices, not
  a charge.
- A task whose case input is missing gives one `error` line per repetition and the batch goes on. An
  unknown task id stops the batch before anything runs.
- Transcripts are kept whole. A Claude Code transcript of one poster task was about 10 MB, mostly preview
  images the agent read. Keep `--work` out of Git.
- `scenario_id` is always `null`: this runner runs tasks, not derived scenarios.
