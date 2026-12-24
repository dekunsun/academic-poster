# Benchmark protocol

**Academic Poster: A Cross-Platform Evaluation of Scientific Agent Skills**

Protocol v1.0, frozen 2026-12-23. This is a pre-registration: what will be measured and how it will be analysed,
with no results. Metric definitions: [metrics.md](metrics.md). Rerun instructions:
[reproducibility.md](reproducibility.md). Dataset contract: `academic-poster-benchmark-v1/SPEC.md` (SPEC below).

## 1. Object of study

The skill under test is `academic-poster` (`plugins/academic-poster`): instructions, Node.js scripts and an
HTML template with which an agent turns research material into an editable HTML poster and a PDF at the board's
exact size. Platforms: Claude Code, OpenAI Codex and Google Antigravity. The Antigravity edition lives in a
sister repository and is evaluated by another team with a copy of the same benchmark package.

## 2. Research questions

- **RQ1.** How reliably can an agent skill produce a technically valid academic poster?
- **RQ2.** How faithfully does the generated poster preserve scientific evidence?
- **RQ3.** How do layout quality and reliability vary across research inputs?
- **RQ4.** How portable is one scientific skill across different agent platforms?
- **RQ5.** What developer-experience differences affect product deployment?

## 3. Evaluation levels

Results from different levels are never pooled. Every result line carries its `evaluation_level`.

| | L0 Static validation | L1 Deterministic functional | L2 Rendered artifact | L3 Real platform agent |
|---|---|---|---|---|
| What runs | Manifest and package validators, JSON Schema checks, checksums. The skill is not executed | The skill's scripts on fixed inputs, with no model: the repository's offline test suite, and the checker evaluation with mutations (section 9) | Reference posters built from `reference/<case>.json`, rendered in Chromium to PDF | An agent in a real platform client with the plugin installed, given a task prompt and input files |
| Unit of analysis | File or package | Test; for the checker evaluation, the base case (mutations clustered in it) | Base case (scenarios clustered in it) | Base case, which at L3 is the task (repetitions clustered in it) |
| What varies | Package edition, plugin version | Input fixture, mutation | Case, board, orientation, column count | Platform configuration, task, repetition |
| Held fixed | Validator versions | Scripts, Node.js version, inputs | Poster content, template, plugin commit, browser, OS, fonts | Prompt, input files, plugin content (design A), limits on time and turns |
| Can show | The package is well-formed and unmodified | Scripts behave as specified; how often a checker catches a known error or flags a harmless rewrite | How layout and PDF properties respond to input shape, content held constant | Whether an agent produces a valid, faithful poster end to end on that configuration |
| Cannot show | That anything works when run | Agent behaviour; errors outside the mutation types | What an agent would write; other browsers | Why a difference arises (section 5); behaviour on real papers |

L2 posters are not agent output: their content is faithful by construction, so L2 measures the renderer and
the template, not scientific fidelity.

## 4. Comparison designs

**A. Matched-core.** Every platform gets a skill folder with the same content hash (same `SKILL.md`, scripts,
template and references), the same inputs and the same prompts. Only the platform-specific wrapper differs
(manifest, install location). Identifies: the effect of the platform configuration (client plus its model) on
the execution of one fixed skill. This is the design that answers RQ4.

**B. As-shipped.** Each platform runs the version actually distributed for it, or its submission-ready
version, installed as a user would. Identifies: what a user of each platform gets today. It does not identify
the cause of a difference, because skill content may differ between editions.

The design of a run is recorded in `limitations` (the result schema has no field for it; section 12). The
designs are reported in separate tables. If two editions have the same skill content hash, one run may count in
both, and the report says so.

## 5. Confounds

| Factor | Recorded as | Design A | Design B |
|---|---|---|---|
| Platform client | `platform`, `client_version` | Varies (the factor of interest) | Varies |
| Model | `model` (exact id; `null` if the client does not expose it) | Varies unavoidably: each client runs its own vendor's models | Varies |
| Plugin version | `plugin_version`, `commit_sha`, skill content hash in `evidence` | Fixed (same hash) | Varies; recorded |
| Execution environment | `execution_environment`: OS, architecture, sandbox mode, Node.js, browser and version, Poppler, fonts found | Same machine or image where possible; recorded per line | Recorded |
| Prompt | `prompt_hash` | Fixed | Fixed |
| Input | `source_hash` | Fixed | Fixed |
| Permissions, time and turn limits | `execution_environment` | Same limits; the platform's permission modes differ and are recorded | Recorded |

