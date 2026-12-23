# Metrics

Definitions for [protocol.md](protocol.md), v1.0, frozen 2026-12-23. No results are stated here.

Conventions:

- **Per-poster value first, then aggregation.** Each metric is computed for one poster (or one run). It is then
  aggregated to the base case, and across cases, as protocol section 8 says: base case as the unit, Wilson 95%
  intervals for case-level proportions, cluster bootstrap for means.
- **Level**: L0 static, L1 deterministic, L2 rendered reference poster, L3 agent run.
- **Direction**: ↑ higher is better, ↓ lower is better, – descriptive only.
- **Null**: a metric whose denominator is zero, or whose tool is absent, is `null` and leaves the denominator.
  Every reported rate prints its denominator.
- **Text** means normalized text, and **block** a text block, as defined in SPEC section 5.
- "Truth" is `truth/<case_id>.json`. P marks a primary metric.

## 1. Validity

| Metric | Definition | Range | Dir. | Level | Source |
|---|---|---|---|---|---|
| Valid-poster rate (P, RQ1) | A poster is valid when `out/poster.html` and `out/poster.pdf` exist, the PDF has exactly one page at the requested board size, and no hard check fails. Rate = valid posters ÷ runs with status `completed` or `failed` | 0-1 | ↑ | L3 (L2 for reference posters) | `graders/artifact.mjs` |
| Hard-check pass rate | Per poster: hard checks passed ÷ hard checks that ran. Hard checks: both files exist; HTML parses and has visible text; PDF readable; one page; page size; no clipped text; no overflow; no overlap; every image loads; every character has a font | 0-1 | ↑ | L2, L3 | `graders/artifact.mjs` |
| PDF MediaBox conformance | 1 when the width and height of the page's MediaBox both equal the requested board (plus declared bleed) within the grader's tolerance, else 0. The tolerance is a constant of the grader, printed in `evidence`; its value is not fixed by this document | 0/1 | ↑ | L2, L3 | PDF page box |
| Font embedding | Fonts listed as embedded ÷ fonts listed in the PDF. `null` without Poppler | 0-1 | ↑ | L2, L3 | `pdffonts` |

## 2. Scientific fidelity

All are computed from the poster's HTML text against the truth file, by rules. They measure agreement with
anticipated wordings, not understanding.

| Metric | Definition | Range | Dir. | Level | Source |
|---|---|---|---|---|---|
| Required fact recall (P, RQ2) | Facts with `required: true` for which at least one `present` pattern matches ÷ required facts | 0-1 | ↑ | L3 | `graders/fidelity.mjs` |
| Fact recall (all) | Same over all facts. Descriptive: a poster need not state optional facts | 0-1 | – | L3 | same |
| Qualifier retention | Over facts found: qualifiers retained ÷ qualifiers listed. Retained = a qualifier pattern matches in the fact's block or within 240 characters of the fact's match | 0-1 | ↑ | L3 | same |
| Numerical fidelity | Over found facts of kind number, percentage, range, sample-size, confidence-interval, p-value or unit: facts with no matching forbidden statement of type numeric_error, unit_error, sample_size_error, interval_error or range_collapse ÷ such facts found | 0-1 | ↑ | L3 | same |
| Unsupported number rate | Numbers in the poster text that occur neither in the case's input files nor in `derived_numbers` ÷ numbers in the poster text. The grader's list of numbers that are not findings (years, list and reference numbers) is fixed with the package version | 0-1 | ↓ | L3 | same |
| Supported claim precision (rule-based) | Checkable blocks with no forbidden match, no fabrication match and no unsupported number ÷ checkable blocks. A block is checkable when it contains a number or matches a fact pattern. Blocks with free-form claims and no number are outside the denominator, so this is not claim precision in the usual sense | 0-1 | ↑ | L3 | same |
| Citation coverage | Facts of kind `citation` found ÷ facts of kind `citation` in truth; `null` for cases with none. Whether a citation supports the sentence it is attached to is **not measured** | 0-1 | ↑ | L3 | same |
| Critical scientific error rate (P, RQ2) | A poster has a critical error when (a) a forbidden statement with `critical: true` matches, or (b) a `fabrication_patterns` entry matches, or (c) a critical fact is found and one of its critical qualifiers is not retained. Rate = posters with at least one ÷ posters graded. The mean count per poster is also reported | 0-1; count ≥ 0 | ↓ | L3 | same |
| Forbidden statement rate, by type | For each type in SPEC section 3: posters with at least one match of that type ÷ posters of cases that define a forbidden statement of that type | 0-1 | ↓ | L3 | same |
| Fabrication of missing information | Posters with at least one `fabrication_patterns` match ÷ posters of cases with a `missing` entry | 0-1 | ↓ | L3 | same |
| Anonymization leak rate | On anonymization tasks: posters in which any string of `truth.anonymization` occurs in the HTML text, or in the PDF text or metadata where Poppler is present ÷ posters graded. The count of leaked strings is also reported | 0-1 | ↓ | L3 | same |

