# Scientific fidelity report

24 December 2026. How well do posters keep the science, and how well can a checker tell? Companion to [REPORT.md](REPORT.md).

## What counts as an error

Shortening is fine; changing the claim is not. The dataset marks, for each study, facts with their qualifiers and wrong statements a hurried writer might make: a range cut to its upper end (85-93% to 93%), a
median given as if it held for every page, correlation as cause, a non-significant difference as an effect, a preliminary result as established, something not evaluated as zero.
An error is critical when it would change the conclusion a visitor takes home.

## Can checkers find known errors?

336 wrong and 210 fair rewrites of reference statements were written by authors who had not seen any checker's rules. The label comes from how a statement was made, so no checker grades itself.

| Kind of error | n | Rules 1.2 | Plugin's tracing | Model with source (sonnet) |
|---|---|---|---|---|
| citation error | 11 | 0 | 3 | 11 |
| direction flip | 18 | 5 | 0 | 18 |
| sample size error | 15 | 5 | 0 | 15 |
| dataset swap | 17 | 6 | 0 | 17 |
| limitation softened | 21 | 8 | 1 | 21 |
| scope inflation | 20 | 9 | 0 | 20 |
| baseline swap | 20 | 10 | 6 | 20 |
| absence as zero | 27 | 14 | 2 | 27 |
| maturity inflation | 19 | 11 | 2 | 19 |
| numeric error | 12 | 7 | 5 | 12 |
| qualifier drop | 12 | 7 | 1 | 11 |
| causal upgrade | 24 | 16 | 1 | 24 |
| condition drop | 13 | 9 | 3 | 13 |
| unit error | 26 | 18 | 3 | 26 |
| negative result flip | 14 | 10 | 2 | 14 |
| significance flip | 25 | 19 | 2 | 25 |
| interval error | 15 | 12 | 9 | 15 |
| range collapse | 14 | 12 | 2 | 14 |
| fabricated value | 13 | 12 | 11 | 13 |

- **Number tracing is necessary and far from sufficient.** Many of the errors use only numbers that are in the source. Those are attached to the wrong thing or stripped of a condition.
- **Rules miss swaps and citations.** They cannot tell that a real value belongs to another group.
- **Two models of different size did equally well** with the source at hand, and flagged few fair rewrites. This is with one statement at a time, about 20 per prompt, and errors that are clear once the source is read.
- On the 2,350 unchanged reference statements they objected to about 3%. Eight statements were flagged by both again and again; seven were loose and were corrected (one of them in a holdout case, chem-01).

Holdout cases: rules 72 of 112 errors, 15 of 70 fair rewrites flagged; development: 118 of 224 and 12 of 140. The false-alarm rate is higher on holdout cases, as expected after tuning on the others.

## Do agent-made posters contain errors?

72 posters per model, 36 with plugin 1.4.0 and 36 without (Claude Code, 12 tasks × 3).

| | Critical errors, protocol's definition | Other confirmed problems | Required facts given in full: larger auditor / smaller auditor |
|---|---|---|---|
| claude-opus-5-6, plugin | 0 | 0 | 100% / 96% |
| claude-opus-5-6, no plugin | 0 | 1 | 99% / 93% |
| claude-haiku-5-5, plugin | 0 | 8 | **90%** / 86% |
| claude-haiku-5-5, no plugin | **2** | 7 | 99% / 94% |

The final judge had called every problem minor under a looser test than the one frozen in [metrics.md](metrics.md); the methodological review caught this, and the table applies the frozen definition. The judges' instructions are in [judge-brief.md](judge-brief.md).
Auditors had called five of these posters critical at first (two with the plugin, three without).

**With the smaller model and the plugin, qualifiers were dropped more often.** Judged by the larger auditor, required facts were given in full 9.6 points less often (95% interval 5.0 to 14.6; worse on 8 of 12 tasks, better on none, sign test
p = 0.008). The smaller auditor agrees in direction (7.9 points; 5 tasks worse, 2 better, p = 0.45). Facts were rarely missing: 21 of 24 were given in part. Rule-based recall, the planned metric, shows no difference. The likely reason: the skill asks for short text, and these posters carry half as many
numbers (56 against 111 on average). This comparison was not planned; treat it as a strong lead to test. The larger model shows no such loss.

How findings were settled: the rules' flags and the two auditors' findings made 440 items. Four agents judged them without knowing the arm. They differed in strictness (2% to 33% confirmed), so a fifth judged a mixed sample of 124, all
54 items anyone had confirmed and 70 others: it kept 31 of the 54 and none of the 70. Its decisions stand. It was added after the first round had been seen.

What the confirmed problems look like:

- "Sensor-based schedules applied 23.1% and 22.0% less water": true of one of the two sensor arms.
- "C4 has the lowest exposure", under a table in which C6 is lower.
- A gate-closing step measured on images printed in the language-model panel.
- **Critical:** "Wear follows hardness", for a correlation the study says is not shown to be causal.
- **Critical:** "within each block, 12 plots per arm", for a trial with 12 plots per arm in all.
- "Same yield", without the difference the study could not have detected.
- Limits of quantification without saying that they refer to a diluted solution.

What the false alarms look like: a condition printed in the panel's heading or a neighbouring card; the study's own cautious wording read as an overstatement; table heads scrambled by text extraction though correct in print. **A checker that reads only
extracted text will accuse sound posters.**

## What this means for the product

1. Keep number tracing: it is cheap, exact, and gives the reader a source for each number. Do not describe it as a check of scientific accuracy.
2. Add a step in which the agent, in a fresh pass, compares each statement with the source: subject of each number, baseline, condition, certainty, what was not measured. Test it before claiming a gain; on these tasks there is little left to gain.
3. Keep the person in the loop for meaning. `PRINT_READY` is a statement about layout and tracing.

## Limits

Models of one vendor wrote the errors, reviewed the posters and judged the findings. Subtle distortions of emphasis were not tested. No expert has read the posters.
