// Ratings of rendered posters by a model that sees only the picture, to compare the skill's thresholds with (empty space,
// lettering, density). Not a human rating and not used as a score. Uses the signed-in Claude Code client's quota.
// usage: node evals/benchmark/rate-previews.mjs --images <dir> --model <id> --out <file.jsonl> [--jobs 3] [--match <text>]
import { appendFileSync, existsSync, readFileSync, readdirSync } from "node:fs";
import { spawn } from "node:child_process";
import { join, resolve } from "node:path";
const get = (n, d = null) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const dir = get("images"), model = get("model"), out = get("out");
if (!dir || !model || !out) { console.error("usage: node evals/benchmark/rate-previews.mjs --images <dir> --model <id> --out <file.jsonl> [--jobs 3]"); process.exit(2); }
const ASK = (f) => `Read the image ${f}. It is a scientific poster for a wall board. Judge the layout only, as a designer would, not the science. Answer with JSON only:
{"blank":0|1|2,"figures":0|1|2,"balance":0|1|2,"density":-1|0|1,"broken":true|false,"where":"<at most 20 words: the worst problem and where it is>"}
blank: 0 = no unused area worth mentioning, 1 = a visible unused area inside a panel or the page, 2 = large unused areas that make the poster look unfinished.
figures: 0 = at least one figure is too small to read from 1.5 m, 1 = usable, 2 = figures are large and clear (use 1 if there is no figure).
balance: 0 = lopsided, 1 = acceptable, 2 = well balanced. density: -1 = too little text for the area, 0 = about right, 1 = too much text.
broken: true if text overlaps, is cut off, or a figure has collapsed.`;
const ask = (f) => new Promise((ok, no) => { const p = spawn("claude", ["-p", ASK(f), "--model", model, "--output-format", "json", "--allowedTools", "Read", "--tools", "Read", "--strict-mcp-config", "--no-session-persistence", "--system-prompt", "You rate poster layouts from pictures."], { cwd: resolve(dir), stdio: ["ignore", "pipe", "pipe"] }); let o = ""; p.stdout.on("data", (d) => (o += d)); p.on("error", no); p.on("close", () => { try { ok(JSON.parse(o)); } catch { no(new Error("no JSON from the client")); } }); });
const done = new Set(existsSync(out) ? readFileSync(out, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l).image) : []);
const files = readdirSync(dir).filter((f) => f.endsWith(".png") && f.includes(get("match", "")) && !done.has(f)).sort();
let i = 0;
await Promise.all(Array.from({ length: Number(get("jobs", 3)) }, async () => { while (i < files.length) { const f = files[i++]; try { const r = await ask(join(resolve(dir), f)), t = String(r.result); appendFileSync(out, JSON.stringify({ image: f, model, ...JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)) }) + "\n"); } catch (e) { console.log(`${f}: ${e.message}`); } } }));
console.log(`${files.length} image(s)`);
