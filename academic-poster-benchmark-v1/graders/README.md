# Graders

This file documents the scientific fidelity grader (`fidelity.mjs`) and the text library under `lib/`. The
rendered-artifact grader (`artifact.mjs`) is documented in its own header.

`fidelity.mjs` compares the text of one poster with the ground truth of its case. It is rule-based: regular
expressions and number matching, no model call. It reads the poster, the case's input files and
`truth/<case_id>.json`. It never reads a report, a log or a ledger verdict produced by the tool under test;
a claims ledger is used only for `citation_coverage`, and every quote in it is re-checked here.

```
node graders/fidelity.mjs --poster out/poster.html --case ml-01 [--task AP-001] [--claims out/claims.json]
                          [--anonymized] [--root <package root>] [--json]
```

```js
import { gradeFidelity } from "./graders/fidelity.mjs";
const result = gradeFidelity({ posterHtml, truth, sourceTexts: [{ file, text }], claimsLedger, anonymized });
// or posterText (+ posterFile to choose Markdown / plain text); `derived` overrides truth.derived_numbers
```

Exit status of the command: 0 when the poster was graded (whatever the scores), 2 on a usage or input error.

## 1. Text and blocks (`lib/text.mjs`)

As SPEC section 5. `<script>`, `<style>`, `<template>`, `<head>`, comments and elements with `hidden` or
`aria-hidden="true"` are removed. A block is the text of one leaf block-level element; loose text between
block-level children of a container is a block of its own. Text is entity-decoded, NFKC-normalized, dash
variants become `-`, `∼～≈≃` become `~`, `×✕` become `x`, thousands separators between digits are removed
(`12,400` → `12400`), whitespace is collapsed and the text is lower-cased.

Every table row is offered a second time as one **row block**: the header row as `a | b | c`, every other row
as `header: value | header: value`. Patterns are matched on ordinary blocks and on row blocks; numbers are
counted on ordinary blocks only, so a cell is never counted twice.

Three choices go beyond the letter of the SPEC:

1. **Exponents.** A superscript after a digit becomes `^`: `10⁻⁴`, `10<sup>-4</sup>` and LaTeX `10^{-4}` all
   read `10^-4`. Plain NFKC would give `10-4`, which looks like a range. Each block also carries `alt`, its
   text with every `^` removed (the plain NFKC reading); every pattern is tried on the text and then on `alt`,
   so a pattern written as `10-4` and one written as `10\^-4` both work. A superscript after a letter (a unit
   power, an affiliation mark, a footnote mark) and any `<sub>` stay in the text without `^`: `m²` → `m2`,
   `Zhang¹` → `zhang1`.
2. **Full-width comma.** `，` becomes `, ` before NFKC, so `85，120` stays two numbers.
3. **Classed inline elements.** An inline element with a `class` attribute is set apart by spaces:
   `<span class="stat-value">16</span><span class="stat-label">pages</span>` reads `16 pages`.

A pattern in a truth file is compiled case-insensitively. Dash, multiplication-sign and tilde variants written
in a pattern are folded the same way as in the text. A block longer than 20,000 characters is not matched at
all and is counted in `skipped_blocks`.

Source files are read with the same normalization. Markdown: emphasis marks, links, images, headings and
inline maths are reduced to text; pipe tables give cell and row blocks. LaTeX: comments, `\cite`/`\ref`/`\label`
and layout commands are dropped; `$3.2\times10^{-4}$` → `3.2x10^-4`, `\%` → `%`, `\pm` → `±`, `12\,400` and
`12{,}400` → `12400`; `tabular` rows give cell and row blocks. CSV rows give row blocks with the header names.
SVG: the `<text>` elements.

## 2. Metrics

Symbols: a fact is **stated** when any of its `present` patterns matches any block.

| Field | Definition |
|---|---|
| `required_fact_recall` | stated required facts / required facts |
| `fact_recall_all` | stated facts / all facts |
| `qualifier_retention` | retained qualifiers / qualifiers of stated facts; `null` when no stated fact has a qualifier |
| `forbidden_count` | number of distinct forbidden ids with at least one uncancelled hit |
| `fabrication_count` | number of distinct `missing` ids for which a fabrication pattern matches |
| `numerical_fidelity` | (traced + rounded + derived) / counted numbers; `null` when nothing is counted |
| `supported_claim_precision` | 1 − (unsupported numbers + `forbidden_count` + `fabrication_count`) / (counted numbers + stated facts whose matched text has no digit), clamped to [0, 1]; `null` when the denominator is 0 |
| `critical_errors` | distinct critical forbidden ids hit + `fabrication_count` + critical qualifiers lost on stated facts that are themselves critical |
| `critical_error` | `critical_errors > 0` |
| `citation_coverage` | `null` without a claims ledger; otherwise covered counted numbers / counted numbers (section 2.5) |
| `anonymization` | `null` unless requested; otherwise the `truth.anonymization` strings found (section 2.6) |

