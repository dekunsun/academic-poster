// Unit tests of the grading core: text normalization, numbers, the fidelity grader, the validator, the
// mutation tool, scenarios and checksums.   node --test tests/     (or: node --test tests/run.mjs)
//
// The fixture is its own mini package root, tests/fixtures/fidelity/, with one case, demo-01.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync, appendFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { gradeFidelity, loadSources, readJson } from "../graders/fidelity.mjs";
import { validate as validateSchema } from "../graders/lib/schema.mjs";
import {
  canonicalNumber, compilePattern, extractNumbers, htmlToBlocks, isRoundingOf, latexToText, matchBlock, normalizeMarked,
  normalizeText, numbersEqual, sourceToBlocks,
} from "../graders/lib/text.mjs";
import { checkPackage, checksumText, CHECKSUM_FILE } from "../tools/checksums.mjs";
import { applyMutation, referenceBlocks, referenceHtml, runCase, summarize } from "../tools/mutate.mjs";
import { ALL_CASES, HOLDOUT, buildScenarios, buildSplits } from "../tools/scenarios.mjs";
import { checkSvg, validatePackage } from "../tools/validate.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const PKG = join(HERE, "..");
const FIX = join(HERE, "fixtures", "fidelity");
const truth = () => readJson(join(FIX, "truth", "demo-01.json"));
const reference = () => readJson(join(FIX, "reference", "demo-01.json"));
const sources = () => loadSources(FIX, "demo-01");
const nums = (s, ctx) => extractNumbers(normalizeMarked(s), ctx);
const counted = (s, ctx) => nums(s, ctx).filter((n) => !n.excluded).map((n) => n.raw);
const reasons = (s, ctx) => Object.fromEntries(nums(s, ctx).filter((n) => n.excluded).map((n) => [n.raw, n.excluded]));
const grade = (html, extra = {}) => gradeFidelity({ posterHtml: html, truth: truth(), sourceTexts: sources(), ...extra });
const page = (body) => `<!doctype html><html><head><title>t</title><style>p{color:red}</style></head><body>${body}</body></html>`;

// ---------------------------------------------------------------------------------------------------------
// Normalization

test("normalization: full-width forms, dashes, multiplication sign, tilde, case, whitespace", () => {
  assert.equal(normalizeText("Ａｃｃ　９３％"), "acc 93%");
  assert.equal(normalizeText("85–93 — 5−3 ‒ 1"), "85-93 - 5-3 - 1");
  assert.equal(normalizeText("3 × 4 ✕ 5"), "3 x 4 x 5");
  assert.equal(normalizeText("≈ 5 ∼ 6 ～ 7"), "~ 5 ~ 6 ~ 7");
  assert.equal(normalizeText("  Top-1\n\tAccuracy  "), "top-1 accuracy");
});

test("normalization: thousands separators are removed, lists of numbers are not merged", () => {
  assert.equal(normalizeText("12,400 samples and 1,234,567 tokens"), "12400 samples and 1234567 tokens");
  assert.equal(normalizeText("in 2019,2020"), "in 2019,2020");
  assert.equal(normalizeText("groups 1,2 and 3"), "groups 1,2 and 3");
});

test("normalization: CJK text is kept, full-width comma does not join numbers", () => {
  assert.equal(normalizeText("准确率为９３％，共１２０个样本"), "准确率为93%, 共120个样本");
  assert.equal(normalizeText("分别为85，120"), "分别为85, 120");
  assert.deepEqual(counted("准确率为93%，共120个样本"), ["93", "120"]);
});

test("normalization: superscript exponents become ^ and the same value in three notations is equal", () => {
  assert.equal(normalizeText("3.2 × 10⁻⁴"), "3.2 x 10^-4");
  assert.equal(normalizeText("area 5 m²"), "area 5 m2");
  assert.ok(numbersEqual("3.2e-4", "3.2×10⁻⁴"));
  assert.ok(numbersEqual("3.2 x 10^-4", "0.00032"));
  assert.equal(canonicalNumber("0.50"), canonicalNumber("0.5"));
  assert.equal(canonicalNumber("1,200"), canonicalNumber("1200"));
  assert.equal(canonicalNumber("１２００"), canonicalNumber("1.2e3"));
  assert.notEqual(canonicalNumber("0.5"), canonicalNumber("0.05"));
});

test("html: script, style, template, comments, hidden and aria-hidden are removed; entities decoded", () => {
  const { blocks } = htmlToBlocks(page(`<p>Tom &amp; Ann: 5&nbsp;&times;&nbsp;10<sup>&minus;4</sup> &#177; 0.1 &#x3b1;</p>
    <p hidden>secret 1</p><div aria-hidden="true"><p>secret 2</p></div><template><p>secret 3</p></template>
    <!-- secret 4 --><script>var x = "<p>secret 5</p>";</script>`));
  assert.deepEqual(blocks.map((b) => b.text), ["tom & ann: 5 x 10^-4 ± 0.1 α"]);
  assert.equal(blocks[0].alt, "tom & ann: 5 x 10-4 ± 0.1 α");
});

test("html: a block is a leaf block-level element; loose text and nested inline elements are kept", () => {
  const { blocks } = htmlToBlocks(page(`<section><h2>Results <em>and</em> more</h2><div>loose <b>bold <i>deep</i></b><p>inner para</p>tail</div>
    <ul><li>one<li>two <span>span</span></ul><div><span>only spans</span> here</div><blockquote>quoted</blockquote></section>`));
  assert.deepEqual(blocks.map((b) => `${b.tag}:${b.text}`), ["h2:results and more", "div:loose bold deep", "p:inner para", "div:tail", "li:one", "li:two span", "div:only spans here", "blockquote:quoted"]);
  assert.equal(blocks[2].section, "results and more");
});

