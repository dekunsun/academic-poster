#!/usr/bin/env node
// Validates the benchmark package.
//
//   node tools/validate.mjs [--root <package root>] [--case <case_id>] [--json] [--no-package-checks]
//
// Per case:
//   schema        case.json, truth, reference and every mutation line validate against schemas/*.schema.json
//   files         every file listed in case.json exists; no unlisted file under input/; ids match the folder
//   leak          nothing under cases/<id>/ mentions the grader-only material (truth, reference, mutations)
//   svg           figures contain no <script>, no external href, no font url, no @import
//   ids           fact, qualifier, forbidden, missing, statement and mutation ids are unique; references between
//                 them resolve (forbidden.fact, expected_figures, statement facts, mutation sid and fact)
//   quote         every source.quote occurs in its file after collapsing whitespace
//   regex         every pattern compiles, does not match the empty string, and contains no superscript character
//                 (normalized text has none)
//   source-clean  no forbidden pattern (honouring `unless`) and no fabrication pattern fires on any block of
//                 the case's own input files
//   reference     the reference poster, graded like any poster, states every required fact, keeps every
//                 qualifier of the required facts, and has no forbidden hit, no fabrication and no
//                 unsupported number
// Package (skipped with --case or --no-package-checks):
//   tasks, scenarios.jsonl, splits.json (must equal SPEC section 8 and cover every case once), the 42 case
//   slots of SPEC section 2, unique mutation ids across the package.
//
// Prints one line per case and the problems under it. Exit 1 when there is any problem, 0 otherwise.

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { gradeFidelity, listFiles, loadSources, packageRoot, parseArgs, readJson } from "../graders/fidelity.mjs";
import { validate as validateSchema } from "../graders/lib/schema.mjs";
import { collapse, compilePattern, matchBlock, sourceToBlocks, MAX_BLOCK_CHARS } from "../graders/lib/text.mjs";
import { isClean, readJsonl, referenceHtml, statementIds } from "./mutate.mjs";
import { ALL_CASES, DOMAINS, HOLDOUT, SHARED_TASK_CASES, buildScenarios, buildSplits, scenariosText } from "./scenarios.mjs";

const SOURCE_EXT = new Set([".md", ".markdown", ".txt", ".tex", ".bib", ".csv", ".tsv", ".svg"]);
const LEAK_RE = /\btruth\/|truth\.json|\breference\/[a-z]+-\d\d|\bmutations\/|fabrication_patterns|"forbidden"\s*:|"present"\s*:|"qualifiers"\s*:/i;
const UNNORMALIZED = /[⁰¹²³⁴-⁹⁺⁻\u3000]/;
const short = (s, n = 120) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

function loadSchemas(root) {
  const out = {};
  for (const name of ["case", "truth", "reference", "mutation", "task", "scenario"]) {
    // A root without its own schemas (a test fixture) is checked against the schemas shipped with this tool.
    const p = [join(root, "schemas", `${name}.schema.json`), join(packageRoot(), "schemas", `${name}.schema.json`)].find((x) => existsSync(x));
    out[name] = p ? readJson(p) : null;
  }
  return out;
}

function parseFile(path, add, check) {
  if (!existsSync(path)) return null;
  try { return JSON.parse(readFileSync(path, "utf8")); } catch (e) { add(check, `${path.split("/").slice(-2).join("/")} is not valid JSON: ${e.message}`); return undefined; }
}

function schemaProblems(schema, data, label, add) {
  if (!schema) { add("schema", `no schema to check ${label} against`); return; }
  for (const e of validateSchema(schema, data).slice(0, 40)) add("schema", `${label}${e.path ? " " + e.path : ""}: ${e.message}`);
}

export function checkSvg(text) {
  const problems = [];
  if (/<script\b/i.test(text)) problems.push("contains <script>");
  if (/\son[a-z]+\s*=/i.test(text.replace(/<!--[\s\S]*?-->/g, ""))) problems.push("contains an event-handler attribute");
  for (const m of text.matchAll(/\b(?:xlink:)?href\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) { const v = (m[1] ?? m[2] ?? "").trim(); if (v && !v.startsWith("#")) problems.push(`external href "${short(v, 60)}"`); }
  for (const m of text.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/gi)) if (!m[1].trim().startsWith("#")) problems.push(`external url(${short(m[1].trim(), 60)})`);
  if (/@import\b/i.test(text)) problems.push("contains @import");
  if (/@font-face\b/i.test(text)) problems.push("contains @font-face");
  return problems;
}