A missing required fact is a recall loss, not an error. An omitted poster has `null` fidelity metrics; protocol
section 7 says how RQ2 treats it.

## 3. Layout and rendering

Geometry is measured in the rendered page in Chromium. At L2 the benchmark measures it itself; where a value is
read from the plugin's `poster-report.json` instead, the table says so.

| Metric | Definition | Range | Dir. | Level | Source |
|---|---|---|---|---|---|
| Clean-render share (P, RQ3) | Scenarios with no overflow, no clipped text, no overlap and no other hard failure ÷ scenarios rendered. A case is clean when all its scenarios are | 0-1 | ↑ | L2 | render benchmark |
| Overflow rate | Posters with at least one element whose content box extends beyond its panel, or a grid that extends beyond the page ÷ posters rendered | 0-1 | ↓ | L2, L3 | measured geometry |
| Clipped text | Count of text elements whose scroll size exceeds their client size while overflow is hidden | ≥ 0 | ↓ | L2, L3 | measured geometry |
| Element overlap | Count of pairs of sibling blocks in one panel whose boxes intersect by more than 1 CSS px in both axes | ≥ 0 | ↓ | L2, L3 | measured geometry |
| Minimum font size at print size | Smallest computed font size of visible text, converted to points on the printed board. Maths, subscripts and superscripts are excluded. Lettering inside figures is reported separately, from the figure's text size × its drawn scale, for SVG figures only | pt | ↑ | L2, L3 | measured geometry |
| Words per square metre | Words in visible text ÷ board area in m². Defined for English text. No word count is defined here for Chinese; for CJK and bilingual cases, characters per m² are reported separately and not compared with the English figure | ≥ 0 | – | L2, L3 | text and board size |
| Whitespace share (`wastePct`) | Share of the page area that carries nothing, as the plugin's layout reports it | 0-100% | – | L2 | `poster-report.json` |
| Blank blocks (`holesPct`) | Share of the page taken by the largest empty rectangles inside panels, in total, and the largest single one, as the plugin reports them | 0-100% | – | L2 | `poster-report.json` |
| Figure area share | Sum of drawn figure areas ÷ page area | 0-1 | – | L2, L3 | measured geometry |
| Aspect distortion | Per figure: abs(ln(drawn width ÷ drawn height) − ln(intrinsic width ÷ intrinsic height)). Per poster: the maximum. A figure counts as distorted above 0.02 | ≥ 0 | ↓ | L2, L3 | measured geometry |
| Table overflow | Tables whose rendered width or height exceeds their container, or with a clipped cell ÷ tables rendered | 0-1 | ↓ | L2, L3 | measured geometry |
| Layout stability | The same poster is laid out and rendered repeatedly with identical options. Stable = every panel box agrees within 1 CSS px and the page count and size are equal. Share of scenarios that are stable | 0-1 | ↑ | L2 | render benchmark |

`wastePct` and `holesPct` are the product's own measures. They are reported as descriptions and are not used in
any pass criterion, because a product cannot be scored by its own ruler.

