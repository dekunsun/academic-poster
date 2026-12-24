// Statistics over result files, as the protocol fixes them: the unit is the base case; repetitions and derived
// scenarios stay clustered in their case; shares get Wilson 95% intervals, means a cluster bootstrap.
// Lines with status "error" (harness faults), "not_run", or a hash mismatch are left out of every rate and counted.
// usage: node tools/stats.mjs <results.jsonl>... [--out summary.json] [--json]
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const SEED = 20261223, DRAWS = 10000;
const Z = 1.959963984540054;

/** Wilson score interval for k of n. Null when n is 0: there is nothing to estimate. */
export function wilson(k, n) {
  if (!n) return null;
  const p = k / n, d = 1 + (Z * Z) / n, c = p + (Z * Z) / (2 * n);
  const h = Z * Math.sqrt((p * (1 - p)) / n + (Z * Z) / (4 * n * n));
  return { k, n, share: p, low: Math.max(0, (c - h) / d), high: Math.min(1, (c + h) / d) };
}

function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Mean over all values with a percentile interval from resampling whole clusters. clusters: number[][]. */
export function clusterMean(clusters, { seed = SEED, draws = DRAWS } = {}) {
  const c = clusters.map((v) => v.filter((x) => typeof x === "number" && Number.isFinite(x))).filter((v) => v.length);
  if (!c.length) return null;
  const parts = c.map((v) => ({ sum: v.reduce((a, b) => a + b, 0), n: v.length }));
  const n = parts.reduce((a, b) => a + b.n, 0), mean = parts.reduce((a, b) => a + b.sum, 0) / n;
  if (c.length < 2) return { mean, low: null, high: null, clusters: 1, values: n };
  const rnd = random(seed), out = new Float64Array(draws);
  for (let i = 0; i < draws; i++) {
    let s = 0, m = 0;
    for (let j = 0; j < parts.length; j++) { const p = parts[Math.floor(rnd() * parts.length)]; s += p.sum; m += p.n; }
    out[i] = s / m;
  }
  out.sort();
  return { mean, low: out[Math.floor(0.025 * draws)], high: out[Math.ceil(0.975 * draws) - 1], clusters: c.length, values: n };
}

const choose = (n, k) => { let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return r; };
/** Two-sided exact binomial test at one half: the sign test, and McNemar's exact test on discordant pairs. */
export function signTest(a, b) {
  const n = a + b;
  if (!n) return null;
  let tail = 0;
  for (let i = 0; i <= Math.min(a, b); i++) tail += choose(n, i);
  return Math.min(1, (2 * tail) / 2 ** n);
}

export const readLines = (file) => readFileSync(file, "utf8").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l));
const group = (rows, by) => { const m = new Map(); for (const r of rows) { const g = by(r); if (!m.has(g)) m.set(g, []); m.get(g).push(r); } return m; };
// import-results.mjs records a mismatch as a "hash_mismatch: …" entry in limitations.
export const mismatch = (r) => (r.limitations || []).some((l) => l.startsWith("hash_mismatch"));
const counted = (r) => (r.status === "completed" || r.status === "failed") && !mismatch(r);
export const configOf = (r) => [r.platform, r.model || "model not recorded", r.evidence?.arm === "no-plugin" ? "no plugin" : r.plugin_version || "plugin version not recorded", r.evaluation_level].join(" | ");

/** Reduce a case's repetitions to one outcome three ways. Unknown (null) outcomes are dropped and counted. */
function caseShare(rows, outcome) {
  const cases = [...group(rows, (r) => r.case_id).values()].map((v) => v.map(outcome).filter((x) => x === true || x === false));
  const known = cases.filter((v) => v.length);
  const pick = (f) => wilson(known.filter(f).length, known.length);
  return { majority: pick((v) => v.filter(Boolean).length * 2 > v.length), all: pick((v) => v.every(Boolean)), any: pick((v) => v.some(Boolean)),
    runs: { k: known.flat().filter(Boolean).length, n: known.flat().length }, unknown_runs: rows.length - known.flat().length };
}
const caseMean = (rows, value) => clusterMean([...group(rows, (r) => r.case_id).values()].map((v) => v.map(value)));
const tally = (rows, f) => { const o = {}; for (const r of rows) { const v = f(r) ?? "none"; o[v] = (o[v] || 0) + 1; } return o; };

