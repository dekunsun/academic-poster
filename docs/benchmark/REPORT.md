# Academic Poster: A Cross-Platform Evaluation of Scientific Agent Skills

Technical report, 24 December 2026. **Interim: only Claude Code has been run.** OpenAI Codex and Google Antigravity are not evaluated here; the package,
adapters and import path for them are ready. Definitions: [protocol.md](protocol.md), [metrics.md](metrics.md). Raw results:
[`academic-poster-benchmark-v1/results/`](../../academic-poster-benchmark-v1/results). The tables can be recomputed from those files; posters and transcripts are not committed, so the gradings themselves cannot be repeated from the repository.

## Summary

- We built a portable benchmark: 42 invented studies in 7 fields with ground truth, 12 shared tasks, 546 rewrites with known labels, four evaluation levels.
- **144 real agent runs** on Claude Code: two models, with and without the plugin, 12 tasks × 3. With the larger model all 72 posters were valid and the audit
  found no critical scientific error, *with or without the plugin*. The benchmark's shared tasks are too easy to separate the arms for that model.
- With the smaller model 36 of 36 posters were valid with the plugin and 31 of 36 without; only 2 of 12 tasks differ (p = 0.5), so this is a lead, not a finding. **With the plugin that model dropped qualifiers more often**
  (exploratory); facts were rarely missing altogether. Two of its 72 posters had a critical error, both without the plugin.
- **Checkers are weaker than they look.** Pattern rules find 57% of planted errors; the plugin's own number tracing finds 16%, because most scientific errors on
  posters change no number. A language model reading the source found 99.7% of these clear-cut errors.
- The rules also accuse sound posters: they reported a critical error in 22 of 144 runs; a blind review confirmed none of those flags, and the rules missed the two critical errors that were there.
- 1,596 renders exposed layout faults in plugin 1.4.0 (18 of 672 failed; repeated layout not stable). All are fixed in 1.5.0 on a separate branch (0 of 672; stable), including on
  the holdout cases. A serious evidence-check fault was also found and fixed: **numbers next to Chinese text were never checked**.

## 1. Questions

RQ1 How reliably can an agent skill produce a technically valid academic poster? RQ2 How faithfully does the poster preserve scientific evidence? RQ3 How do
layout quality and reliability vary across research inputs? RQ4 How portable is one skill across agent platforms? RQ5 What developer-experience differences affect
deployment? RQ5 has its own report: [developer-experience.md](developer-experience.md).

## 2. Method

The protocol was committed before any rendering or agent result existed (`274a1e4`). Eight dated amendments followed; each says what was known when it was made.
The unit of analysis is the base case. Repetitions and derived scenarios stay clustered in their case. Shares carry Wilson 95% intervals, means a cluster bootstrap.

| Level | What was run | Size |
|---|---|---|
| L0 static | package validation, manifests, `claude plugin validate` | every commit |
| L1 function | plugin test suite; three kinds of checker against known errors | 99 tests at 1.4.0, 144 at 1.5.0; 546 rewrites, 42 cases |
| L2 rendering | reference posters laid out by the skill, no agent | 1,596 renders (798 per version) and 204 stress renders |
| L3 agent | Claude Code 2.1.357, claude-opus-5-6 and claude-haiku-5-5, plugin 1.4.0 or none | 144 runs, plus 15 pilot and 16 set-aside runs (opus) and 20 trigger runs (claude-fable-5-2) |

**Dataset.** 42 synthetic studies: 6 forms (full paper in Markdown, table-heavy LaTeX, abstract, unfinished lab notes, null result with many figures, Chinese or bilingual) × 7 fields.
Truth files hold 4 to 8 required facts per full paper with source quotes, qualifiers, forbidden statements, and what was not measured. 28 cases for development, 14 held out.

**Agent runs.** Each run had an empty workspace with the input files, its own `/tmp`, and no view of the repository. The smaller model's runs could not see each other either; the larger model's could: one overwrote
another's poster (that run was replaced) and one listed the folder of runs. We found no content copied in the transcripts that touched other folders. The prompt never mentions how to build a poster.
An environment note told every agent, in both arms, that the browser sandbox cannot start in this container.

**Audit.** Two models read source and poster and listed unsupported statements. Their findings and the rules' flags were shuffled, stripped of the arm, and decided by two separate agents from the printed poster and the source
(overlaps agreed on 38 of 40 and 36 of 40 items). Because the judges differed in strictness, a fifth decided a mixed sample; its decisions stand. **No person has rated the posters.**

## 3. Results

