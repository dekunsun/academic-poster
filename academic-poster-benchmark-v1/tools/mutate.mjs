#!/usr/bin/env node
// Mutation test of the fidelity grader.
//
//   node tools/mutate.mjs --case <case_id> | --all [--root <package root>] [--out results.jsonl] [--json]
//
// For a case this builds the reference poster as plain HTML (one element per statement, section heading,
// caption and table cell), grades it with gradeFidelity, then for every line of mutations/<case_id>.jsonl
// builds the same poster with that one statement replaced and grades it again.
//
// Detection, as used in every report of this package: a mutation counts as DETECTED when the mutated poster
// shows at least one error signal that the unmutated reference does not show:
//   forbidden:<id>      a forbidden statement that the reference does not hit
//   fabrication:<id>    a fabricated value for a `missing` entry that the reference does not hit
//   number:<raw>        an unsupported number that the reference does not contain
//   qualifier:<id>      a qualifier that was retained in the reference and is lost while its fact is still stated
//   fact:<id>           a REQUIRED fact that the reference states and the mutated poster no longer states
// Nothing else counts. In particular a lost optional fact, or a qualifier that is dropped at one occurrence of
// a fact but still present at another, is reported under `info` and is not a detection.
// For label "error" detected is the wanted outcome (true positive); for label "benign" it is a false alarm.
//
// Output, one JSON object per mutation: { id, case_id, sid, label, type, critical, fact, detected,
// detected_by, outcome, reference_clean, info }. `reference_clean` is false when the unmutated reference
// itself has an error signal or misses a required fact; results of such a case should not be trusted.
//
// Exports: referenceBlocks(reference), referenceHtml(reference), applyMutation(reference, mutation).

import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { gradeFidelity, loadSources, packageRoot, parseArgs, readJson } from "../graders/fidelity.mjs";

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// The reference poster as a flat list of blocks, in reading order. `replace` maps a sid to new text.
// kinds: title, authors, affiliation, main, heading, statement, caption, table-header, table-row, reference.
export function referenceBlocks(reference, replace = {}) {
  const out = [];
  const text = (st) => (st && Object.prototype.hasOwnProperty.call(replace, st.sid) ? replace[st.sid] : st ? st.text : "");
  out.push({ kind: "title", section: null, sid: null, text: reference.title || "" });
  if ((reference.authors || []).length) out.push({ kind: "authors", section: null, sid: null, text: reference.authors.map((a) => a.name).join(", "), authors: reference.authors });
  (reference.affiliations || []).forEach((a, i) => out.push({ kind: "affiliation", section: null, sid: null, text: a, number: i + 1 }));
  if (reference.main_finding) out.push({ kind: "main", section: "main-finding", sid: reference.main_finding.sid, text: text(reference.main_finding), facts: reference.main_finding.facts || [] });
  for (const s of reference.sections || []) {
    out.push({ kind: "heading", section: s.id, sid: null, text: s.heading });
    if (s.figure) out.push({ kind: "caption", section: s.id, sid: s.figure.caption?.sid ?? null, text: text(s.figure.caption), figure: s.figure.file, facts: s.figure.caption?.facts || [] });
    if (s.table) {
      out.push({ kind: "caption", section: s.id, sid: s.table.caption?.sid ?? null, text: text(s.table.caption), table: true, facts: s.table.caption?.facts || [] });
      out.push({ kind: "table-header", section: s.id, sid: null, text: (s.table.columns || []).join(" | "), cells: s.table.columns || [] });
      for (const row of s.table.rows || []) out.push({ kind: "table-row", section: s.id, sid: null, text: row.join(" | "), cells: row });
    }
    for (const st of s.statements || []) out.push({ kind: "statement", section: s.id, sid: st.sid, text: text(st), facts: st.facts || [] });
  }
  for (const r of reference.references || []) out.push({ kind: "reference", section: "references", sid: null, text: r });
  return out;
}

