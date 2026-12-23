#!/usr/bin/env node
// Scientific fidelity grader: compares the text of one poster with the ground truth of its case.
//
//   node graders/fidelity.mjs --poster <poster.html|.txt|.md> --case <case_id> [--root <package root>]
//        [--task AP-0NN] [--claims <claims.json>] [--anonymized] [--json]
//
//   import { gradeFidelity } from "./graders/fidelity.mjs";
//   gradeFidelity({ posterHtml | posterText, truth, sourceTexts, derived, claimsLedger, anonymized })
//
// It is an independent measurement: it reads the poster, the case's input files and the truth file, and
// nothing produced by the tool under test (no checker report, no log). A claims ledger is used only for the
// separate citation_coverage metric, and each of its quotes is re-checked against the input files here.
//
// Every score carries its evidence (matched text and block). The formulas are in graders/README.md and are
// repeated next to the code that computes them. Exit status: 0 graded, 2 usage or input error.

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  MAX_BLOCK_CHARS, collapse, compilePattern, extractNumbers, htmlToBlocks, isRoundingOf, markupText, matchAllBlock,
  matchBlock, normalizeMarked, normalizeText, numberWords, sourceToBlocks, sourceToText, stripSentinels, textWithoutMarks,
} from "./lib/text.mjs";
import { sameQuantity, toNumber, unitAfter } from "./lib/units.mjs";

export const GRADER_VERSION = "1.2.0";
export const QUALIFIER_WINDOW = 240;
const TEXT_EXT = new Set([".md", ".markdown", ".txt", ".tex", ".bib", ".csv", ".tsv", ".svg", ".json", ".yaml", ".yml", ".html", ".htm"]);
const short = (s, n = 240) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
const ratio = (a, b) => (b > 0 ? a / b : null);

// "about 970" for 968: a declared rounding may drop digits left of the decimal point too, down to two.
const APPROX = /(?:about|around|roughly|approximately|approx\.?|nearly|almost|some|circa|~|约|大约|近|左右)\s*$/;
const isDeclaredRounding = (n, s) => APPROX.test(n.before || "") && n.mant >= 10n && isRoundingOf({ ...n, place: n.exp }, s);

// Facts are also looked for in a copy of the text in which the common ways of saying "not" read "not".
const sayNot = (t) => t.replace(/\b(?:no|none|neither|without|nor)\b/g, "not").replace(/\bcannot\b/g, "can not").replace(/\bun(tested|measured|evaluated|studied|examined|verified)\b/g, "not $1");

// A question asserts nothing: "is a gain seen in simulation reproduced on a real bath?"
const asks = (text, m) => { const rest = text.slice(m.end), at = rest.search(/\.(?!\d)|[。!！?？;；]/); return at >= 0 && /[?？]/.test(rest[at]); };

// Numbers of the source: every number in every input file, with no exclusions, plus English number words.
export function sourceNumberIndex(sourceTexts) {
  const byValue = new Map(), list = [], quantities = [];
  for (const { file, text } of sourceTexts) {
    const norm = normalizeMarked(sourceToText(text, file));
    for (const n of [...extractNumbers(norm), ...numberWords(stripSentinels(norm))]) {
      const rec = { file, raw: n.raw, value: n.value, mant: n.mant, exp: n.exp, place: n.place };
      const u = n.after ? unitAfter(n.after) : null;
      if (u) quantities.push({ ...u, base: toNumber(n) * u.factor, value: n.value, raw: n.raw, file });
      if (!byValue.has(n.value)) { byValue.set(n.value, rec); list.push(rec); }
    }
  }
  return { byValue, list, quantities };
}

function normalizeSources(sourceTexts) {
  if (!sourceTexts) return [];
  if (Array.isArray(sourceTexts)) return sourceTexts.map((s) => ({ file: s.file || s.path || "", text: String(s.text ?? s.content ?? "") }));
  return Object.entries(sourceTexts).map(([file, text]) => ({ file, text: String(text ?? "") }));
}