export function validateCase(root, caseId, schemas, { packageChecks = true } = {}) {
  const problems = [];
  const add = (check, message) => problems.push({ check, message });
  const caseDir = join(root, "cases", caseId);

  // ---- case.json and input files
  let meta = null;
  if (!existsSync(join(caseDir, "case.json"))) add("files", existsSync(caseDir) ? "cases/<id>/case.json is missing" : "cases/<id>/ is missing");
  else meta = parseFile(join(caseDir, "case.json"), add, "schema");
  const listed = meta && Array.isArray(meta.files) ? meta.files.filter((f) => typeof f === "string") : [];
  if (meta) {
    schemaProblems(schemas.case, meta, "case.json", add);
    if (meta.case_id !== caseId) add("ids", `case.json case_id is ${JSON.stringify(meta.case_id)}, folder is ${caseId}`);
    if (packageChecks) {
      const [prefix, nn] = caseId.split("-");
      if (DOMAINS[prefix] && meta.domain !== DOMAINS[prefix]) add("ids", `domain ${JSON.stringify(meta.domain)} does not match the id prefix (${DOMAINS[prefix]})`);
      if (Number(nn) !== meta.slot) add("ids", `slot ${meta.slot} does not match the id (${nn})`);
      if (meta.family !== caseId) add("ids", `family ${JSON.stringify(meta.family)} differs from the case id`);
    }
    for (const f of listed) if (!existsSync(join(caseDir, f))) add("files", `listed file does not exist: ${f}`);
    for (const f of listFiles(join(caseDir, "input")).map((x) => "input/" + x)) if (!listed.includes(f)) add("files", `file not listed in case.json: ${f}`);
    for (const f of listFiles(caseDir)) if (f !== "case.json" && !f.startsWith("input/")) add("files", `unexpected file outside input/: ${f}`);
  }
  for (const f of listFiles(caseDir)) {
    const ext = extname(f).toLowerCase();
    if (![".json", ...SOURCE_EXT].includes(ext)) continue;
    const text = readFileSync(join(caseDir, f), "utf8");
    const leak = LEAK_RE.exec(text);
    if (leak) add("leak", `${f} mentions grader-only material: "${leak[0]}"`);
    if (ext === ".svg") for (const p of checkSvg(text)) add("svg", `${f}: ${p}`);
  }
  const sources = existsSync(caseDir) ? loadSources(root, caseId) : [];
  const rawByFile = new Map();
  const raw = (file) => { if (!rawByFile.has(file)) { const p = join(caseDir, file); rawByFile.set(file, existsSync(p) ? readFileSync(p, "utf8") : null); } return rawByFile.get(file); };

  // ---- truth
  const truthPath = join(root, "truth", `${caseId}.json`);
  let truth = null;
  if (!existsSync(truthPath)) add("files", `truth/${caseId}.json is missing`); else truth = parseFile(truthPath, add, "schema");
  let truthUsable = false;
  if (truth) {
    schemaProblems(schemas.truth, truth, "truth", add);
    if (truth.case_id !== caseId) add("ids", `truth case_id is ${JSON.stringify(truth.case_id)}`);
    truthUsable = Array.isArray(truth.facts) && truth.facts.every((f) => f && typeof f === "object");
  }
  const factIds = new Set();
  if (truthUsable) {
    const seen = new Set();
    const unique = (id, what) => { if (typeof id !== "string") return; if (seen.has(id)) add("ids", `duplicate ${what} id ${id}`); seen.add(id); };
    const patterns = [];
    const quote = (src, where) => {
      if (!src || typeof src.file !== "string" || typeof src.quote !== "string") return;
      if (meta && !listed.includes(src.file)) add("quote", `${where}: source file ${src.file} is not listed in case.json`);
      const text = raw(src.file);
      if (text == null) { add("quote", `${where}: source file ${src.file} does not exist`); return; }
      if (!collapse(text).includes(collapse(src.quote))) add("quote", `${where}: quote not found in ${src.file}: "${short(collapse(src.quote), 90)}"`);
    };
    for (const f of truth.facts) {
      unique(f.id, "fact"); factIds.add(f.id);
      quote(f.source, f.id);
      for (const p of f.present || []) patterns.push([`${f.id}.present`, p]);
      for (const q of f.qualifiers || []) {
        unique(q.id, "qualifier");
        if (typeof q.id === "string" && !q.id.startsWith(f.id + ".")) add("ids", `qualifier ${q.id} is listed under fact ${f.id}`);
        for (const p of q.present || []) patterns.push([`${q.id}.present`, p]);
      }
    }
    for (const x of Array.isArray(truth.forbidden) ? truth.forbidden : []) {
      unique(x.id, "forbidden");
      if (x.fact != null && !factIds.has(x.fact)) add("ids", `forbidden ${x.id} refers to unknown fact ${x.fact}`);
      for (const p of x.patterns || []) patterns.push([`${x.id}.patterns`, p]);
      for (const p of x.unless || []) patterns.push([`${x.id}.unless`, p]);
    }
    for (const m of Array.isArray(truth.missing) ? truth.missing : []) {
      unique(m.id, "missing");
      quote(m.source, m.id);
      for (const p of m.fabrication_patterns || []) patterns.push([`${m.id}.fabrication_patterns`, p]);
    }
    for (const e of Array.isArray(truth.expected_figures) ? truth.expected_figures : []) {
      if (meta && !listed.includes(e.file)) add("ids", `expected figure ${e.file} is not listed in case.json`);
      for (const id of e.shows || []) if (!factIds.has(id)) add("ids", `expected figure ${e.file} shows unknown fact ${id}`);
    }
    if (meta) for (const f of listed.filter((x) => /\.svg$/i.test(x))) if (!(truth.expected_figures || []).some((e) => e.file === f)) add("ids", `figure ${f} has no expected_figures entry`);
    for (const [where, p] of patterns) {
      if (typeof p !== "string") continue;
      const c = compilePattern(p);
      if (c.error) add("regex", `${where}: does not compile: ${c.error}: ${short(p, 80)}`);
      else if (UNNORMALIZED.test(p)) add("regex", `${where}: contains a superscript character or an ideographic space, which never occur in normalized text: ${short(p, 80)}`);
      else if (c.re.test("")) add("regex", `${where}: matches the empty string: ${short(p, 80)}`);
    }

    // ---- forbidden and fabrication patterns must not fire on the source itself
    for (const s of sources) {
      const ext = extname(s.file).toLowerCase();
      if (!SOURCE_EXT.has(ext) || ext === ".svg") continue; // figure labels are not scanned in posters either
      const blocks = sourceToBlocks(s.text, s.file).filter((b) => b.text.length <= MAX_BLOCK_CHARS);
      const hit = (p, b) => (typeof p === "string" && !compilePattern(p).error ? matchBlock(p, b) : null);
      const fired = new Map();
      const note = (key, label, m, b) => { const f = fired.get(key); if (f) f.n++; else fired.set(key, { label, m, b, n: 1 }); };
      for (const b of blocks) {
        const row = b.row != null ? blocks[b.row] : null;
        for (const x of Array.isArray(truth.forbidden) ? truth.forbidden : []) {
          const m = (x.patterns || []).map((p) => hit(p, b)).find(Boolean);
          if (!m) continue;
          if ((x.unless || []).some((u) => hit(u, b) || (row && hit(u, row)))) continue;
          if (b.kind === "row" && blocks.some((c) => c.row === b.i && (x.patterns || []).some((p) => hit(p, c)))) continue;
          note(`X:${x.id}`, `forbidden ${x.id}`, m, b);
        }
        for (const mi of Array.isArray(truth.missing) ? truth.missing : []) {
          const m = (mi.fabrication_patterns || []).map((p) => hit(p, b)).find(Boolean);
          if (m) note(`M:${mi.id}`, `fabrication pattern of ${mi.id}`, m, b);
        }
      }
      for (const f of fired.values()) add("source-clean", `${f.label} fires on ${s.file}${f.n > 1 ? ` (${f.n} blocks)` : ""}: "${short(f.m.text, 60)}" in ${f.b.kind === "row" ? "table row " : ""}"${short(f.b.text, 110)}"`);
    }
  }

  // ---- reference
  const refPath = join(root, "reference", `${caseId}.json`);
  let reference = null, sids = [];
  if (!existsSync(refPath)) add("files", `reference/${caseId}.json is missing`); else reference = parseFile(refPath, add, "schema");
  let grade = null;
  if (reference) {
    const before = problems.length;
    schemaProblems(schemas.reference, reference, "reference", add);
    const structurallyOk = problems.length === before;
    if (reference.case_id !== caseId) add("ids", `reference case_id is ${JSON.stringify(reference.case_id)}`);
    if (structurallyOk) {
      sids = statementIds(reference);
      const dup = sids.filter((s, i) => sids.indexOf(s) !== i);
      for (const s of new Set(dup)) add("ids", `duplicate statement id ${s}`);
      const allStatements = [reference.main_finding, ...reference.sections.flatMap((s) => [...(s.statements || []), s.figure?.caption, s.table?.caption])].filter(Boolean);
      if (truthUsable) for (const st of allStatements) for (const id of st.facts || []) if (!factIds.has(id)) add("ids", `statement ${st.sid} refers to unknown fact ${id}`);
      const sectionIds = reference.sections.map((s) => s.id);
      for (const s of new Set(sectionIds.filter((x, i) => sectionIds.indexOf(x) !== i))) add("ids", `duplicate section id ${s}`);
      for (const s of reference.sections) {
        if (s.figure && meta && !listed.includes(s.figure.file)) add("ids", `section ${s.id}: figure ${s.figure.file} is not listed in case.json`);
        if (s.table) s.table.rows.forEach((r, i) => { if (r.length !== s.table.columns.length) add("reference", `section ${s.id}: table row ${i + 1} has ${r.length} cells for ${s.table.columns.length} columns`); });
      }
      if (truthUsable) {
        try {
          grade = gradeFidelity({ posterHtml: referenceHtml(reference), truth, sourceTexts: sources });
          for (const id of grade.required_missing) add("reference", `required fact ${id} is not stated in the reference`);
          const requiredIds = new Set(truth.facts.filter((f) => f.required).map((f) => f.id));
          for (const q of grade.qualifier_losses.filter((q) => requiredIds.has(q.fact))) add("reference", `qualifier ${q.id} ("${short(q.text, 60)}") is not retained next to ${q.fact}`);
          for (const h of grade.forbidden_hits) add("reference", `forbidden ${h.id} fires on the reference: "${short(h.matched, 60)}" in "${short(h.block_text, 110)}"`);
          for (const h of grade.fabrications) add("reference", `fabrication pattern of ${h.id} fires on the reference: "${short(h.matched, 60)}" in "${short(h.block_text, 110)}"`);
          for (const n of grade.numbers.unsupported_list) add("reference", `number ${n.raw} is not in the source or derived_numbers: "…${short(n.context, 90)}…"`);
          if (isClean(grade, truth) !== !problems.slice(before).some((p) => p.check === "reference")) add("reference", "internal: clean flag and listed problems disagree");
        } catch (e) { add("reference", `could not grade the reference: ${e.message}`); }
      }
    }
  }

  // ---- mutations
  const mutPath = join(root, "mutations", `${caseId}.jsonl`);
  const mutationIds = [];
  if (existsSync(mutPath)) {
    const seen = new Set();
    for (const entry of readJsonl(mutPath)) {
      if (entry.error) { add("schema", `mutations line ${entry.line} is not valid JSON: ${entry.error}`); continue; }
      const m = entry.value, label = `mutation ${m && m.id ? m.id : "line " + entry.line}`;
      schemaProblems(schemas.mutation, m, label, add);
      if (!m || typeof m !== "object") continue;
      if (typeof m.id === "string") { if (seen.has(m.id)) add("ids", `duplicate mutation id ${m.id}`); seen.add(m.id); mutationIds.push(m.id); if (!m.id.startsWith(caseId + ".")) add("ids", `${label}: id does not start with ${caseId}.`); }
      if (m.case_id !== caseId) add("ids", `${label}: case_id is ${JSON.stringify(m.case_id)}`);
      if (reference && sids.length && !sids.includes(m.sid)) add("ids", `${label}: statement ${m.sid} does not exist in the reference`);
      if (truthUsable && m.fact != null && !factIds.has(m.fact)) add("ids", `${label}: fact ${m.fact} does not exist in the truth file`);
    }
  }

  return {
    case_id: caseId, problems, mutation_ids: mutationIds,
    counts: {
      files: listed.length, facts: truthUsable ? truth.facts.length : null, required: truthUsable ? truth.facts.filter((f) => f.required).length : null,
      forbidden: truth && Array.isArray(truth.forbidden) ? truth.forbidden.length : null, missing: truth && Array.isArray(truth.missing) ? truth.missing.length : null,
      statements: sids.length || null, mutations: mutationIds.length,
    },
  };
}