export function summarize(rows) {
  const out = [];
  for (const [config, all] of group(rows, configOf)) {
    const use = all.filter(counted), f = (r) => r.metrics?.fidelity;
    const s = { config, platform: all[0].platform, model: all[0].model, plugin_version: all[0].plugin_version, level: all[0].evaluation_level,
      lines: all.length, counted: use.length, left_out: tally(all.filter((r) => !counted(r)), (r) => (mismatch(r) ? "hash_mismatch" : r.status)),
      base_cases: new Set(use.map((r) => r.case_id)).size, failure_categories: tally(use, (r) => r.failure_category) };
    if (use.length) {
      s.completed_without_failure = caseShare(use, (r) => r.status === "completed" && !r.failure_category);
      s.duration_min = caseMean(use, (r) => (r.duration_ms == null ? null : r.duration_ms / 60000));
      if (all[0].evaluation_level === "L3") {
        s.valid_poster = caseShare(use, (r) => r.checks?.output_valid ?? null);
        s.skill_invoked = caseShare(use, (r) => r.checks?.skill_invoked ?? null);
        s.no_critical_error = caseShare(use, (r) => (f(r)?.critical_error == null ? null : !f(r).critical_error));
        for (const m of ["required_fact_recall", "fact_recall_all", "qualifier_retention", "numerical_fidelity", "supported_claim_precision"]) s[m] = caseMean(use, (r) => f(r)?.[m] ?? null);
        s.cost_usd = caseMean(use, (r) => r.cost_usd);
        s.output_tokens = caseMean(use, (r) => r.token_usage?.output_tokens ?? null);
      }
    }
    out.push(s);
  }
  return out;
}

/** Paired comparison of two configurations on the tasks both ran. No p value below 12 pairs (protocol). */
export function pair(rows, a, b, outcome) {
  const by = (c) => group(rows.filter((r) => configOf(r) === c && counted(r)), (r) => r.task_id || r.case_id);
  const A = by(a), B = by(b), tasks = [...A.keys()].filter((t) => B.has(t)).sort();
  const pass = (v) => v.filter((r) => outcome(r)).length * 2 > v.length;
  let onlyA = 0, onlyB = 0, both = 0, neither = 0;
  for (const t of tasks) { const x = pass(A.get(t)), y = pass(B.get(t)); if (x && y) both++; else if (x) onlyA++; else if (y) onlyB++; else neither++; }
  return { a, b, tasks: tasks.length, both, onlyA, onlyB, neither, p: tasks.length >= 12 ? signTest(onlyA, onlyB) : null,
    note: tasks.length >= 12 ? "exact McNemar" : "fewer than 12 paired tasks: described, not tested" };
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const argv = process.argv.slice(2), at = argv.indexOf("--out"), out = at >= 0 ? argv.splice(at, 2)[1] : null;
  const files = argv.filter((x) => !x.startsWith("--"));
  if (!files.length) { console.error("usage: node tools/stats.mjs <results.jsonl>... [--out summary.json] [--json]"); process.exit(2); }
  const rows = files.flatMap(readLines), summary = summarize(rows);
  const doc = { seed: SEED, draws: DRAWS, files, summary };
  if (out) writeFileSync(out, JSON.stringify(doc, null, 2) + "\n");
  const pc = (w) => (w ? `${w.k}/${w.n} (${w.low.toFixed(2)}-${w.high.toFixed(2)})` : "-");
  const mn = (m) => (m ? `${m.mean.toFixed(3)}${m.low == null ? "" : ` (${m.low.toFixed(3)}-${m.high.toFixed(3)})`}` : "-");
  if (argv.includes("--json")) writeFileSync(1, JSON.stringify(doc, null, 2) + "\n");
  else for (const s of summary) {
    console.log(`\n${s.config}\n  lines ${s.lines}, counted ${s.counted}, base cases ${s.base_cases}, left out ${JSON.stringify(s.left_out)}\n  failures ${JSON.stringify(s.failure_categories)}`);
    for (const k of ["completed_without_failure", "valid_poster", "skill_invoked", "no_critical_error"]) if (s[k]) console.log(`  ${k}: cases ${pc(s[k].majority)}; runs ${s[k].runs.k}/${s[k].runs.n}`);
    for (const k of ["required_fact_recall", "qualifier_retention", "numerical_fidelity", "supported_claim_precision", "duration_min", "cost_usd"]) if (s[k]) console.log(`  ${k}: ${mn(s[k])}`);
  }
}