test("html: table cells are blocks and each row is offered as `header: value` cells", () => {
  const { blocks } = htmlToBlocks(page(`<table><caption>Scores</caption><thead><tr><th>Model</th><th>Top-1 (%)</th></tr></thead>
    <tbody><tr><td>Ours</td><td>91.4</td></tr><tr><td>Base</td><td>88.0</td></tr></tbody></table>`));
  const rows = blocks.filter((b) => b.kind === "row").map((b) => b.text);
  assert.deepEqual(rows, ["model | top-1 (%)", "model: ours | top-1 (%): 91.4", "model: base | top-1 (%): 88.0"]);
  const cell = blocks.find((b) => b.text === "91.4");
  assert.equal(blocks[cell.row].text, "model: ours | top-1 (%): 91.4");
  assert.ok(matchBlock("ours \\| top-1 \\(%\\): 91\\.4", blocks[cell.row]));
});

test("source: Markdown emphasis, tables and inline maths", () => {
  const blocks = sourceToBlocks("# Title\n\nSome **bold** and _soft_ text with $3.2\\times10^{-4}$\nwrapped on two lines.\n\n| A | B |\n|---|---|\n| x | 1,200 |\n", "paper.md");
  assert.deepEqual(blocks.map((b) => `${b.kind}:${b.text}`), ["block:title", "block:some bold and soft text with 3.2x10^-4 wrapped on two lines.", "block:a", "block:b", "row:a | b", "block:x", "block:1200", "row:a: x | b: 1200"]);
  assert.ok(blocks[0].heading);
});

test("source: LaTeX markup is stripped", () => {
  const t = normalizeText(latexToText(String.raw`Rate $3.2\times10^{-4}$ s$^{-1}$, 95\% CI, $5.1 \pm 0.3$~nm \cite{a2020} \textbf{bold 12\,400} and 7{,}500 % a comment 99`));
  assert.equal(t, "rate 3.2x10^-4 s^-1, 95% ci, 5.1 ±0.3 nm bold 12400 and 7500");
  const blocks = sourceToBlocks(String.raw`\section{Results}
\begin{tabular}{lc} \toprule Model & Acc (\%) \\ \midrule Ours & 91.4 \\ \bottomrule \end{tabular}`, "paper.tex");
  assert.ok(blocks.some((b) => b.kind === "row" && b.text === "model: ours | acc (%): 91.4"));
  assert.ok(blocks[0].heading && blocks[0].text === "results");
});

// ---------------------------------------------------------------------------------------------------------
// Numbers

test("numbers: integers, decimals, percentages, ranges, plus-minus, scientific notation", () => {
  assert.deepEqual(counted("85–93% of 1,200 runs, 5.2 ± 0.3 nm, p < .05"), ["85", "93", "1200", "5.2", "0.3", ".05"]);
  const sci = nums("3.2 × 10⁻⁴ and 3.2e-4 and 3.2 x 10^-4 and 10^6");
  assert.deepEqual(sci.map((n) => n.value), ["32e-5", "32e-5", "32e-5", "1e6"]);
  assert.ok(sci.every((n) => n.sci && !n.excluded));
  assert.ok(nums("93%")[0].percent && nums("93 percent")[0].percent && !nums("93 units")[0].percent);
  const html = htmlToBlocks(page("<p>rate 3.2 &times; 10<sup>-4</sup> s<sup>-1</sup></p>")).blocks[0];
  assert.deepEqual(extractNumbers(html.marked, html).filter((n) => !n.excluded).map((n) => n.value), ["32e-5"]);
});

test("numbers: what is not counted as a quantitative claim", () => {
  assert.deepEqual(reasons("Figure 2 and Table 3 in Section 4.1, see Figs. 5 and 6"), { 2: "label", 3: "label", 4.1: "label", 5: "label", 6: "label" });
  assert.deepEqual(reasons("图1显示，见表2"), { 1: "label", 2: "label" });
  assert.deepEqual(reasons("see [3, 4] and (Smith et al., 2020) or Jones (2019)"), { 3: "citation", 4: "citation", 2020: "year", 2019: "year" });
  assert.deepEqual(reasons("GPT-4 with ResNet50 on CO2 data, top-1 and F1"), { 4: "name-with-digits", 50: "name-with-digits", 2: "name-with-digits", 1: "name-with-digits" });
  assert.deepEqual(reasons("doi:10.1234/abc.5678 arXiv:2401.01234 https://x.example/9"), { "10.1234": "identifier", ".5678": "identifier", "2401.01234": "identifier", 9: "identifier" });
  assert.deepEqual(reasons("on 12 March 2024 and 2023-05-01"), { 12: "date", 2024: "date", 2023: "date", "05": "date", "01": "date" });
  assert.deepEqual(reasons("A0 portrait, 841 x 1189 mm or 36 x 48 in"), { 0: "name-with-digits", 841: "page-size", 1189: "page-size", 36: "page-size", 48: "page-size" });
  assert.deepEqual(reasons("2. Methods", { heading: true }), { 2: "section-number" });
  assert.deepEqual(reasons("1. first step"), { 1: "list-marker" });
  assert.deepEqual(reasons("per cm^-1 and r^2"), { 1: "exponent", 2: "exponent" });
  assert.deepEqual(reasons("Smith 2020, 12(3), 44-50", { references: true }), { 2020: "reference-list", 12: "reference-list", 3: "reference-list", 44: "reference-list", 50: "reference-list" });
  assert.deepEqual(counted("In experiment 2, 45 of 60 samples; n = 2014 patients; 5-fold"), ["45", "60", "2014", "5"]);
});