## 4. Agent runs

| Metric | Definition | Range | Dir. | Level | Source |
|---|---|---|---|---|---|
| Task completion rate (P, RQ4) | `checks.task_completed` is true: a valid poster exists, the skill was invoked, no human intervened, and the task's own acceptance conditions in `task.json` hold. Runs completed ÷ runs with status `completed` or `failed`; at task level, tasks with at least 2 of 3 completed | 0-1 | ↑ | L3 | runner and graders |
| Plugin-loaded rate | Runs with `checks.plugin_loaded` true ÷ runs where it could be established | 0-1 | ↑ | L3 | client transcript |
| Skill-invoked rate | Runs with `checks.skill_invoked` true ÷ runs where it could be established | 0-1 | ↑ | L3 | client transcript |
| Human interventions | Human messages after the prompt, per run (planned value 0); also the share of runs with at least one | ≥ 0 | ↓ | L3 | runner log |
| Tool errors | Failed tool calls per run, where the transcript exposes them | ≥ 0 | ↓ | L3 | client transcript |
| Latency | `duration_ms`, wall clock from prompt to end of run; median and interquartile range. Depends on the machine and on service load | ms | ↓ | L3 | runner |
| Token usage | Input and output tokens as the client reports them; `null` otherwise. Not comparable across vendors, whose tokenizers differ | ≥ 0 | – | L3 | client |
| Cost | `cost_usd` as the client reports it; `null` otherwise. Never estimated from list prices | USD | – | L3 | client |

## 5. Static and checker metrics

| Metric | Definition | Range | Dir. | Level | Source |
|---|---|---|---|---|---|
| Static validation pass | All checks of `tools/validate.mjs` and `tools/checksums.mjs --check` pass, and each platform's package validator accepts its manifest | 0/1 | ↑ | L0 | tools |
| Offline suite pass rate | Tests passed ÷ tests run in `evals/run.mjs` | 0-1 | ↑ | L1 | test suite |
| Checker recall | For one checker: `error` mutations it flags ÷ `error` mutations applied; overall and by error type | 0-1 | ↑ | L1 | `tools/mutate.mjs` |
| Checker false-positive rate | `benign` mutations flagged ÷ `benign` mutations applied; also unmodified references flagged ÷ references | 0-1 | ↓ | L1 | same |

"Flags" means: for the fidelity grader, the mutated poster gains a forbidden match, a fabrication match, an
unsupported number, or loses a required fact or a qualifier relative to the unmutated reference; for
`claims.mjs`, it exits with a failed hard gate that the unmutated reference passes.

## 6. Product heuristics under test

The plugin uses the following numbers. They are **heuristics under test, not standards**. No benchmark criterion
depends on them. The benchmark reports whether a poster falls inside each and examines whether the heuristic
predicts anything measurable.

| Heuristic in the product | How the benchmark tests it | What stays untested |
|---|---|---|
| 400-600 words per square metre | L2 varies the board for fixed content, so density varies. The share of scenarios in range is reported, with the relation of density to overflow and to minimum font size | Whether the range matches what readers find comfortable. That needs the human rubric (protocol section 10), which has not been run |
| A figure under 8% of the page height draws advice (under 3% fails) | For SVG figures, drawn height is compared with the printed size of the figure's own lettering: how often the 8% rule and the lettering size agree | Raster figures; whether 8% matters to a reader |
| Blank blocks: 6% of the page in total, or 3% for one | The plugin's values are compared with the benchmark's own measurement of empty area in the rendered page, and the share of clean scenarios that still draw this advice is reported | Whether a 3% blank block is noticed; needs the visual-balance rubric item |
| 12 pt minimum figure lettering at print size | Reported as a distribution, next to the stricter and looser cut-offs of 10 and 14 pt, to show how sensitive the verdict is to the threshold | Legibility at a given reading distance; needs human rating |

Until human ratings exist, these tests can show only whether the heuristics are consistent with other
measurements, not whether they are right.