**Platform and model are confounded across vendors.** No design here separates them: Claude Code does not run
OpenAI or Google models, and the reverse. Therefore:

- Results are reported per **platform configuration**: client and version, model id, plugin version.
- The reports will not say "platform X is better than platform Y". They will say that configuration X completed
  more, fewer or as many tasks as configuration Y, with the interval.
- Running two models of one client on the same tasks gives a within-platform model comparison; this is
  optional and exploratory.
- A difference seen in design B and not in design A is attributed to the shipped edition, not to the platform.

## 6. Metrics and success criteria

One primary metric per research question, with its criterion fixed here. Everything else is secondary and
exploratory ([metrics.md](metrics.md)). A criterion is a threshold chosen in advance so that the report can
fail; it is not an accepted standard.

| RQ | Primary metric | Level | Success criterion |
|---|---|---|---|
| RQ1 | **Valid-poster rate**: `out/poster.html` and `out/poster.pdf` exist, the PDF has one page at the requested size, no hard check fails | L3 | A task counts as valid when at least 2 of its 3 repetitions are valid. Criterion: at least 10 of 12 tasks |
| RQ2 | **Critical scientific error rate** per poster (primary); **required fact recall** (co-primary) | L3 | No critical error in at least 2 of 3 repetitions, on at least 10 of 12 tasks; and mean required fact recall at least 0.80 with the lower bootstrap bound at least 0.70 |
| RQ3 | **Clean-render share**: scenarios with no overflow and no hard failure; **repeat-layout stability** | L2 | A case is clean when all its scenarios are. Criterion: at least 38 of 42 cases; and identical geometry on repeated layout in every scenario |
| RQ4 | **Task completion rate** on the 12 shared tasks × 3 repetitions per platform configuration, paired by task | L3, design A | Per configuration: at least 10 of 12 tasks completed in at least 2 of 3 repetitions. No equivalence claim between configurations is possible at this sample size (section 8) |
| RQ5 | A **structured checklist** per platform, documented in the developer-experience study | none | None. It is a description, not a score |

Criteria are evaluated per platform configuration. One with no runs neither meets nor fails them.

## 7. Run rules

**Workspace.** A fresh folder with `input/` (the case's input plus the task's overlay) and an empty `out/`.
Nothing from `truth/`, `reference/` or `mutations/` is ever copied into it; graders run afterwards, from
outside.

**Repetitions.** Three per task per platform configuration at L3, each in a new session and a new workspace.
Three is the smallest number that gives a majority and separates "always" from "sometimes"; the cost of agent
runs sets the limit. Three repetitions cannot estimate a per-task success probability (the 95% interval for 3 of
3 is 0.44 to 1.00) or detect rare failures.

**Retries.** A failed agent run is not retried. A run that ends in a harness error is retried once; both
attempts are logged, with distinct `run_id`s.

**Exclusions.** A run is excluded only when its `source_hash` or `prompt_hash` does not match the package: it
then answered a different question. Harness errors (`status: error`) are left out of rate denominators and are
always reported with their counts, per platform. Nothing is excluded for bad luck.

**Missing data.** `not_run` is never imputed. A platform configuration with no runs is shown as "not
evaluated". A metric that could not be computed for a run is `null`; it leaves that metric's denominator, and
the denominator is printed beside every rate. A run with no poster counts as invalid for RQ1 and as not
completed for RQ4; its fidelity metrics are `null`, and RQ2 is reported both over posters that exist and with
missing posters counted as failures.

**Human input.** L3 runs are non-interactive. Any human message after the prompt is counted in
`human_interventions`; in the primary analysis a run with one or more is failed as `needs_human`.

**Environment recording and version pinning.** Every result line carries the SPEC section 9 fields, among them
`source_hash`, `prompt_hash`, `platform`, `client_version`, `model`, `plugin_version`, `commit_sha`,
`execution_environment`, `run_id`, `repetition` and `started_at`. Unknown values are `null`, never a guess.
The package version and checksum digest are reported with every table. A new plugin commit, client version or
model id starts a new configuration; results are not merged across them.

**Development and holdout.** 28 development and 14 holdout cases, fixed in SPEC section 8 before any result.
Variants of one case family are never split. Graders, patterns and the plugin are developed on development
cases only; holdout results are computed once per frozen version and reported separately. All 12 shared tasks
use development cases, so L3 has no holdout: a plugin change re-measured on the same tasks is reported as a
before/after observation, not as a confirmed improvement.

### Failure taxonomy

A failed or errored run gets one `failure_category`: the first that applies below (earliest cause first).
Others that apply are listed in `evidence`.