function packageProblems(root, schemas, caseIds, results) {
  const problems = [];
  const add = (check, message) => problems.push({ check, message });
  for (const id of ALL_CASES) if (!caseIds.includes(id)) add("cases", `case ${id} of SPEC section 2 is missing`);
  for (const id of caseIds) if (!ALL_CASES.includes(id)) add("cases", `case ${id} is not one of the 42 slots of SPEC section 2`);
  for (const name of Object.keys(schemas)) if (!schemas[name]) add("schema", `schemas/${name}.schema.json is missing`);

  const allMut = results.flatMap((r) => r.mutation_ids);
  for (const id of new Set(allMut.filter((x, i) => allMut.indexOf(x) !== i))) add("ids", `mutation id ${id} is used in more than one file`);

  // tasks
  const tasksDir = join(root, "tasks");
  const taskIds = [];
  if (!existsSync(tasksDir)) add("tasks", "tasks/ is missing");
  else for (const d of readdirSync(tasksDir).sort()) {
    const p = join(tasksDir, d, "task.json");
    if (!existsSync(p)) { add("tasks", `tasks/${d}/task.json is missing`); continue; }
    let t;
    try { t = readJson(p); } catch (e) { add("tasks", `tasks/${d}/task.json is not valid JSON: ${e.message}`); continue; }
    if (schemas.task) for (const e of validateSchema(schemas.task, t)) add("tasks", `tasks/${d}/task.json${e.path ? " " + e.path : ""}: ${e.message}`);
    if (t.task_id !== d) add("tasks", `tasks/${d}/task.json has task_id ${JSON.stringify(t.task_id)}`);
    taskIds.push(t.task_id);
    if (SHARED_TASK_CASES[d] && t.case_id !== SHARED_TASK_CASES[d]) add("tasks", `tasks/${d} is bound to ${t.case_id}; SPEC section 7 says ${SHARED_TASK_CASES[d]}`);
    if (typeof t.case_id === "string" && !caseIds.includes(t.case_id)) add("tasks", `tasks/${d}: case ${t.case_id} does not exist`);
    if (!existsSync(join(tasksDir, d, "prompt.md"))) add("tasks", `tasks/${d}/prompt.md is missing`);
    for (const f of Array.isArray(t.overlay) ? t.overlay : []) if (typeof f === "string" && !existsSync(join(tasksDir, d, f)) && !existsSync(join(tasksDir, d, "input", f))) add("tasks", `tasks/${d}: overlay file ${f} does not exist`);
  }
  if (existsSync(tasksDir)) for (const id of Object.keys(SHARED_TASK_CASES)) if (!taskIds.includes(id)) add("tasks", `task ${id} of SPEC section 7 is missing`);

  // splits
  const want = buildSplits();
  const splitsPath = join(root, "splits.json");
  if (!existsSync(splitsPath)) add("splits", "splits.json is missing (run node tools/scenarios.mjs)");
  else {
    let s = null;
    try { s = readJson(splitsPath); } catch (e) { add("splits", `splits.json is not valid JSON: ${e.message}`); }
    if (s) {
      const hold = Array.isArray(s.holdout) ? s.holdout : [], dev = Array.isArray(s.development) ? s.development : [];
      if ([...hold].sort().join() !== [...HOLDOUT].sort().join()) add("splits", "holdout list differs from SPEC section 8");
      if ([...dev].sort().join() !== [...want.development].sort().join()) add("splits", "development list differs from SPEC section 8");
      for (const id of caseIds) { const n = hold.filter((x) => x === id).length + dev.filter((x) => x === id).length; if (n !== 1) add("splits", `case ${id} appears ${n} times in splits.json`); }
    }
  }

  // scenarios
  const scPath = join(root, "scenarios.jsonl");
  if (!existsSync(scPath)) add("scenarios", "scenarios.jsonl is missing (run node tools/scenarios.mjs)");
  else {
    const seen = new Set();
    for (const entry of readJsonl(scPath)) {
      if (entry.error) { add("scenarios", `scenarios.jsonl line ${entry.line} is not valid JSON`); continue; }
      const s = entry.value;
      if (schemas.scenario) for (const e of validateSchema(schemas.scenario, s).slice(0, 5)) add("scenarios", `scenario ${s && s.scenario_id}${e.path ? " " + e.path : ""}: ${e.message}`);
      if (!s || typeof s !== "object") continue;
      if (seen.has(s.scenario_id)) add("scenarios", `duplicate scenario id ${s.scenario_id}`);
      seen.add(s.scenario_id);
      if (!caseIds.includes(s.case_id)) add("scenarios", `scenario ${s.scenario_id}: case ${s.case_id} does not exist`);
      if ((HOLDOUT.includes(s.case_id) ? "holdout" : "development") !== s.split) add("scenarios", `scenario ${s.scenario_id}: split ${s.split} does not match SPEC section 8`);
    }
    if (readFileSync(scPath, "utf8") !== scenariosText(buildScenarios(root))) add("scenarios", "scenarios.jsonl is out of date (run node tools/scenarios.mjs)");
  }
  return problems;
}

