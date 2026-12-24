// One entry for every benchmark step. No npm needed; each step runs the script named in the table.
//   node evals/bench.mjs quick            package checks and unit tests: no browser, no model (about a minute)
//   node evals/bench.mjs regression       the plugin's offline test suite (needs Chromium and Poppler)
//   node evals/bench.mjs full             quick + regression + fidelity + render
//   node evals/bench.mjs fidelity         the rule-based and the plugin's own checkers against the known errors
//   node evals/bench.mjs render [...]     the rendering benchmark; options go to render-bench.mjs
//   node evals/bench.mjs agent [...]      real agent runs; uses the signed-in client's quota, so it needs --yes
//   node evals/bench.mjs import <files>   results from another machine or repository
//   node evals/bench.mjs report           the HTML page and summary.json from results/
//   node evals/bench.mjs compare <old.jsonl> <new.jsonl>   regressions between two versions, exit 1 if any
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), PKG = "academic-poster-benchmark-v1", WORK = join(ROOT, "evals/.work/bench");
const [step, ...rest] = process.argv.slice(2);
const node = (...args) => { console.log(`\n$ node ${args.join(" ")}`); return spawnSync(process.execPath, args, { cwd: ROOT, stdio: "inherit" }).status ?? 1; };
const all = (...steps) => { let bad = 0; for (const s of steps) if (s() !== 0) bad = 1; return bad; };
const quick = () => all(() => node(`${PKG}/tools/validate.mjs`), () => node(`${PKG}/tools/checksums.mjs`, "--check"), () => node("--test", ...["run", "harness.test", "stats.test", "geometry.test"].map((t) => `${PKG}/tests/${t}.mjs`)));
const regression = () => node("evals/run.mjs", ...rest.filter((a) => a.startsWith("--require")));
const fidelity = () => { mkdirSync(WORK, { recursive: true }); return all(() => node(`${PKG}/tools/mutate.mjs`, "--all", "--out", join(WORK, "rules.jsonl")), () => node("evals/benchmark/plugin-check.mjs", "--out", join(WORK, `plugin-${Date.now()}.jsonl`), "--work", join(WORK, `plugin-${Date.now()}`))); };
const render = (args = rest) => { mkdirSync(WORK, { recursive: true }); return node("evals/benchmark/render-bench.mjs", ...(args.includes("--out") ? [] : ["--out", join(WORK, "render.jsonl")]), ...args); };

/** Same scenario (or known error, or task and repetition) in both files: what got worse? */
function compare([a, b]) {
  const read = (f) => new Map(readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).map((r) => [r.checker ? `${r.checker}/${r.id}` : r.scenario_id || (r.task_id ? `${r.task_id}/${r.repetition}` : r.id), r]));
  const old = read(a), now = read(b), shared = [...old.keys()].filter((k) => now.has(k)), worse = [], better = [];
  for (const k of shared) {
    const x = old.get(k), y = now.get(k);
    if (x.label) { const good = (r) => (r.label === "error" ? r.detected : !r.detected); if (good(x) && !good(y)) worse.push(`${k}: ${x.label === "error" ? "error no longer found" : "fair text now flagged"}`); else if (!good(x) && good(y)) better.push(k); continue; }
    if (x.status === "completed" && y.status === "failed") worse.push(`${k}: now fails (${y.failure_category})`); else if (x.status === "failed" && y.status === "completed") better.push(k);
    const gx = x.geometry || x.metrics?.geometry || {}, gy = y.geometry || y.metrics?.geometry || {};
    if (gy.waste_pct - gx.waste_pct > 5) worse.push(`${k}: empty space ${gx.waste_pct}% -> ${gy.waste_pct}%`);
    if (gx.min_font_pt - gy.min_font_pt > 2) worse.push(`${k}: smallest text ${gx.min_font_pt} -> ${gy.min_font_pt} pt`);
  }
  if (!shared.length) { console.error("the two files share no scenario"); return 2; }
  console.log(`${shared.length} shared, ${better.length} better, ${worse.length} worse`); for (const w of worse) console.log(`  ${w}`);
  return worse.length ? 1 : 0;
}
const steps = {
  quick, regression, fidelity, render, full: () => all(quick, regression, fidelity, () => render(["--jobs", "3"])),
  agent: () => { if (!rest.includes("--yes")) { console.error("Real agent runs use the quota (or the money) of the account the client is signed in with. Add --yes to go on."); return 2; } return node(`${PKG}/runners/run.mjs`, ...rest.filter((a) => a !== "--yes")); },
  import: () => node(`${PKG}/tools/import-results.mjs`, ...rest, ...(rest.includes("--into") ? [] : ["--into", `${PKG}/results`])),
  report: () => node(`${PKG}/tools/report.mjs`, ...rest), compare: () => compare(rest),
};
if (!steps[step]) { console.log(readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").filter((l) => l.startsWith("//")).map((l) => l.slice(3)).join("\n")); process.exit(step ? 2 : 0); }
process.exit(steps[step]());