### RQ1. Valid posters

| Claude Code 2.1.357 | Valid runs | Valid tasks, 95% interval | Median minutes | Mean list-price cost |
|---|---|---|---|---|
| claude-opus-5-6, plugin 1.4.0 | 36/36 | 12/12 (76-100%) | 3.0 | $1.58 |
| claude-opus-5-6, no plugin | 36/36 | 12/12 (76-100%) | 2.8 | $1.07 |
| claude-haiku-5-5, plugin 1.4.0 | 36/36 | 12/12 (76-100%) | 3.0 | $0.10 |
| claude-haiku-5-5, no plugin | 31/36 | 10/12 (55-95%) | 2.2 | $0.06 |

The criterion (10 of 12 tasks) is met by all four. Correcting the HTML-to-PDF text comparison (protocol 1.6) turned five posters valid, all without the plugin: three by the larger model, two by the smaller. The five invalid posters: four HTML files that load figures from outside the delivered folder, so the figures vanish when the poster is moved, and one with
a line cut off under the header. The plugin was loaded and its skill invoked in 72 of 72 runs with it. Latency was measured while other jobs shared four processor cores.

### RQ2. Scientific fidelity

| | Rules: critical error | Audit: critical by the protocol's definition | Audit: other confirmed problems | Required facts, rules | Required facts in full, stronger auditor |
|---|---|---|---|---|---|
| opus, plugin | 4/36 runs | 0/36 | 0 | 93% | 100% |
| opus, no plugin | 9/36 | 0/36 | 1 | 84% | 99% |
| haiku, plugin | 1/36 | 0/36 | 8 | 93% | **90%** |
| haiku, no plugin | 8/36 | **2/36** | 7 | 94% | 99% |

The two critical errors: "Wear follows hardness" (a correlation given as cause, AP-004) and a misstated trial design (AP-010). One more problem was called critical by both auditors but matches no critical statement of the case: the main finding of a
poster made with the plugin gives one arm's water saving to all sensor arms (AP-010). The final judge had used a looser test and called all of these minor; the table applies the definition frozen in [metrics.md](metrics.md).

**RQ2's criterion** (at least 10 of 12 tasks without a critical error by the rules, mean required-fact recall at least 0.80 with a lower bound of at least 0.70) is met by all four configurations: 12 of 12 tasks with the plugin and 10 of 12 without, for both models.

Rule-based recall favours the plugin for the larger model (difference 9 points, 95% interval 2 to 17; better on 5 tasks, equal on 7), but the auditor finds nearly all facts in both arms: part of the difference is
wording and layout the patterns did not expect. We therefore make no claim that the plugin improves fidelity on these tasks. What the plugin adds and the bare agent does not is a ledger
that ties each number to a quote.

**With the smaller model and the plugin, qualifiers are dropped more often**: required facts were given in full 9.6 points less often (95% interval 5.0 to 14.6; 8 tasks worse, none better, p = 0.008; mean of both auditors 8.7 points,
p = 0.04). Of the 24 facts not given in full, 21 were given in part. The planned metric, rule-based recall, shows no difference (93% and 94%). This was one of four unplanned comparisons; corrected for that, p = 0.03. These posters carry half as many numbers. Details: [scientific-fidelity.md](scientific-fidelity.md).

### RQ3. Layout across inputs

| | 1.4.0 | 1.5.0 |
|---|---|---|
| Matrix renders that fail a hard check | 18/672 | 0/672 |
| Cases with every matrix render sound | 34/42 (67-90%) | 42/42 (92-100%) |
| Cases with every scenario render sound | 36/42 (72-93%) | 42/42 (92-100%) |
| Posters identical over three layouts | 105/126 | 126/126 |
| Median empty space, matrix: development / holdout | 12.8% / 12.1% | 13.3% / 12.0% |

**1.4.0 misses both RQ3 criteria; 1.5.0 meets them**, on holdout cases too. An independent geometry check that shares no code with the plugin found a fault in 3 of 47 layouts before and none after. The reviewer of this report rendered the 672 again from a clean copy of 1.5.0: none failed. Costs of the
fix: about 13% more render time (64 renders of 4 cases under equal load) and slightly more empty space. The repair was developed on renders of these same cases (development set), so 0 of 672 is not an estimate for unseen papers.

The PDF itself was never wrong: one page, right size (within 0.28 mm), fonts embedded, no distorted figure, in all renders.

**Rules of thumb under test**