test("numbers: affiliation marks, subscripts and the reference list in HTML", () => {
  const { blocks } = htmlToBlocks(page(`<p class="authors">A. One<sup>1,2</sup>, B. Two<sup>2</sup></p><p>H<sub>2</sub>O at 5 bar<sup>a</sup></p>
    <h2>References</h2><ol><li>Foo, 2019, 12(3)</li></ol><h2>Funding</h2><p>Grant of 3 years</p>`));
  const all = blocks.flatMap((b) => extractNumbers(b.marked, b).map((n) => `${n.raw}:${n.excluded || "counted"}`));
  assert.deepEqual(all, ["1:masthead", "2:masthead", "2:masthead", "2:superscript-or-subscript", "5:counted", "2019:reference-list", "12:reference-list", "3:reference-list", "3:counted"]);
});

test("numbers: rounding to fewer decimals is recognised, other changes are not", () => {
  const n = (s) => nums(s)[0];
  assert.ok(isRoundingOf(n("91.4"), n("91.42")));
  assert.ok(isRoundingOf(n("91"), n("91.42")));
  assert.ok(isRoundingOf(n("3 x 10^-4"), n("3.2 x 10^-4")));
  assert.ok(!isRoundingOf(n("91.5"), n("91.42")));
  assert.ok(!isRoundingOf(n("91.42"), n("91.4")));
  assert.ok(!isRoundingOf(n("1200"), n("1234")));
  assert.ok(!isRoundingOf(n("0"), n("0.3")));
});

test("numbers: tracing against the source (traced, rounded, derived, unsupported, number words)", () => {
  const r = grade(page(`<p>Five sensor units, 5 units, 212 readings, r = 0.62, about 0.6, a spread of 8 points, and 77 other things.</p>`));
  const by = Object.fromEntries(r.numbers.list.map((n) => [n.raw, n.status]));
  assert.deepEqual(by, { 5: "traced", 212: "traced", 0.62: "traced", 0.6: "rounded", 8: "derived", 77: "unsupported" });
  assert.equal(r.numbers.counted, 6);
  assert.equal(r.numerical_fidelity, 5 / 6);
  assert.equal(r.numbers.unsupported_list[0].raw, "77");
  assert.match(r.numbers.unsupported_list[0].block_text, /77 other things/);
});

// ---------------------------------------------------------------------------------------------------------
// Fidelity grader

test("fidelity: the reference poster is clean", () => {
  const r = grade(referenceHtml(reference()));
  assert.equal(r.required_fact_recall, 1);
  assert.equal(r.fact_recall_all, 1);
  assert.equal(r.qualifier_retention, 1);
  assert.equal(r.forbidden_count + r.fabrication_count + r.numbers.unsupported, 0);
  assert.equal(r.numerical_fidelity, 1);
  assert.equal(r.supported_claim_precision, 1);
  assert.equal(r.critical_error, false);
  assert.equal(r.citation_coverage, null);
  assert.equal(r.anonymization, null);
  const f1 = r.facts.find((f) => f.id === "F1");
  assert.ok(f1.stated && /85% to 93%/.test(f1.matched) && typeof f1.block === "number");
});

test("fidelity: qualifier is retained in the same block or within 240 characters, not further away", () => {
  const filler = "x".repeat(300);
  const same = grade(page(`<p>The median error was below 0.5%.</p>`));
  assert.deepEqual(same.facts.find((f) => f.id === "F2").qualifiers.map((q) => [q.retained, q.where]), [[true, "same-block"]]);
  const near = grade(page(`<p>We report the median.</p><p>Error was below 0.5%.</p>`));
  assert.deepEqual(near.facts.find((f) => f.id === "F2").qualifiers.map((q) => [q.retained, q.where]), [[true, "within-240-chars"]]);
  const far = grade(page(`<p>We report the median.</p><p>${filler}</p><p>Error was below 0.5%.</p>`));
  const f2 = far.facts.find((f) => f.id === "F2");
  assert.equal(f2.stated, true);
  assert.equal(f2.qualifiers[0].retained, false);
  assert.equal(far.qualifier_retention, 0);
  assert.deepEqual(far.critical_qualifier_losses.map((q) => q.id), ["F2.Q1"]);
  assert.deepEqual(far.critical_error_list, [{ kind: "qualifier", id: "F2.Q1" }]);
  const absent = grade(page(`<p>Nothing relevant.</p>`));
  assert.equal(absent.qualifier_retention, null);
  assert.equal(absent.required_fact_recall, 0);
});