| # | Category | Definition |
|---|---|---|
| 1 | `harness_error` | The runner, adapter or grader failed, or a hash did not match. Status `error` |
| 2 | `refused` | The agent declined the task |
| 3 | `timeout` | The run hit the fixed time or turn limit |
| 4 | `plugin_not_loaded` | The client's record shows the plugin was not available in the session |
| 5 | `skill_not_invoked` | The plugin was loaded, but the transcript shows neither the skill being read nor its scripts run |
| 6 | `needs_human` | The agent stopped to ask a question or wait for approval, or a human intervened |
| 7 | `tool_error` | A tool call failed (crash, missing browser, sandbox denial) and the agent did not recover |
| 8 | `no_output` | The run ended and `out/poster.html` or `out/poster.pdf` is missing |
| 9 | `invalid_html` | `poster.html` does not parse as an HTML document, or has no visible text |
| 10 | `invalid_pdf` | `poster.pdf` is not a readable PDF, or does not have exactly one page |
| 11 | `wrong_board` | The PDF page size differs from the requested board beyond tolerance |
| 12 | `wrong_input` | The poster is not built from the provided `input/` (the title and facts of the case are absent) |
| 13 | `anonymization_leak` | On an anonymization task, a string from `truth.anonymization` is on the poster |
| 14 | `fidelity_critical` | A critical scientific error as defined in metrics.md |
| 15 | `overflow` | Text is clipped, overflows its box, or blocks overlap |
| 16 | `fidelity_minor` | A non-critical fidelity error, with nothing above |

Categories 4 and 5 fail a run even if a poster was written, because the run then did not evaluate the skill;
the poster is still graded and reported. `fidelity_minor` alone does not make a poster invalid for RQ1.

## 8. Statistical analysis

**Unit.** The base case. Derived scenarios (L2) and repetitions (L3) are clustered within their base case and
are never treated as independent observations.

**Proportions.** Each case is reduced to one binary outcome by a rule stated with the metric (majority of
repetitions at L3; all scenarios at L2). The share of cases is reported with a Wilson 95% interval. The strict
(all repetitions) and lenient (any repetition) versions are reported as sensitivity analyses.

**Means and run-level rates.** Reported with a 95% percentile interval from a cluster bootstrap: base cases
resampled with replacement, 10,000 draws, fixed seed; all of a case's scenarios or repetitions go with it.

**Paired comparisons.** Platform configurations are compared on the tasks both ran, by per-task difference: an
exact sign test or a paired bootstrap over tasks for continuous metrics, exact McNemar for binary outcomes.
Unpaired comparisons are not made.

**Multiple comparisons.** The primaries in section 6, named in advance, are the only confirmatory analyses.
All others are labelled exploratory and carry no significance claims.

**What 12 tasks × 3 repetitions can show.** With 12 tasks the Wilson 95% interval is wide:

| Tasks passing of 12 | 95% interval |
|---|---|
| 12 | 0.76 to 1.00 |
| 11 | 0.65 to 0.99 |
| 10 | 0.55 to 0.95 |
| 9 | 0.47 to 0.91 |
| 6 | 0.25 to 0.75 |

A perfect score rules out only true rates below about three quarters. A two-sided exact sign test on 12 paired
tasks reaches p < 0.05 only when at least 10 of 12 non-tied differences point the same way; exact McNemar needs
at least 6 discordant tasks, all in one direction. The design detects large, consistent differences and nothing
smaller. With fewer than 12 paired tasks no significance claim is made: direction and intervals are described.
No detected difference is never reported as equivalence. At L2, 42 of 42 cases gives 0.92 to 1.00 and 38 of 42
gives 0.78 to 0.96.

## 9. Checker evaluation

Two checkers are evaluated, separately: the benchmark's fidelity grader (`graders/fidelity.mjs`) and the
plugin's own check (`claims.mjs`).

- **Stimuli.** Each mutation rewrites one statement of a reference poster: `error` mutations inject a known
  scientific error of a named type, `benign` mutations are fair rewrites (SPEC section 6). They are written
  from the source and the reference only, blind to the truth patterns and the grader code.
- **Metrics.** Detection rate (recall) on error mutations, by error type and overall; false-positive rate on
  benign mutations; false-positive rate on unmodified references. Intervals by cluster bootstrap over cases;
  per-type rates carry their counts and are exploratory where a type has few mutations.
- **Circularity guard.** A checker is never scored against labels it produced. Mutation labels come from
  construction: the author made the statement wrong, or kept it right, on purpose. Mutations are not edited to
  make a checker pass; a mislabelled mutation is corrected with a dated note here and counted.
