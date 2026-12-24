// Puts raw experiment output into academic-poster-benchmark-v1/results/: small, committed, machine-readable. Long lists
// (every number of a poster, every pattern) are dropped; machine paths are cut to what lies under the work folder.
// usage: node evals/benchmark/collect.mjs [--agents a.jsonl,b.jsonl] [--renders a.jsonl,…] [--audits a.jsonl,…]
//        [--decisions f] [--ratings f] [--checker <name>=<file>]… [--plugin-check <file>] [--stress <name>=<file>]…
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const PKG = join(dirname(fileURLToPath(import.meta.url)), "../../academic-poster-benchmark-v1"), OUT = join(PKG, "results");
const args = (n) => process.argv.flatMap((a, i) => (a === `--${n}` ? process.argv[i + 1].split(",") : []));
const read = (f) => readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
const write = (n, rows) => { mkdirSync(OUT, { recursive: true }); writeFileSync(join(OUT, n), rows.map((r) => JSON.stringify(r)).join("\n") + "\n"); console.log(`${n}: ${rows.length} line(s)`); };
const s = JSON.parse(readFileSync(join(PKG, "splits.json"), "utf8")), holdout = new Set((s.splits || s).holdout), split = (c) => (holdout.has(c) ? "holdout" : "development");
const noPaths = (v) => JSON.parse(JSON.stringify(v).replace(/\/(?:tmp|home|root)\/[^"\\ ]*?\/(?=[^"\\/ ]+(?:["\\ ]|$))/g, "…/"));

if (args("agents").length) write("agents.jsonl", args("agents").flatMap(read).map((r) => {
  const f = r.metrics.fidelity, g = r.metrics.geometry;
  if (f) for (const k of ["facts", "source_files", "pattern_errors"]) delete f[k];
  if (f?.numbers) { delete f.numbers.list; }
  if (f?.citation) { f.citation.uncovered_count = f.citation.uncovered?.length ?? null; delete f.citation.uncovered; }
  if (g) delete g.images;
  return noPaths(r);
}));
// A file may be given as path@version@commit: renders made just before the version number in the manifest was raised.
const readAs = (a) => { const [f, v, sha] = a.split("@"); return read(f).map((r) => (v ? { ...r, plugin_version: v, commit_sha: sha || null, provenance: { recorded_version: r.plugin_version, recorded_commit: r.commit_sha, note: "rendered from the working tree that was committed afterwards as the commit named here" } } : r)); };
if (args("renders").length) write("renders.jsonl", args("renders").flatMap(readAs).map((r) => {
  const m = r.metrics, g = m.geometry || {};
  if (m.render?.stability) { const st = m.render.stability; m.render.stability = { runs: st.runs.length, grid_changed: st.grid_changed, type_scale_changed: st.type_scale_changed, text_changed: st.runs.some((x) => x.pdf_text_chars_sha256 !== st.runs[0].pdf_text_chars_sha256) }; }
  const keep = ["overflow_count", "clipped_or_overflowing", "overlap_px", "min_font_pt", "body_font_pt", "words", "area_m2", "words_per_m2", "waste_pct", "holes_pct", "largest_hole_pct", "figure_count", "collapsed_figures"];
  return noPaths({ schema_version: r.schema_version, case_id: r.case_id, split: split(r.case_id), scenario_id: r.scenario_id, run_id: r.run_id, platform: r.platform, plugin_version: r.plugin_version, commit_sha: r.commit_sha, provenance: r.provenance, evaluation_level: r.evaluation_level, status: r.status, failure_category: r.failure_category, duration_ms: r.duration_ms, task: m.task, render: m.render && { hard_fail_ids: m.render.hard_fail_ids, advice_ids: m.render.advice_ids, grid: m.render.grid, stability: m.render.stability ?? null }, artifact_fails: Object.entries(m.artifact?.checks || {}).filter(([, v]) => (v.state || v) === "FAIL").map(([k]) => k), geometry: Object.fromEntries(keep.map((k) => [k, g[k] ?? null])), figures: (g.figures || []).map((x) => ({ area_pct: x.area_pct, height_pct: x.height_pct, width_pct: x.width_pct, aspect: x.aspect_natural, aspect_ratio_kept: x.aspect_drawn_over_natural, lettering_pt: x.lettering_pt_est })) });
}));
if (args("audits").length) write("audits.jsonl", args("audits").flatMap(read));
if (args("decisions").length) write("audit-decisions.jsonl", args("decisions").flatMap(read));
if (args("ratings").length) write("ratings.jsonl", args("ratings").flatMap(read));
const checks = [];
for (const a of args("checker")) { const [name, file] = a.split("="); for (const r of read(file)) if (r.id && !r.error) checks.push({ checker: name, id: r.id, case_id: r.case_id, split: split(r.case_id), label: r.label, type: r.type, critical: !!r.critical, detected: !!r.detected, by: r.detected_by ?? (r.detected ? [r.why] : []) }); }
for (const f of args("plugin-check")) for (const r of read(f)) for (const k of ["authored", "edited"]) if (r[k]) checks.push({ checker: `plugin-${k}`, id: r.id, case_id: r.case_id, split: split(r.case_id), label: r.label, type: r.type, critical: r.critical, detected: r[k].detected, advice: r[k].advice > 0 });
if (checks.length) write("checkers.jsonl", checks);
const stress = args("stress").flatMap((a) => { const [name, file] = a.split("="); return read(file).map((r) => ({ experiment: name, scenario_id: r.scenario_id, status: r.status, failure_category: r.failure_category, plugin_version: r.plugin_version, parameters: r.metrics?.task ?? null, render: { hard_fail_ids: r.metrics?.render?.hard_fail_ids ?? null, advice_ids: r.metrics?.render?.advice_ids ?? null, grid: r.metrics?.render?.grid ?? null, type_scale: r.metrics?.render?.type_scale ?? null }, geometry: Object.fromEntries(Object.entries(r.metrics?.geometry || {}).filter(([, v]) => typeof v !== "object" || v === null)), figures: r.metrics?.geometry?.figures ?? [], extra: r.metrics?.stress ?? r.metrics?.table ?? null })); });
if (stress.length) write("stress.jsonl", stress.map(noPaths));