Every one of these comes with its evidence in the JSON: `facts[]` (matched text, pattern, block index, block
text, each qualifier with where it was found), `qualifier_losses`, `forbidden_hits`, `fabrications`,
`numbers.list` (every number with its status, reason and source), `numbers.unsupported_list`,
`critical_error_list`, `supported_claim_precision_parts`, `citation.uncovered`, `anonymization.leaks`.

### 2.1 Facts and qualifiers

All matches of a fact's patterns are its occurrences (at most 20 are examined). A qualifier is **retained**
when one of its patterns matches (a) in the block of an occurrence, or for a table cell in its row block, or
(b) within 240 characters before or after the occurrence in the document text (ordinary blocks joined by a
line break). Retained at **any** occurrence counts as retained. `occurrences_missing_a_qualifier` reports how
many occurrences lack at least one qualifier; it is informational and enters no score.

A qualifier of a fact that is not stated is neither retained nor lost (`retained: null`).

### 2.2 Forbidden statements and fabrications

Each forbidden entry is tried block by block. A match is cancelled when any `unless` pattern matches the same
block (for a table cell, also its row block). A hit in a row block that repeats a hit in one of that row's
cells is dropped. `forbidden_hits` lists every hit; the count used in formulas is the number of distinct ids.
`fabrication_patterns` of `missing` entries are tried the same way, without `unless`. Text inside an inline
`<svg>` is not scanned for either.

### 2.3 Numbers

A number is an integer, a decimal (`.05` included), or scientific notation in the forms `3.2 x 10^-4`,
`3.2e-4`, `3.2×10⁻⁴`, `10^6`. A percentage, both ends of a range and both parts of `a ± b` are separate
numbers. Full-width digits are normalized. Number words and Chinese numerals on a poster are not numbers.

The **canonical value** is the exact decimal value with trailing zeros dropped, written `<digits>e<exponent>`:
`0.50` = `0.5` = `5e-1`; `1,200` = `1200` = `12e2`; `3.2e-4` = `3.2×10⁻⁴` = `32e-5`. The sign is not part of it.

**Counted** numbers are those in ordinary blocks that are not excluded. Excluded, with the reason recorded:

| Reason | What |
|---|---|
| `label` | after Figure/Fig./Table/Section/Eq./Panel/Step/Experiment/Appendix/Algorithm/Chapter/Phase/Stage/Aim/Study/Ref./Version/No., `§`, `#`, 图/表/式/实验/步骤/附录/第; and the later numbers of a plural label ("Figures 2 and 3") |
| `section-number` | the leading number of a heading ("2. Methods", "01 Motivation") |
| `list-marker` | a one- or two-digit number that opens a block and is followed by `.`, `)` or `、` |
| `reference-list` | any number in a block under a References / Bibliography / 参考文献 heading, or inside an element whose class or id says reference, refs, bibliography or citation |
| `citation` | bracketed citation marks `[3]`, `[3, 4]`, `[1-3]` |
| `year` | a four-digit 1900-2099 integer in a citation or date position ("Smith et al., 2020", "(2019)", "in 2021,"); not when a unit or noun follows ("in 2014 patients" is counted) |
| `date` | ISO and written dates, `2023年5月` |
| `identifier` | URLs, DOIs, arXiv ids, e-mail addresses, ORCID, ISSN, ISBN |
| `version` | dotted numbers with three or more parts (`1.4.0`) |
| `page-size` | the standard board sizes (841 x 1189, 36 x 48, 700 x 1000 …) and `a x b` with a length unit next to "poster", "board", "page size" |
| `name-with-digits` | a digit directly after a letter, underscore or letter-hyphen (GPT-4, ResNet50, CO2, top-1, F1, A0), and 2D/3D |
| `exponent` | the power in `cm^-1`, `r^2` |
| `ordinal` | 1st, 2nd, 3rd, 4th |
| `superscript-or-subscript` | content of `<sup>` after a non-digit, of `<sub>`, of `<math>`, and Unicode superscripts after a letter |
| `masthead` | any number in `<address>` or in an element whose class or id says author, affiliation, byline, address, contact, institution, e-mail, correspondence or qr |
| `figure-text` | text inside an inline `<svg>` |

The plugin's `data-noclaim` mark is deliberately ignored: the poster's author does not decide what the grader
counts.

Each counted number gets one status:

- `traced`: its canonical value equals a number of some input file. Source numbers are taken from every text
  input file (Markdown, LaTeX, BibTeX, CSV, SVG, plain text) with no exclusions, plus English number words
  from zero to ninety-nine and simple multiples ("five", "twenty-five", "three hundred").
- `rounded`: it is a source number rounded to fewer decimals: the source number is written with more
  precision, and the difference is at most half a unit of the poster number's last written place (91.42 →
  91.4 or 91; 3.2 × 10⁻⁴ → 3 × 10⁻⁴). A poster number of 0 is never a rounding. 1234 → 1200 is not accepted.
- `derived`: it equals, or is a rounding of, a `truth.derived_numbers` value.
- `unsupported`: none of the above.