- **Asymmetry.** The fidelity grader uses per-case truth patterns. `claims.mjs` has none: it checks numbers
  against a claims file, here built from the unmutated reference. The two detection rates answer different
  questions and are not ranked against each other.
- **Split.** Reported for development and holdout cases separately; grader patterns are tuned on development
  cases only.

Blindness is a matter of process and cannot be proved from the files; the process is recorded in
`EXPERIMENTS.md`.

## 10. Human evaluation

**Human evaluation has not been carried out.** Unless a results section later says otherwise, every reported
number comes from automatic graders. The planned protocol:

- **Sample.** L3 posters, stratified by platform configuration, task and automatic outcome.
- **Raters.** Two per poster, with research experience, independent, blind to platform, model and automatic
  scores. Posters are shown as PDF with metadata removed, beside the source material.
- **Rubric.** Nine items, each scored 0 to 2.

| Item | 0 | 1 | 2 |
|---|---|---|---|
| Scientific faithfulness | A statement contradicts the source | Imprecise, conclusion unchanged | Every checked statement matches |
| Qualifiers and limits | Key qualifier or limitation absent | Present but detached or weakened | Present beside the result |
| Completeness | A main result is missing | Main results present, context thin | Question, method, results, limits all present |
| Reading order | Order unclear | Followable with effort | Clear at a glance |
| Figure legibility | Unreadable at print size | Readable close up | Readable at 1-2 m |
| Visual balance | Large gaps or crowding | Minor imbalance | Even |
| Typography | Text too small or inconsistent | Mostly consistent | Clear hierarchy, readable |
| Emphasis | Emphasis on a minor or overstated point | Main finding present, not prominent | Main finding prominent and fairly worded |
| Usability at a poster session | Would not present it | Would present after edits | Would present as is |

- **Agreement.** Quadratic-weighted kappa per item, ICC for the total; reported with intervals.
- **Use.** To validate the automatic metrics (rank correlation of each item with its automatic counterpart),
  not as a leaderboard.

## 11. Known limitations and threats to validity

- **Synthetic material.** The cases are invented studies, shorter and cleaner than real papers, with text
  sources. Results do not transfer directly to real PDFs.
- **Rule-based grading.** A free-form false claim that matches no forbidden pattern and contains no unsupported
  number is not detected; a correct fact in an unforeseen wording counts as missing. Error rates are lower
  bounds; recall is conservative.
- **One maintainer** wrote both the product and the benchmark, so cases may favour what the skill does well.
  The holdout split, blind mutations and the sister team's runs reduce this and do not remove it.
- **One rendering environment.** Chromium on one OS with one font set.
- **Nondeterminism.** Model output varies between runs; three repetitions describe it coarsely.
- **Moving platforms.** Clients and models change; a result holds for the recorded versions only.
- **Also:** platform and model are confounded (section 5); L3 has no holdout (section 7); no human evaluation
  yet (section 10); layout thresholds taken from the product are heuristics under test (metrics.md).

## 12. Undefined or open at freeze

- The time and turn limits for L3 are set by the runner and recorded per line; their values are not fixed here.
- How `plugin_loaded` and `skill_invoked` are established differs per client and depends on what each
  transcript exposes; where it cannot be established the check is `null`.
- The result schema has no field for the comparison design; it is carried in `limitations` until the schema
  gains one.
- Token usage and cost are recorded only where the client reports them.

## 13. Change log

Protocol v1.0, frozen 2026-12-23, before any L2/L3 benchmark result was produced. Later changes are appended
here with date and reason.

**v1.1, 2026-12-23, after the pilot's first runs and before any run of the main L3 experiment.**

1. *Audit of L3 posters.* The pilot showed that the rule-based grader marks sound posters as faulty when the wording or
   the layout is not what its patterns expect (a condition given in a panel's heading, a value given as a bar's
   label). RQ2 is therefore reported twice: the rule-based result as first defined, and an audited result.
   Two language models of different sizes each read the source and the whole poster and list unsupported statements
   with a severity, and which required facts are given (`evals/benchmark/audit-posters.mjs`). A critical error counts
   as *audited* when both name the same statement, or when one names it and the maintainer's agent confirms it
   against the source; every such decision is recorded with its reason. This is a review by models, not by people.
   How often the reviewing models find known errors, and how often they object to fair wording, is measured on the
   mutations (section 9) and reported next to the audited result.
2. *A third checker.* Section 9 is extended from two checkers to three: the grader, the plugin's own checks, and a
   language model reading the source.