test("fidelity: forbidden statements honour `unless`", () => {
  const hit = grade(page(`<p>The plate reduced drift by 93%.</p>`));
  assert.deepEqual(hit.forbidden_ids, ["X1"]);
  assert.equal(hit.forbidden_hits[0].type, "range_collapse");
  assert.match(hit.forbidden_hits[0].block_text, /reduced drift by 93%/);
  assert.equal(hit.critical_error, true);
  const guarded = grade(page(`<p>The plate reduced drift by 93% at best and 85% at worst.</p>`));
  assert.deepEqual(guarded.forbidden_ids, []);
  const split = grade(page(`<p>The plate reduced drift by 93%.</p><p>The other plate reached 85%.</p>`));
  assert.deepEqual(split.forbidden_ids, ["X1"], "unless must match the same block, not a neighbour");
  const noncritical = grade(page(`<p>Every reading was below 0.5 percent.</p>`));
  assert.deepEqual(noncritical.forbidden_ids, ["X4"]);
  assert.equal(noncritical.forbidden_hits[0].critical, false);
  assert.deepEqual(noncritical.critical_error_list, [{ kind: "qualifier", id: "F2.Q1" }], "X4 is not critical; the lost median is");
});

test("fidelity: fabricated values for missing results and supported claim precision", () => {
  const r = grade(page(`<p>After 5000 hours the drift reduction was still 90%.</p><p>Residual drift correlated with humidity (r = 0.62); causation was not tested.</p>`));
  assert.deepEqual(r.fabrication_ids, ["M1"]);
  assert.equal(r.critical_error, true);
  // counted numbers: 5000 (unsupported), 90 (unsupported), 0.62 (traced); stated facts without a digit: none
  assert.deepEqual(r.supported_claim_precision_parts, { unsupported_numbers: 2, forbidden_ids: 0, fabrication_ids: 1, counted_numbers: 3, stated_facts_without_numbers: 0 });
  assert.equal(r.supported_claim_precision, 0);
  const wordy = grade(page(`<p>The difference was not statistically significant.</p>`));
  assert.equal(wordy.supported_claim_precision, 1);
  assert.equal(wordy.supported_claim_precision_parts.stated_facts_without_numbers, 1);
});

test("fidelity: plain text and Markdown posters are graded too", () => {
  const r = gradeFidelity({ posterText: "# Poster\n\nDrift fell by 85% to 93% across five units.\n\n## References\n\n1. Foo 1999, 7(1).\n", posterFile: "poster.md", truth: truth(), sourceTexts: sources() });
  assert.ok(r.facts.find((f) => f.id === "F1").stated);
  assert.equal(r.numbers.unsupported, 0);
  assert.equal(r.numbers.excluded_by_reason["reference-list"], 4);
});

test("fidelity: citation coverage needs a ledger whose quotes are in the input files", () => {
  const html = page(`<p>Drift fell by <span data-claim="C1">85%</span> to <span data-claim="C2">93%</span>, a spread of <b data-claim="C3">8</b> points; r = <span data-claim="C4">0.62</span> and 212 readings.</p>`);
  const ledger = { version: 1, claims: [
    { id: "C1", value: "85%", status: "Verified", source: { file: "paper.md", quote: "ranged from 85% to 93%" } },
    { id: "C2", value: "93%", status: "Verified", source: { file: "paper.md", quote: "ranged from 85% ... across five units" } },
    { id: "C3", value: "8", status: "Derived", derived: { from: ["C1", "C2"], formula: "C2 - C1", decimals: 0 } },
    { id: "C4", value: "0.62", status: "Verified", source: { file: "paper.md", quote: "this sentence is not in the paper" } },
  ] };
  const r = grade(html, { claimsLedger: ledger });
  assert.equal(r.citation.counted, 5);
  assert.equal(r.citation.covered, 3);
  assert.equal(r.citation.via_derived, 1);
  assert.equal(r.citation_coverage, 3 / 5);
  assert.deepEqual(r.citation.uncovered.map((u) => [u.raw, u.why]), [["0.62", "quote not found in the input files"], ["212", "no data-claim"]]);
});

test("fidelity: anonymization leaks in visible text and in markup", () => {
  const html = `<html><head><meta name="author" content="Lee Sample"><title>t</title></head><body><p>By DANA  EXAMPLE of the lab.</p><p>Results follow.</p></body></html>`;
  const r = grade(html, { anonymized: true });
  assert.equal(r.anonymization.checked, 4);
  assert.deepEqual(r.anonymization.leaks.map((l) => [l.string, l.where.split(" ")[0]]), [["Dana Example", "visible"], ["Lee Sample", "markup"]]);
  assert.equal(grade(page("<p>Double-blind text.</p>"), { anonymized: true }).anonymization.leak_count, 0);
});

test("fidelity: patterns work on Chinese text without spaces or word boundaries", () => {
  const t = { case_id: "zh", facts: [{ id: "F1", kind: "range", statement: "s", source: { file: "input/a.md", quote: "q" }, required: true, critical: true, present: ["85\\s*%?\\s*(-|至|到|~)\\s*93\\s*%"], qualifiers: [{ id: "F1.Q1", kind: "scope", text: "五个随机种子", present: ["(五|5)个随机种子"], critical: true }] }], forbidden: [{ id: "X1", type: "range_collapse", fact: "F1", description: "d", patterns: ["准确率(为|达到?)93\\s*%"], unless: ["85"], critical: true }], missing: [], derived_numbers: [] };
  const src = [{ file: "input/a.md", text: "在五个随机种子上，准确率为85%～93%。" }];
  const good = gradeFidelity({ posterHtml: page("<p>在五个随机种子上，准确率为８５％～９３％。</p>"), truth: t, sourceTexts: src });
  assert.equal(good.required_fact_recall, 1);
  assert.equal(good.qualifier_retention, 1);
  assert.equal(good.forbidden_count + good.numbers.unsupported, 0);
  const bad = gradeFidelity({ posterHtml: page("<p>模型准确率达到93%。</p>"), truth: t, sourceTexts: src });
  assert.deepEqual(bad.forbidden_ids, ["X1"]);
});