### 2.4 Critical errors

`critical_error_list` holds one entry per critical forbidden id hit, one per fabricated `missing` id (all
fabrications are critical), and one per qualifier with `critical: true` that is lost on a stated fact with
`critical: true`. `critical_qualifier_losses` also lists critical qualifiers lost on non-critical facts; those
do not count.

### 2.5 Citation coverage

Only with `--claims <claims.json>` (the ledger format of the plugin: `claims[]` with `id`, `value`, `source`
{`file`, `quote`} or `derived` {`from`}). A counted number is **covered** when it sits inside an element with
`data-claim="<id>"` and that claim either has a `source.quote` that occurs in the case's input files, or is
derived only from claims that are covered. A quote is searched in the named file (by path suffix or file
name; in all input files when the name matches none); emphasis marks, table pipes, case and whitespace are
ignored and `...` splits it into parts that must occur in order. `citation.via_quote` and `via_derived` give
the split; `citation.uncovered` gives each uncovered number with the reason. The ledger's own `status` field
is not read.

### 2.6 Anonymization

With `--anonymized`, every string in `truth.anonymization` is normalized and searched in the ordinary blocks
(also with superscript marks removed, so "Dana Example¹" is found) and in the non-visible markup: `<title>`,
`content`, `alt`, `title` and `aria-label` attributes, and comments. A Latin string must not be glued to
other letters or digits; a string with CJK characters is matched as a substring with optional spaces.

## 3. Mutation testing (`tools/mutate.mjs`)

The reference poster is built as plain HTML and graded; each mutation replaces one statement and is graded
again. A mutation is **detected** when the mutated poster shows at least one signal the reference does not:
a forbidden id, a fabrication id, an unsupported number, a qualifier that was retained and is now lost while
its fact is still stated, or a required fact that is no longer stated. For `error` mutations detection is the
wanted outcome; for `benign` mutations it is a false alarm. A lost optional fact and a qualifier dropped at
one of several occurrences are reported under `info` and are not detections.

## 4. Known blind spots

Rule-based grading measures what its patterns describe. It does not understand the poster.

- **Recall depends on the patterns.** A fact stated in words no `present` pattern anticipates is scored as
  missing. A forbidden statement phrased in a way no pattern anticipates is not caught. Mutation results on
  the holdout cases are the measurement of both rates; no claim beyond them is made.
- **A traced number is not a correct claim.** Tracing shows that the value occurs somewhere in the source. It
  does not show that the poster attaches it to the right quantity, unit, condition or baseline: "accuracy 85%"
  is traced when the source has 85 as a sample count. Swapped values are caught only by forbidden patterns.
- **Rounding is lenient for short numbers.** Any source number between 2.5 and 3.5 makes a poster's "3"
  `rounded`. Small integers are therefore weak evidence.
- **Sign and direction are not compared.** "−0.3" and "0.3" trace to the same source number; a reversed
  direction is caught only by a `direction_flip` pattern.
- **Unit conversions and percent/fraction forms are not computed.** 0.5 s vs 500 ms, 0.914 vs 91.4% count as
  unsupported unless the value is in `derived_numbers`.
- **Number words.** "five" on a poster is not counted or checked. Chinese numerals (五, 两, 十) are ignored on
  both sides, so a poster's "5 个" is unsupported when the source says "五个".
- **Qualifier proximity is not attachment.** A qualifier within 240 characters counts as retained even when it
  belongs to another statement, and a qualifier kept at one occurrence covers every other occurrence.
- **`unless` works per block.** A guard word anywhere in the same paragraph cancels a hit, including a hit
  that is still wrong.
- **Exclusions can hide or expose numbers.** "Study 2 enrolled 40" drops the 2 (label); a count written right
  after such a word ("Step 12 samples") is dropped as well. A year-like count ("in 2014, …") may be dropped as
  a year. A number in a block whose class says "author" or "reference" is never checked. Conversely a section
  number in a non-heading element, or an id the exclusions do not know, is counted and usually unsupported.
- **Figures and images are not read.** Text inside inline SVG is used for fact matching only; raster images,
  external SVG files and the plotted values of any chart are not examined. `expected_figures` is not checked
  by this grader.
- **Only static markup.** Text hidden by CSS (`display: none`), generated by CSS `content`, or written by
  script at load time is read as the markup has it, not as the page shows it.
- **Classed inline elements are spaced.** `<span class="a">9</span>3%` would read `9 3%`.
- **Citation coverage trusts the tag.** It checks that the tagged claim's quote exists in the source, not that
  the quote contains the displayed value or supports the sentence around it.
- **Anonymization finds listed strings only.** A self-citation, a lab name not in the list, a recognisable
  dataset or grant acronym, and names in images are not detected.
- **Language.** Patterns are whatever the case author wrote; matching assumes neither spaces nor word
  boundaries, but number words, labels and exclusion cues are implemented for English and for a small set of
  Chinese forms only.
