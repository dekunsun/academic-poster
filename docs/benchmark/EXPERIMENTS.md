# Experiments

One entry per experiment actually run: date, command, inputs, version, result, where the raw output is.

## E1. Trigger suite, Claude Code (L3, exploratory), 2026-12-23

- `node runners/triggers.mjs --platform claude-code --plugin <1.4.0 copy> --work <dir> --out results/triggers-claude-code.jsonl`
- Claude Code 2.1.357, model claude-fable-5-2 (the client's default that day), plugin 1.4.0, one run per prompt, cut off after 4 turns.
- The skill started on 10 of 10 requests that should start it and on 0 of 10 that should not.
- Limits: one run each, prompts written by the benchmark's author, one model. 10 of 10 is compatible with a true rate of 0.72.

## E2. Checkers against known errors (L1), 2026-12-23

546 rewrites of reference statements on 42 cases (336 wrong, 210 fair), written by authors who did not see the checkers' rules.

| Checker | Errors found | Critical errors found | Fair rewrites flagged |
|---|---|---|---|
| Fidelity grader 1.0, untouched | 185/336 | 147/253 | 45/210 |
| Fidelity grader 1.2 | 190/336 | 150/253 | 27/210 |
| grader 1.2, holdout cases only | 72/112 | 59/89 | 15/70 |
| Plugin 1.4.0 `claims.mjs`, wrong when written | 53/336 | see results | 54/210 |
| Plugin 1.4.0 `claims.mjs`, changed afterwards | 51/336 | see results | 51/210 |
| claude-sonnet-5-6 reading the source | 335/336 | 252/253 | 8/210 |
| claude-haiku-5-5 reading the source | 335/336 | see results | 6/210 |

- Commands: `node academic-poster-benchmark-v1/tools/mutate.mjs --all`, `node evals/benchmark/plugin-check.mjs`,
  `node evals/benchmark/review-check.mjs --model <id>`. Data: `academic-poster-benchmark-v1/results/checkers.jsonl`.
- `claims.mjs` traces numbers and does not claim to judge meaning. Its ledgers here were built by a script, which files no derived
  records, so its count of flagged fair rewrites (conversions, roundings) is higher than with a careful author.
- The two models see clear-cut errors with the source beside them. The errors were written by a model of the same vendor. Subtle slants were not tested.
- Used on the unchanged reference statements, the models pointed at eight statements of the dataset that were too loose; seven were corrected. The two grader rows
  were computed again after that (one more error found by each); the plugin and model rows were not, and the plugin's did not change on a rerun.

## E3. Rendering, plugin 1.4.0 (L2), 2026-12-23

Reference posters, rendered with `render.mjs`, no agent. `node evals/benchmark/render-bench.mjs [--matrix | --repeat 3]`.

| Set | Renders | Passed | Failed checks | Cases with every render sound |
|---|---|---|---|---|
| Matrix: 42 cases × 16 board and column settings | 672 | 654 | 18 | 34 of 42 |
| Scenario set, each rendered three times | 126 | 119 | 7 | 36 of 42 |

- PDF: one page, right size (largest error 0.28 mm), fonts embedded, no distorted figure, in all 798.
- Repeated layout: 105 of 126 posters came out identical three times; the grid never changed, rows did in 20, type size in 15; in 4 a failed check
  passed on the second render with no edit.
- **RQ3's criteria (38 of 42 cases, identical repeats) are not met by 1.4.0.**
- Figure height: of figures 8 to 12% of the page high, 98 of 98 have lettering estimated under 12 pt; 12 to 16%: 88%; 16 to 24%: 32%; over 24%: 11%. The skill's
  floor of 8% does not protect legibility. (Dataset figures have 11 to 14 px lettering at 600 to 1600 px width; other figures shift these numbers.)

## E4. Stress experiments, plugin 1.4.0 (L2), 2026-12-23

Wide figures (40 renders): 4 fail, all 6:1 and 8:1 in three or four columns on A0 portrait. Tables (60), titles (80) and word density (24): no failed check.
At 214 words per m² a quarter of an A0 page is empty; from 614 to 1014 under 2% is, with body text of 25 to 33 pt. A header can take 32% of the page without a remark.

## E5. Pilot of real agent runs (L3), 2026-12-23

Claude Code 2.1.357, claude-opus-5-6, plugin 1.4.0, 5 tasks × 3. All 15 loaded the plugin, invoked the skill and delivered both files. It was used to find
grader faults (decisions 15 and 16, protocol 1.1 and 1.2); not pooled with the main experiment.

## E6. Do the blank-space thresholds match what a viewer sees? (L2, exploratory), 2026-12-24

84 reference posters (42 cases × 2 boards) under anonymous names, rated from the picture alone by two models (`evals/benchmark/rate-previews.mjs`). The models agree
with each other on 79% of the blank-area ratings.

- The measured blank area separates posters where both models see an unused area (75) from the rest (9) with AUC 0.98, and
  posters both call unfinished-looking (18) from the rest (66) with AUC 0.93.
- The present advice (a block of 3% or 6% in total) fires on 53 of the 75 and on none of the 9. It also fires on 36 of the 66 that do not look unfinished.
- A total of 12 to 15% is where "looks unfinished" starts: at 15%, 16 of 18 against 7 of 66.
- Reading: keep 3%/6% as a hint and add a stronger message from about 12%. These are ratings by models of one vendor, not by people, on posters built by a script.

(E5: "untouched" grader 1.0 in E2 existed only in the working tree; the repository's history starts with 1.1.)

## E7. Main agent experiment, claude-opus-5-6 (L3), 2026-12-24

12 tasks × 3, with plugin 1.4.0 and without; Claude Code 2.1.357. `runners/run.mjs … --opt isolate=…`. 72 runs, one of them replaced (protocol 1.5). An earlier start was stopped after 16 finished runs and set aside (protocol 1.3).
All 72 valid. Data: `results/agents.jsonl`.

## E8. The same with claude-haiku-5-5 (L3, exploratory), 2026-12-24

72 runs. Valid: 36 of 36 with the plugin, 31 of 36 without. Data: `results/agents.jsonl`.

## E9. Audit of the 144 posters, 2026-12-24

Two reviewing models (`evals/benchmark/audit-posters.mjs`; 8 of the 144 audits labelled sonnet-5-6 also used sonnet-5-5), 440 findings with the rules' flags, four judges, then a fifth on 124 items. 31 findings confirmed, 18 different problems, two critical by the
frozen definition. Data: `results/audits.jsonl`, `results/audit-decisions.jsonl`; instructions: [judge-brief.md](judge-brief.md).

## E10. Rendering, plugin 1.5.0 (L2), 2026-12-24

The two sets of E3 again: 0 of 672 and 0 of 126 failed; 126 of 126 identical over three layouts. A first full matrix, holdout cases included, had also shown no failure before one last change (a panel title cut at the edge, from a development case); the published numbers are from the
rerun after it. The methodological reviewer repeated the matrix from a clean copy: 672 completed. Render time and the independent geometry check: `results/side-checks.json`.

## E11. Pictures of agent posters rated by two models (L3, exploratory), 2026-12-24

72 posters by the larger model under anonymous names. No visible advantage of either arm: balance 1.81 and 1.83 of 2 (larger rater), blank area 0.31 with the plugin and 0.19 without (0 is best). Data: `results/ratings.jsonl`.