| Heuristic in the skill | What we saw | Suggestion |
|---|---|---|
| Figures at least 8% of the page height | Of figures 8 to 12% high, 98 of 98 have lettering estimated under 12 pt; over 24%, 11% | Judge lettering size, not height (added as advice in 1.5.0) |
| Blank block of 3%, or 6% in total | Agrees with what two models see in the picture (AUC 0.98). Never fired on a poster they called full; also fires on many acceptable ones | Keep as a hint; warn strongly from about 12% |
| 400 to 600 words per m² | No failure from 214 to 1,329. Under 400 a quarter of A0 stays empty; 600 to 1,000 fills the page with 25 to 33 pt text | The range is too narrow as a rule. We measured fit, not reading comfort |

### RQ4. Portability

Not answered. Only Claude Code was run. The Codex and Antigravity adapters were written from documentation, have not started a real client, and may need changes. `not_run` is reported as such, never as failure.
As shipped, the Antigravity edition (1.0.3) differs from this one in every shared script, so a matched-core comparison needs the same skill folder installed on each platform.

### Checkers against known errors

| Checker | Errors found | Fair rewrites flagged |
|---|---|---|
| Benchmark rules 1.2 | 190/336 (51-62%) | 27/210 (8-18%) |
| Plugin `claims.mjs` 1.4.0, statement wrong when written | 53/336 (11-22%) | 54/210 (21-32%) |
| Plugin `claims.mjs` 1.4.0, statement changed later | 51/336 (12-19%) | 51/210 (20-29%) |
| claude-sonnet-5-6 with the source | 335/336 (98-100%) | 8/210 (1-6%) |
| claude-haiku-5-5 with the source | 335/336 (98-100%) | 6/210 (1-5%) |

Intervals resample cases; for the two models' hit rates, close to 100%, they are Wilson intervals and approximate. Some 60 labels were sampled by the methodological reviewer: none clearly wrong, two arguable.

## 4. Failure analysis

| Found | Where | State |
|---|---|---|
| Numbers beside Chinese, Japanese or Korean text never checked | plugin, evidence check | fixed in 1.5.0 |
| Upper end of a range (35-99%), LaTeX numbers, joined units (500ms) not read | plugin, evidence check | fixed in 1.5.0 |
| A figure collapses to nothing and its caption prints over the text, `overflow` passes | plugin, layout | fixed in 1.5.0 |
| Laying a poster out again changes it | plugin, layout | fixed in 1.5.0 |
| Grader accuses sound posters (heading not read, questions, unit conversions, table order, hidden labels) | benchmark | fixed before the main runs, or by grading all runs again (protocol 1.1 to 1.8) |
| Parallel runs shared `/tmp`; later one run overwrote a file of another | benchmark harness | runs restarted; one run replaced; isolation added |
| Eight reference statements were looser than their source | dataset | seven corrected |
| Short text drops qualifiers with a smaller model | plugin, guidance | open: see section 7 |

## 5. Limitations

- **One platform, one vendor.** Agent, auditors, judges, and the authors of cases and planted errors are all models of one vendor. Shared blind spots would not show.
- **No human rating yet.** The protocol has a design for it (section 10 there).
- **Synthetic studies** are shorter, cleaner and more consistent than real papers, and the twelve shared tasks use development cases only.
- **Ceiling.** Tasks that nearly every run completes cannot show what a skill adds. Harder tasks are needed.
- **The audit can have missed errors.** The models' hit rate was measured on lists of about 20 statements, not on whole posters. Of 386 findings nobody confirmed, 70 were looked at again (none overturned), which still allows a few percent.
- **Planted errors are clear-cut.** 99.7% does not carry over to subtle slants, or to a reviewer without the source.
- **The ledgers in the plugin-checker test were built by a script** that files no conversions, which inflates its false alarms.
- **Measurement was corrected during the study.** All corrections were applied to every run and are dated in the protocol, but a reader should weigh eight amendments accordingly.
- **Maintainer bias.** The same person maintains the skill and the benchmark.
- Rendering ran on one Linux container with the browser's sandbox off.

## 6. Reproducibility

`node evals/bench.mjs quick` checks the package in seconds. [reproducibility.md](reproducibility.md) gives every command, what is deterministic, and what is not. Agent runs are not: expect other posters, and compare rates.

## 7. Next

1. Run the 12 tasks on Antigravity and Codex with the same package. 2. Human rating of a stratified sample. 3. Harder shared tasks: longer papers, contradictions within a paper, dozens of numbers. 4. Change the skill's
advice on brevity: a qualifier is part of the number and is the last thing to cut; add a step that rereads every statement against the source; test both with the smaller model.