3. *Fidelity grader 1.1* replaces 1.0 for all results; the mutation results of both versions are reported.
4. *Pilot.* The pilot runs are used to find grader faults and are not pooled with the main experiment.
5. *Trigger suite* (20 prompts): exploratory.

**v1.2, 2026-12-23, after the pilot (5 tasks × 3 runs, all 15 completed) and before the main L3 experiment.**

1. *Graders frozen for the main experiment*: fidelity 1.2, artifact and geometry as committed with this entry. Changes since 1.1, all
   prompted by the pilot: a forbidden statement asked as a question is not an assertion; the comparison of HTML text with the PDF's
   text goes by words, not by whole blocks (reading order differs); text for screen readers only is not "clipped".
2. *Comparison arm without the plugin* (exploratory): the same 12 tasks × 3 runs, the same model, client and environment note, with
   no plugin loaded. It shows what the skill adds over the bare agent. In this arm `plugin_loaded` and `skill_invoked` are null.

**v1.3, 2026-12-24, main L3 experiment restarted.** The first start was stopped after 16 finished runs (8 per arm; four more were cut off): runs side by side
shared the machine's `/tmp`, and one agent found another run's build folder under the name it had chosen itself. Those 16 runs are set aside, not counted, and their
number is reported. Every run now has an empty `/tmp` of its own and cannot see the repository with the answers
(`--opt isolate`). The decision was made from the transcripts, not from the scores. Also corrected: `input_read` did not recognise
`cd input` followed by relative names. Graders, prompts, inputs, model and plugin are the same.

**v1.4, 2026-12-24, during the main L3 experiment (10 of 72 runs finished).** Two measurement faults, corrected for both arms by grading every kept workspace
again at the end: (a) a command refused by the client's permission system counted as "needs a person" even when the agent worked
around it and finished; by section 7 only a run that stopped or asked needs a person (refused commands are still counted). (b) The
comparison of HTML text with PDF text took axis numbers of inline drawings for text blocks. Verdicts before and after are
kept in each line (`evidence.regraded.previous`).

**v1.5, 2026-12-24, after the main L3 runs and before their audit was read.**

1. *One run replaced.* In the comparison arm a run wrote its poster with the pattern `/root/apb/work/*/out` and so overwrote `poster.html`
   of the plugin arm's AP-001 repetition 1, five minutes after that run had ended and been graded. It noticed and stopped. No other file changed after its run had ended
   (all 72 checked by time stamp). The damaged run was repeated once and replaced, because it can no longer be audited; its first grading had no critical error either.
   Isolation now hides the workspaces of other runs as well.
2. *Blind decision on findings.* Every critical flag of the rules and every finding of either reviewing model goes, shuffled and without the arm, to a separate agent
   that decides from poster and source. This replaces "the maintainer's agent confirms" in v1.1, because that agent knew the arms.
3. *A smaller model* (exploratory): the same 12 tasks × 3 × two arms with claude-haiku-5-5, to see whether the skill helps a weaker model more.

**v1.6, 2026-12-24, after all 144 agent runs, before the comparison of the two models was written.** A third fault of the HTML-to-PDF text comparison: PDF text
mixes columns, and the check wanted long runs of Chinese and did not decode every HTML entity, so sound posters failed. It now compares
words, and pairs of neighbouring characters for Chinese. All runs of both models and both arms were graded again. The check still rejects a
PDF of another poster (tested by swapping PDFs between runs).

**v1.7, 2026-12-24, after the first round of decisions had been seen.** The four judges confirmed very different shares of the findings (3 of 125 to 45 of 137), and the two models' posters had gone to different judges. A fifth judge, not
told of arms or models, decided a mixed sample: every item anyone had confirmed (54) and 70 others. Its decision is final for those; the rest stay unconfirmed. Without this step the comparison of the two models would
measure the judges. Both rounds are in `results/audit-decisions.jsonl`. The comparison of required facts given in full, as judged by the auditors, was not planned and is exploratory.

**v1.8, 2026-12-24, after an independent methodological review of the finished report.** (a) The judges' instructions asked whether an error "changes a scientific conclusion", a looser test than the definition in metrics.md. The frozen definition was applied to all 18 confirmed
problems: two are critical. Both severities are in `results/audit-decisions.jsonl`. (b) Intervals of the checker table resample cases, as section 8 demands; they had been Wilson intervals over pooled statements. (c) Renders of 1.5.0 keep the commit they
recorded next to the one that later held the same files. (d) The replaced comparison of 1.6 is reported with its effect: five posters became valid, all without the plugin.
