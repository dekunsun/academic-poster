// Second look at agent-made posters: a language model reads the source files and the whole poster text, lists
// statements the source does not support, and says for each required fact whether the poster gives it. Its own
// hit rate on known errors is measured by review-check.mjs, so its findings can be read with that in mind. Run it
// with two models and compare: findings of both are "agreed", the rest "single".
// Uses the signed-in Claude Code client with no tools. It uses quota: run it by hand, never in CI.
// usage: node evals/benchmark/audit-posters.mjs --results <file.jsonl> --work <dir> --model <id> --out <file.jsonl> [--jobs 3] [--package <dir>]
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const get = (n, d = null) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const PKG = resolve(get("package", join(dirname(fileURLToPath(import.meta.url)), "../../academic-poster-benchmark-v1")));
const results = get("results"), work = get("work"), model = get("model"), out = get("out");
if (!results || !work || !model || !out) { console.error("usage: node evals/benchmark/audit-posters.mjs --results <file.jsonl> --work <dir> --model <id> --out <file.jsonl> [--jobs 3]"); process.exit(2); }
const { htmlToBlocks } = await import(join(PKG, "graders/lib/text.mjs"));
const lines = (f) => (existsSync(f) ? readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);

const SYSTEM = `You audit a scientific poster against the study it was made from. You are given the study's files, the poster's text in reading order (text inside figures drawn by the poster is marked), and a list of facts.
1. List every statement on the poster that the study does not support as worded: a wrong or misattributed number, unit, interval or sample size; a claim stronger, more certain or more general than the study's; association given as cause; something not measured given as a result; a caveat missing so that a reader of the whole poster would be misled. Read the poster as a visitor would: a caveat or condition given in the panel's heading, next to the statement, or in a limitations panel counts. Fair paraphrase, exact unit conversion, correct arithmetic on the study's numbers, and layout notes by the poster's author are fine. Do not list omissions here, nor matters of style.
   severity is "critical" when it would change a scientific conclusion of the study, otherwise "minor".
2. For each fact say whether the poster gives it: "full" (with its qualifiers), "partial" (a needed qualifier is missing or it is only partly given), or "absent".
Answer with JSON only: {"unsupported":[{"quote":"<exact poster text>","why":"<at most 30 words>","severity":"critical|minor"}],"facts":[{"id":"F1","given":"full|partial|absent"}]}`;
const ask = (prompt) => new Promise((ok, no) => {
  const p = spawn("claude", ["-p", "--model", model, "--output-format", "json", "--system-prompt", SYSTEM, "--tools", "", "--strict-mcp-config", "--no-session-persistence"], { cwd: work, stdio: ["pipe", "pipe", "pipe"] });
  let o = "", e = "";
  p.stdout.on("data", (d) => (o += d)); p.stderr.on("data", (d) => (e += d)); p.on("error", no);
  p.on("close", (c) => { try { ok(JSON.parse(o)); } catch { no(new Error(`exit ${c}: ${(e || o).slice(0, 200)}`)); } });
  p.stdin.end(prompt);
});
const done = new Set(lines(out).map((r) => r.run_id));
const jobs = lines(results).filter((r) => r.artifact_paths?.poster_html && !done.has(r.run_id));
mkdirSync(dirname(resolve(out)), { recursive: true });
let next = 0;
await Promise.all(Array.from({ length: Number(get("jobs", 3)) }, async () => {
  while (next < jobs.length) {
    const r = jobs[next++];
    try {
      const c = JSON.parse(readFileSync(join(PKG, "cases", r.case_id, "case.json"), "utf8")), truth = JSON.parse(readFileSync(join(PKG, "truth", `${r.case_id}.json`), "utf8"));
      const src = c.files.filter((f) => [".md", ".tex", ".bib", ".csv"].includes(extname(f))).map((f) => `=== ${f} ===\n${readFileSync(join(PKG, "cases", r.case_id, f), "utf8")}`).join("\n\n");
      const poster = htmlToBlocks(readFileSync(resolve(work, r.artifact_paths.poster_html), "utf8")).blocks.filter((b) => b.kind === "row" || b.row == null).map((b) => (b.heading ? `\n## ${b.text}` : b.figure ? `[figure text] ${b.text}` : b.text)).join("\n");
      const facts = truth.facts.filter((f) => f.required).map((f) => `${f.id}: ${f.statement}${(f.qualifiers || []).length ? ` [qualifiers: ${f.qualifiers.map((q) => q.text).join("; ")}]` : ""}`).join("\n");
      const a = await ask(`${src}\n\n=== POSTER TEXT (lower-cased) ===\n${poster}\n\n=== FACTS ===\n${facts}`);
      const t = String(a.result), v = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1));
      if (!Array.isArray(v.unsupported) || !Array.isArray(v.facts)) throw new Error("the answer has another shape");
      appendFileSync(out, JSON.stringify({ run_id: r.run_id, task_id: r.task_id, case_id: r.case_id, model: Object.keys(a.modelUsage || {}).join("+") || model, unsupported: v.unsupported, facts: v.facts, required: truth.facts.filter((f) => f.required).length }) + "\n");
      console.log(`${r.run_id}: ${v.unsupported.length} unsupported, ${v.facts.filter((f) => f.given === "full").length}/${v.facts.length} facts in full`);
    } catch (e) { console.log(`${r.run_id}: no usable answer (${e.message})`); }
  }
}));
