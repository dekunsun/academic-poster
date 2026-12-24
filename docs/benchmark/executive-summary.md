# Executive summary

**Academic Poster: A Cross-Platform Evaluation of Scientific Agent Skills.** 24 December 2026, interim. Full report: [REPORT.md](REPORT.md).

## Why

Agent platforms now distribute skills that produce finished work. A poster is a useful test: it must be printable, readable, and must not change the science. We asked how reliably one skill does this, how well automatic checks can tell, and what it takes to
ship the same skill on three platforms.

## What we built

A portable benchmark, `academic-poster-benchmark-v1`: 42 invented studies in seven fields with ground truth, 12 shared tasks, 546 rewrites with known labels, automatic graders, and one runner with adapters for Claude Code, OpenAI Codex and Google Antigravity.
It runs offline with Node.js; only agent runs use a model. The protocol was fixed before results existed, and every later change is dated.

## What we ran

| | |
|---|---|
| Real agent runs | 144 on Claude Code (two models, with and without the plugin) |
| Rendered layouts | 1,596, plus 204 stress tests |
| Checker tests | 546 known cases against three kinds of checker |
| Codex, Antigravity | **not evaluated yet**: the clients are not installed here |

## What we learned

1. **A strong model no longer needs the skill to make a sound poster on these tasks.** All 72 posters by the larger model were valid, and a blind review found no critical scientific error in either arm. The skill's distinct value is traceability: each number tied
   to its source.
2. **For a smaller model the skill cuts both ways.** Valid posters: 36 of 36 with it, 31 of 36 without (two tasks out of twelve, too few to conclude). Its two posters with a critical error were both made without the skill. But with the skill the texts became shorter and dropped qualifiers: required facts in full 90% against 99% (unplanned comparison). The advice on brevity needs work.
3. **Number checking is not fact checking.** Number tracing found 16% of planted scientific errors, pattern rules 57%, a model reading the source over 99%. Most errors change no number.
4. **Automatic graders accuse sound work.** Our own rules reported a critical error in 22 of 144 runs; a blind review confirmed none of those flags. Leaderboards built on unaudited rules would have ranked noise.
5. **Benchmarks find product bugs that tests do not.** 99 passing tests had missed that numbers beside Chinese text were never checked, that a figure could collapse to nothing, and that laying a poster out twice gave two results. All are fixed in 1.5.0, with 45 new tests:
   failed layouts went from 18 of 672 to none, on held-out cases as well.
6. **Running agents side by side needs isolation.** Agents found and overwrote each other's files. We restarted the experiment.

## What to be careful about

One platform and one vendor so far. Cases, planted errors, audits and judgements come from models of that vendor; no person has rated a poster. The studies are synthetic, and the tasks are at the ceiling for the larger model. The skill and the benchmark have the same maintainer.

## Decisions this supports

| Decision | Basis |
|---|---|
| Ship the evidence and layout fixes (1.5.0) after 1.4.0 | Measured before and after, on development and holdout cases |
| Describe the skill as "traceable", not "more accurate" | No fidelity gain shown over the bare agent |
| Teach the skill that a qualifier is the last thing to cut; add a reread-against-source step; test both | Loss of qualifiers with the smaller model; model reading finds what tracing cannot |
| Make the shared tasks harder before comparing platforms | Ceiling effect; otherwise three platforms will tie |
| Have people rate a sample before publishing claims about quality | All present judgements are by models |
