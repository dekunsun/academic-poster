// Builds one self-contained HTML page and summary.json from results/*.jsonl. Every figure on the page is counted from
// those files, in the browser, over the rows the filters leave; a platform without runs says "Not evaluated".
// To add another platform's results: tools/import-results.mjs, then run this again.
// usage: node tools/report.mjs [--results results] [--out report] [--images <folder with images.json>]
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { clusterMean, configOf, mismatch, summarize, wilson } from "./stats.mjs";
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const get = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? resolve(process.argv[i + 1]) : join(ROOT, d); };
const RES = get("results", "results"), OUT = get("out", "report"), IMG = get("images", "report/images");
const json = (f) => JSON.parse(readFileSync(f, "utf8"));
const rows = (f) => (existsSync(join(RES, f)) ? readFileSync(join(RES, f), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const cases = Object.fromEntries(readdirSync(join(ROOT, "cases")).sort().map((c) => [c, json(join(ROOT, "cases", c, "case.json"))]));
const sp = json(join(ROOT, "splits.json")), holdout = new Set((sp.splits || sp).holdout);
const tasks = Object.fromEntries(readdirSync(join(ROOT, "tasks")).sort().map((t) => [t, json(join(ROOT, "tasks", t, "task.json"))]));
const scenarios = readFileSync(join(ROOT, "scenarios.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));

// agent lines: agents.jsonl of this repository plus anything import-results.mjs put beside it
const own = new Set(["renders.jsonl", "audits.jsonl", "audit-decisions.jsonl", "checkers.jsonl", "stress.jsonl", "ratings.jsonl"]);
const agentFiles = existsSync(RES) ? readdirSync(RES).filter((f) => f.endsWith(".jsonl") && !own.has(f) && !f.startsWith("triggers")) : [];
const agents = agentFiles.flatMap((f) => rows(f)).filter((r) => r.schema_version === "1.0" && r.evaluation_level === "L3" && r.platform !== "mock");
const renders = rows("renders.jsonl"), audits = rows("audits.jsonl"), decisions = rows("audit-decisions.jsonl"), checkers = rows("checkers.jsonl"), stress = rows("stress.jsonl");
const triggers = existsSync(RES) ? readdirSync(RES).filter((f) => f.startsWith("triggers")).flatMap(rows) : [];

// Task completion as the protocol defines it (RQ4): a valid poster, the skill used (where there is one), nobody needed, and the task's own conditions met.
const completed = ({ checks: c }) => (c.output_valid == null || c.task_completed == null ? null : c.output_valid && c.task_completed && c.skill_invoked !== false && c.human_intervention !== true);
const auditOf = new Map();
for (const a of audits) { if (!auditOf.has(a.run_id)) auditOf.set(a.run_id, []); auditOf.get(a.run_id).push(a); }
const confirmed = (id, sev) => new Set(decisions.filter((d) => d.run_id === id && d.confirmed && (d.critical_by_frozen_definition ? "critical" : "minor") === sev).map((d) => d.problem)).size; // several findings can name one problem
const runs = [
  ...agents.map((r) => {
    const f = r.metrics.fidelity || {}, g = r.metrics.geometry, a = auditOf.get(r.run_id) || [];
    const full = a.map((x) => x.facts.filter((y) => y.given === "full").length / x.required);
    return { id: r.run_id, p: r.platform, v: r.evidence?.arm === "no-plugin" ? "no plugin" : r.plugin_version, m: r.model, cv: r.client_version, l: "L3", c: r.case_id, t: r.task_id, st: r.status, hm: mismatch(r) || undefined, f: r.failure_category, sig: r.evidence?.failure_signals || [], cfg: configOf(r),
      ok: r.checks.output_valid, done: completed(r), skill: r.checks.skill_invoked, rec: f.required_fact_recall ?? null, q: f.qualifier_retention ?? null, n: f.numerical_fidelity ?? null, crit: f.critical_error ?? null, cov: f.citation_coverage ?? null,
      ov: g ? g.overflow : null, pt: g?.min_font_pt ?? null, min: r.duration_ms == null ? null : r.duration_ms / 60000, usd: r.cost_usd, h: r.human_interventions,
      acrit: a.length ? confirmed(r.run_id, "critical") : null, aminor: a.length ? confirmed(r.run_id, "minor") : null, afull: full.length ? full.reduce((x, y) => x + y, 0) / full.length : null };
  }),
  ...renders.map((r) => ({ id: r.run_id, p: r.platform, v: r.plugin_version, m: null, l: "L2", c: r.case_id, t: null, st: r.status, f: r.failure_category, sig: [], cfg: configOf(r), sc: r.scenario_id, b: r.task?.board, col: r.task?.columns, ov: r.geometry.clipped_or_overflowing, pt: r.geometry.min_font_pt, waste: r.geometry.waste_pct, holes: r.geometry.holes_pct, wpm: r.geometry.words_per_m2, sb: r.render?.stability ? !(r.render.stability.grid_changed || r.render.stability.type_scale_changed || r.render.stability.text_changed) : null, min: r.duration_ms == null ? null : r.duration_ms / 60000 })),
];
const checkerNames = [...new Set(checkers.map((c) => c.checker))];
// Statements of one case are not independent: the interval resamples cases. Near 0 or 1 a bootstrap is too narrow, so Wilson is kept there.
const share = (s) => {
  const w = wilson(s.filter((c) => c.detected).length, s.length);
  if (!w || w.share < 0.02 || w.share > 0.98) return w;
  const by = new Map(); for (const c of s) { if (!by.has(c.case_id)) by.set(c.case_id, []); by.get(c.case_id).push(c.detected ? 1 : 0); }
  const b = clusterMean([...by.values()]); return { ...w, low: b.low, high: b.high };
};
const checkerTable = checkerNames.map((k) => {
  const at = (label, f = () => true) => { const s = checkers.filter((c) => c.checker === k && c.label === label && f(c)); return share(s); };
  return { checker: k, errors: at("error"), critical: at("error", (c) => c.critical), benign: at("benign"), original: at("original"), errors_holdout: at("error", (c) => c.split === "holdout"), benign_holdout: at("benign", (c) => c.split === "holdout") };
});
const kinds = {}; for (const s of scenarios) kinds[s.kind] = (kinds[s.kind] || 0) + 1;
const summary = { package_version: readFileSync(join(ROOT, "VERSION"), "utf8").trim(), base_cases: Object.keys(cases).length, holdout: holdout.size, scenarios: scenarios.length, scenario_kinds: kinds, agent_runs: agents.length, render_runs: renders.length, checkers: checkerTable, configurations: summarize([...agents, ...renders.map((r) => ({ ...r, model: null, checks: {}, metrics: {}, token_usage: null, cost_usd: null, evidence: {}, limitations: [] }))]) };
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, "summary.json"), JSON.stringify(summary, null, 2) + "\n");
const images = existsSync(join(IMG, "images.json")) ? json(join(IMG, "images.json")).map((i) => ({ ...i, src: `data:image/${i.file.endsWith("png") ? "png" : "jpeg"};base64,${readFileSync(join(IMG, i.file)).toString("base64")}` })) : [];
const data = { runs, images, triggers: triggers.map((t) => ({ id: t.id, should: t.should_trigger, did: t.triggered, p: t.platform, m: t.model })),
  cases: Object.fromEntries(Object.entries(cases).map(([k, c]) => [k, { title: c.title, d: c.domain, s: c.source_types, l: c.languages, f: c.features, h: holdout.has(k) }])),
  tasks: Object.fromEntries(Object.entries(tasks).map(([k, t]) => [k, { n: t.name, c: t.case_id }])), checkers: checkerTable,
  types: [...new Set(checkers.filter((c) => c.label !== "original").map((c) => `${c.label}/${c.type}`))].sort().map((t) => ({ t, by: Object.fromEntries(checkerNames.map((k) => { const s = checkers.filter((c) => c.checker === k && `${c.label}/${c.type}` === t); return [k, [s.filter((c) => c.detected).length, s.length]]; })) })),
  stress: stress.map((s) => ({ e: s.experiment, p: s.parameters, g: s.geometry, f: s.failure_category, a: s.render.advice_ids, h: s.render.hard_fail_ids })), summary: { version: summary.package_version, scenarios: summary.scenarios, kinds } };
const page = readFileSync(join(ROOT, "tools", "report.template.html"), "utf8").replace("/*DATA*/", () => `const DATA = ${JSON.stringify(data).replace(/</g, "\\u003c")};`);
writeFileSync(join(OUT, "index.html"), page);
console.log(`${join(basename(OUT), "index.html")}: ${agents.length} agent run(s), ${renders.length} render(s), ${checkers.length} checker verdict(s), ${images.length} image(s), ${(page.length / 1024).toFixed(0)} KB`);