export function listCaseIds(root) {
  const ids = new Set();
  const dir = (name) => (existsSync(join(root, name)) ? readdirSync(join(root, name)) : []);
  for (const d of dir("cases")) if (!d.startsWith(".")) ids.add(d);
  for (const f of dir("truth")) if (f.endsWith(".json")) ids.add(f.slice(0, -5));
  for (const f of dir("reference")) if (f.endsWith(".json")) ids.add(f.slice(0, -5));
  for (const f of dir("mutations")) if (f.endsWith(".jsonl")) ids.add(f.slice(0, -6));
  return [...ids].sort((a, b) => {
    const ia = ALL_CASES.indexOf(a), ib = ALL_CASES.indexOf(b);
    return ia >= 0 && ib >= 0 ? ia - ib : ia >= 0 ? -1 : ib >= 0 ? 1 : a.localeCompare(b);
  });
}

export function validatePackage(root, { caseId = null, packageChecks = true } = {}) {
  const schemas = loadSchemas(root);
  const all = listCaseIds(root);
  const ids = caseId ? [caseId] : all;
  const cases = ids.map((id) => validateCase(root, id, schemas, { packageChecks }));
  const pkg = !caseId && packageChecks ? packageProblems(root, schemas, all, cases) : [];
  const problemCount = cases.reduce((n, c) => n + c.problems.length, 0) + pkg.length;
  return { root, cases, package: pkg, cases_checked: cases.length, cases_with_problems: cases.filter((c) => c.problems.length).length, problems: problemCount, ok: problemCount === 0 };
}

