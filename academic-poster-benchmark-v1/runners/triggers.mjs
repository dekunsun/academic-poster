// Does the skill start when it should, and stay out when it should not? Each prompt of triggers/triggers.jsonl
// goes to a real client in a small workspace; the run is cut short after a few turns, because only the choice of
// skill is measured, not the work. One line per run; see the adapter for how a call is recognised.
// usage: node runners/triggers.mjs --platform claude-code --plugin <dir> --work <dir> --out <file.jsonl> [--reps 1] [--jobs 4] [--model <id>]
import { appendFileSync, cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const get = (n, d = null) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const platform = get("platform"), plugin = get("plugin"), work = get("work"), out = get("out");
if (!platform || !plugin || !work || !out) { console.error("usage: node runners/triggers.mjs --platform <id> --plugin <dir> --work <dir> --out <file.jsonl> [--reps 1] [--jobs 4] [--model <id>]"); process.exit(2); }
const adapter = await import(`./adapters/${platform}.mjs`), probe = await adapter.probe();
if (!probe.available) { console.error(`NOT RUN: ${probe.detail}`); process.exit(3); }
const cases = readFileSync(join(ROOT, "triggers/triggers.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
const version = JSON.parse(readFileSync([".claude-plugin/plugin.json", "plugin.json"].map((f) => join(plugin, f)).find(existsSync), "utf8")).version;
const jobs = [];
for (let r = 1; r <= Number(get("reps", 1)); r++) for (const c of cases) jobs.push({ ...c, rep: r });
mkdirSync(dirname(resolve(out)), { recursive: true });
async function one(j) {
  const ws = resolve(work, `${j.id}-r${j.rep}-${Date.now()}`), inp = join(ws, "input");
  mkdirSync(join(ws, "out"), { recursive: true });
  cpSync(join(ROOT, "cases/ml-01/input"), inp, { recursive: true });
  cpSync(join(ROOT, "cases/chem-03/input/abstract.md"), join(inp, "abstract.md"));
  cpSync(join(ROOT, "cases/bio-04/input/notes.md"), join(inp, "notes.md"));
  for (const f of ["paper.tex", "refs.bib"]) cpSync(join(ROOT, "cases/cs-02/input", f), join(inp, f));
  cpSync(join(ROOT, "tasks/AP-012/input/existing"), join(inp, "existing"), { recursive: true });
  writeFileSync(join(inp, "data.csv"), "run,a,b\n1,2.0,3.5\n2,2.4,3.1\n3,2.2,3.3\n");
  const r = await adapter.run({ workspace: ws, prompt: j.prompt, pluginDir: resolve(plugin), model: get("model"), timeoutMs: 300000, logPath: join(ws, "logs/transcript.jsonl"), options: { max_turns: 4 } });
  const line = { id: j.id, repetition: j.rep, prompt: j.prompt, should_trigger: j.should_trigger, triggered: r.checks.skill_invoked, plugin_loaded: r.checks.plugin_loaded, platform, client_version: r.client_version, model: r.model, plugin_version: version, duration_ms: r.duration_ms, cost_usd: r.cost_usd, tool_calls: r.evidence.tool_calls_by_name, skill_calls: r.evidence.skill_calls };
  appendFileSync(out, JSON.stringify(line) + "\n");
  console.log(`${j.id} r${j.rep} should ${j.should_trigger} did ${line.triggered}${line.triggered === j.should_trigger ? "" : "  <- wrong"}`);
}
let next = 0;
await Promise.all(Array.from({ length: Number(get("jobs", 4)) }, async () => { while (next < jobs.length) { const j = jobs[next++]; try { await one(j); } catch (e) { console.log(`${j.id} harness error: ${e.message}`); } } }));
