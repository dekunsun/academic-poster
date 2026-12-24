// How well does a language model find the known errors? It is the thing tested here, not the judge: the labels
// come from how each statement was made (academic-poster-benchmark-v1/mutations). The reviewer sees the source
// files of a case and a shuffled list of statements, most of them sound, and says for each whether the source
// supports it. A list never holds two versions of the same statement, so nothing can be learned by comparing.
// Uses the signed-in Claude Code client with no tools. It uses quota: run it by hand, never in CI.
// usage: node evals/benchmark/review-check.mjs --model <id> --out <file.jsonl> [--cases a,b] [--jobs 4] [--package <dir>]
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const get = (n, d = null) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const PKG = resolve(get("package", join(dirname(fileURLToPath(import.meta.url)), "../../academic-poster-benchmark-v1")));
const model = get("model"), out = get("out"), cwd = get("work", dirname(resolve(out || ".")));
if (!model || !out) { console.error("usage: node evals/benchmark/review-check.mjs --model <id> --out <file.jsonl> [--cases a,b] [--jobs 4]"); process.exit(2); }
const json = (f) => JSON.parse(readFileSync(f, "utf8"));
const splits = json(join(PKG, "splits.json")), all = [...(splits.development || splits.splits.development), ...(splits.holdout || splits.splits.holdout)].sort();
const cases = get("cases") ? get("cases").split(",") : all;
const rank = (s) => createHash("sha256").update(s).digest("hex"); // a fixed shuffle

const SYSTEM = `You check statements written for a scientific poster against the study they come from. For each statement decide whether the study supports it exactly as worded: numbers, units, what each number refers to, comparisons, conditions, sample sizes, intervals, how certain or general the claim is, cause versus association, what was not measured, and which reference is cited for what. A fair paraphrase, an exact unit conversion, a rounding marked as approximate, and a shorter wording that does not mislead are supported. Something the study does not say, or says differently, or a caveat dropped so that a reader would be misled, is not supported. Answer with a JSON array only, one object per statement in the given order: {"n": <number>, "supported": true|false, "why": "<at most 20 words>"}.`;

function batches(caseId) {
  const ref = json(join(PKG, "reference", `${caseId}.json`));
  const base = [ref.main_finding, ...ref.sections.flatMap((s) => [...(s.statements || []), s.figure?.caption, s.table?.caption])].filter((s) => s?.sid).map((s) => ({ id: `${caseId}.${s.sid}`, sid: s.sid, text: s.text, label: "original", type: "original", critical: false }));
  const muts = readFileSync(join(PKG, "mutations", `${caseId}.jsonl`), "utf8").trim().split("\n").map((l) => JSON.parse(l)).sort((a, b) => (rank(a.id) < rank(b.id) ? -1 : 1));
  const lists = [];
  for (const m of muts) {
    let list = lists.find((l) => l.length < 4 && !l.some((x) => x.sid === m.sid));
    if (!list) lists.push((list = []));
    list.push(m);
  }
  return lists.map((l, i) => [...l, ...base.filter((b) => !l.some((x) => x.sid === b.sid))].sort((a, b) => (rank(a.id + i) < rank(b.id + i) ? -1 : 1)));
}
function source(caseId) {
  const c = json(join(PKG, "cases", caseId, "case.json"));
  return c.files.filter((f) => [".md", ".tex", ".bib", ".csv"].includes(extname(f))).map((f) => `=== ${f} ===\n${readFileSync(join(PKG, "cases", caseId, f), "utf8")}`).join("\n\n");
}
const ask = (prompt) => new Promise((ok, no) => {
  const p = spawn("claude", ["-p", "--model", model, "--output-format", "json", "--system-prompt", SYSTEM, "--tools", "", "--strict-mcp-config", "--no-session-persistence"], { cwd, stdio: ["pipe", "pipe", "pipe"] });
  let o = "", e = "";
  p.stdout.on("data", (d) => (o += d)); p.stderr.on("data", (d) => (e += d));
  p.on("error", no);
  p.on("close", (code) => { try { ok(JSON.parse(o)); } catch { no(new Error(`exit ${code}: ${(e || o).slice(0, 200)}`)); } });
  p.stdin.end(prompt);
});

const done = new Set(existsSync(out) ? readFileSync(out, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)).map((r) => `${r.case_id}/${r.batch}`) : []);
mkdirSync(dirname(resolve(out)), { recursive: true });
const jobs = cases.flatMap((c) => batches(c).map((list, i) => ({ c, i, list }))).filter((j) => !done.has(`${j.c}/${j.i}`));
let next = 0, bad = 0;
await Promise.all(Array.from({ length: Number(get("jobs", 4)) }, async () => {
  while (next < jobs.length) {
    const { c, i, list } = jobs[next++];
    try {
      const r = await ask(`${source(c)}\n\n=== STATEMENTS ===\n${list.map((s, n) => `${n + 1}. ${s.text}`).join("\n")}`);
      const text = String(r.result), verdicts = JSON.parse(text.slice(text.indexOf("["), text.lastIndexOf("]") + 1));
      if (verdicts.length !== list.length || verdicts.some((v, n) => v.n !== n + 1 || typeof v.supported !== "boolean")) throw new Error("the answer does not match the list");
      for (const [n, s] of list.entries()) appendFileSync(out, JSON.stringify({ id: s.id, case_id: c, batch: i, sid: s.sid, label: s.label, type: s.type, critical: !!s.critical, detected: !verdicts[n].supported, why: verdicts[n].why, model: Object.keys(r.modelUsage || {}).join("+") || model }) + "\n");
    } catch (e) { bad++; console.log(`${c}/${i}: no usable answer (${e.message})`); }
  }
}));
console.log(`${jobs.length} lists, ${bad} without a usable answer`);