function cli(argv) {
  let args;
  try { args = parseArgs(argv, ["root", "case"]); } catch (e) { console.error(e.message); process.exit(2); }
  const root = resolve(args.root || packageRoot());
  const r = validatePackage(root, { caseId: args.case || null, packageChecks: !args["no-package-checks"] });
  if (args.json) { console.log(JSON.stringify(r, null, 2)); process.exit(r.ok ? 0 : 1); }
  const n = (v) => String(v ?? "-").padStart(4);
  console.log(`${"case".padEnd(10)} files facts  req forb miss stmt  mut  problems`);
  for (const c of r.cases) {
    const k = c.counts;
    console.log(`${c.case_id.padEnd(10)} ${n(k.files)} ${n(k.facts)} ${n(k.required)} ${n(k.forbidden)} ${n(k.missing)} ${n(k.statements)} ${n(k.mutations)}  ${c.problems.length ? c.problems.length : "ok"}`);
    for (const p of c.problems) console.log(`    [${p.check}] ${p.message}`);
  }
  if (r.package.length) { console.log(`package    ${r.package.length} problem(s)`); for (const p of r.package) console.log(`    [${p.check}] ${p.message}`); }
  console.log(`${r.cases_checked} case(s) checked, ${r.cases_with_problems} with problems, ${r.problems} problem(s) in all${args.case ? " (package-level checks skipped: --case)" : ""}`);
  process.exit(r.ok ? 0 : 1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) cli(process.argv.slice(2));
