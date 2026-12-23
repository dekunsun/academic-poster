// How many known errors do the plugin's own evidence checks (claims.mjs) find? Two situations:
//   authored  the wrong statement was written by the poster's author, who also filed its numbers: the ledger is
//             built from the mutated text, as an agent would build it;
//   edited    a sound, tagged poster was changed afterwards: numbers that stayed keep their tags, new ones have none.
// Detected: the checks list more problems than they do for the unmutated poster (whose ledger, built by a script,
// is not complete for every LaTeX table). Advice for a person ("untagged number
// with the same value as a claim") is recorded apart.
// usage: node evals/benchmark/plugin-check.mjs --out <file.jsonl> --work <dir> [--jobs 4]
import { execFile } from "node:child_process";
import { appendFileSync, cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const get = (n, d = null) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../.."), PKG = join(ROOT, "academic-poster-benchmark-v1"), SKILL = join(ROOT, "plugins/academic-poster/skills/academic-poster");
const out = get("out"), work = get("work");
if (!out || !work) { console.error("usage: node evals/benchmark/plugin-check.mjs --out <file.jsonl> --work <dir> [--jobs 4]"); process.exit(2); }
const run = (args) => new Promise((ok) => execFile(process.execPath, args, { maxBuffer: 1 << 26 }, (e, so, se) => ok({ code: e ? e.code : 0, so, se })));
const check = async (poster) => { const r = await run([join(SKILL, "scripts/claims.mjs"), poster, "--json"]); const j = JSON.parse(r.so); return { problems: j.items.filter((i) => i.state !== "PASS").length, bad: j.checks.filter((c) => c.state !== "PASS").map((c) => `${c.id}: ${c.state} ${c.detail}`.slice(0, 240)), advice: (j.untaggedMatches || []).length }; };
const build = (id, dir, mutation) => run([join(PKG, "tools/build-reference.mjs"), "--case", id, "--skill", SKILL, "--out", dir, "--claims", ...(mutation ? ["--mutation", mutation] : [])]);
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const jobs = readdirSync(join(PKG, "mutations")).sort().flatMap((f) => readFileSync(join(PKG, "mutations", f), "utf8").trim().split("\n").map((l) => JSON.parse(l)));
const base = new Map();
for (const id of new Set(jobs.map((j) => j.case_id))) { const d = resolve(work, "base"); mkdirSync(d, { recursive: true }); await build(id, d); base.set(id, await check(join(d, id, "poster.html"))); if (base.get(id).bad.length) console.log(`${id}: the unmutated poster does not pass: ${base.get(id).bad}`); }
/** Put the new text into the element with this data-sid; tags of numbers that are still there are kept. */
function edit(html, sid, text) {
  const m = new RegExp(`(<([a-z0-9]+)\\b[^>]*data-sid="${sid}"[^>]*>)([\\s\\S]*?)(</\\2>)`).exec(html);
  if (!m) return null;
  let rest = esc(text), done = "";
  for (const t of m[3].matchAll(/<(\w+)[^>]*data-claim="[^"]*"[^>]*>([^<]*)<\/\1>/g)) { const i = rest.indexOf(t[2]); if (i < 0) continue; done += rest.slice(0, i) + t[0]; rest = rest.slice(i + t[2].length); }
  return html.slice(0, m.index) + m[1] + done + rest + m[4] + html.slice(m.index + m[0].length);
}
let next = 0;
await Promise.all(Array.from({ length: Number(get("jobs", 4)) }, async () => {
  while (next < jobs.length) {
    const m = jobs[next++], line = { id: m.id, case_id: m.case_id, label: m.label, type: m.type, critical: !!m.critical }, b = base.get(m.case_id);
    const a = resolve(work, "authored", m.id.replace(".", "-")); mkdirSync(a, { recursive: true });
    const built = await build(m.case_id, a, m.id), folder = readdirSync(a)[0];
    const A = folder ? await check(join(a, folder, "poster.html")) : null;
    line.authored = A && { detected: A.problems > b.problems, by: A.bad, advice: A.advice - b.advice };
    if (!A) line.error = built.se.slice(0, 200);
    const e = resolve(work, "edited", m.id.replace(".", "-")); cpSync(resolve(work, "base", m.case_id), e, { recursive: true });
    const html = edit(readFileSync(join(e, "poster.html"), "utf8"), m.sid, m.text);
    if (html) { writeFileSync(join(e, "poster.html"), html); const E = await check(join(e, "poster.html")); line.edited = { detected: E.problems > b.problems, by: E.bad, advice: E.advice - b.advice }; } else line.edited = null;
    appendFileSync(out, JSON.stringify(line) + "\n");
  }
}));