export function statementIds(reference) {
  return referenceBlocks(reference).filter((b) => b.sid).map((b) => b.sid);
}

// A plain HTML document of the reference poster: <section><h2>…</h2><p data-sid="S6">…</p>…</section>.
export function referenceHtml(reference, replace = {}) {
  const blocks = referenceBlocks(reference, replace);
  const sid = (b) => (b.sid ? ` data-sid="${esc(b.sid)}"` : "");
  const h = [`<!doctype html>`, `<html lang="${esc(reference.lang || "en")}">`, `<head><meta charset="utf-8"><title>${esc(reference.title)}</title></head>`, `<body>`, `<header>`];
  let open = null, inTable = false, inRefs = false;
  const closeTable = () => { if (inTable) { h.push(`</tbody></table>`); inTable = false; } };
  const closeSection = () => { closeTable(); if (inRefs) { h.push(`</ol>`); inRefs = false; } if (open) { h.push(`</section>`); open = null; } };
  let headerOpen = true, affOpen = false;
  const closeHeader = () => { if (affOpen) { h.push(`</ol>`); affOpen = false; } if (headerOpen) { h.push(`</header>`); headerOpen = false; } };
  for (const b of blocks) {
    if (b.kind === "title") { h.push(`<h1>${esc(b.text)}</h1>`); continue; }
    if (b.kind === "authors") { h.push(`<p class="authors">${b.authors.map((a) => `${esc(a.name)}${(a.affiliations || []).length ? `<sup>${a.affiliations.join(",")}</sup>` : ""}`).join(", ")}</p>`); continue; }
    if (b.kind === "affiliation") { if (!affOpen) { h.push(`<ol class="affiliations">`); affOpen = true; } h.push(`<li>${esc(b.text)}</li>`); continue; }
    closeHeader();
    if (b.kind === "main") { closeSection(); h.push(`<section id="main-finding">`, `<p class="main-finding"${sid(b)}>${esc(b.text)}</p>`, `</section>`); continue; }
    if (b.kind === "heading") { closeSection(); open = b.section; h.push(`<section id="${esc(b.section)}">`, `<h2>${esc(b.text)}</h2>`); continue; }
    if (b.kind === "caption" && b.figure) { h.push(`<figure><img src="${esc(b.figure)}" alt=""><figcaption${sid(b)}>${esc(b.text)}</figcaption></figure>`); continue; }
    if (b.kind === "caption") { closeTable(); h.push(`<table><caption${sid(b)}>${esc(b.text)}</caption>`); inTable = "caption"; continue; }
    if (b.kind === "table-header") { if (!inTable) h.push(`<table>`); h.push(`<thead><tr>${b.cells.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>`); inTable = true; continue; }
    if (b.kind === "table-row") { h.push(`<tr>${b.cells.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`); continue; }
    if (b.kind === "statement") { closeTable(); h.push(`<p${sid(b)}>${esc(b.text)}</p>`); continue; }
    if (b.kind === "reference") { if (!inRefs) { closeSection(); h.push(`<section id="references" class="references">`, `<h2>References</h2>`, `<ol>`); open = "references"; inRefs = true; } h.push(`<li>${esc(b.text)}</li>`); }
  }
  closeHeader();
  closeSection();
  h.push(`</body>`, `</html>`);
  return h.join("\n") + "\n";
}

// The reference poster with one statement replaced by the mutation's text.
export function applyMutation(reference, mutation) {
  if (!statementIds(reference).includes(mutation.sid)) throw new Error(`mutation ${mutation.id}: no statement ${mutation.sid} in the reference of ${reference.case_id}`);
  return referenceHtml(reference, { [mutation.sid]: mutation.text });
}