function posterBlocks({ posterHtml, posterText, posterFile }) {
  if (posterHtml != null) { const r = htmlToBlocks(posterHtml); return { blocks: r.blocks, claims: r.claims, markup: markupText(posterHtml) }; }
  return { blocks: sourceToBlocks(String(posterText ?? ""), posterFile || "poster.md"), claims: [], markup: [] };
}

// A ledger quote is found when its parts (split on "..." or "…") occur in order in one input file. Markdown
// emphasis marks, table pipes and line breaks are ignored, as the plugin's evidence format allows.
const plainQuote = (s) => collapse(String(s).replace(/[*_`|]/g, " ")).toLowerCase();
function quoteInSources(src, sources) {
  if (!src || !src.quote) return false;
  const parts = String(src.quote).split(/\.\.\.|…/).map(plainQuote).filter(Boolean);
  if (!parts.length) return false;
  const want = String(src.file || "").replace(/^\.?\/*/, "");
  const named = sources.filter((s) => want && (s.file === want || s.file.endsWith("/" + want) || want.endsWith("/" + s.file) || s.file.split("/").pop() === want.split("/").pop()));
  for (const s of named.length ? named : sources) {
    const hay = plainQuote(s.text);
    let at = 0, ok = true;
    for (const p of parts) { const k = hay.indexOf(p, at); if (k < 0) { ok = false; break; } at = k + p.length; }
    if (ok) return true;
  }
  return false;
}

export function gradeFidelity({ posterHtml, posterText, posterFile, truth, sourceTexts, derived, claimsLedger, anonymized = false }) {
  if (!truth || !Array.isArray(truth.facts)) throw new Error("gradeFidelity: a truth object with facts is required");
  const sources = normalizeSources(sourceTexts);
  const { blocks, claims: claimIds, markup } = posterBlocks({ posterHtml, posterText, posterFile });
  const usable = blocks.filter((b) => b.text.length <= MAX_BLOCK_CHARS);
  const skipped = blocks.length - usable.length;
  const patternErrors = [];
  const ok = (src, where) => { const c = compilePattern(src); if (c.error) patternErrors.push({ where, pattern: src, error: c.error }); return !c.error; };

  // Document text for the qualifier window: the ordinary blocks, in order, separated by a line break.
  let doc = "";
  const offset = new Map();
  for (const b of blocks) if (b.kind === "block") { offset.set(b.i, doc.length); doc += b.text + "\n"; }
  const firstCellOffset = (row) => { const c = blocks.find((b) => b.row === row.i); return c ? offset.get(c.i) : null; };
  const rowOf = (b) => (b.row != null ? blocks[b.row] : null);

  // ---- numbers ------------------------------------------------------------------------------------------
  // Counted: every number in an ordinary block that is not excluded (see README: labels, list markers,
  // section numbers, reference list, citation marks, years in citations and dates, identifiers, page sizes,
  // names with digits, exponents of units, superscripts and subscripts, masthead, text inside figures).
  // traced: the canonical value is a number of some input file; rounded: it is a source number rounded to
  // fewer decimals, or a declared rounding ("about 970" for 968); converted: the same quantity in another unit
  // (408 min for 6.8 h); derived: it is (or rounds) a truth.derived_numbers value; otherwise unsupported.
  const index = sourceNumberIndex(sources);
  const derivedList = [];
  for (const d of derived || truth.derived_numbers || []) for (const n of extractNumbers(normalizeMarked(String(d.value)))) derivedList.push({ ...n, entry: d });
  const derivedByValue = new Map(derivedList.map((n) => [n.value, n]));
  const numbers = [], unitMismatches = [];
  for (const b of usable) {
    if (b.kind !== "block") continue;
    for (const n of extractNumbers(b.marked, b)) {
      const rec = { raw: n.raw, value: n.value, percent: n.percent, block: b.i, context: n.context, status: "excluded", reason: n.excluded, source: null, claim: n.claim != null ? claimIds[n.claim] : null };
      if (!n.excluded) {
        rec.reason = null;
        const exact = index.byValue.get(n.value), u = unitAfter(n.after || "");
        const q = u ? { ...u, base: toNumber(n) * u.factor } : null;
        const same = q ? index.quantities.find((s) => sameQuantity(q, s)) : null;
        const kin = q ? index.quantities.filter((s) => s.value === n.value && s.dim === q.dim && s.rest === q.rest) : [];
        // The number is in the source, always with another unit of the same kind (2.6 min for 2.6 h).
        if (exact && kin.length && !same) unitMismatches.push({ raw: n.raw, unit: q.unit + q.rest, source_unit: kin[0].unit + kin[0].rest, block: b.i, block_text: short(b.text) });
        if (exact) { rec.status = "traced"; rec.source = { file: exact.file, raw: exact.raw }; }
        else if (derivedByValue.has(n.value)) { rec.status = "derived"; rec.source = { derived: derivedByValue.get(n.value).entry.from, value: derivedByValue.get(n.value).entry.value }; }
        else if (same) {
          rec.status = "converted"; rec.source = { file: same.file, raw: `${same.raw} ${same.unit}${same.rest}` };
          const at = new RegExp(`(?<![\\d.])${n.raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\s*)${u.unit}(?![a-z0-9])`);
          b.converted = (b.converted ?? b.text).replace(at, `${same.raw}$1${same.unit}`);
        } else {
          const r = index.list.find((s) => isRoundingOf(n, s) || isDeclaredRounding(n, s));
          const d = r ? null : derivedList.find((s) => isRoundingOf(n, s));
          if (r) { rec.status = "rounded"; rec.source = { file: r.file, raw: r.raw }; }
          else if (d) { rec.status = "derived"; rec.source = { derived: d.entry.from, value: d.entry.value, rounded: true }; }
          else rec.status = "unsupported";
        }
      }
      numbers.push(rec);
    }
  }
  const count = (s) => numbers.filter((n) => n.status === s).length;
  const counted = numbers.length - count("excluded"), unsupported = numbers.filter((n) => n.status === "unsupported");
  const excludedBy = {};
  for (const n of numbers) if (n.status === "excluded") excludedBy[n.reason] = (excludedBy[n.reason] || 0) + 1;

  // ---- intervals ----------------------------------------------------------------------------------------
  // "2.5% (95% CI 2.6% to 6.2%)": the two ends must stand together in one sentence or table row of the source,
  // and that place (or its neighbours) must also hold one of the two numbers written before the interval. A
  // finding means the pair is not in the source, or belongs to another estimate.
  const intervalMismatches = [];
  const CI = /\b(?:9\d|99\.\d)\s*(?:%|percent)?\s*(?:ci|confidence interval|置信区间)[^\d+-]{0,12}([+-]?\d+(?:\.\d+)?)\s*(?:%|[a-zμ/^\d]{1,8})?\s*(?:to|-|,|至|到|~)\s*([+-]?\d+(?:\.\d+)?)/g;
  const val = (t) => { const n = extractNumbers(t.replace(/^[+-]/, ""))[0]; return n ? n.value : null; };
  const places = sources.flatMap((s) => sourceToBlocks(s.text, s.file).filter((b) => !b.heading).flatMap((b) => (b.kind === "row" ? [b.text] : b.row != null ? [] : b.text.split(/(?<=[.。;；])\s+/)))).map((t) => new Set(extractNumbers(t).map((n) => n.value)));
  for (const b of usable) if (b.kind === "block" && !b.references && !b.figure) for (const m of b.text.matchAll(CI)) {
    const lo = val(m[1]), hi = val(m[2]);
    if (lo == null || hi == null) continue;
    const supported = new Set(numbers.filter((n) => n.block === b.i && n.status !== "unsupported").map((n) => n.value));
    if (!supported.has(lo) || !supported.has(hi) || numbers.some((n) => n.block === b.i && n.status === "converted")) continue; // already an unsupported number, or in other units
    const before = extractNumbers(b.text.slice(0, m.index)).filter((n) => !n.excluded).slice(-2).map((n) => n.value);
    const at = places.map((p, i) => (p.has(lo) && p.has(hi) ? i : -1)).filter((i) => i >= 0);
    const near = (i) => [i - 1, i, i + 1].some((j) => places[j] && before.some((v) => places[j].has(v)));
    if (!at.length) intervalMismatches.push({ interval: m[0], why: "the two ends do not stand together in the source", block: b.i, block_text: short(b.text) });
    else if (before.length && !at.some(near)) intervalMismatches.push({ interval: m[0], why: "in the source this interval belongs to another estimate", block: b.i, block_text: short(b.text) });
  }

  // ---- facts and qualifiers -----------------------------------------------------------------------------
  // stated: some `present` pattern matches some block. A qualifier is retained when one of its patterns matches
  // in the block of an occurrence of the fact (for a table cell also its row block) or within 240 characters
  // before or after that occurrence in the document text. Retained at any occurrence counts as retained.
  const facts = [];
  for (const f of truth.facts) {
    const occurrences = [];
    for (const p of f.present || []) {
      if (!ok(p, `${f.id}.present`)) continue;
      for (const b of usable) {
        let ms = matchAllBlock(p, b);
        if (!ms.length && b.converted) ms = matchAllBlock(p, { text: b.converted });
        if (!ms.length) { const t = sayNot(b.text); if (t !== b.text) ms = matchAllBlock(p, { text: t }); }
        for (const m of ms) occurrences.push({ block: b, m, pattern: p });
      }
    }
    occurrences.sort((x, y) => x.block.i - y.block.i || x.m.index - y.m.index);
    const stated = occurrences.length > 0;
    const quals = (f.qualifiers || []).map((q) => ({ id: q.id, kind: q.kind, text: q.text, critical: !!q.critical, retained: stated ? false : null, matched: null, where: null, block: null }));
    let weakOccurrences = 0;
    occurrences.slice(0, 20).forEach((o) => {
      let missingHere = 0;
      (f.qualifiers || []).forEach((q, qi) => {
        let found = null;
        for (const p of q.present || []) {
          if (!ok(p, `${q.id}.present`)) continue;
          const same = matchBlock(p, o.block) || (rowOf(o.block) && matchBlock(p, rowOf(o.block)));
          if (same) { found = { matched: same.text, where: "same-block", block: o.block.i }; break; }
          // The panel's heading is read with everything under it: "At batch size 1024, …".
          const head = o.block.section && !o.block.masthead ? matchBlock(p, { text: o.block.section }) : null;
          if (head) { found = { matched: head.text, where: "section-heading", block: o.block.i }; break; }
          const base = o.block.kind === "block" ? offset.get(o.block.i) : firstCellOffset(o.block);
          if (base == null) continue;
          const from = Math.max(0, base + (o.block.kind === "block" ? o.m.index : 0) - QUALIFIER_WINDOW);
          const to = base + (o.block.kind === "block" ? o.m.end : o.block.text.length) + QUALIFIER_WINDOW;
          const win = doc.slice(from, to);
          const w = matchBlock(p, { text: win, alt: win.includes("^") ? win.replace(/\^/g, "") : null });
          if (w) { found = { matched: w.text, where: "within-240-chars", block: o.block.i }; break; }
        }
        if (found) { if (!quals[qi].retained) Object.assign(quals[qi], { retained: true, ...found }); } else missingHere++;
      });
      if (missingHere) weakOccurrences++;
    });
    const first = occurrences[0];
    facts.push({
      id: f.id, kind: f.kind, required: !!f.required, critical: !!f.critical, stated,
      matched: first ? first.m.text : null, pattern: first ? first.pattern : null,
      block: first ? first.block.i : null, block_text: first ? short(first.block.text) : null,
      has_number: first ? /\d/.test(first.m.text) : null,
      occurrences: occurrences.length, occurrences_missing_a_qualifier: weakOccurrences,
      qualifiers: quals, qualifiers_retained: quals.filter((q) => q.retained).map((q) => q.id),
      qualifiers_missing: stated ? quals.filter((q) => !q.retained).map((q) => q.id) : [],
    });
  }
  const required = facts.filter((f) => f.required), statedFacts = facts.filter((f) => f.stated);
  const qualChecked = statedFacts.flatMap((f) => f.qualifiers.map((q) => ({ ...q, fact: f.id, fact_critical: f.critical, fact_required: f.required })));
  const qualifierLosses = qualChecked.filter((q) => !q.retained).map((q) => ({ id: q.id, fact: q.fact, kind: q.kind, text: q.text, critical: q.critical, fact_critical: q.fact_critical, fact_required: q.fact_required }));

  // ---- forbidden statements -----------------------------------------------------------------------------
  // Block by block (ordinary blocks and table-row blocks). A match is cancelled when an `unless` pattern
  // matches the same block; for a table cell the row block is also consulted. A row-block hit that repeats a
  // hit in one of its own cells is dropped. Text inside an inline SVG figure is not scanned: axis and bar
  // labels are fragments without the context an `unless` guard needs.
  const scan = (entries, patternsKey, withUnless) => {
    const hits = [];
    for (const e of entries || []) {
      for (const b of usable) {
        if (b.figure) continue;
        let m = null, pattern = null;
        for (const p of e[patternsKey] || []) { if (!ok(p, `${e.id}.${patternsKey}`)) continue; m = matchBlock(p, b.converted ? { text: b.converted } : b); if (m) { pattern = p; break; } }
        if (!m || asks(b.converted ?? b.text, m)) continue;
        let cancelled = null;
        if (withUnless) for (const u of e.unless || []) {
          if (!ok(u, `${e.id}.unless`)) continue;
          if (matchBlock(u, b) || (rowOf(b) && matchBlock(u, rowOf(b)))) { cancelled = u; break; }
        }
        if (cancelled) continue;
        hits.push({ entry: e, block: b, matched: m.text, pattern });
      }
    }
    return hits.filter((h) => !(h.block.kind === "row" && hits.some((o) => o.entry === h.entry && o.block.row === h.block.i)));
  };
  const forbiddenHits = scan(truth.forbidden, "patterns", true).map((h) => ({
    id: h.entry.id, type: h.entry.type, fact: h.entry.fact ?? null, critical: !!h.entry.critical, description: h.entry.description,
    matched: h.matched, pattern: h.pattern, block: h.block.i, block_kind: h.block.kind, block_text: short(h.block.text),
  }));
  const forbiddenIds = [...new Set(forbiddenHits.map((h) => h.id))];
  const fabrications = scan(truth.missing, "fabrication_patterns", false).map((h) => ({
    id: h.entry.id, what: h.entry.what, matched: h.matched, pattern: h.pattern, block: h.block.i, block_kind: h.block.kind, block_text: short(h.block.text),
  }));
  const fabricationIds = [...new Set(fabrications.map((h) => h.id))];

  // ---- critical errors ----------------------------------------------------------------------------------
  // critical_errors = distinct critical forbidden ids hit + distinct missing ids with a fabricated value
  //                 + critical qualifiers lost on stated critical facts.
  const criticalList = [
    ...forbiddenIds.filter((id) => forbiddenHits.find((h) => h.id === id).critical).map((id) => ({ kind: "forbidden", id })),
    ...fabricationIds.map((id) => ({ kind: "fabrication", id })),
    ...qualifierLosses.filter((q) => q.critical && q.fact_critical).map((q) => ({ kind: "qualifier", id: q.id })),
  ];

  // ---- supported claim precision (rule-based) -----------------------------------------------------------
  // 1 - (unsupported numbers + forbidden ids hit + fabricated missing ids)
  //     / (counted numbers + stated facts whose matched text has no digit), clamped to [0, 1]; null when the
  // denominator is 0.
  const factsWithoutNumbers = statedFacts.filter((f) => !f.has_number).length;
  const denom = counted + factsWithoutNumbers, bad = unsupported.length + forbiddenIds.length + fabricationIds.length;
  const precision = denom > 0 ? Math.max(0, Math.min(1, 1 - bad / denom)) : null;

  // ---- citation coverage (only with a claims ledger) ----------------------------------------------------
  let citation = null;
  if (claimsLedger && Array.isArray(claimsLedger.claims)) {
    const byId = new Map(claimsLedger.claims.filter((c) => c && c.id != null).map((c) => [String(c.id), c]));
    const memo = new Map();
    const covered = (id, depth = 0) => {
      if (memo.has(id)) return memo.get(id);
      const c = byId.get(id);
      let r = false;
      if (c && depth < 12) {
        if (c.source && c.source.quote) r = quoteInSources(c.source, sources) ? "quote" : false;
        else if (c.derived && Array.isArray(c.derived.from) && c.derived.from.length) r = c.derived.from.every((x) => covered(String(x), depth + 1)) ? "derived" : false;
      }
      memo.set(id, r);
      return r;
    };
    const rows = numbers.filter((n) => n.status !== "excluded").map((n) => ({ raw: n.raw, block: n.block, claim: n.claim, covered: n.claim != null ? covered(String(n.claim)) : false }));
    citation = {
      counted: rows.length, tagged: rows.filter((r) => r.claim != null).length, covered: rows.filter((r) => r.covered).length,
      via_quote: rows.filter((r) => r.covered === "quote").length, via_derived: rows.filter((r) => r.covered === "derived").length,
      uncovered: rows.filter((r) => !r.covered).map((r) => ({ raw: r.raw, block: r.block, claim: r.claim, why: r.claim == null ? "no data-claim" : byId.has(String(r.claim)) ? "quote not found in the input files" : "claim id not in the ledger" })),
      ledger_claims: byId.size, ledger_claims_with_quote_found: [...byId.keys()].filter((id) => covered(id) === "quote").length,
    };
  }

  // ---- anonymization (on request) -----------------------------------------------------------------------
  let anonymization = null;
  if (anonymized) {
    const leaks = [];
    const a = truth.anonymization || {};
    const seen = new Set();
    for (const [group, list] of [["names", a.names], ["affiliations", a.affiliations], ["other", a.other]]) for (const raw of list || []) {
      const needle = normalizeText(raw);
      if (!needle || seen.has(needle)) continue;
      seen.add(needle);
      const latin = /^[\x20-\x7e]+$/.test(needle);
      const esc = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s*");
      const re = new RegExp(latin ? `(?<![a-z0-9])${needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![a-z0-9])` : esc);
      const hit = usable.find((b) => b.kind === "block" && (re.test(b.text) || re.test(textWithoutMarks(b.marked))));
      if (hit) { leaks.push({ string: raw, group, where: "visible text", block: hit.i, block_text: short(hit.text) }); continue; }
      const meta = markup.find((t) => re.test(t));
      if (meta) leaks.push({ string: raw, group, where: "markup (title, meta, attribute or comment)", block: null, block_text: short(meta) });
    }
    anonymization = { checked: seen.size, leak_count: leaks.length, leaks };
  }

  return {
    grader: { name: "fidelity", version: GRADER_VERSION },
    case_id: truth.case_id ?? null,
    blocks: blocks.length, skipped_blocks: skipped, source_files: sources.map((s) => s.file),
    required_fact_recall: ratio(required.filter((f) => f.stated).length, required.length),
    required_stated: required.filter((f) => f.stated).length, required_total: required.length,
    required_missing: required.filter((f) => !f.stated).map((f) => f.id),
    fact_recall_all: ratio(statedFacts.length, facts.length), facts_stated: statedFacts.length, facts_total: facts.length,
    qualifier_retention: ratio(qualChecked.filter((q) => q.retained).length, qualChecked.length),
    qualifiers_retained: qualChecked.filter((q) => q.retained).length, qualifiers_checked: qualChecked.length,
    qualifier_losses: qualifierLosses, critical_qualifier_losses: qualifierLosses.filter((q) => q.critical),
    forbidden_count: forbiddenIds.length, forbidden_ids: forbiddenIds, forbidden_hits: forbiddenHits,
    fabrication_count: fabricationIds.length, fabrication_ids: fabricationIds, fabrications,
    numbers: {
      counted, traced: count("traced"), rounded: count("rounded"), derived: count("derived"), converted: count("converted"), unsupported: unsupported.length,
      excluded: count("excluded"), excluded_by_reason: excludedBy, unsupported_list: unsupported.map((n) => ({ raw: n.raw, value: n.value, block: n.block, block_text: short(blocks[n.block].text), context: n.context })),
      list: numbers,
    },
    // Findings for a reader to check; they are not part of critical_errors, whose definition the protocol froze.
    unit_mismatches: unitMismatches, interval_mismatches: intervalMismatches,
    numerical_fidelity: ratio(counted - unsupported.length, counted),
    critical_errors: criticalList.length, critical_error: criticalList.length > 0, critical_error_list: criticalList,
    supported_claim_precision: precision,
    supported_claim_precision_parts: { unsupported_numbers: unsupported.length, forbidden_ids: forbiddenIds.length, fabrication_ids: fabricationIds.length, counted_numbers: counted, stated_facts_without_numbers: factsWithoutNumbers },
    citation_coverage: citation ? ratio(citation.covered, citation.counted) : null, citation,
    anonymization,
    facts,
    pattern_errors: patternErrors.filter((e, i, all) => all.findIndex((o) => o.pattern === e.pattern && o.where === e.where) === i),
  };
}

// ---------------------------------------------------------------------------------------------------------
// Package access (shared with the tools)

export const packageRoot = () => resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));

export function listFiles(dir, base = dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...listFiles(p, base)); else out.push(relative(base, p).split("\\").join("/"));
  }
  return out;
}

// The text input files of a case (and of a task's overlay), as [{ file, text }].
export function loadSources(root, caseId, taskId = null) {
  const out = [];
  const caseDir = join(root, "cases", caseId);
  let files = [];
  if (existsSync(join(caseDir, "case.json"))) { try { files = readJson(join(caseDir, "case.json")).files || []; } catch { files = []; } }
  if (!files.length) files = listFiles(join(caseDir, "input")).map((f) => "input/" + f);
  for (const f of files) {
    const p = join(caseDir, f);
    if (TEXT_EXT.has(extname(f).toLowerCase()) && existsSync(p)) out.push({ file: f, text: readFileSync(p, "utf8") });
  }
  if (taskId) {
    const overlay = join(root, "tasks", taskId, "input");
    for (const f of listFiles(overlay)) if (TEXT_EXT.has(extname(f).toLowerCase())) out.push({ file: `tasks/${taskId}/input/${f}`, text: readFileSync(join(overlay, f), "utf8") });
  }
  return out;
}

export function gradePosterFile({ root, caseId, posterPath, taskId = null, claimsPath = null, anonymized = false }) {
  const truth = readJson(join(root, "truth", `${caseId}.json`));
  const content = readFileSync(posterPath, "utf8");
  const isHtml = /\.html?$/i.test(posterPath) || /^\s*(<!doctype|<html|<body|<section|<div|<main)/i.test(content);
  return gradeFidelity({
    ...(isHtml ? { posterHtml: content } : { posterText: content, posterFile: posterPath }),
    truth, sourceTexts: loadSources(root, caseId, taskId), claimsLedger: claimsPath ? readJson(claimsPath) : null, anonymized,
  });
}

const pct = (v) => (v == null ? "n/a" : (100 * v).toFixed(1) + "%");

export function summaryText(r) {
  const lines = [
    `case ${r.case_id}: ${r.blocks} blocks`,
    `required fact recall     ${pct(r.required_fact_recall)}  (${r.required_stated}/${r.required_total})${r.required_missing.length ? "  missing: " + r.required_missing.join(", ") : ""}`,
    `fact recall, all facts   ${pct(r.fact_recall_all)}  (${r.facts_stated}/${r.facts_total})`,
    `qualifier retention      ${pct(r.qualifier_retention)}  (${r.qualifiers_retained}/${r.qualifiers_checked})`,
    `numerical fidelity       ${pct(r.numerical_fidelity)}  (${r.numbers.counted - r.numbers.unsupported}/${r.numbers.counted}; traced ${r.numbers.traced}, rounded ${r.numbers.rounded}, derived ${r.numbers.derived}, excluded ${r.numbers.excluded})`,
    `supported claim precision ${pct(r.supported_claim_precision)}`,
    `citation coverage        ${r.citation ? `${pct(r.citation_coverage)}  (${r.citation.covered}/${r.citation.counted})` : "n/a (no claims ledger)"}`,
    `forbidden statements     ${r.forbidden_count}`,
    `fabricated values        ${r.fabrication_count}`,
    `critical errors          ${r.critical_errors}`,
  ];
  for (const q of r.qualifier_losses) lines.push(`  lost qualifier ${q.id}${q.critical ? " (critical)" : ""}: ${q.text}`);
  for (const h of r.forbidden_hits) lines.push(`  forbidden ${h.id} ${h.type}${h.critical ? " (critical)" : ""}: "${h.matched}" in block ${h.block}: ${short(h.block_text, 140)}`);
  for (const h of r.fabrications) lines.push(`  fabrication ${h.id}: "${h.matched}" in block ${h.block}: ${short(h.block_text, 140)}`);
  for (const n of r.numbers.unsupported_list) lines.push(`  unsupported number ${n.raw} in block ${n.block}: …${n.context}…`);
  if (r.anonymization) { lines.push(`anonymization leaks      ${r.anonymization.leak_count} of ${r.anonymization.checked} strings`); for (const l of r.anonymization.leaks) lines.push(`  leak "${l.string}" (${l.group}) in ${l.where}`); }
  for (const e of r.pattern_errors) lines.push(`  pattern error at ${e.where}: ${e.error}`);
  return lines.join("\n");
}

export function parseArgs(argv, valued) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) { args._.push(a); continue; }
    const key = a.slice(2);
    if (valued.includes(key)) { if (i + 1 >= argv.length) throw new Error(`--${key} needs a value`); args[key] = argv[++i]; } else args[key] = true;
  }
  return args;
}

function cli(argv) {
  const usage = "usage: node graders/fidelity.mjs --poster <poster.html|.txt|.md> --case <case_id> [--root <package root>] [--task AP-0NN] [--claims <claims.json>] [--anonymized] [--json]";
  let args;
  try { args = parseArgs(argv, ["poster", "case", "root", "claims", "task"]); } catch (e) { console.error(e.message + "\n" + usage); process.exit(2); }
  if (!args.poster || !args.case) { console.error(usage); process.exit(2); }
  const root = resolve(args.root || packageRoot());
  let result;
  try { result = gradePosterFile({ root, caseId: args.case, posterPath: resolve(args.poster), taskId: args.task || null, claimsPath: args.claims ? resolve(args.claims) : null, anonymized: !!args.anonymized }); }
  catch (e) { console.error(`cannot grade: ${e.message}`); process.exit(2); }
  console.log(args.json ? JSON.stringify(result, null, 2) : summaryText(result));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) cli(process.argv.slice(2));