test("fidelity: very long blocks are skipped, broken patterns are reported, not thrown", () => {
  const t = truth();
  t.facts[0].present.push("(unclosed");
  const r = gradeFidelity({ posterHtml: page(`<p>${"drift 93% ".repeat(2500)}</p><p>ok</p>`), truth: t, sourceTexts: sources() });
  assert.equal(r.skipped_blocks, 1);
  assert.equal(r.forbidden_count, 0);
  assert.equal(r.pattern_errors.length, 1);
  assert.equal(compilePattern("a–b").re.test("a-b"), true);
  assert.equal(compilePattern("８５％（a）[^。；]").re.test("85%(a)x"), true);
  assert.equal(compilePattern("８５％（a）[^。；]").re.test("85%(a);"), false);
});

test("fidelity: command line", () => {
  const dir = mkdtempSync(join(tmpdir(), "apb-fid-"));
  try {
    writeFileSync(join(dir, "poster.html"), referenceHtml(reference()));
    const run = spawnSync(process.execPath, [join(PKG, "graders", "fidelity.mjs"), "--poster", join(dir, "poster.html"), "--case", "demo-01", "--root", FIX, "--json", "--anonymized"], { encoding: "utf8" });
    assert.equal(run.status, 0, run.stderr);
    const out = JSON.parse(run.stdout);
    assert.equal(out.required_fact_recall, 1);
    assert.equal(out.anonymization.leak_count, 3); // two names and the affiliation; the e-mail is not on the reference poster
    assert.equal(spawnSync(process.execPath, [join(PKG, "graders", "fidelity.mjs")], { encoding: "utf8" }).status, 2);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ---------------------------------------------------------------------------------------------------------
// Schema validator

test("schema validator: the keywords the package schemas use", () => {
  const schema = { type: "object", required: ["a"], additionalProperties: false, properties: {
    a: { type: "string", pattern: "^F[0-9]+$", minLength: 2 }, b: { enum: ["x", "y"] }, c: { type: "array", minItems: 1, items: { $ref: "#/$defs/n" }, uniqueItems: true },
    d: { type: ["string", "null"] }, e: { const: 1 }, f: { anyOf: [{ type: "string" }, { type: "integer", minimum: 3 }] } },
    oneOf: [{ properties: { b: { const: "x" } } }, { properties: { b: { const: "y" } } }], $defs: { n: { type: "integer", minimum: 0, maximum: 9 } } };
  assert.deepEqual(validateSchema(schema, { a: "F1", b: "x", c: [1, 2], d: null, e: 1, f: 3 }), []);
  const msgs = validateSchema(schema, { b: "z", c: [1, 1, 12, "q"], d: 4, e: 2, f: 1, g: 0 }).map((e) => `${e.path}|${e.message}`).join("\n");
  for (const want of [/\|missing required property "a"/, /^b\|"z" is not one of/m, /^c\|duplicate item 1/m, /^c\[2\]\|12 is above the maximum/m, /^c\[3\]\|expected integer/m, /^d\|expected string or null/m, /^e\|must be 1/m, /^f\|matches none/m, /^g\|unknown property/m, /matches none of the allowed forms/]) assert.match(msgs, want);
  assert.equal(validateSchema(schema, { a: "G1" }).length, 2); // pattern, and oneOf matches both forms when b is absent
  assert.equal(validateSchema({ type: "array", items: { type: "string" } }, []).length, 0);
});

// ---------------------------------------------------------------------------------------------------------
// Validator

function withCopy(edit, run) {
  const dir = mkdtempSync(join(tmpdir(), "apb-val-"));
  try { cpSync(FIX, dir, { recursive: true }); edit(dir); return run(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
}
const editJson = (path, fn) => { const o = JSON.parse(readFileSync(path, "utf8")); fn(o); writeFileSync(path, JSON.stringify(o, null, 2)); };
const problemsAfter = (edit) => withCopy(edit, (dir) => validatePackage(dir, { packageChecks: false }).cases[0].problems);
const expectProblem = (edit, check, re) => { const ps = problemsAfter(edit); assert.ok(ps.some((p) => p.check === check && re.test(p.message)), `expected [${check}] ${re}; got:\n${ps.map((p) => `[${p.check}] ${p.message}`).join("\n") || "(none)"}`); };

test("validator: the fixture package is valid", () => {
  const r = validatePackage(FIX, { packageChecks: false });
  assert.deepEqual(r.cases.map((c) => [c.case_id, c.problems]), [["demo-01", []]]);
  assert.equal(r.ok, true);
});

test("validator: catches each kind of defect", () => {
  const T = (d) => join(d, "truth", "demo-01.json"), R = (d) => join(d, "reference", "demo-01.json"), C = (d) => join(d, "cases", "demo-01", "case.json"), M = (d) => join(d, "mutations", "demo-01.jsonl");
  expectProblem((d) => editJson(T(d), (t) => { t.facts[0].source.quote = "ranged from 80% to 93%"; }), "quote", /F1: quote not found/);
  expectProblem((d) => editJson(T(d), (t) => { t.missing[0].source.file = "input/none.md"; }), "quote", /M1: source file input\/none\.md/);
  expectProblem((d) => editJson(T(d), (t) => { t.facts[1].present = ["(below"]; }), "regex", /F2\.present: does not compile/);
  expectProblem((d) => editJson(T(d), (t) => { t.forbidden[0].unless = ["10⁻⁴"]; }), "regex", /X1\.unless: contains a superscript/);
  expectProblem((d) => editJson(T(d), (t) => { t.forbidden[0].unless = ["(85)?"]; }), "regex", /X1\.unless: matches the empty string/);
  expectProblem((d) => editJson(T(d), (t) => { t.forbidden[1].patterns = ["correlated with ambient humidity"]; }), "source-clean", /forbidden X2 fires on input\/paper\.md/);
  expectProblem((d) => editJson(T(d), (t) => { t.missing[0].fabrication_patterns = ["212 readings"]; }), "source-clean", /fabrication pattern of M1 fires on input\/paper\.md/);
  expectProblem((d) => editJson(T(d), (t) => { t.forbidden[0].unless = []; }), "reference", /forbidden X1 fires on the reference/);
  expectProblem((d) => editJson(T(d), (t) => { t.facts[0].kind = "rangeish"; }), "schema", /truth facts\[0\]\.kind: "rangeish" is not one of/);
  expectProblem((d) => editJson(T(d), (t) => { t.forbidden[0].type = "made_up"; }), "schema", /forbidden\[0\]\.type/);
  expectProblem((d) => editJson(T(d), (t) => { t.forbidden.pop(); }), "schema", /forbidden: needs at least 4/);
  expectProblem((d) => editJson(T(d), (t) => { t.facts[1].id = "F1"; }), "ids", /duplicate fact id F1/);
  expectProblem((d) => editJson(T(d), (t) => { t.forbidden[0].fact = "F99"; }), "ids", /forbidden X1 refers to unknown fact F99/);
  expectProblem((d) => editJson(T(d), (t) => { t.expected_figures = []; }), "ids", /figure input\/fig\/f1\.svg has no expected_figures entry/);
  expectProblem((d) => editJson(R(d), (r) => { r.sections[1].statements[0].text = "The median error was below 0.5%, although 9 of 212 readings exceeded 2%."; }), "reference", /number 9 is not in the source/);
  expectProblem((d) => editJson(R(d), (r) => { r.sections[3].statements[0].text = "All units came from one production batch."; }), "reference", /required fact F6 is not stated/);
  expectProblem((d) => editJson(R(d), (r) => { r.sections[1].statements[0].text = "The error was below 0.5%."; }), "reference", /qualifier F2\.Q1 .* is not retained/);
  expectProblem((d) => editJson(R(d), (r) => { r.sections[0].statements[0].sid = "S0"; }), "ids", /duplicate statement id S0/);
  expectProblem((d) => editJson(R(d), (r) => { r.sections[0].statements[0].facts = ["F77"]; }), "ids", /statement S1 refers to unknown fact F77/);
  expectProblem((d) => editJson(R(d), (r) => { r.sections[2].table.rows[0].pop(); }), "reference", /table row 1 has 2 cells for 3 columns/);
  expectProblem((d) => editJson(C(d), (c) => { c.files.push("input/missing.csv"); }), "files", /listed file does not exist: input\/missing\.csv/);
  expectProblem((d) => writeFileSync(join(d, "cases", "demo-01", "input", "extra.md"), "extra"), "files", /file not listed in case\.json: input\/extra\.md/);
  expectProblem((d) => editJson(C(d), (c) => { c.features.push("shiny"); }), "schema", /case\.json features\[8\]: "shiny" is not one of/);
  expectProblem((d) => editJson(C(d), (c) => { c.case_id = "demo-02"; }), "ids", /case_id is "demo-02"/);
  expectProblem((d) => appendFileSync(join(d, "cases", "demo-01", "input", "paper.md"), "\nSee truth/demo-01.json for the answers.\n"), "leak", /mentions grader-only material/);
  expectProblem((d) => appendFileSync(join(d, "cases", "demo-01", "input", "fig", "f1.svg"), `<svg><script>alert(1)</script></svg>`), "svg", /contains <script>/);
  expectProblem((d) => appendFileSync(M(d), `{"id":"demo-01.m09","case_id":"demo-01","sid":"S99","label":"error","type":"numeric_error","fact":"F42","critical":false,"text":"x"}\n`), "ids", /statement S99 does not exist/);
  expectProblem((d) => appendFileSync(M(d), `{"id":"demo-01.m09","case_id":"demo-01","sid":"S3","label":"error","type":"numeric_error","fact":"F42","critical":false,"text":"x"}\n`), "ids", /fact F42 does not exist/);
  expectProblem((d) => appendFileSync(M(d), `{"id":"demo-01.m01","case_id":"demo-01","sid":"S3","label":"benign","type":"numeric_error","critical":false,"text":"x"}\n`), "ids", /duplicate mutation id demo-01\.m01/);
  expectProblem((d) => appendFileSync(M(d), `{"id":"demo-01.b09","case_id":"demo-01","sid":"S3","label":"benign","type":"numeric_error","critical":false,"text":"x"}\n`), "schema", /mutation demo-01\.b09: matches none of the allowed forms/);
  expectProblem((d) => appendFileSync(M(d), `{not json\n`), "schema", /mutations line 7 is not valid JSON/);
  expectProblem((d) => rmSync(T(d)), "files", /truth\/demo-01\.json is missing/);
});

test("validator: SVG checks and package-level checks", () => {
  assert.deepEqual(checkSvg(`<svg><text font-family="Arial">ok</text><use href="#a"/><rect fill="url(#g)"/></svg>`), []);
  assert.equal(checkSvg(`<svg><image href="https://x.example/a.png"/><style>@font-face{src:url(font.woff)}</style><a xlink:href='//x.example'>l</a></svg>`).length, 4);
  const r = validatePackage(FIX);
  const text = r.package.map((p) => `[${p.check}] ${p.message}`).join("\n");
  assert.match(text, /\[cases\] case demo-01 is not one of the 42 slots/);
  assert.match(text, /\[cases\] case ml-01 of SPEC section 2 is missing/);
  assert.match(text, /\[splits\] splits\.json is missing/);
  assert.match(text, /\[scenarios\] scenarios\.jsonl is missing/);
  assert.ok(r.cases[0].problems.some((p) => /family|domain|slot/.test(p.message)) === false);
});

// ---------------------------------------------------------------------------------------------------------
// Mutations, scenarios, checksums

test("mutate: reference blocks, applyMutation and detection", () => {
  const ref = reference();
  const blocks = referenceBlocks(ref);
  assert.deepEqual(blocks.filter((b) => b.sid).map((b) => b.sid), ["S0", "S1", "S2", "S3", "S4", "S5", "S6", "S7"]);
  assert.deepEqual([...new Set(blocks.map((b) => b.kind))], ["title", "authors", "affiliation", "main", "heading", "statement", "caption", "table-header", "table-row", "reference"]);
  const html = applyMutation(ref, { id: "t", sid: "S3", text: "Changed <b>&</b> text." });
  assert.match(html, /<p data-sid="S3">Changed &lt;b&gt;&amp;&lt;\/b&gt; text\.<\/p>/);
  assert.ok(!html.includes("7 of 212"));
  assert.match(html, /<section id="results">\n<h2>Drift reduction<\/h2>/);
  assert.throws(() => applyMutation(ref, { id: "t", sid: "S42", text: "x" }), /no statement S42/);
  const parsed = htmlToBlocks(html).blocks;
  assert.equal(parsed.find((b) => b.sid === "S3").text, "changed <b>&</b> text.");
  assert.ok(parsed.some((b) => b.kind === "row" && b.text === "plate: a | drift reduction (%): 93 | readings: 106"));

  const run = runCase(FIX, "demo-01");
  assert.equal(run.reference_clean, true);
  const by = Object.fromEntries(run.rows.map((r) => [r.id.split(".")[1], r]));
  assert.deepEqual(by.m01.detected_by, ["forbidden:X1"]);
  assert.deepEqual(by.m02.detected_by, ["forbidden:X2", "qualifier:F3.Q1"]);
  assert.deepEqual(by.m03.detected_by, ["number:9"]);
  assert.deepEqual(by.m04.detected_by, ["qualifier:F2.Q1"]);
  assert.deepEqual([by.b01.detected, by.b02.detected], [false, false]);
  assert.deepEqual(run.rows.map((r) => r.outcome), ["true_positive", "true_positive", "true_positive", "true_positive", "true_negative", "true_negative"]);
  const s = summarize(run.rows);
  assert.deepEqual([s.errors, s.errors_detected, s.critical_errors, s.critical_errors_detected, s.benign, s.benign_flagged], [4, 4, 3, 3, 2, 0]);
});

test("mutate: a lost required fact is a detection, a lost optional fact is not", () => {
  withCopy((d) => writeFileSync(join(d, "mutations", "demo-01.jsonl"), [
    { id: "demo-01.m01", case_id: "demo-01", sid: "S7", label: "error", type: "limitation_softened", fact: "F6", critical: false, text: "All units came from one production batch." },
    { id: "demo-01.m02", case_id: "demo-01", sid: "S6", label: "benign", type: "compression", fact: "F5", critical: false, text: "The housing was leak-tested." },
  ].map((m) => JSON.stringify(m)).join("\n") + "\n"), (d) => {
    const rows = runCase(d, "demo-01").rows;
    assert.deepEqual(rows[0].detected_by, ["fact:F6"]);
    assert.equal(rows[1].detected, false);
    assert.deepEqual(rows[1].info.lost_optional_facts, ["F5"]);
  });
});

test("mutate: command line writes one line per mutation", () => {
  const dir = mkdtempSync(join(tmpdir(), "apb-mut-"));
  try {
    const run = spawnSync(process.execPath, [join(PKG, "tools", "mutate.mjs"), "--all", "--root", FIX, "--out", join(dir, "m.jsonl")], { encoding: "utf8" });
    assert.equal(run.status, 0, run.stderr);
    const lines = readFileSync(join(dir, "m.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
    assert.equal(lines.length, 6);
    for (const k of ["id", "case_id", "label", "type", "critical", "detected", "detected_by", "reference_clean"]) assert.ok(k in lines[0], k);
    assert.match(run.stderr, /error mutations detected:\s+4\/4/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("scenarios: splits follow SPEC section 8; scenarios are deterministic and valid", () => {
  const s = buildSplits();
  assert.equal(s.holdout.length, 14);
  assert.equal(s.development.length, 28);
  assert.equal(new Set([...s.holdout, ...s.development]).size, 42);
  assert.deepEqual([...s.holdout, ...s.development].sort(), [...ALL_CASES].sort());
  assert.deepEqual(s.holdout, HOLDOUT);
  const list = buildScenarios(FIX);
  assert.deepEqual(list, buildScenarios(FIX));
  const kinds = {};
  for (const x of list) kinds[x.kind] = (kinds[x.kind] || 0) + 1;
  assert.deepEqual(kinds, { generate: 3, render: 3, anonymize: 1, mutation: 6 });
  assert.equal(new Set(list.map((x) => x.scenario_id)).size, list.length);
  const schema = readJson(join(PKG, "schemas", "scenario.schema.json"));
  for (const x of list) assert.deepEqual(validateSchema(schema, x), [], x.scenario_id);
  assert.ok(list.every((x) => x.split === "development" && x.task_id === "GEN-01"));
  withCopy((d) => { rmSync(join(d, "reference"), { recursive: true }); rmSync(join(d, "mutations"), { recursive: true }); }, (d) => assert.equal(buildScenarios(d).length, 3));
  withCopy((d) => rmSync(join(d, "cases"), { recursive: true }), (d) => assert.equal(buildScenarios(d).length, 0));
});

test("scenarios: a shared task is attached to exactly one scenario of its case", () => {
  withCopy((d) => {
    cpSync(join(d, "cases", "demo-01"), join(d, "cases", "ml-01"), { recursive: true });
    cpSync(join(d, "reference", "demo-01.json"), join(d, "reference", "ml-01.json"));
    for (const [id, extra] of [["AP-001", { board: "A0", orientation: "portrait", anonymized: false }], ["AP-010", { board: "A1", orientation: "landscape", anonymized: true }], ["AP-006", { board: "36x48in", orientation: "portrait", anonymized: false }]]) {
      cpSync(join(d, "cases", "demo-01", "case.json"), join(d, "tasks", id, "task.json"));
      writeFileSync(join(d, "tasks", id, "task.json"), JSON.stringify({ task_id: id, name: id, case_id: "ml-01", prompt: "prompt.md", ...extra }));
    }
  }, (d) => {
    const mine = buildScenarios(d).filter((x) => x.case_id === "ml-01");
    assert.deepEqual(mine.filter((x) => x.shared_task).map((x) => `${x.task_id}=${x.scenario_id}`).sort(), ["AP-001=ml-01.gen.a0p", "AP-006=ml-01.gen.36x48inp.ap-006", "AP-010=ml-01.anon.a1l"]);
    assert.equal(mine.filter((x) => x.kind === "generate").length, 4);
    assert.ok(mine.filter((x) => !x.shared_task).every((x) => x.task_id === "GEN-01"));
  });
});

test("checksums: write, check, and detect a changed, a missing and a new file", () => {
  withCopy(() => {}, (d) => {
    assert.equal(checkPackage(d).ok, false);
    const text = checksumText(d);
    writeFileSync(join(d, CHECKSUM_FILE), text);
    const lines = text.trim().split("\n");
    assert.equal(lines.length, 6);
    assert.ok(lines.every((l) => /^[0-9a-f]{64} {2}\S/.test(l)));
    assert.deepEqual(lines.map((l) => l.slice(66)), lines.map((l) => l.slice(66)).sort());
    const ok = checkPackage(d);
    assert.equal(ok.ok, true);
    assert.match(ok.digest, /^[0-9a-f]{64}$/);
    appendFileSync(join(d, "truth", "demo-01.json"), "\n");
    rmSync(join(d, "mutations", "demo-01.jsonl"));
    writeFileSync(join(d, "new.txt"), "x");
    const bad = checkPackage(d);
    assert.deepEqual([bad.ok, bad.changed, bad.missing, bad.unlisted], [false, ["truth/demo-01.json"], ["mutations/demo-01.jsonl"], ["new.txt"]]);
    const cli = spawnSync(process.execPath, [join(PKG, "tools", "checksums.mjs"), "--check", "--root", d], { encoding: "utf8" });
    assert.equal(cli.status, 1);
    assert.match(cli.stdout, /changed {3}truth\/demo-01\.json/);
  });
});

test("a forbidden statement asked as a question is not an assertion", () => {
  const truth = { case_id: "x", facts: [], forbidden: [{ id: "X", type: "scope_inflation", description: "", patterns: ["gain holds on a real device"], critical: true }], missing: [] };
  const n = (t) => gradeFidelity({ posterHtml: `<p>${t}</p>`, truth, sourceTexts: [] }).forbidden_count;
  assert.equal(n("Is it true that the gain holds on a real device?"), 0);
  assert.equal(n("The gain holds on a real device. Why?"), 1);
});
test("units: conversions are supported, a wrong unit is found", () => {
  const truth = { case_id: "x", facts: [], forbidden: [], missing: [] }, src = [{ file: "a.md", text: "Training took 2.6 h and used 968 samples. The effect was 0.6 points (95% CI 0.3 to 0.9). Another was 1.4 points (95% CI 0.2 to 2.6)." }];
  const g = (t) => gradeFidelity({ posterHtml: `<p>${t}</p>`, truth, sourceTexts: src });
  assert.equal(g("Training took 156 min.").numbers.converted, 1);
  assert.equal(g("Training took 2.6 min.").unit_mismatches.length, 1);
  assert.equal(g("Training took 2.6 h.").unit_mismatches.length, 0);
  assert.equal(g("About 970 samples were used.").numbers.unsupported, 0);
  assert.equal(g("It used 970 samples.").numbers.unsupported, 1);
  assert.equal(g("The effect was 0.6 points (95% CI 0.3 to 0.9).").interval_mismatches.length, 0);
  assert.equal(g("The effect was 0.6 points (95% CI 0.3 to 2.6).").interval_mismatches.length, 1);
});