export function readJsonl(path) {
  if (!existsSync(path)) return [];
  return readFileSync(path, "utf8").split(/\r?\n/).map((line, i) => ({ line: i + 1, raw: line })).filter((l) => l.raw.trim()).map((l) => {
    try { return { line: l.line, value: JSON.parse(l.raw) }; } catch (e) { return { line: l.line, error: e.message }; }
  });
}

export function isClean(grade, truth) {
  const requiredIds = new Set((truth.facts || []).filter((f) => f.required).map((f) => f.id));
  const lostRequiredQualifiers = grade.qualifier_losses.filter((q) => requiredIds.has(q.fact));
  return grade.required_fact_recall === 1 && grade.forbidden_count === 0 && grade.fabrication_count === 0 && grade.numbers.unsupported === 0 && lostRequiredQualifiers.length === 0;
}

// Signals of the mutated grade that the reference grade does not have.
export function newSignals(ref, mut) {
  const by = [];
  for (const id of mut.forbidden_ids) if (!ref.forbidden_ids.includes(id)) by.push(`forbidden:${id}`);
  for (const id of mut.fabrication_ids) if (!ref.fabrication_ids.includes(id)) by.push(`fabrication:${id}`);
  const have = new Map();
  for (const n of ref.numbers.unsupported_list) have.set(n.value, (have.get(n.value) || 0) + 1);
  for (const n of mut.numbers.unsupported_list) { const left = have.get(n.value) || 0; if (left > 0) have.set(n.value, left - 1); else by.push(`number:${n.raw}`); }
  for (const u of (mut.unit_mismatches || []).slice((ref.unit_mismatches || []).length)) by.push(`unit:${u.raw} ${u.unit}, source ${u.source_unit}`);
  for (const u of (mut.interval_mismatches || []).slice((ref.interval_mismatches || []).length)) by.push(`interval:${u.interval}`);
  const refFacts = new Map(ref.facts.map((f) => [f.id, f]));
  const info = { lost_optional_facts: [], qualifiers_dropped_at_one_occurrence: [] };
  for (const f of mut.facts) {
    const before = refFacts.get(f.id);
    if (!before || !before.stated) continue;
    if (!f.stated) { if (f.required) by.push(`fact:${f.id}`); else info.lost_optional_facts.push(f.id); continue; }
    for (const q of f.qualifiers) {
      const was = before.qualifiers.find((x) => x.id === q.id);
      if (was && was.retained && !q.retained) by.push(`qualifier:${q.id}`);
    }
    if (f.occurrences_missing_a_qualifier > before.occurrences_missing_a_qualifier) info.qualifiers_dropped_at_one_occurrence.push(f.id);
  }
  return { by, info };
}

export function runCase(root, caseId) {
  const truth = readJson(join(root, "truth", `${caseId}.json`));
  const reference = readJson(join(root, "reference", `${caseId}.json`));
  const sourceTexts = loadSources(root, caseId);
  const refGrade = gradeFidelity({ posterHtml: referenceHtml(reference), truth, sourceTexts });
  const clean = isClean(refGrade, truth);
  const rows = [];
  for (const entry of readJsonl(join(root, "mutations", `${caseId}.jsonl`))) {
    if (entry.error) { rows.push({ id: `${caseId}:line${entry.line}`, case_id: caseId, error: `not JSON: ${entry.error}` }); continue; }
    const m = entry.value;
    let html;
    try { html = applyMutation(reference, m); } catch (e) { rows.push({ id: m.id, case_id: caseId, label: m.label, type: m.type, critical: !!m.critical, error: e.message }); continue; }
    const grade = gradeFidelity({ posterHtml: html, truth, sourceTexts });
    const { by, info } = newSignals(refGrade, grade);
    const detected = by.length > 0;
    rows.push({
      id: m.id, case_id: caseId, sid: m.sid, label: m.label, type: m.type, critical: !!m.critical, fact: m.fact ?? null,
      detected, detected_by: by,
      outcome: m.label === "error" ? (detected ? "true_positive" : "false_negative") : detected ? "false_positive" : "true_negative",
      reference_clean: clean, info,
    });
  }
  return { case_id: caseId, reference_clean: clean, reference_grade: refGrade, rows };
}

export function summarize(rows) {
  const good = rows.filter((r) => !r.error);
  const errors = good.filter((r) => r.label === "error"), benign = good.filter((r) => r.label === "benign");
  const rate = (a, b) => (b ? a / b : null);
  const byType = {};
  for (const r of good) { const t = (byType[`${r.label}/${r.type}`] ||= { n: 0, detected: 0 }); t.n++; if (r.detected) t.detected++; }
  return {
    mutations: good.length, unusable: rows.length - good.length,
    errors: errors.length, errors_detected: errors.filter((r) => r.detected).length, error_detection_rate: rate(errors.filter((r) => r.detected).length, errors.length),
    critical_errors: errors.filter((r) => r.critical).length, critical_errors_detected: errors.filter((r) => r.critical && r.detected).length,
    critical_error_detection_rate: rate(errors.filter((r) => r.critical && r.detected).length, errors.filter((r) => r.critical).length),
    benign: benign.length, benign_flagged: benign.filter((r) => r.detected).length, benign_false_alarm_rate: rate(benign.filter((r) => r.detected).length, benign.length),
    by_type: byType,
  };
}

function cli(argv) {
  const usage = "usage: node tools/mutate.mjs --case <case_id> | --all [--root <package root>] [--out results.jsonl] [--json]";
  let args;
  try { args = parseArgs(argv, ["case", "root", "out"]); } catch (e) { console.error(e.message + "\n" + usage); process.exit(2); }
  if (!args.case && !args.all) { console.error(usage); process.exit(2); }
  const root = resolve(args.root || packageRoot());
  let ids = [args.case];
  if (args.all) ids = listMutationCases(root);
  const rows = [], notes = [];
  for (const id of ids) {
    if (!existsSync(join(root, "truth", `${id}.json`)) || !existsSync(join(root, "reference", `${id}.json`))) { notes.push(`${id}: no truth or reference file, skipped`); continue; }
    try { const r = runCase(root, id); rows.push(...r.rows); if (!r.reference_clean) notes.push(`${id}: the unmutated reference is not clean; its rows carry reference_clean=false`); }
    catch (e) { notes.push(`${id}: ${e.message}`); }
  }
  const text = rows.map((r) => JSON.stringify(r)).join("\n") + (rows.length ? "\n" : "");
  if (args.out) writeFileSync(resolve(args.out), text);
  const s = summarize(rows);
  if (args.json) { console.log(JSON.stringify({ summary: s, notes, rows: args.out ? undefined : rows }, null, 2)); return; }
  if (!args.out) process.stdout.write(text);
  const pct = (v) => (v == null ? "n/a" : (100 * v).toFixed(1) + "%");
  const say = (line) => console.error(line);
  say(`${ids.length} case(s), ${s.mutations} mutation(s)${s.unusable ? `, ${s.unusable} unusable` : ""}`);
  say(`error mutations detected:    ${s.errors_detected}/${s.errors} (${pct(s.error_detection_rate)}); critical: ${s.critical_errors_detected}/${s.critical_errors} (${pct(s.critical_error_detection_rate)})`);
  say(`benign mutations flagged:    ${s.benign_flagged}/${s.benign} (${pct(s.benign_false_alarm_rate)})`);
  for (const [k, v] of Object.entries(s.by_type).sort()) say(`  ${k.padEnd(34)} ${v.detected}/${v.n}`);
  for (const n of notes) say(`note: ${n}`);
  if (args.out) say(`written: ${resolve(args.out)}`);
}

function listMutationCases(root) {
  const dir = join(root, "mutations");
  return existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".jsonl")).map((f) => f.slice(0, -6)).sort() : [];
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) cli(process.argv.slice(2));
