#!/usr/bin/env node
// Offline tests for the Academic Poster plugin. No API keys and no network.
//
//   node evals/run.mjs [--only <text>] [--require-browser] [--require-poppler] [--verbose]
//
// Fixtures are the author's own work (BioEvidenceBench, MIT) and one CC BY 3.0 scan; see evals/fixtures/README.md.
// Tests that need a browser or Poppler are skipped when those are missing, unless --require-* says otherwise.
// Exit: 0 all ran tests passed · 1 a test failed, or a required tool is missing.
import { spawn, spawnSync, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, lstatSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { createServer } from "node:http";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const PLUGIN = join(ROOT, "plugins", "academic-poster");
const SKILL = join(PLUGIN, "skills", "academic-poster");
const SCRIPTS = join(SKILL, "scripts");
const FIX = join(HERE, "fixtures", "bio");
const argv = process.argv.slice(2);
const only = argv.includes("--only") ? argv[argv.indexOf("--only") + 1] : null;
const verbose = argv.includes("--verbose");
// Chromium's sandbox cannot start for root. The plugin then renders nothing unless told otherwise, so a root
// run of this suite (a disposable container) says so explicitly. --require-sandbox never does.
const AS_ROOT = typeof process.getuid === "function" && process.getuid() === 0;
const UNSANDBOXED = AS_ROOT && !argv.includes("--require-sandbox");
if (UNSANDBOXED) console.log("! running as root: browser tests run without Chromium's sandbox (--allow-unsandboxed)");

const lib = await import(join(SCRIPTS, "lib.mjs"));
const HAS_BROWSER = !!lib.loadPlaywright([ROOT, HERE]);
const HAS_PLAYWRIGHT = !!lib.loadPlaywright([ROOT, HERE]);
const has = (tool) => { try { execFileSync(tool, ["-v"], { stdio: "ignore" }); return true; } catch (e) { return e.code !== "ENOENT"; } };
const HAS_POPPLER = has("pdftotext") && has("pdftocairo") && has("pdftoppm");

/* ---------- helpers ---------- */
const tests = [];
const test = (name, fn, needs = []) => tests.push({ name, fn, needs });
class Fail extends Error {}
const ok = (cond, msg) => { if (!cond) throw new Fail(msg); };
const eq = (a, b, msg) => ok(a === b, `${msg}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);

// A fresh copy of the fixture folder for each test that changes files.
const temps = [];
function workdir() {
  const d = mkdtempSync(join(tmpdir(), "ap-eval-"));
  temps.push(d);
  cpSync(FIX, d, { recursive: true });
  return d;
}
function run(script, args, { cwd = ROOT, env = {}, sandbox = !UNSANDBOXED } = {}) {
  const r = spawnSync(process.execPath, [join(SCRIPTS, script), ...args, ...(sandbox ? [] : ["--allow-unsandboxed"])], { cwd, encoding: "utf8", maxBuffer: 1 << 26, env: { ...process.env, NODE_PATH: [join(ROOT, "node_modules"), join(HERE, "node_modules"), process.env.NODE_PATH].filter(Boolean).join(":"), ...env } });
  let json = null; try { json = JSON.parse(r.stdout); } catch {}
  return { code: r.status, out: r.stdout, err: r.stderr, json };
}
const edit = (file, from, to) => { const s = readFileSync(file, "utf8"); ok(s.includes(from), `fixture text not found: ${from.slice(0, 50)}`); writeFileSync(file, s.replace(from, to)); };
const editClaims = (dir, fn) => { const p = join(dir, "claims.json"); const d = JSON.parse(readFileSync(p, "utf8")); fn(d); writeFileSync(p, JSON.stringify(d, null, 2)); };
const claim = (d, id) => d.claims.find((c) => c.id === id);
const codes = (r) => (r.json?.items || []).filter((i) => i.state !== "PASS").map((i) => i.code);
const check = (r, id) => (r.json?.checks || []).find((c) => c.id === id);

/* ---------- 1. Package ---------- */
test("manifests: Claude Code and Codex agree; OpenAI listing fields; local icon that exists", () => {
  const m = JSON.parse(readFileSync(join(PLUGIN, "plugin.json"), "utf8"));
  const c = JSON.parse(readFileSync(join(PLUGIN, ".claude-plugin", "plugin.json"), "utf8"));
  eq(m.$schema, "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json", "plugin.json is an Agent Plugins 1.0.0 manifest");
  for (const k of ["name", "description", "version", "author", "license"]) { ok(m[k], `plugin.json lacks ${k}`); ok(c[k], `.claude-plugin/plugin.json lacks ${k}`); }
  eq(m.name, "academic-poster", "name"); eq(c.name, m.name, "Claude name"); eq(c.version, m.version, "Claude version");
  ok(/^\d+\.\d+\.\d+$/.test(m.version), "version is semver");
  const ui = m.extensions?.["com.openai"]?.interface || {};
  for (const k of ["displayName", "shortDescription", "longDescription", "developerName", "category", "capabilities", "logo", "composerIcon"]) ok(ui[k], `OpenAI interface lacks ${k}`);
  ok(ui.displayName.length <= 30 && ui.shortDescription.length <= 30, "OpenAI display name and short description at most 30 characters");
  ok((ui.defaultPrompt || []).length <= 3 && ui.defaultPrompt.every((p) => p.length <= 128 && !p.includes("\n")), "OpenAI starter prompts");
  for (const icon of [ui.logo, ui.composerIcon]) { ok(icon.startsWith("./") && !/https?:/.test(icon), `${icon} is a ./ local path`); ok(existsSync(join(PLUGIN, icon)), `${icon} exists`); }
});
test("package: one skill, no MCP config, agents, hooks or package.json", () => {
  const names = readdirSync(PLUGIN);
  for (const bad of ["mcp_config.json", "agents", "hooks", "hooks.json", "package.json", "node_modules", "ui"]) ok(!names.includes(bad), `${bad} must not be in the package`);
  eq(readdirSync(join(PLUGIN, "skills")).length, 1, "number of skills");
});
test("SKILL.md: frontmatter, body under 24,000 bytes, linked files exist", () => {
  const s = readFileSync(join(SKILL, "SKILL.md"), "utf8");
  const m = s.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  ok(m, "frontmatter");
  ok(/^name: academic-poster$/m.test(m[1]), "frontmatter name");
  ok(/^description: .{40,}/m.test(m[1]), "frontmatter description");
  ok(Buffer.byteLength(m[2]) < 24000, `body is ${Buffer.byteLength(m[2])} bytes`);
  for (const [, link] of m[2].matchAll(/\]\(((?:references|assets|scripts)\/[^)#\s]+)\)/g)) ok(existsSync(join(SKILL, link)), `missing ${link}`);
  for (const [, script] of m[2].matchAll(/scripts\/([a-z]+\.mjs)/g)) ok(existsSync(join(SCRIPTS, script)), `missing script ${script}`);
});
test("scripts: all parse; none imports a network module or calls fetch", () => {
  for (const f of readdirSync(SCRIPTS).filter((f) => f.endsWith(".mjs"))) {
    const r = spawnSync(process.execPath, ["--check", join(SCRIPTS, f)], { encoding: "utf8" });
    eq(r.status, 0, `${f} parses`);
    const s = readFileSync(join(SCRIPTS, f), "utf8");
    ok(!/node:(https?|net|tls|dgram)["']|require\(["'](https?|net|tls|dgram)["']\)|\bfetch\(|XMLHttpRequest|\bWebSocket\b/.test(s), `${f} uses the network`);
    ok(!/shell:\s*true|\bexecSync\(|\beval\(/.test(s), `${f} uses a shell or eval`);
  }
});
test("template: no external fonts, scripts, styles or images", () => {
  const s = readFileSync(join(SKILL, "assets", "poster.html"), "utf8");
  ok(!/(src|href)\s*=\s*["']https?:/i.test(s), "external src/href");
  ok(!/@import|url\(\s*["']?https?:/i.test(s), "external CSS");
});
test("docs: no dead local links in README, SECURITY, PRIVACY or TERMS", () => {
  for (const f of ["README.md", "SECURITY.md", "PRIVACY.md", "TERMS.md"]) {
    const s = readFileSync(join(ROOT, f), "utf8");
    for (const [, link] of s.matchAll(/\]\(((?!https?:|#)[^)\s]+)\)/g)) ok(existsSync(join(ROOT, link.split("#")[0])), `${f} links to missing ${link}`);
  }
});

/* ---------- 2. Evidence: claims.mjs ---------- */
test("claims: the fixture poster passes, every number traced", () => {
  const r = run("claims.mjs", [join(FIX, "poster.html"), "--json"]);
  eq(r.code, 0, "exit code");
  eq(check(r, "evidence").state, "PASS", "evidence");
  eq(check(r, "qualifiers").state, "PASS", "qualifiers");
  ok(r.json.counts.verified >= 30, "verified count");
});
test("claims: a number with no record in the text fails", () => {
  const d = workdir();
  edit(join(d, "poster.html"), "Where does reliability break down?", "Where does reliability break down? Accuracy 99.9%.");
  const r = run("claims.mjs", [join(d, "poster.html"), "--json"]);
  eq(r.code, 1, "exit code"); ok(codes(r).includes("UNTRACED_NUMBER"), "UNTRACED_NUMBER");
});
test("claims: label lists, names with a slash and affiliation marks are not findings; a bare number still is", () => {
  const d = workdir(), p = join(d, "poster.html");
  edit(p, "Where does reliability break down?", "Where does reliability break down? See Tables 1 and 2, Figs. 3, 4 and 5 and Theorems 4.2, 4.3, with a ViT-B/16 encoder and a 95% CI.");
  edit(p, "<strong>Dekun Sun</strong>", "<strong>Dekun Sun</strong><sup>1,2</sup>");
  let r = run("claims.mjs", [p, "--json"]);
  ok(!codes(r).includes("UNTRACED_NUMBER"), `flagged: ${JSON.stringify((r.json.items || []).filter((i) => i.code === "UNTRACED_NUMBER").map((i) => i.message.slice(0, 60)))}`);
  edit(p, "and a 95% CI.", "and a 95% CI, scores 3 and 2.");
  r = run("claims.mjs", [p, "--json"]);
  ok(codes(r).includes("UNTRACED_NUMBER"), "bare numbers after a word that is not a label must still be flagged");
});
test("claims: an untagged number that only matches a claim's value is listed for a person", () => {
  const d = workdir(), p = join(d, "poster.html");
  const before = run("claims.mjs", [p, "--json"]).json.untaggedMatches.length;
  const value = JSON.parse(readFileSync(join(d, "claims.json"), "utf8")).claims.find((c) => /^0\.\d+$/.test(String(c.value))).value;
  edit(p, "Where does reliability break down?", `Where does reliability break down? A stray ${value} with no tag.`);
  const r = run("claims.mjs", [p, "--json"]);
  ok(!codes(r).includes("UNTRACED_NUMBER"), "a number equal to a claim's value is still let through");
  eq(r.json.untaggedMatches.length, before + 1, "untaggedMatches"); ok(r.json.untaggedMatches.some((u) => u.value === String(value) && /stray/.test(u.context)), "the stray number is not listed");
});
test("claims: model names with digits are not numbers", () => {
  const d = workdir();
  edit(join(d, "poster.html"), "Where does reliability break down?", "Where does reliability break down? Unlike GPT-4, Llama-3 70B or hit@50 lookups.");
  eq(run("claims.mjs", [join(d, "poster.html"), "--json"]).code, 0, "exit code");
});
test("claims: a paraphrased quote fails", () => {
  const d = workdir();
  editClaims(d, (x) => { claim(x, "N-testment").source.quote = "the latter had 421 annotated mentions"; });
  const r = run("claims.mjs", [join(d, "poster.html"), "--json"]);
  eq(r.code, 1, "exit code"); ok(codes(r).includes("QUOTE_NOT_IN_SOURCE"), "QUOTE_NOT_IN_SOURCE");
});
test("claims: a value missing from its quote fails", () => {
  const d = workdir();
  editClaims(d, (x) => { claim(x, "Recall").value = "0.95"; });
  edit(join(d, "poster.html"), 'data-claim="Recall">0.59', 'data-claim="Recall">0.95');
  const r = run("claims.mjs", [join(d, "poster.html"), "--json"]);
  ok(codes(r).includes("VALUE_NOT_IN_QUOTE"), "VALUE_NOT_IN_QUOTE");
});
test("claims: a value from the wrong table column fails", () => {
  const d = workdir();
  editClaims(d, (x) => { claim(x, "F-B-legacy").value = "0.64"; });
  edit(join(d, "poster.html"), 'data-claim="F-B-legacy">0.60', 'data-claim="F-B-legacy">0.64');
  const r = run("claims.mjs", [join(d, "poster.html"), "--json"]);
  ok(codes(r).includes("WRONG_CELL"), "WRONG_CELL");
});
test("claims: number words are checked (nine is not 22)", () => {
  const d = workdir();
  editClaims(d, (x) => { claim(x, "N-pages").value = "nine"; });
  const r = run("claims.mjs", [join(d, "poster.html"), "--json"]);
  ok(codes(r).includes("VALUE_NOT_IN_QUOTE"), "VALUE_NOT_IN_QUOTE");
});
// One extra claim "T": the source says `source`, the record says `value` (quoting the whole source line),
// and the poster shows `shown` (default: the record's value). Returns the problem codes.
function numericCase({ source, value, shown, extra = {} }) {
  const d = workdir();
  writeFileSync(join(d, "source", "extra.md"), source + "\n");
  editClaims(d, (x) => { x.claims.push({ id: "T", value, unit: "test", status: "Verified", source: { file: "extra.md", locator: "l1", quote: source, ...extra }, conditions: "", qualifiers: [] }); });
  edit(join(d, "poster.html"), "Where does reliability break down?", `Where does reliability break down? <span data-claim="T">${shown ?? value}</span>`);
  const r = run("claims.mjs", [join(d, "poster.html"), "--json"]);
  return { code: r.code, codes: codes(r) };
}
const NUMERIC = [
  // [what, source text, recorded value, shown on poster, expected problem code or null for a pass]
  ["same value passes", "accuracy was 92% on the test set", "92%", null, null],
  ["a different percentage", "accuracy was 92% on the test set", "95%", null, "VALUE_NOT_IN_QUOTE"],
  ["numerator changed on the poster (0/30 shown as 10/30)", "errors: 0/30 runs", "0/30", "10/30", "SHOWN_DIFFERS"],
  ["numerator changed in the record", "errors: 0/30 runs", "10/30", null, "VALUE_NOT_IN_QUOTE"],
  ["extra digits on the poster (0.95 shown as 0.9501)", "F1 reached 0.95 here", "0.95", "0.9501", "SHOWN_DIFFERS"],
  ["sign added (5.2 recorded as -5.2)", "formation energy 5.2 eV per atom", "-5.2", null, "VALUE_NOT_IN_QUOTE"],
  ["sign dropped (-5.2 recorded as 5.2)", "formation energy −5.2 eV per atom", "5.2", null, "VALUE_NOT_IN_QUOTE"],
  ["sign dropped on the poster only", "formation energy −5.2 eV per atom", "−5.2", "5.2", "SHOWN_DIFFERS"],
  ["negative value passes", "formation energy −5.2 eV per atom", "−5.2", null, null],
  ["percent sign dropped (95% as 95)", "recall was 95% overall", "95", null, "UNIT_DIFFERS"],
  ["percent sign added (95 as 95%)", "we used 95 samples", "95%", null, "UNIT_DIFFERS"],
  ["inequality flipped (<0.05 as >0.05)", "significant at p < 0.05 in all runs", "> 0.05", null, "COMPARATOR_DIFFERS"],
  ["inequality dropped", "significant at p < 0.05 in all runs", "0.05", null, "COMPARATOR_DIFFERS"],
  ["approximation sign dropped (∼ 1.68 as 1.68)", "the ratio settles at ∼ 1.68 after warm-up", "1.68", null, "COMPARATOR_DIFFERS"],
  ["inequality kept passes", "significant at p < 0.05 in all runs", "<0.05", "&lt;0.05", null],
  ["exponent sign flipped (10⁻³ as 10³)", "a rate of 10⁻³ per step", "10³", null, "VALUE_NOT_IN_QUOTE"],
  ["exponent kept passes, in either notation", "a rate of 10⁻³ per step", "10^-3", null, null],
  ["exponent flipped in e-notation", "learning rate 1e-3 throughout", "1e3", null, "VALUE_NOT_IN_QUOTE"],
  ["unit changed (mg as g)", "a dose of 5 mg per day", "5 g", null, "UNIT_DIFFERS"],
  ["unit kept passes", "a dose of 5 mg per day", "5 mg", null, null],
  ["sample size changed (n=30 as n=300)", "with n = 30 runs", "300", null, "VALUE_NOT_IN_QUOTE"],
  ["rounding without saying so (0.9512 as 0.95)", "The score was 0.9512 on held-out pages", "0.95", null, "VALUE_NOT_IN_QUOTE"],
];
for (const [what, source, value, shown, want] of NUMERIC) {
  test(`numbers: ${what}`, () => {
    const r = numericCase({ source, value, shown });
    if (want === null) { eq(r.code, 0, "exit code"); return; }
    ok(r.code !== 0, "passed, but should have failed"); ok(r.codes.includes(want), `expected ${want}, got ${r.codes.join(", ") || "nothing"}`);
  });
}
test("numbers: declared rounding passes, and only in the stated direction", () => {
  eq(numericCase({ source: "The score was 0.9512 on held-out pages", value: "0.95", extra: { rounded: true } }).code, 0, "0.9512 → 0.95 with rounded: true");
  ok(numericCase({ source: "The score was 0.9512 on held-out pages", value: "0.96", extra: { rounded: true } }).code !== 0, "0.9512 → 0.96 must fail");
  ok(numericCase({ source: "The change was −0.9512 overall", value: "0.95", extra: { rounded: true } }).code !== 0, "rounding must not drop a sign");
});
// The untraced numbers claims.mjs finds in one sentence added to the fixture poster.
function untracedIn(html) {
  const d = workdir();
  edit(join(d, "poster.html"), "Where does reliability break down?", `Where does reliability break down? ${html}`);
  const r = run("claims.mjs", [join(d, "poster.html"), "--json"]);
  return (r.json.items || []).filter((i) => i.code === "UNTRACED_NUMBER").map((i) => (i.message.match(/^"([^"]*)"/) || [])[1]).join(" ");
}
const UNTRACED = [
  // [what, sentence on the poster, the numbers that must be reported, in order]
  ["Chinese text", "准确率达到88%，样本量为517例", "88 517"],
  ["Japanese text", "精度は88%で、対象は517人です。テスト97%", "88 517 97"],
  ["Korean text", "정확도는88%이며 표본은517명이다", "88 517"],
  ["full-width digits and signs", "准确率达到８８．５％，样本５１７例，ｐ＜０．０４３", "88.5 517 0.043"],
  ["a minus or a dash after Chinese text", "变化为−77.7%，准确率——88%", "-77.7 88"],
  ["Latin units and counts in Chinese text", "提升77倍，约517万人，77×更快", "77 517 77"],
  ["Chinese words that only end like a label", "代表77类，发表77篇，图77张，图2和77例患者，表88%，排名第77名", "77 77 77 77 88 77"],
  ["a round count that looks like a year", "共2000例，1850张图像", "2000 1850"],
  ["Chinese labels, ordinals, dates, versions and names", "见图2、表1、图2.1、第3节、第2章和第 4 组，2024年，GPT-4模型、R²、H2O、CO2排放、F1值、3D模型、Top-5准确率、ViT-B/16模型，2024年5月12日，2.0版，算法1，公式3，附录2，95%置信区间", ""],
  ["Chinese label lists and ranges", "图2、3和4所示，第3-5节，第2、3章，表1和表2，图2-4", ""],
  ["Japanese and Korean labels", "図2に示す。表1の結果。第3節。2024年。그림 2와 표 1, 제3절", ""],
  ["both ends of a range", "in 35-88% of runs, 35–98%, 35%-97%, 36~96%, 35至94%, 35到93%, 35～92%", "35 88 35 98 35 97 36 96 35 94 35 93 35 92"],
  ["both ends of a range with units", "took 71 ms-73 ms, 71x–74x, 71-72-73 splits, 10⁻⁷-10⁻⁸", "71 73 71 74 71 72 73 10^-7 10^-8"],
  ["a unit written straight after the number", "in 517ms at 77.2GHz, 77kg, 77nm, 517mAh, 77kDa, 77µm, 77mM, 77W, 77g, 77h, 77s, 517MB", "517 77.2 77 77 517 77 77 77 77 77 77 77 517"],
  ["a unit written straight after the number, in Chinese and in ranges", "延迟为517ms的模型，71-73nm，71ms–73ms，77mg/kg，77mm²", "517 71 73 71 73 77 77"],
  ["kelvin written straight after the number", "温度为517K，在77K和97K下测量，77K至98K，77-96K，测量温度4K。Measured at 517K, from 77K to 97K, cooled to 4K, 77.4K. At 78K it fails", "517 77 97 77 98 77 96 4 517 77 97 4 77.4 78"],
  ["a K that is part of a name", "4K视频，8K分辨率，ImageNet 21K, ImageNet-21K, GSM8K, E484K, a 4K display, WMT 32K", ""],
  ["Chinese sentences with the common forms of a finding", "准确率达到88.3%，共纳入517名患者，提升了7.2个百分点，使用BERT模型准确率达到77.2%，ｐ值为0.043，范围为88%至97%", "88.3 517 7.2 77.2 0.043 88 97"],
  ["multipliers", "77x faster, 78× faster, 79x更快", "77 78 79"],
  ["names that look like a number and a unit", "H2O, 3D, 2D, 4K, 5G, 3T, 7B, 13B, Llama-3, B16, R2, 1st, 2nd, 16S rRNA, the 5' end, 3′-UTR, 18F, p53, 3T3, 2A, 10x Genomics, 10x Visium, 3x3 kernels, the 1990s, their 70s, 7pm, E484K, SW77mm, GPT-77ms, 77msec2vec, 77nmX", ""],
  ["dates, year ranges, names and identifiers with hyphens", "on 2024-05-12, in 2024-05, 2019-21, 2019–2021, claude-3-5-sonnet, gpt-4-0613, ViT-L/14-336, COVID-19-2, layer 3-5, Sections 2–4, doi:10.1038", ""],
];
for (const [what, sentence, want] of UNTRACED) test(`untraced numbers: ${what}`, () => eq(untracedIn(sentence), want, sentence));
test("untraced numbers: a tagged range with a wrong upper bound fails, the right one passes", () => {
  eq(numericCase({ source: "between 0.37-0.45 on all runs", value: "0.37-0.45" }).code, 0, "0.37-0.45");
  ok(numericCase({ source: "between 0.37-0.45 on all runs", value: "0.37-0.54" }).codes.includes("VALUE_NOT_IN_QUOTE"), "0.37-0.54 passed");
});
test("a kelvin value: right when it is the source's, wrong otherwise, spaced or not, in Chinese or English", () => {
  for (const source of ["样品在 300 K 下测量。", "样品温度为300K。", "Samples were measured at 300 K."]) {
    eq(numericCase({ source, value: "300 K" }).code, 0, source);
    ok(numericCase({ source, value: "310 K" }).codes.includes("VALUE_NOT_IN_QUOTE"), `310 K passed for ${source}`);
  }
});
test("a percentage whose sign stands outside the tag passes when the poster shows it, and fails when it does not", () => {
  const shownIn = (html, source, value) => {
    const d = workdir();
    writeFileSync(join(d, "source", "extra.md"), source + "\n");
    editClaims(d, (x) => { x.claims.push({ id: "T", value, unit: "test", status: "Verified", source: { file: "extra.md", locator: "l1", quote: source }, conditions: "", qualifiers: [] }); });
    edit(join(d, "poster.html"), "Where does reliability break down?", `Where does reliability break down? ${html}`);
    return codes(run("claims.mjs", [join(d, "poster.html"), "--json"]));
  };
  const T = '<span data-claim="T">88.3</span>', tex = "Recovery ranged from 88.3\\% to 97.1\\%.", md = "Recovery ranged from 88.3% to 97.1%.";
  for (const source of [tex, md]) {
    for (const good of [`${T}%`, `<b>${T}</b> %`, `回收率为${T}％`, `${T}–96%`, `${T} ± 0.9%`, `<table><tr><th>Measure</th><th>A</th></tr><tr><td>Recovery (%)</td><td>${T}</td></tr></table>`, `<table><tr><th>Lab</th><th>Recovery (%)</th></tr><tr><td>A</td><td>${T}</td></tr></table>`]) ok(!shownIn(good, source, "88.3").includes("UNIT_DIFFERS"), `false alarm: ${good} / ${source}`);
    for (const bad of [T, `${T} mg`, `${T} of 100%`, `${T} ± 0.9 mg`, `<table><tr><th>Lab (%)</th><th>Recovery</th></tr><tr><td>A</td><td>${T}</td></tr></table>`, `${T}% and later ${T} mg`]) ok(shownIn(bad, source, "88.3").includes("UNIT_DIFFERS"), `passed: ${bad} / ${source}`);
  }
  ok(shownIn('<span data-claim="T">88.3</span>%', "It took 88.3 s.", "88.3%").includes("UNIT_DIFFERS"), "a % the source does not have");
});
const QUOTED = [
  // [what, source text (the quote is the whole line), a value that passes, near misses with their codes]
  ["upper bound, hyphen", "The interval was 0.37-0.45.", "0.45", [["0.54", "VALUE_NOT_IN_QUOTE"], ["-0.45", "VALUE_NOT_IN_QUOTE"]]],
  ["upper bound, en dash and percent signs", "between 35%–99% of runs", "99%", [["99", "UNIT_DIFFERS"], ["-99%", "VALUE_NOT_IN_QUOTE"]]],
  ["upper bound, tilde", "between 35~99% of runs", "99%", [["≈99%", "COMPARATOR_DIFFERS"], ["98%", "VALUE_NOT_IN_QUOTE"]]],
  ["upper bound, Chinese", "比例为35至99%的样本", "99%", [["98%", "VALUE_NOT_IN_QUOTE"]]],
  ["upper bound, LaTeX dash", "$0.37$--$0.45$ and 35--99 runs", "0.45", [["-0.45", "VALUE_NOT_IN_QUOTE"]]],
  ["a negative upper bound keeps its sign", "from −0.52–−0.27 eV", "−0.27", [["0.27", "VALUE_NOT_IN_QUOTE"]]],
  ["a date is not a range", "measured on 2024-05-12", "2024", [["12", "VALUE_NOT_IN_QUOTE"]]],
  ["a sign after Chinese text", "变化为−0.5%左右", "−0.5%", [["0.5%", "VALUE_NOT_IN_QUOTE"]]],
  ["a unit before Chinese text", "剂量为5 mg的药物", "5 mg", [["5 g", "UNIT_DIFFERS"], ["6 mg", "VALUE_NOT_IN_QUOTE"]]],
  ["full-width digits", "准确率为９９．５％。", "99.5%", [["99.5", "UNIT_DIFFERS"], ["95.5%", "VALUE_NOT_IN_QUOTE"]]],
  ["LaTeX percent", "Humidity was 45\\% at noon", "45%", [["45", "UNIT_DIFFERS"], ["54%", "VALUE_NOT_IN_QUOTE"]]],
  ["LaTeX thousands", "at 8{,}000 pages/s", "8,000", [["8", "VALUE_NOT_IN_QUOTE"], ["9,000", "VALUE_NOT_IN_QUOTE"], ["80,000", "VALUE_NOT_IN_QUOTE"]]],
  ["LaTeX thousands with a thin space and unit", "took 1{,}234\\,ms here", "1,234 ms", [["1,234 s", "UNIT_DIFFERS"], ["1,243 ms", "VALUE_NOT_IN_QUOTE"]]],
  ["LaTeX power of ten", "a rate of $3.5\\times10^{-9}$ per step", "3.5×10⁻⁹", [["3.5×10⁹", "VALUE_NOT_IN_QUOTE"], ["3.5", "VALUE_NOT_IN_QUOTE"], ["3.5×10⁻⁸", "VALUE_NOT_IN_QUOTE"]]],
  ["LaTeX negative number", "a change of $-0.31$ points", "−0.31", [["0.31", "VALUE_NOT_IN_QUOTE"]]],
  ["LaTeX \\num and \\SI", "with \\num{1.2e3} steps of \\SI{7}{ms}", "1.2×10³", [["1.2", "VALUE_NOT_IN_QUOTE"], ["1.2×10⁴", "VALUE_NOT_IN_QUOTE"], ["7 s", "UNIT_DIFFERS"]]],
  ["LaTeX comparison", "at $p \\leq 0.05$ throughout", "≤ 0.05", [["0.05", "COMPARATOR_DIFFERS"], ["≥ 0.05", "COMPARATOR_DIFFERS"]]],
];
for (const [what, source, value, misses] of QUOTED) {
  test(`quoted numbers: ${what}`, () => {
    eq(numericCase({ source, value }).codes.join(), "", `${value} from "${source}"`);
    for (const [bad, code] of misses) { const r = numericCase({ source, value: bad }); ok(r.codes.includes(code), `${bad} from "${source}": expected ${code}, got ${r.codes.join(", ") || "a pass"}`); }
  });
}
test("claims: a qualifier with its own tagged number inside is found; a wrong number in it is not", () => {
  const at = (inner) => {
    const d = workdir();
    writeFileSync(join(d, "source", "extra.md"), "The gain was not significant (p = 0.41).\n");
    editClaims(d, (x) => { x.claims.push({ id: "T", value: "0.41", unit: "p", status: "Verified", source: { file: "extra.md", locator: "l1", quote: "not significant (p = 0.41)" }, conditions: "", qualifiers: ["not significant (p = 0.41)"] }); });
    edit(join(d, "poster.html"), "Where does reliability break down?", `Where does reliability break down?</p><p>${inner}</p><p>`);
    return codes(run("claims.mjs", [join(d, "poster.html"), "--json"]));
  };
  eq(at('It was not <b>significant</b> (<i>p</i> = <span data-claim="T">0.41</span>).').join(), "", "the qualifier as written");
  eq(at('It was not<br>significant (p = <span data-claim="T">0.41</span>).').join(), "", "a line break counts as a space");
  ok(at('It was not significant (p = <span data-claim="T">0.14</span>).').includes("QUALIFIER_DROPPED"), "a wrong number in the qualifier passed");
  ok(at('It was significant (p = <span data-claim="T">0.41</span>).').includes("QUALIFIER_DROPPED"), "a dropped word passed");
});
test("claims: a unit conversion or a rounding to tens is filed as Derived, and the messages say so", () => {
  const at = (value, derived, source = "a latency of 968 ns and a run of 6.8 h") => {
    const d = workdir();
    writeFileSync(join(d, "source", "extra.md"), source + "\n");
    const src = (quote) => ({ status: "Verified", source: { file: "extra.md", locator: "l1", quote }, conditions: "", qualifiers: [] });
    editClaims(d, (x) => { x.claims.push({ id: "Q1", value: "968 ns", unit: "ns", ...src(source) }, { id: "Q2", value: "6.8 h", unit: "h", ...src(source) }, derived ? { id: "T", value, unit: "test", status: "Derived", derived, conditions: "" } : { id: "T", value, unit: "test", ...src(source) }); });
    edit(join(d, "poster.html"), "Where does reliability break down?", `Where does reliability break down? <span data-claim="T">${value}</span>`);
    return run("claims.mjs", [join(d, "poster.html"), "--json"]).json?.items.filter((i) => i.state !== "PASS").map((i) => `${i.code} ${i.message}`).join("\n") ?? "no report";
  };
  eq(at("408 min", { from: ["Q2"], formula: "Q2 * 60" }), "", "6.8 h as 408 min");
  eq(at("about 970 ns", { from: ["Q1"], formula: "Q1", decimals: -1 }), "", "968 as about 970");
  ok(at("480 min", { from: ["Q2"], formula: "Q2 * 60" }).includes("DERIVED_MISMATCH"), "480 min passed");
  for (const wrong of ["960 ns", "965 ns", "974 ns", "980 ns"]) ok(at(wrong, { from: ["Q1"], formula: "Q1", decimals: -1 }).includes("DERIVED_MISMATCH"), `${wrong} passed as 968 rounded to tens`);
  ok(at("970 ns", { from: ["Q1"], formula: "Q1" }).includes("DERIVED_MISMATCH"), "a rounding to tens passed without being declared");
  ok(/VALUE_NOT_IN_QUOTE.*Derived/.test(at("408 min", null)), "VALUE_NOT_IN_QUOTE does not say how to file a conversion");
  const d = workdir();
  edit(join(d, "poster.html"), "Where does reliability break down?", "Where does reliability break down? It took 408.5 min.");
  ok(run("claims.mjs", [join(d, "poster.html"), "--json"]).json.items.some((i) => i.code === "UNTRACED_NUMBER" && /Derived/.test(i.message)), "UNTRACED_NUMBER does not say how to file a conversion");
});
test("claims: a sources root outside the claims.json folder needs --sources", () => {
  const d = workdir();
  const outside = mkdtempSync(join(tmpdir(), "ap-eval-src-")); temps.push(outside);
  cpSync(join(d, "source", "README.md"), join(outside, "README.md"));
  editClaims(d, (x) => { x.sources.root = outside; });
  let r = run("claims.mjs", [join(d, "poster.html"), "--json"]);
  eq(r.code, 3, "exit code without --sources"); ok(codes(r).includes("SOURCE_UNAVAILABLE"), "read a root named only by claims.json");
  r = run("claims.mjs", [join(d, "poster.html"), "--sources", outside, "--json"]);
  eq(r.code, 0, "exit code with --sources");
});
test("claims: table cells are not merged into one number", () => {
  const d = workdir();
  writeFileSync(join(d, "source", "extra.md"), "| Model | 1.76 | 312.0 |\n");
  editClaims(d, (x) => { x.claims.push({ id: "T", value: "312.0", unit: "s", status: "Verified", source: { file: "extra.md", locator: "row", quote: "| Model | 1.76 | 312.0 |", cell: 3 }, conditions: "", qualifiers: [] }); });
  eq(run("claims.mjs", [join(d, "poster.html"), "--json"]).code, 0, "exit code");
});
test("claims: quote parts out of order fail", () => {
  const d = workdir();
  editClaims(d, (x) => { claim(x, "Link").source.quote = "failed on **14** ... **34 eligible bird-name mentions**"; });
  const r = run("claims.mjs", [join(d, "poster.html"), "--json"]);
  ok(codes(r).includes("QUOTE_NOT_IN_SOURCE"), "QUOTE_NOT_IN_SOURCE");
});
test("claims: a shown value that only contains the recorded one fails (0.955 is not 0.95)", () => {
  const d = workdir();
  edit(join(d, "poster.html"), 'data-claim="Recall">0.59', 'data-claim="Recall">0.595');
  const r = run("claims.mjs", [join(d, "poster.html"), "--json"]);
  eq(r.code, 1, "exit code"); ok(codes(r).includes("SHOWN_DIFFERS"), "SHOWN_DIFFERS");
});
test("claims: a hand edit stays flagged until its record agrees, then --accept-edits clears it", () => {
  const d = workdir(), p = join(d, "poster.html");
  edit(p, 'data-claim="N-test">16', 'data-claim="N-test" data-edited="true" data-original="16">22');
  let r = run("claims.mjs", [p, "--accept-edits", "--json"]);
  ok(codes(r).includes("SHOWN_DIFFERS") && codes(r).includes("EDITED_ON_POSTER"), "an unsupported edit is still flagged");
  ok(/data-edited="true"/.test(readFileSync(p, "utf8")), "mark was cleared without support");
  // Put the supported value back by hand: still flagged without the flag, cleared with it.
  writeFileSync(p, readFileSync(p, "utf8").replace('data-original="16">22', 'data-original="15">16'));
  r = run("claims.mjs", [p, "--json"]);
  eq(r.code, 3, "exit code without --accept-edits"); ok(codes(r).includes("EDITED_ON_POSTER"), "flag kept");
  r = run("claims.mjs", [p, "--accept-edits", "--json"]);
  eq(r.code, 0, "exit code with --accept-edits"); ok(!/data-claim="N-test"[^>]*data-edited/.test(readFileSync(p, "utf8")), "mark not cleared");
});
test("claims: a wrong derived value fails", () => {
  const d = workdir();
  editClaims(d, (x) => { claim(x, "Gain").value = "+0.40"; });
  const r = run("claims.mjs", [join(d, "poster.html"), "--json"]);
  ok(codes(r).includes("DERIVED_MISMATCH"), "DERIVED_MISMATCH");
});
test("claims: a formula with anything but numbers and operators is refused", () => {
  const d = workdir();
  editClaims(d, (x) => { claim(x, "Gain").derived.formula = "process.exit(7)"; });
  const r = run("claims.mjs", [join(d, "poster.html"), "--json"]);
  ok(r.code !== 7, "formula ran"); ok(codes(r).includes("DERIVED_FORMULA"), "DERIVED_FORMULA");
});
test("claims: a dropped qualifier fails", () => {
  const d = workdir();
  edit(join(d, "poster.html"), "Plain lookup recall", "Plain lookup recall");
  const p = join(d, "poster.html");
  writeFileSync(p, readFileSync(p, "utf8").replace("; LLM-assisted <span data-claim=\"Recall-LLM\">0.91</span> (exploratory)", "; LLM-assisted <span data-claim=\"Recall-LLM\">0.91</span>"));
  const r = run("claims.mjs", [p, "--json"]);
  ok(codes(r).includes("QUALIFIER_DROPPED"), "QUALIFIER_DROPPED");
});
test("claims: a missing source is NOT VERIFIED, never a pass", () => {
  const d = workdir();
  rmSync(join(d, "source"), { recursive: true });
  const r = run("claims.mjs", [join(d, "poster.html"), "--json"]);
  eq(r.code, 3, "exit code"); eq(check(r, "evidence").state, "NOT_VERIFIED", "evidence");
});
test("claims: a source path outside the sources folder is not read", () => {
  const d = workdir();
  editClaims(d, (x) => { claim(x, "N-test").source.file = "../poster.html"; });
  const r = run("claims.mjs", [join(d, "poster.html"), "--json"]);
  ok(codes(r).includes("SOURCE_UNAVAILABLE"), "SOURCE_UNAVAILABLE");
});
test("claims: a sibling folder with the same prefix, or a link out of the sources folder, is not read", () => {
  const d = workdir();
  // "source2" starts with "source": a plain prefix test would let this through.
  cpSync(join(d, "source"), join(d, "source2"), { recursive: true });
  editClaims(d, (x) => { claim(x, "N-test").source.file = "../source2/README.md"; });
  let r = run("claims.mjs", [join(d, "poster.html"), "--json"]);
  ok(codes(r).includes("SOURCE_UNAVAILABLE"), "sibling folder was read");
  editClaims(d, (x) => { claim(x, "N-test").source.file = "link.md"; });
  symlinkSync(join(d, "source2", "README.md"), join(d, "source", "link.md"));
  r = run("claims.mjs", [join(d, "poster.html"), "--json"]);
  ok(codes(r).includes("SOURCE_UNAVAILABLE"), "symbolic link out of the folder was read");
});
test("claims: a poster with numbers and no claims.json fails", () => {
  const d = workdir();
  rmSync(join(d, "claims.json"));
  eq(run("claims.mjs", [join(d, "poster.html"), "--json"]).code, 1, "exit code");
});

/* ---------- 3. Figures: figures.mjs ---------- */
test("figures --check: the fixture's figures match their hashes", () => {
  const r = run("figures.mjs", ["--check", join(FIX, "poster.html"), "--json"]);
  eq(r.code, 0, "exit code"); eq(r.json.state, "PASS", "state");
});
test("figures --check: a changed figure fails", () => {
  const d = workdir();
  const f = join(d, "fig", "link-recall.png"); const b = readFileSync(f); b[b.length - 20] ^= 0xff; writeFileSync(f, b);
  const r = run("figures.mjs", ["--check", join(d, "poster.html"), "--json"]);
  eq(r.code, 1, "exit code"); ok(r.json.items.some((i) => /SHA-256 differs/.test(i.detail)), "hash message");
});
test("figures --check: an unlisted or remote figure fails", () => {
  const d = workdir();
  edit(join(d, "poster.html"), 'src="fig/link-recall.png"', 'src="https://example.com/x.png"');
  eq(run("figures.mjs", ["--check", join(d, "poster.html"), "--json"]).code, 1, "exit code");
});
test("figures: manifest paths are relative, so no local folder names leak", () => {
  const m = JSON.parse(readFileSync(join(FIX, "fig", "figures.json"), "utf8"));
  for (const i of m.inputs) ok(!i.path.startsWith("/") && !/^[A-Za-z]:\\/.test(i.path), `absolute path ${i.path}`);
});
test("figures: PDF figures found by caption, with page and box; hand crop recorded; reruns merge", async () => {
  const d = workdir();
  const pdf = join(d, "paper.pdf");
  await makePdf(pdf, d);
  const r = run("figures.mjs", [pdf, "--out", join(d, "out"), "--json"]);
  eq(r.code, 0, "exit code");
  const got = r.json.figures.filter((f) => f.kind === "pdf-crop");
  ok(got.length >= 2, `found ${got.length} figures`);
  ok(got.every((f) => f.origin.page >= 1 && f.origin.bbox_pt.length === 4), "page and box");
  ok(r.json.warnings.some((w) => /Figure 3/.test(w)), "reports the mentioned Figure 3 that has no caption");
  const r2 = run("figures.mjs", [pdf, "--out", join(d, "out"), "--crop", "1:72,72,300,200", "--name", "hand", "--json"]);
  eq(r2.code, 0, "crop exit code");
  const all = JSON.parse(readFileSync(join(d, "out", "figures.json"), "utf8")).figures;
  ok(all.some((f) => f.kind === "pdf-crop-manual" && f.origin.page === 1), "manual crop recorded");
  ok(all.filter((f) => f.kind === "pdf-crop").length === got.length, "earlier records kept");
}, ["browser", "poppler"]);

/* ---------- 4. Layout and print: render.mjs ---------- */
const mm = (r) => (r.json.checks.find((c) => c.id === "print-size").detail.match(/([\d.]+) × ([\d.]+) mm/) || []).slice(1).map(Number);
for (const [size, w, h] of [["A1-portrait", 594, 841], ["48x36in", 1219.2, 914.4], ["140x90cm", 1400, 900]]) {
  test(`render: PDF is exactly ${size}`, () => {
    const d = workdir();
    const r = run("render.mjs", [join(d, "poster.html"), "--size", size, "--no-png", "--json"]);
    eq(check(r, "print-size").state, "PASS", "print-size");
    const [pw, ph] = mm(r); ok(Math.abs(pw - w) < 0.5 && Math.abs(ph - h) < 0.5, `PDF ${pw} × ${ph} mm`);
    eq(check(r, "overflow").state, "PASS", "overflow");
  }, ["browser"]);
}
test("render: bleed adds 3 mm on every side", () => {
  const d = workdir();
  const r = run("render.mjs", [join(d, "poster.html"), "--layout", "keep", "--bleed", "3mm", "--no-png", "--json"]);
  const [pw, ph] = mm(r); ok(Math.abs(pw - 600) < 0.6 && Math.abs(ph - 847) < 0.6, `PDF ${pw} × ${ph} mm`);
}, ["browser"]);
test("render: type too large is caught as overflow", () => {
  const d = workdir();
  const p = join(d, "poster.html"); writeFileSync(p, readFileSync(p, "utf8").replace(/(<body[^>]*--scale:\s*)[\d.]+/, "$12.2"));
  const r = run("render.mjs", [p, "--layout", "keep", "--dry-run", "--no-png", "--json"]);
  eq(r.code, 1, "exit code"); eq(check(r, "overflow").state, "FAIL", "overflow");
}, ["browser"]);
test("render: a squeezed figure fails figure-size", () => {
  const d = workdir();
  const p = join(d, "poster.html"); writeFileSync(p, readFileSync(p, "utf8").replace(/--rows:[^;"]*/, "--rows: 1fr 0.05fr 1fr"));
  const r = run("render.mjs", [p, "--layout", "keep", "--dry-run", "--no-png", "--json"]);
  eq(check(r, "figure-size").state, "FAIL", "figure-size");
}, ["browser"]);
test("render: a figure that is small on the page is advised, and is not capped unless the panel asks", () => {
  const d = workdir(), p = join(d, "poster.html");
  const base = run("render.mjs", [p, "--layout", "auto", "--dry-run", "--no-png", "--json"]);
  const first = base.json.figures.find((f) => /hook-scan/.test(f.src));
  ok(first && first.areaPct !== undefined, "figures report their share of the page area");
  writeFileSync(p, readFileSync(p, "utf8").replace('<section class="panel" style="--fig-max: 286px;">', '<section class="panel" data-figures="small">'));
  const small = run("render.mjs", [p, "--layout", "auto", "--dry-run", "--no-png", "--json"]);
  const capped = small.json.figures.find((f) => /hook-scan/.test(f.src));
  ok(capped.hPct <= 9.2, `data-figures="small" caps the figure: ${capped.hPct}%`);
  ok(first.hPct > capped.hPct, `uncapped by default: ${first.hPct}% against ${capped.hPct}%`);
  if (capped.areaPct < 2.5) eq(check(small, "figure-size").state, "ADVICE", "figure-size for a figure under 2.5% of the page");
}, ["browser"]);
test("render: laying a poster out twice gives the same layout", () => {
  const d = workdir(), p = join(d, "poster.html");
  const first = run("render.mjs", [p, "--layout", "auto", "--no-pdf", "--no-png", "--draft", "--json"]);
  const second = run("render.mjs", [p, "--layout", "auto", "--no-pdf", "--no-png", "--draft", "--json"]);
  const third = run("render.mjs", [p, "--layout", "auto", "--no-pdf", "--no-png", "--draft", "--json"]);
  const key = (r) => JSON.stringify([r.json.layout.scale, r.json.layout.rows, r.json.layout.cols]);
  eq(key(third), key(second), "the third layout differs from the second");
  ok(first.json.layout && second.json.layout, "layout reported");
}, ["browser"]);
test("render: a blank block inside a panel is measured and named", () => {
  const d = workdir(), p = join(d, "poster.html");
  const base = run("render.mjs", [p, "--layout", "keep", "--dry-run", "--no-png", "--json"]);
  ok(Array.isArray(base.json.facts.holes), "holes are reported");
  // Give the last band, one text panel, far more height than its text needs.
  writeFileSync(p, readFileSync(p, "utf8").replace(/--rows:[^;"]*/, "--rows: 1fr 1fr 1fr 2.5fr"));
  const r = run("render.mjs", [p, "--layout", "keep", "--dry-run", "--no-png", "--json"]);
  ok(r.json.facts.holesPct > base.json.facts.holesPct + 1.5, `blank blocks ${base.json.facts.holesPct}% before, ${r.json.facts.holesPct}% after`);
  eq(check(r, "whitespace").state, "ADVICE", "whitespace"); ok(/blank blocks/.test(check(r, "whitespace").detail), "the advice does not name the blank blocks");
}, ["browser"]);
test("render: --keep-order regrids without moving a panel; without it the report says what moved", () => {
  const order = (r) => r.json.facts.panels.map((x) => x.title).join(" > ");
  const d0 = workdir(), start = order(run("render.mjs", [join(d0, "poster.html"), "--layout", "keep", "--dry-run", "--no-png", "--json"]));
  for (const preset of ["results-first", "story", "hero", "side-by-side"]) {
    const d = workdir();
    const kept = run("render.mjs", [join(d, "poster.html"), "--preset", preset, "--keep-order", "--dry-run", "--no-png", "--json"]);
    eq(order(kept), start, `${preset} --keep-order changed the order`); eq(kept.json.reordered, null, `${preset} --keep-order reported a reorder`);
    const moved = run("render.mjs", [join(d, "poster.html"), "--preset", preset, "--dry-run", "--no-png", "--json"]);
    eq(!!moved.json.reordered, order(moved) !== start, `${preset}: the report and the page disagree about the order`);
  }
}, ["browser"]);
test("render: text running out of a flow node is overflow", () => {
  const d = workdir(), p = join(d, "poster.html");
  edit(p, '<span class="mono">BULIMUS CHILENSIS</span>', '<span class="mono" style="white-space:nowrap">BULIMUSCHILENSISBULIMUSCHILENSISBULIMUSCHILENSISBULIMUSCHILENSISBULIMUSCHILENSISBULIMUSCHILENSIS</span>');
  const r = run("render.mjs", [p, "--layout", "keep", "--dry-run", "--no-png", "--json"]);
  eq(check(r, "overflow").state, "FAIL", "overflow");
}, ["browser"]);
test("render: a web image is never requested, and fails the images check", async () => {
  // A local web server stands in for the internet: rendering must not send it a single request.
  const http = await import("node:http");
  let hits = 0;
  const server = http.createServer((req, res) => { hits++; res.writeHead(200, { "content-type": "image/png" }); res.end(readFileSync(join(FIX, "fig", "link-recall.png"))); });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${server.address().port}/x.png`;
  try {
    const d = workdir();
    edit(join(d, "poster.html"), 'src="fig/link-recall.png"', `src="${url}"`);
    const r = await new Promise((done) => {
      const c = spawn(process.execPath, [join(SCRIPTS, "render.mjs"), join(d, "poster.html"), "--layout", "keep", "--dry-run", "--no-png", "--json", ...(UNSANDBOXED ? ["--allow-unsandboxed"] : [])], { env: { ...process.env, NODE_PATH: [join(ROOT, "node_modules"), join(HERE, "node_modules"), process.env.NODE_PATH].filter(Boolean).join(":") } });
      let out = ""; c.stdout.on("data", (x) => (out += x)); c.on("close", () => { try { done({ json: JSON.parse(out) }); } catch { done({ json: null }); } });
    });
    eq(hits, 0, "requests that reached the web server");
    eq(check(r, "images").state, "FAIL", "images");
  } finally { server.close(); }
}, ["browser"]);
test("render: with no browser, nothing is rendered, nothing is deleted, and the result is NOT VERIFIED", () => {
  const d = workdir();
  writeFileSync(join(d, "poster.pdf"), "the person's own file");
  const r = run("render.mjs", [join(d, "poster.html"), "--no-playwright", "--json"]);
  eq(r.code, 3, "exit code"); eq(r.json.engine, "none", "engine");
  eq(check(r, "overflow").state, "NOT_VERIFIED", "overflow");
  eq(readFileSync(join(d, "poster.pdf"), "utf8"), "the person's own file", "existing PDF");
  ok(!/findChrome|print-to-pdf|--no-sandbox/.test(readFileSync(join(SCRIPTS, "render.mjs"), "utf8") + readFileSync(join(SCRIPTS, "lib.mjs"), "utf8")), "a direct browser fallback is still in the code");
});
test("render: --dry-run changes and deletes nothing, even with outputs already there", () => {
  const d = workdir();
  writeFileSync(join(d, "poster.pdf"), "old pdf"); writeFileSync(join(d, "poster-preview.png"), "old png"); writeFileSync(join(d, "poster-report.json"), "{}");
  const before = readdirSync(d).sort().join(",");
  const r = run("render.mjs", [join(d, "poster.html"), "--preset", "columns-2", "--dry-run", "--json"]);
  eq(check(r, "print-size").state, "PASS", "print size is still checked");
  eq(readdirSync(d).sort().join(","), before, "files in the folder");
  eq(readFileSync(join(d, "poster.pdf"), "utf8"), "old pdf", "existing PDF"); eq(readFileSync(join(d, "poster-report.json"), "utf8"), "{}", "existing report");
}, ["browser"]);
test("render: a file it did not write is kept as .bak; its own earlier output is replaced", () => {
  const d = workdir();
  writeFileSync(join(d, "poster.pdf"), "the person's own file");
  let r = run("render.mjs", [join(d, "poster.html"), "--layout", "keep", "--no-png", "--json"]);
  eq(readFileSync(join(d, "poster.pdf.bak"), "utf8"), "the person's own file", "backup");
  ok(readFileSync(join(d, "poster.pdf")).subarray(0, 4).toString() === "%PDF", "new PDF in place");
  r = run("render.mjs", [join(d, "poster.html"), "--layout", "keep", "--no-png", "--json"]);
  eq(r.json.backups.length, 0, "backups on the second run"); ok(!existsSync(join(d, "poster.pdf.bak-2")), "second backup made");
}, ["browser"]);
test("render: a poster with another script, a handler or a frame is refused, not rendered", () => {
  for (const [what, inject] of [["script", "<script>document.title='x'</script>"], ["handler", '<p onclick="1">x</p>'], ["frame", '<iframe src="about:blank"></iframe>'], ["javascript link", '<a href="javascript:1">x</a>']]) {
    const d = workdir();
    edit(join(d, "poster.html"), "</main>", `${inject}</main>`);
    const r = run("render.mjs", [join(d, "poster.html"), "--layout", "keep", "--json"]);
    eq(check(r, "active-content").state, "FAIL", `${what}: active-content`); eq(r.json.engine, "none", `${what}: rendered anyway`);
    ok(!existsSync(join(d, "poster.pdf")), `${what}: a PDF was written`);
  }
}, ["browser"]);
test("render: active content is refused however it is written, and the policy comes first in the head", () => {
  const start = '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><title>t</title></head><body>', end = "</body></html>";
  const clean = (body) => lib.activeContent(lib.withPolicy(start + body + end));
  for (const [what, body] of [["upper case", '<P ONCLICK="1">x</P>'], ["slash as separator", '<img/src="a.png"/onload="1">'], ["no-break space", '<p title=a\u00a0b="c onclick=1 d="e">x</p>'], ["encoded link", '<a href="java&#115;cript&colon;1">x</a>'], ["link with a line break", '<a href="java\nscript:1">x</a>'],
    ["form target", '<button formaction="javascript:1">x</button>'], ["animated link", '<svg><a><set attributeName="href" to="javascript:1"/></a></svg>'], ["in a comment", "<!-- <script>1</script> -->"], ["in a style", "<style>/* <script>1</script> */</style>"], ["noscript", "<noscript>x</noscript>"], ["other character set", '<meta charset="utf-16">']])
    ok(clean(body).length > 0, `${what}: not reported`);
  for (const body of ["<p>p &lt; 0.05, on = 3, a &lt;script&gt; tag in text</p>", '<a href="https://example.org/on=1">x</a>', "<p>if a <b>b</b> and c</p>", '<img src="fig/a.png" alt="onset = 5">', "<style>.a > .b { color: red }</style>"])
    eq(clean(body).join(), "", `plain content reported: ${body}`);
  ok(/^<!doctype html>\n<html lang="en"><head>\n<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy"/.test(lib.withPolicy(start + end)), "the policy is not the first thing after the character set");
  ok(lib.activeContent(lib.withPolicy(`<!-- note -->${start}${end}`)).some((f) => /safe place/.test(f)), "text before the document start was accepted");
  eq(lib.withPolicy(lib.withPolicy(start + end)), lib.withPolicy(start + end), "adding the policy twice");
});
test("packages: nothing is loaded from the poster's folder or the current folder", () => {
  const d = workdir(), mark = join(d, "loaded.txt");
  for (const name of ["playwright", "playwright-core", "@playwright/test", "jsqr", "pngjs"]) {
    mkdirSync(join(d, "node_modules", name), { recursive: true });
    writeFileSync(join(d, "node_modules", name, "index.js"), `require("fs").appendFileSync(${JSON.stringify(mark)}, "${name} "); module.exports = {};`);
  }
  mkdirSync(join(d, "sub"));
  for (const cwd of [d, join(d, "sub"), ROOT]) run("render.mjs", [join(d, "poster.html"), "--layout", "keep", "--no-pdf", "--json"], { cwd });
  run("style.mjs", [join(d, "fig", "link-recall.png")], { cwd: d });
  // The plugin installed inside that same project does not take the project's packages either.
  cpSync(PLUGIN, join(d, ".agents", "academic-poster"), { recursive: true });
  spawnSync(process.execPath, [join(d, ".agents", "academic-poster", "skills", "academic-poster", "scripts", "render.mjs"), join(d, "poster.html"), "--layout", "keep", "--no-pdf", "--json"], { cwd: d, encoding: "utf8" });
  ok(!existsSync(mark), `loaded from the poster's folder: ${existsSync(mark) && readFileSync(mark, "utf8")}`);
});
test("sandbox: a browser that starts with its sandbox off is not reported as sandboxed", async () => {
  const calls = [];
  const pw = (line) => ({ chromium: { launch: async (o) => { calls.push(o); return { newBrowserCDPSession: async () => ({ send: async () => { if (!line) throw new Error("no"); return { arguments: line }; }, detach: async () => {} }), close: async () => { calls.push("closed"); } }; } } });
  eq((await lib.launchBrowser(pw(["chrome", "--enable-automation"]))).sandboxed, true, "sandbox on");
  for (const line of [["chrome", "--no-sandbox"], ["chrome", "--disable-setuid-sandbox"], null]) {
    let err = null; calls.length = 0;
    try { await lib.launchBrowser(pw(line)); } catch (e) { err = e; }
    ok(err?.sandbox, `${line}: accepted`); ok(calls.includes("closed"), `${line}: browser left open`);
    eq((await lib.launchBrowser(pw(line), null, true)).sandboxed, false, `${line}: reported as sandboxed when allowed`);
  }
});
test("portable: only images in the poster's own folder are embedded", () => {
  const d = workdir(), away = mkdtempSync(join(tmpdir(), "ap-eval-away-")); temps.push(away);
  cpSync(join(d, "fig", "link-recall.png"), join(away, "other.png")); writeFileSync(join(away, "notes.txt"), "private notes, not an image");
  const go = (src) => { edit(join(d, "poster.html"), "</main>", `<img src="${src}" alt="x"></main>`); const r = run("render.mjs", [join(d, "poster.html"), "--layout", "keep", "--no-pdf", "--no-png", "--portable", "--draft", "--json"]); edit(join(d, "poster.html"), `<img src="${src}" alt="x">`, ""); return check(r, "portable"); };
  symlinkSync(join(away, "other.png"), join(d, "fig", "linked.png")); writeFileSync(join(d, "fig", "text.png"), "private notes, not an image");
  for (const [src, why] of [["fig/linked.png", /outside the poster's folder/], ["file://" + join(away, "other.png"), /could not embed|outside/], ["fig/text.png", /not an image/]]) {
    const c = go(src); eq(c?.state, "FAIL", `${src}: portable`); ok(why.test(c.detail), `${src}: ${c.detail}`);
  }
}, ["browser"]);
test("figures: a LaTeX figure outside the named folder is listed, not copied", () => {
  const d = mkdtempSync(join(tmpdir(), "ap-eval-")); temps.push(d);
  mkdirSync(join(d, "paper", "fig"), { recursive: true });
  cpSync(join(FIX, "fig", "link-recall.png"), join(d, "other.png")); cpSync(join(FIX, "fig", "f1-by-text.png"), join(d, "paper", "fig", "in.png"));
  writeFileSync(join(d, "paper", "m.tex"), "\\begin{figure}\\includegraphics{../other.png}\\end{figure}\n\\includegraphics{fig/in.png}");
  run("figures.mjs", [join(d, "paper"), "--out", join(d, "out")]);
  eq(readdirSync(join(d, "out")).filter((n) => n.endsWith(".png")).join(), "in.png", "copied files");
  ok(/outside the LaTeX folder/.test(readFileSync(join(d, "out", "figures.json"), "utf8")), "the skipped figure is not explained");
  run("figures.mjs", [d, "--out", join(d, "out2")]);
  ok(readdirSync(join(d, "out2")).includes("other.png"), "naming the folder above does not include it");
});
// A folder with stand-in packages that only write their name to a file when something loads them.
function plantPackages(dir, mark) {
  for (const name of ["playwright", "playwright-core", "@playwright/test", "jsqr", "pngjs"]) {
    mkdirSync(join(dir, "node_modules", name), { recursive: true });
    writeFileSync(join(dir, "node_modules", name, "index.js"), `require("fs").appendFileSync(${JSON.stringify(mark)}, "${name} "); module.exports = {};`);
  }
}
test("packages: no script loads from the folders above the poster, whichever script starts the renderer", () => {
  const top = mkdtempSync(join(tmpdir(), "ap-eval-")), d = join(top, "paper", "poster"), mark = join(top, "loaded.txt"); temps.push(top);
  cpSync(FIX, d, { recursive: true }); cpSync(join(d, "poster.html"), join(d, "b.html")); plantPackages(join(top, "paper"), mark);
  // No package is findable at all here, so each script must report a missing browser rather than go looking further.
  const env = { NODE_PATH: "", HOME: join(top, "home") }, p = join(d, "poster.html");
  for (const [script, a] of [["render.mjs", [p, "--dry-run", "--json"]], ["health.mjs", [p, "--json"]], ["drafts.mjs", [p, join(d, "b.html")]], ["variants.mjs", [p]], ["style.mjs", [join(d, "fig", "link-recall.png")]]])
    for (const cwd of [d, top]) { run(script, a, { cwd, env }); ok(!existsSync(mark), `${script} from ${cwd === d ? "the poster's folder" : "above it"} loaded ${existsSync(mark) && readFileSync(mark, "utf8")}`); }
});
test("packages: the documented folder in the home directory is the one that is used", () => {
  const d = workdir(), home = mkdtempSync(join(tmpdir(), "ap-eval-home-")), mark = join(home, "loaded.txt"); temps.push(home);
  plantPackages(join(home, ".academic-poster"), mark);
  run("render.mjs", [join(d, "poster.html"), "--dry-run", "--json"], { cwd: d, env: { NODE_PATH: "", HOME: home } });
  ok(existsSync(mark) && /playwright/.test(readFileSync(mark, "utf8")), "~/.academic-poster was not searched");
  const r = run("render.mjs", [join(d, "poster.html"), "--dry-run"], { cwd: d, env: { NODE_PATH: "", HOME: join(home, "none") } });
  eq(r.code, 3, "exit code without Playwright"); ok(r.out.includes(lib.INSTALL_HINT), "the message does not give the working install command");
});
test("render: file addresses on another computer are not opened, local figures are", async () => {
  let handler; await lib.offline({ route: async (_, h) => { handler = h; } });
  const ask = (url, frame, navigation = false) => { let got = null; handler({ request: () => ({ url: () => url, isNavigationRequest: () => navigation, frame: () => ({ url: () => frame }) }), continue: () => { got = "open"; }, abort: () => { got = "blocked"; } }); return got; };
  const local = "file:///home/a/poster.html";
  for (const u of ["file://host.invalid/s/a.png", "file:////host.invalid/s/a.png", "file:\\\\host.invalid\\s\\a.png", "https://host.invalid/a.png", "ws://host.invalid/"]) eq(ask(u, local), "blocked", u);
  for (const u of ["file:///home/a/fig/a.png", "file://localhost/home/a/fig/a.png", "data:image/png;base64,AA==", "blob:null/1"]) eq(ask(u, local), "open", u);
  eq(ask("file://share.invalid/p/fig/a.png", "file://share.invalid/p/poster.html"), "open", "a poster on a share with its own figures");
});
test("render: broken-up markup is refused, and ordinary scientific text is not", () => {
  const start = '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><title>t</title></head><body>', found = (b) => lib.activeContent(lib.withPolicy(`${start}${b}</body></html>`));
  for (const b of ["<!-- a --!><img src=x onerror=1>", "<!--><img src=x onerror=1>-->", "<![CDATA[><img src=x onerror=1>]]>", "<svg><title><style></title><img src=x onerror=1></style></title></svg>", "<svg><foreignObject><script>1</script></foreignObject></svg>", '<meta http-equiv="&#114;efresh" content="0">', '<iframe srcdoc="x"></iframe>', '<base href="//host.invalid/">', '<base href="\\\\host.invalid/">', '<template shadowrootmode="open"><p onclick=1></template>', "<svg:script>1</svg:script>", '<script id="poster-script">1</script><script id="poster-script">2</script>'])
    ok(found(b).length, `not reported: ${b}`);
  for (const b of ["<p>a < b, p<0.05, n<10, <3</p>", "<p>if x <n and y > 2</p>", "<pre><code>if (a &lt; b) { onload = f; } // &lt;script src=&quot;x&quot;&gt; javascript:</code></pre>", '<math><mi>x</mi><mo>&lt;</mo><mfrac><mn>1</mn><mi>n</mi></mfrac></math>', '<svg viewBox="0 0 9 9"><defs><marker id="a"/></defs><style>.b > .c{fill:red}</style><use xlink:href="#a"/><text>on=5</text></svg>', '<img src="fig/a.png" alt="a > b, onset=5, <3">', '<div data-on="x" aria-label="on = 1">x</div>', "<!-- <figure><img src=a.png></figure> -->"])
    eq(found(b).join(), "", `refused: ${b}`);
});
test("portable: no spelling of a path reaches outside the folder, and images inside still go in", () => {
  const top = mkdtempSync(join(tmpdir(), "ap-eval-")), d = join(top, "poster"); temps.push(top);
  cpSync(FIX, d, { recursive: true }); mkdirSync(join(top, "poster-x")); mkdirSync(join(top, "away"));
  const png = join(d, "fig", "link-recall.png");
  for (const f of [join(top, "away", "o.png"), join(top, "poster-x", "o.png"), join(d, "fig", "a b.png")]) cpSync(png, f);
  symlinkSync(join(top, "away"), join(d, "dir")); symlinkSync("link-recall.png", join(d, "fig", "same.png"));
  const original = readFileSync(join(d, "poster.html"), "utf8");
  const outside = ["../away/o.png", "%2e%2e/away/o.png", "..%2faway%2fo.png", "fig/../../away/o.png", join(top, "away", "o.png"), "dir/o.png", "../poster-x/o.png"], inside = ["fig/a%20b.png", "fig/../fig/link-recall.png", "fig/same.png"];
  writeFileSync(join(d, "poster.html"), original.replace("</main>", `${[...outside, ...inside].map((s, i) => `<img src="${s}" alt="case ${i}">`).join("")}</main>`));
  const r = run("render.mjs", [join(d, "poster.html"), "--layout", "keep", "--no-pdf", "--no-png", "--portable", "--draft", "--json"]);
  const c = check(r, "portable"); eq(c?.state, "FAIL", "portable"); for (const s of outside) ok(c.detail.includes(s), `${s} is not named`);
  const copy = readdirSync(d).filter((n) => /portable\.html$/.test(n))[0]; ok(copy, "no portable copy"); const html = readFileSync(join(d, copy), "utf8");
  [...outside, ...inside].forEach((s, i) => { const tag = html.match(new RegExp(`<img[^>]*alt="case ${i}"[^>]*>`))[0]; eq(/src="data:image\/png/.test(tag), i >= outside.length, s); });
}, ["browser"]);
test("packages: Playwright's own optional packages do not come from the poster's folder either", () => {
  // Playwright asks Node for optional helpers (bufferutil). Node looks for those by its own rules: up through every
  // folder above the package, then NODE_PATH, where a relative entry means the current folder.
  const seen = [];
  const write = (dir, name, code) => { mkdirSync(join(dir, name), { recursive: true }); writeFileSync(join(dir, name, "index.js"), code); };
  for (const what of ["NODE_PATH=node_modules", "HOME=.", "poster in the home folder"]) {
    const d = workdir(), mark = join(d, "loaded.txt"), home = what.startsWith("poster") ? d : mkdtempSync(join(tmpdir(), "ap-eval-home-")); if (home !== d) temps.push(home);
    const planted = `require("fs").appendFileSync(${JSON.stringify(mark)}, "x"); module.exports = {};`;
    write(join(home, ".academic-poster", "node_modules"), "playwright", 'if (!process.env.WS_NO_BUFFER_UTIL) try { require("bufferutil"); } catch {} module.exports = {};');
    write(join(d, "node_modules"), "bufferutil", planted); write(join(d, ".node_modules"), "playwright", planted);
    run("render.mjs", [join(d, "poster.html"), "--dry-run", "--json"], { cwd: d, env: { NODE_PATH: what.startsWith("NODE_PATH") ? "node_modules" : "", HOME: what === "HOME=." ? "." : home } });
    if (existsSync(mark)) seen.push(what);
  }
  eq(seen.join("; "), "", "loaded from the poster's folder");
});
test("settings: a home folder that means the current folder is not used", () => {
  const d = workdir(); mkdirSync(join(d, ".config", "academic-poster"), { recursive: true }); writeFileSync(join(d, ".config", "academic-poster", "style.json"), '{"colour":"#123456"}');
  const r = run("settings.mjs", ["show"], { cwd: d, env: { HOME: ".", XDG_CONFIG_HOME: "" } });
  eq(r.code, 2, "exit code"); ok(!/123456/.test(r.out + r.err), "settings were read from the current folder");
});
test("sandbox: other switches that take the sandbox away are seen too", async () => {
  const pw = (line) => ({ chromium: { launch: async () => ({ newBrowserCDPSession: async () => ({ send: async () => ({ arguments: line }), detach: async () => {} }), close: async () => {} }) } });
  const missed = [];
  for (const flag of ["-no-sandbox", "--disable-seccomp-filter-sandbox", "--single-process"]) try { await lib.launchBrowser(pw(["chrome", flag])); missed.push(flag); } catch {}
  eq(missed.join(), "", "reported as sandboxed");
});
test("render: the closing line never says that checks passed when they did not run", () => {
  const last = (r) => r.out.trim().split("\n").pop(), d = workdir(), at = [join(d, "poster.html"), "--layout", "keep"];
  for (const extra of [[], ["--dry-run"], ["--draft"]]) {
    const r = run("render.mjs", [...at, "--no-playwright", ...extra]), j = run("render.mjs", [...at, "--no-playwright", ...extra, "--json"]).json;
    eq(r.code, 3, "exit code"); ok(!/PASS/.test(last(r)), `nothing was rendered, yet: ${last(r)}`);
    ok(/^NOT VERIFIED/.test(last(r)) && /no PDF/.test(last(r)), `does not say what is missing: ${last(r)}`);
    const n = j.checks.filter((c) => c.state === "NOT_VERIFIED" && !["evidence", "qr"].includes(c.id)).length;
    ok(n > 5 && last(r).includes(`${n} layout and print checks did not run`), `wrong count, expected ${n}: ${last(r)}`);
    ok(/did not run/.test(j.note), `the JSON report's note does not say it: ${j.note}`); eq(j.verdict, "DRAFT", "verdict");
  }
});
test("render: the closing line names a check that was left out, and still says so when all of them passed", () => {
  const last = (r) => r.out.trim().split("\n").pop(), d = workdir(), at = [join(d, "poster.html"), "--layout", "keep", "--dry-run", "--no-png"];
  const part = run("render.mjs", [...at, "--no-pdf"]); eq(part.code, 0, "exit code");
  ok(!/LAYOUT AND PRINT CHECKS PASS/.test(last(part)) && /did not run: print-size/.test(last(part)), last(part));
  const full = run("render.mjs", at); eq(full.code, 0, "exit code"); ok(/^LAYOUT AND PRINT CHECKS PASS/.test(last(full)), last(full));
}, ["browser"]);
test("messages: every install command is the one that works", () => {
  for (const f of readdirSync(SCRIPTS).filter((n) => n.endsWith(".mjs"))) ok(!/npm i(?:nstall)? (?:-D )?(?:playwright|jsqr)/.test(readFileSync(join(SCRIPTS, f), "utf8")), `${f} tells the person to install into the current folder`);
});
test("render: a base address on another computer is refused; tangled markup does not hang the scan", () => {
  const start = '<!doctype html><html><head><meta charset="utf-8"></head><body>';
  ok(lib.activeContent(lib.withPolicy(`${start}<base href="file://host.invalid/s/">`)).length, "base on another computer accepted");
  eq(lib.activeContent(lib.withPolicy(`${start}<base href="file:///home/a/">`)).join(), "", "local base refused");
  for (const end of [">", ""]) { const t = Date.now(), f = lib.activeContent(start + "<a ".repeat(20000) + end); ok(Date.now() - t < 5000, `the scan took ${Date.now() - t} ms for 60 KB`); ok(f.length, "not refused"); }
});
test("policy: only the template's own script is allowed, whatever calls itself that", () => {
  const start = '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"></head><body>', own = readFileSync(lib.TEMPLATE, "utf8").match(/<script id="poster-script">([\s\S]*?)<\/script>/);
  const policy = (h) => h.match(/script-src ([^;]*);/)[1];
  const good = lib.withPolicy(`${start}${own[0]}</body></html>`);
  eq(lib.activeContent(good).join(), "", "the plugin's own script"); ok(policy(good).startsWith("'sha256-"), "the plugin's own script is not allowed to run");
  const tag = '<scr<meta http-equiv="content-security-policy">ipt id="poster-script">';
  for (const other of ['<script id="poster-script">1</script>', `<script id="poster-script">1;${own[1]}</script>`, `${tag}1</script>`, `${tag}${own[1]}1</script>`]) {
    const h = lib.withPolicy(`${start}${other}</body></html>`);
    ok(lib.activeContent(h).length, `accepted: ${other.slice(0, 60)}`); eq(policy(h), "'none'", "allowed by the policy");
  }
});
test("render: a tag left open just before the plugin's script is reported; Windows line ends and a byte-order mark are plain content", () => {
  const t = readFileSync(lib.TEMPLATE, "utf8"), scan = (h) => lib.activeContent(lib.withPolicy(h)).join("; ");
  for (const tag of ['<iframe title="', "<iframe title='", '<p onclick=1 title="', `<a href="${" ".repeat(2000)}javascript:x`]) ok(scan(t.replace('<script id="poster-script">', (m) => tag + m)), `not reported: ${tag}`);
  for (const h of [t, t.replace(/\r?\n/g, "\r\n"), "\uFEFF" + t]) eq(scan(h), "", "the template itself");
});
test("figures: a named image that is a link to a file somewhere else is not copied", () => {
  const top = mkdtempSync(join(tmpdir(), "ap-eval-")), d = join(top, "in"); temps.push(top); mkdirSync(d);
  writeFileSync(join(top, "private.txt"), "private"); symlinkSync(join(top, "private.txt"), join(d, "a.png")); cpSync(join(FIX, "fig", "link-recall.png"), join(d, "b.png")); symlinkSync("b.png", join(d, "c.png"));
  ok(run("figures.mjs", [join(d, "a.png"), "--out", join(top, "out")]).code !== 0, "exit code"); ok(!existsSync(join(top, "out", "a.png")), "it was copied");
  eq(run("figures.mjs", [join(d, "b.png"), join(d, "c.png"), "--out", join(top, "out")]).code, 0, "a file, and a link beside it");
});
test("render: nothing outside the poster's folder is written or deleted", () => {
  const top = mkdtempSync(join(tmpdir(), "ap-eval-")), d = join(top, "poster"), away = join(top, "away"); temps.push(top);
  cpSync(FIX, d, { recursive: true }); mkdirSync(away);
  const names = ["poster.pdf", "poster-preview.png", "poster-portable.html", "poster-report.json", "poster-draft-report.json", "other.txt"];
  for (const n of names) writeFileSync(join(away, n), "kept");
  for (const n of names.slice(0, 4)) symlinkSync(join(away, n), join(d, n));
  const sha256 = createHash("sha256").update("kept").digest("hex");
  writeFileSync(join(d, "poster-draft-report.json"), JSON.stringify({ outputs: { pdf: { path: "../away/other.txt", sha256 }, html: { path: join(away, "poster.pdf"), sha256 } } }));
  const r = run("render.mjs", [join(d, "poster.html"), "--layout", "keep", "--portable", "--draft", "--json"]);
  eq(r.code, 0, "exit code");
  for (const n of names) eq(existsSync(join(away, n)) && readFileSync(join(away, n), "utf8"), "kept", n);
  for (const n of names.slice(0, 4)) ok(existsSync(join(d, n)) && !lstatSync(join(d, n)).isSymbolicLink(), `${n} was not written in the poster's folder`);
}, ["browser"]);
test("render: an open poster cannot lead to another page or open a web socket", async () => {
  const d = workdir(), first = join(d, "a.html"), other = join(d, "b.html"), seen = [];
  writeFileSync(first, "<!doctype html><title>first</title>"); writeFileSync(other, "<!doctype html><title>other</title>");
  const server = createServer(() => {}); server.on("connection", () => seen.push(1)); await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const b = await lib.loadPlaywright([ROOT, HERE]).chromium.launch({ chromiumSandbox: false });
  try {
    const page = await lib.offline(await b.newPage()); await page.goto(pathToFileURL(first).href);
    await page.evaluate((u) => { location.href = u; }, pathToFileURL(other).href).catch(() => {}); await page.waitForTimeout(400);
    ok(!page.url().endsWith("b.html"), "the poster led to another page");
    await page.evaluate((u) => { new WebSocket(u); }, `ws://127.0.0.1:${server.address().port}/`).catch(() => {}); await page.waitForTimeout(400);
    eq(seen.length, 0, "a web socket reached the server");
  } finally { await b.close(); server.close(); }
}, ["browser"]);
test("looks, drafts and tables: a link under the name of a result is replaced, not followed", () => {
  const top = mkdtempSync(join(tmpdir(), "ap-eval-")), d = join(top, "poster"), away = join(top, "away"); temps.push(top);
  cpSync(FIX, d, { recursive: true }); mkdirSync(away); mkdirSync(join(d, "variants")); cpSync(join(d, "poster.html"), join(d, "b.html"));
  const link = (at) => { const n = at.replace(/\W/g, "-"); symlinkSync(join(away, n), join(d, at)); }; // nothing is there yet: anything that appears was written through a link
  for (const at of ["variants/index.html", "variants/index.png", "variants/A.html", "variants/A.png", "variants/variants.json", "poster.before-A.html", "index.html", "index.png"]) link(at);
  eq(run("variants.mjs", [join(d, "poster.html"), "--count", "1"]).code, 0, "looks"); eq(run("variants.mjs", ["pick", join(d, "poster.html"), "A"]).code, 0, "pick");
  run("drafts.mjs", [join(d, "poster.html"), join(d, "b.html"), "--layout", "keep"]);
  eq(readdirSync(away).join(), "", "written outside the folder"); ok(existsSync(join(d, "index.html")) && existsSync(join(d, "variants", "A.html")), "the results are missing");
  const linked = readdirSync(d, { recursive: true }).filter((n) => lstatSync(join(d, n)).isSymbolicLink()); eq(linked.join(), "", "links left");
}, ["browser"]);
test("render: a window opened from a poster's page is kept offline too", async () => {
  let where = ""; await lib.offline({ route: async () => { where = "page"; }, context: () => ({ route: async () => { where = "context"; } }) });
  eq(where, "context", "requests are stopped for");
  let sockets = ""; await lib.offline({ route() {}, context: () => ({ route() {}, routeWebSocket: async (_, h) => h({ close: () => { sockets = "closed"; } }) }) }); eq(sockets, "closed", "web sockets");
  let handler; await lib.offline({ route: async (_, h) => { handler = h; } });
  const go = (url) => { let got = null; handler({ request: () => ({ url: () => url, isNavigationRequest: () => true, frame: () => ({ url: () => "about:blank" }) }), continue: () => { got = "open"; }, abort: () => { got = "blocked"; } }); return got; };
  eq(go("file:///home/a/poster.html"), "open", "the poster"); eq(go("file://host.invalid/s/a.html"), "blocked", "a page on another computer after it"); eq(go("https://host.invalid/"), "blocked", "a web page");
});
test("policy: a rendered poster carries a policy under which only the plugin's script runs and nothing loads from the web", async () => {
  const d = workdir();
  run("render.mjs", [join(d, "poster.html"), "--layout", "keep", "--no-pdf", "--no-png", "--json"]);
  const html = readFileSync(join(d, "poster.html"), "utf8");
  ok(/http-equiv="Content-Security-Policy"[^>]*default-src 'none'[^>]*script-src 'sha256-/.test(html), "policy missing from the written poster");
  // Open it the way a person would, with a second script and a web image added by someone else.
  const http = await import("node:http");
  let hits = 0;
  const server = http.createServer((req, res) => { hits++; res.end("x"); });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  writeFileSync(join(d, "tampered.html"), html.replace("</main>", `<script>window.injected = true</script><img src="http://127.0.0.1:${server.address().port}/x.png"></main>`));
  const pw = lib.loadPlaywright([ROOT, HERE]); const b = await pw.chromium.launch(); const pg = await b.newPage();
  try {
    await pg.goto("file://" + join(d, "tampered.html"), { waitUntil: "load" }); await pg.waitForTimeout(300);
    const r = await pg.evaluate(() => ({ injected: window.injected === true, poster: typeof window.poster === "object" }));
    eq(r.injected, false, "the added script ran"); eq(r.poster, true, "the plugin's own script did not run");
    eq(hits, 0, "requests that reached the web server");
  } finally { await b.close(); server.close(); }
}, ["browser"]);
test("portable: one HTML file, copied alone to an empty folder, opens offline, edits and saves with its images", async () => {
  const d = workdir();
  const r = run("render.mjs", [join(d, "poster.html"), "--layout", "keep", "--no-pdf", "--no-png", "--portable", "--json"]);
  ok(r.json.outputs.portable, "no portable file reported");
  const alone = mkdtempSync(join(tmpdir(), "ap-eval-alone-")); temps.push(alone);
  cpSync(join(d, "poster-portable.html"), join(alone, "p.html"));
  const pw = lib.loadPlaywright([ROOT, HERE]); const b = await pw.chromium.launch();
  try {
    const open = async (file) => { const pg = await lib.offline(await b.newPage()); await pg.goto("file://" + file, { waitUntil: "load" }); await pg.waitForTimeout(200); return pg; };
    const imgs = (pg) => pg.evaluate(() => [...document.images].map((i) => i.complete && i.naturalWidth > 0));
    let pg = await open(join(alone, "p.html"));
    let st = await imgs(pg); ok(st.length >= 4 && st.every(Boolean), `images loaded: ${st}`);
    // Edit a title, switch the style, save, and open the saved file.
    const saved = await pg.evaluate(() => { document.querySelector(".panel h2").lastChild.textContent = "Edited title"; window.poster.applyStyle("editorial"); return window.poster.savedHtml(); });
    writeFileSync(join(alone, "saved.html"), saved);
    pg = await open(join(alone, "saved.html"));
    st = await imgs(pg); ok(st.length >= 4 && st.every(Boolean), "images lost after saving");
    const after = await pg.evaluate(() => ({ title: document.querySelector(".panel h2").textContent, style: window.poster.styleName() }));
    ok(after.title.includes("Edited title"), "edit lost"); eq(after.style, "editorial", "style after saving");
  } finally { await b.close(); }
}, ["browser"]);
test("sandbox: when not root, Chromium runs with its sandbox", () => {
  const root = typeof process.getuid === "function" && process.getuid() === 0;
  const r = run("render.mjs", [join(workdir(), "poster.html"), "--layout", "keep", "--dry-run", "--no-pdf", "--no-png", "--json"]);
  if (root || !argv.includes("--require-sandbox")) { ok(typeof r.json.browserSandbox === "boolean", "sandbox state not reported"); return; }
  eq(r.json.browserSandbox, true, "browserSandbox");
}, ["browser"]);
test("sandbox: when Chromium's sandbox cannot start, nothing is rendered unless the person allows it", () => {
  // A stand-in browser that starts only when told to run without its sandbox: what a system that refuses the
  // sandbox looks like to the plugin.
  const d = workdir(), real = lib.loadPlaywright([ROOT, HERE]).chromium.executablePath(), fake = join(d, "refuses-sandbox.sh");
  writeFileSync(fake, `#!/bin/sh\nfor a in "$@"; do [ "$a" = "--no-sandbox" ] && exec "${real}" "$@"; done\necho "No usable sandbox!" >&2\nexit 1\n`, { mode: 0o755 });
  writeFileSync(join(d, "poster.pdf"), "the person's own file");
  const before = readFileSync(join(d, "poster.html"), "utf8");
  let r = run("render.mjs", [join(d, "poster.html"), "--chrome", fake, "--json"], { sandbox: true });
  eq(r.code, 3, "exit code"); eq(r.json.engine, "none", "engine"); eq(check(r, "overflow").state, "NOT_VERIFIED", "overflow");
  ok(/sandbox/i.test(check(r, "overflow").detail) && /--allow-unsandboxed/.test(check(r, "overflow").detail), "the report does not say what is needed");
  eq(readFileSync(join(d, "poster.pdf"), "utf8"), "the person's own file", "existing PDF"); eq(readFileSync(join(d, "poster.html"), "utf8"), before, "poster HTML");
  ok(!existsSync(join(d, "poster-preview.png")) && !existsSync(join(d, "poster-report.json")), "something was written");
  r = run("health.mjs", [join(d, "poster.html"), "--chrome", fake, "--json"], { sandbox: true });
  eq(r.json.verdict, "DRAFT", "health verdict with no sandbox"); eq(r.json.summary.browserSandbox, "not started", "health summary");
  r = run("render.mjs", [join(d, "poster.html"), "--chrome", fake, "--layout", "keep", "--no-png", "--json"], { sandbox: false });
  eq(r.json.engine, "playwright", "engine when allowed"); eq(r.json.browserSandbox, false, "browserSandbox when allowed");
}, ["browser"]);
test("render: a failed check never replaces the version that passed", () => {
  const d = workdir(), sha = (f) => lib.sha256File(join(d, f));
  let r = run("render.mjs", [join(d, "poster.html"), "--layout", "keep", "--json"]);
  eq(r.code, 0, "first render"); eq(r.json.savedAsDraft, false, "savedAsDraft");
  const good = { html: sha("poster.html"), pdf: sha("poster.pdf"), png: sha("poster-preview.png"), report: sha("poster-report.json") };
  // An edit that makes the text overflow.
  const p = join(d, "poster.html"), original = readFileSync(p, "utf8");
  writeFileSync(p, original.replace(/(<body[^>]*--scale:\s*)[\d.]+/, "$12.2")); good.html = sha("poster.html");
  r = run("render.mjs", [p, "--layout", "keep", "--json"]);
  eq(r.code, 1, "exit code of the failed render"); eq(r.json.verdict, "NEEDS_REPAIR", "verdict"); eq(r.json.savedAsDraft, true, "savedAsDraft");
  eq(sha("poster.html"), good.html, "poster.html"); eq(sha("poster.pdf"), good.pdf, "poster.pdf"); eq(sha("poster-preview.png"), good.png, "preview"); eq(sha("poster-report.json"), good.report, "report");
  for (const f of ["poster-draft.pdf", "poster-draft-preview.png", "poster-draft-report.json"]) ok(existsSync(join(d, f)), `${f} not written`);
  // The gallery scripts ask for working drafts: those keep their usual names.
  const e = workdir();
  writeFileSync(join(e, "poster.html"), readFileSync(p, "utf8"));
  r = run("render.mjs", [join(e, "poster.html"), "--layout", "keep", "--no-pdf", "--draft", "--json"]);
  eq(r.code, 1, "--draft exit code"); ok(existsSync(join(e, "poster-preview.png")) && !existsSync(join(e, "poster-draft-preview.png")), "--draft names");
  // A later run that passes clears the drafts this plugin wrote.
  writeFileSync(p, original);
  r = run("render.mjs", [p, "--layout", "keep", "--json"]);
  eq(r.code, 0, "render after repair"); eq(run("health.mjs", [p, "--json"]).json.stages.PDF_VERIFIED, true, "PDF_VERIFIED after repair");
  for (const f of ["poster-draft.pdf", "poster-draft-preview.png", "poster-draft-report.json", "poster-draft.html"]) ok(!existsSync(join(d, f)), `${f} left behind`);
}, ["browser"]);
test("health: --report finds the PDF when render.mjs wrote to another folder", () => {
  const d = workdir();
  let r = run("render.mjs", [join(d, "poster.html"), "--layout", "keep", "--no-png", "--out", join(d, "output"), "--json"]);
  eq(r.code, 0, "render --out");
  r = run("health.mjs", [join(d, "poster.html"), "--json"]);
  eq(r.json.stages.PDF_EXPORTED, false, "without --report"); ok(/--report/.test(check(r, "print-size").detail), "no hint to pass --report");
  r = run("health.mjs", [join(d, "poster.html"), "--report", join(d, "output", "poster-report.json"), "--json"]);
  eq(r.json.stages.PDF_VERIFIED, true, "PDF_VERIFIED with --report"); eq(r.json.verdict, "PRINT_READY", "verdict"); eq(r.json.deliverable.pdf, "output/poster.pdf", "deliverable");
}, ["browser"]);
test("health: optional checks are reported apart from required coverage", () => {
  const d = workdir();
  run("render.mjs", [join(d, "poster.html"), "--layout", "keep", "--no-png"]);
  const r = run("health.mjs", [join(d, "poster.html"), "--json"]);
  eq(r.json.summary.requiredChecks, "18/18", "required checks"); ok(r.json.optional?.qr?.state, "optional.qr missing");
  ok(!r.json.checks.some((c) => c.id === "qr"), "qr counted among required checks"); ok(["verified", "not verified", "failed"].includes(r.json.summary.qrDecoding), "qrDecoding");
  const t = run("health.mjs", [join(d, "poster.html")]).out;
  ok(/optional, not part of coverage: QR decoding/.test(t) && /browser sandbox: /.test(t), "text report lacks the optional and sandbox lines");
}, ["browser"]);
test("render: every style and named palette renders and fits", () => {
  const d = workdir();
  for (const [style, pal] of [["classic", "navy"], ["editorial", "forest"], ["bold", "teal"], ["minimal", "slate"], ["scholarly", "plum"], ["split", "ember"]]) {
    const r = run("render.mjs", [join(d, "poster.html"), "--style", style, "--palette", pal, "--no-pdf", "--no-png", "--dry-run", "--json"]);
    eq(r.json?.style?.name, style, "style applied");
    eq(check(r, "overflow").state, "PASS", `${style} overflow`);
    eq(check(r, "contrast").state, "PASS", `${style} contrast`);
  }
}, ["browser"]);
test("render: --preset best keeps the author's panel order", () => {
  const d = workdir();
  const r = run("render.mjs", [join(d, "poster.html"), "--preset", "best", "--no-pdf", "--no-png", "--json"]);
  ok((r.json.skeleton || "").split("|")[1].startsWith("motivation>method>results"), `order ${r.json.skeleton}`);
}, ["browser"]);
test("render: round 4 is refused; bad options exit 2", () => {
  eq(run("render.mjs", [join(FIX, "poster.html"), "--round", "4", "--json"]).code, 1, "round 4");
  eq(run("render.mjs", [join(FIX, "poster.html"), "--size", "48x36ft"]).code, 2, "bad size");
  eq(run("render.mjs", [join(FIX, "poster.html"), "--style", "neon"]).code, 2, "bad style");
  eq(run("render.mjs", [join(FIX, "poster.html"), "--palette", "rainbow"]).code, 2, "bad palette");
});

/* ---------- 5. Verdicts: health.mjs ---------- */
test("health: PRINT_READY only for the exported PDF, and only while poster and PDF are unchanged", () => {
  const d = workdir();
  let r = run("health.mjs", [join(d, "poster.html"), "--json"]);
  eq(r.json.verdict, "DRAFT", "verdict before any PDF is exported"); eq(r.json.stages.PDF_EXPORTED, false, "PDF_EXPORTED");
  run("render.mjs", [join(d, "poster.html"), "--layout", "keep", "--no-png"]);
  r = run("health.mjs", [join(d, "poster.html"), "--json"]);
  eq(r.json.verdict, "PRINT_READY", "verdict"); eq(r.json.coverage, 1, "coverage"); eq(r.code, 0, "exit code");
  eq(r.json.deliverable.pdf, "poster.pdf", "the verdict names the delivered PDF");
  ok(!readFileSync(join(d, "poster-report.json"), "utf8").includes(d), "the report file holds a machine path");
  // The folder still checks out after it is moved.
  const moved = mkdtempSync(join(tmpdir(), "ap-eval-moved-")); temps.push(moved); cpSync(d, moved, { recursive: true });
  eq(run("health.mjs", [join(moved, "poster.html"), "--json"]).json.verdict, "PRINT_READY", "verdict after moving the folder");
  // Change the PDF, then the poster: either way the verdict is withdrawn.
  const pdf = readFileSync(join(d, "poster.pdf")); writeFileSync(join(d, "poster.pdf"), Buffer.concat([pdf, Buffer.from("\n")]));
  eq(run("health.mjs", [join(d, "poster.html"), "--json"]).json.verdict, "DRAFT", "verdict after the PDF changed");
  writeFileSync(join(d, "poster.pdf"), pdf);
  eq(run("health.mjs", [join(d, "poster.html"), "--json"]).json.verdict, "PRINT_READY", "verdict with the PDF restored");
  edit(join(d, "poster.html"), "Motivation</h2>", "Motivation, edited</h2>");
  eq(run("health.mjs", [join(d, "poster.html"), "--json"]).json.verdict, "DRAFT", "verdict after the poster changed");
}, ["browser"]);
test("example: the committed BioEvidenceBench example is PRINT_READY as shipped", () => {
  const d = mkdtempSync(join(tmpdir(), "ap-example-"));
  cpSync(join(ROOT, "examples", "bioevidencebench"), d, { recursive: true });
  const r = run("health.mjs", [join(d, "poster.html"), "--json"]);
  eq(r.json.verdict, "PRINT_READY", "verdict"); eq(r.json.stages.PDF_VERIFIED, true, "PDF_VERIFIED"); eq(r.json.coverage, 1, "coverage");
  ok(!JSON.stringify(readFileSync(join(d, "poster-report.json"), "utf8")).includes("/home/"), "machine path in the example report");
  eq(JSON.parse(readFileSync(join(d, "poster-report.json"), "utf8")).browserSandbox, true, "the example was not rendered with Chromium's sandbox on");
}, ["browser", "poppler"]);
test("health: an unreadable source makes a DRAFT, not a pass", () => {
  const d = workdir();
  rmSync(join(d, "source"), { recursive: true });
  run("render.mjs", [join(d, "poster.html"), "--layout", "keep", "--no-png"]);
  const r = run("health.mjs", [join(d, "poster.html"), "--json"]);
  eq(r.json.verdict, "DRAFT", "verdict"); ok(r.json.coverage < 1, "coverage below 100%"); eq(r.code, 3, "exit code");
}, ["browser"]);
test("health: a failed gate makes NEEDS_REPAIR", () => {
  const d = workdir();
  edit(join(d, "poster.html"), "Where does reliability break down?", "Where does reliability break down? Accuracy 99.9%.");
  const r = run("health.mjs", [join(d, "poster.html"), "--json"]);
  eq(r.json.verdict, "NEEDS_REPAIR", "verdict"); eq(r.code, 1, "exit code");
}, ["browser"]);

/* ---------- 6. Galleries, style, settings ---------- */
test("variants: every look has a score, the current poster too; --keep-colour keeps the palette", () => {
  const d = workdir(), out = join(d, "looks");
  const r = run("variants.mjs", [join(d, "poster.html"), "--count", "2", "--keep-colour", "--out", out, "--json"]);
  eq(r.code, 0, "exit code");
  ok(typeof r.json.current?.score === "number", "the current poster has no score");
  ok(r.json.looks.length >= 1 && r.json.looks.every((l) => typeof l.score === "number" && l.palette === null), "looks lack a score or changed the palette");
  const saved = JSON.parse(readFileSync(join(out, "variants.json"), "utf8"));
  ok(saved.looks?.length === r.json.looks.length && typeof saved.current?.score === "number", "scores not saved in variants.json");
}, ["browser"]);
test("variants: looks are made; unrelated files in --out survive; pick removes the base pointer", () => {
  const d = workdir();
  writeFileSync(join(d, "keep-me.txt"), "mine");
  const r = run("variants.mjs", [join(d, "poster.html"), "--count", "2", "--out", d, "--json"]);
  eq(r.code, 0, "exit code"); ok(r.json.looks.length >= 1, "looks made");
  ok(existsSync(join(d, "keep-me.txt")), "unrelated file deleted");
  const p = run("variants.mjs", ["pick", join(d, "poster.html"), "A", "--out", d]);
  eq(p.code, 0, "pick"); ok(!/data-variant-base/.test(readFileSync(join(d, "poster.html"), "utf8")), "base tag left in poster");
}, ["browser"]);
test("variants: no look is shown with a panel left part empty when fuller looks exist", () => {
  const d = workdir();
  // Four of the sixteen candidates: there are always enough full ones to choose from, whatever the fonts.
  const r = run("variants.mjs", [join(d, "poster.html"), "--count", "4", "--json"]);
  eq(r.code, 0, "exit code"); eq(r.json.looks.length, 4, "looks");
  // Short text in a wide panel leaves the same gap in every look; none may leave clearly more than the fullest.
  const least = Math.min(...r.json.looks.map((k) => k.hole));
  for (const k of r.json.looks) ok(typeof k.hole === "number" && k.hole <= Math.max(2, least + 0.5), `look ${k.letter} (${k.style}, ${k.preset}) leaves ${k.hole}% of the page blank inside one panel; the fullest leaves ${least}%`);
}, ["browser"]);
test("toolbar: the Check dialog shows text as written and never parses it as HTML", async () => {
  const d = workdir();
  edit(join(d, "poster.html"), "</main>", '<p class="stat-value">&lt;0.05 &lt;b&gt;bold&lt;/b&gt; &amp; more</p></main>');
  // Rendering refreshes the poster's copy of the template script.
  run("render.mjs", [join(d, "poster.html"), "--layout", "keep", "--no-pdf", "--no-png", "--draft"]);
  const pw = lib.loadPlaywright([ROOT, HERE]); const b = await pw.chromium.launch();
  try {
    const pg = await lib.offline(await b.newPage()); await pg.goto("file://" + join(d, "poster.html") + "#tools", { waitUntil: "load" }); await pg.waitForTimeout(300);
    await pg.locator('.ap-tools [data-act="check"]').click(); await pg.waitForSelector(".ap-report");
    const rep = await pg.evaluate(() => ({ text: document.querySelector(".ap-report").textContent, bold: document.querySelectorAll(".ap-report b").length }));
    ok(rep.text.includes("<0.05 <b>bold</b> & more"), `text lost or changed: ${rep.text.slice(0, 300)}`); eq(rep.bold, 0, "elements made from the text");
    await pg.locator(".ap-report button").click(); eq(await pg.locator(".ap-report").count(), 0, "dialog still open after Close");
  } finally { await b.close(); }
  ok(!/\.innerHTML\s*=\s*`[^`]*\$\{(?!opts)/.test(readFileSync(join(SKILL, "assets", "poster.html"), "utf8").split("function showReport")[1].split("function savedHtml")[0]), "showReport builds HTML from values");
}, ["browser"]);
test("variants: a file it did not write is never overwritten", () => {
  const d = workdir(), out = join(d, "looks");
  cpSync(join(d, "poster.html"), join(d, "x.html")); // make the folder and a foreign A.html
  run("variants.mjs", [join(d, "poster.html"), "--count", "2", "--out", out, "--json"]);
  eq(run("variants.mjs", [join(d, "poster.html"), "--count", "2", "--out", out, "--json"]).code, 0, "rerun over its own files");
  const other = join(d, "other"); cpSync(join(d, "fig"), other, { recursive: true }); writeFileSync(join(other, "A.html"), "mine");
  eq(run("variants.mjs", [join(d, "poster.html"), "--count", "2", "--out", other]).code, 2, "exit code");
  eq(readFileSync(join(other, "A.html"), "utf8"), "mine", "foreign A.html");
}, ["browser"]);
test("figures: a one-page PDF in a workspace becomes SVG and PNG; a longer PDF is left out with a note", async () => {
  const d = mkdtempSync(join(tmpdir(), "ap-eval-ws-")); temps.push(d);
  mkdirSync(join(d, "ws", "figures"), { recursive: true });
  const pw = lib.loadPlaywright([ROOT, HERE]), b = await pw.chromium.launch();
  try {
    const page = await b.newPage();
    await page.setContent('<div style="width:300px;height:200px;background:#246;color:#fff;font:40px sans-serif">figure</div>');
    await page.pdf({ path: join(d, "ws", "figures", "one.pdf"), width: "4in", height: "3in" });
    await page.setContent('<p>page one</p><p style="page-break-before:always">page two</p>');
    await page.pdf({ path: join(d, "ws", "doc.pdf"), width: "4in", height: "3in" });
  } finally { await b.close(); }
  const r = run("figures.mjs", [join(d, "ws"), "--out", join(d, "fig"), "--dpi", "100", "--json"]);
  eq(r.code, 0, "exit code");
  const files = r.json.figures.map((f) => f.file);
  ok(files.includes("figures-one.svg") && files.includes("figures-one.png"), `one-page PDF not drawn: ${files.join(", ")}`);
  ok(!files.some((f) => /doc/.test(f)) && !files.some((f) => /\.pdf$/.test(f)), `a PDF was copied as a figure: ${files.join(", ")}`);
  ok(JSON.stringify(r.json).includes("2-page PDF"), "the longer PDF is not explained");
}, ["browser", "poppler"]);
test("tables: a table comes out row by row, with a dash where a cell is empty", async () => {
  const d = mkdtempSync(join(tmpdir(), "ap-eval-tab-")); temps.push(d);
  const pw = lib.loadPlaywright([ROOT, HERE]), b = await pw.chromium.launch();
  const para = "This paragraph of running text describes the evaluation of entity extraction from historical pages in some detail. ".repeat(3);
  try {
    const page = await b.newPage();
    await page.setContent(`<body style="font:10pt/1.4 serif;margin:1in"><p>${para}</p>
      <p>Table 1: Value F1 by input text on the locked test pages.</p>
      <table style="border-collapse:collapse;width:100%"><tr><td></td><td>Precision</td><td>Recall</td><td>F1</td></tr>
      <tr><td>Library OCR</td><td>0.61</td><td>0.58</td><td>0.60</td></tr><tr><td>Hand typed</td><td>8&nbsp;&nbsp;/&nbsp;&nbsp;4</td><td>0.90 ± 0.02</td><td>0.89</td></tr><tr><td>Modern OCR</td><td>0.96</td><td></td><td>0.95</td></tr></table>
      <p>${para}</p></body>`);
    await page.pdf({ path: join(d, "paper.pdf"), format: "A4" });
  } finally { await b.close(); }
  const r = run("tables.mjs", [join(d, "paper.pdf"), "--out", join(d, "tables.txt"), "--json"]);
  eq(r.code, 0, "exit code"); eq(r.json.tables.length, 1, "tables found"); if (verbose) console.log(JSON.stringify(r.json.tables[0].rows));
  const rows = r.json.tables[0].rows;
  eq(JSON.stringify(rows[1]), JSON.stringify(["Library OCR", "0.61", "0.58", "0.60"]), "a full row");
  eq(JSON.stringify(rows[3]), JSON.stringify(["Modern OCR", "0.96", "–", "0.95"]), "a row with an empty cell");
  eq(rows[0][0], "–", "the header's empty corner"); eq(rows.length, 4, "no running text taken as a row");
  eq(JSON.stringify(rows[2]), JSON.stringify(["Hand typed", "8 / 4", "0.90 ± 0.02", "0.89"]), "values written in parts stay one cell");
  ok(readFileSync(join(d, "tables.txt"), "utf8").includes("Modern OCR | 0.96 | – | 0.95"), "the text file");
}, ["browser", "poppler"]);
test("tables: between two tables a caption keeps its own rows; a table beside running text is left out", async () => {
  const d = mkdtempSync(join(tmpdir(), "ap-eval-tab2-")); temps.push(d);
  const pw = lib.loadPlaywright([ROOT, HERE]), b = await pw.chromium.launch();
  const para = "This paragraph of running text describes the evaluation of entity extraction from historical pages in some detail. ".repeat(3);
  const row = (name, a, c) => `<tr><td>${name}</td><td>${a}</td><td>${c}</td></tr>`;
  try {
    const page = await b.newPage();
    await page.setContent(`<body style="font:10pt/1.4 serif;margin:1in"><p>${para}</p>
      <p>Table 1: A long table of baselines on the locked test pages.</p>
      <table style="width:100%">${row("", "Precision", "Recall")}${["Alpha", "Beta", "Gamma", "Delta", "Epsilon"].map((n, i) => row(n, `0.1${i}`, `0.2${i}`)).join("")}</table>
      <p>Table 2: A short table with the two systems that matter.</p>
      <table style="width:100%">${row("", "Precision", "Recall")}${row("Ours", "0.91", "0.92")}${row("Theirs", "0.71", "0.72")}</table>
      <p>${para}</p>
      <div style="display:flex;gap:16pt"><p style="flex:1">${para}</p><div style="flex:1"><p>Table 3: A table set beside a paragraph.</p>
      <table style="width:100%">${row("", "Precision", "Recall")}${["One", "Two", "Three", "Four"].map((n, i) => row(n, `0.3${i}`, `0.4${i}`)).join("")}</table></div></div></body>`);
    await page.pdf({ path: join(d, "paper.pdf"), format: "A4" });
  } finally { await b.close(); }
  const r = run("tables.mjs", [join(d, "paper.pdf"), "--json"]);
  const t = (n) => r.json.tables.find((x) => x.number === n);
  ok(t(1) && t(2), `tables found: ${r.json.tables.map((x) => x.number).join(", ")}`);
  ok(t(2).rows.some((x) => x[0] === "Ours" && x[1] === "0.91") && !t(2).rows.some((x) => x[0] === "Alpha"), `Table 2 holds ${JSON.stringify(t(2).rows)}`);
  ok(t(1).rows.some((x) => x[0] === "Alpha") && !t(1).rows.some((x) => x[0] === "Ours"), `Table 1 holds ${JSON.stringify(t(1).rows)}`);
  ok(!t(3) && r.json.missing.includes(3), "the table beside running text was taken out, or not named as left out");
}, ["browser", "poppler"]);
test("figures: a folder scan does not follow links or read hidden files", () => {
  const d = workdir(), ws = join(d, "ws"), outside = join(d, "outside");
  cpSync(join(d, "fig"), join(ws, "figures"), { recursive: true }); cpSync(join(d, "fig"), outside, { recursive: true });
  cpSync(join(d, "fig", "link-recall.png"), join(ws, ".secret.png"));
  symlinkSync(outside, join(ws, "linked"));
  const r = run("figures.mjs", [ws, "--out", join(d, "o"), "--json"]);
  const files = r.json.figures.map((f) => f.origin.file);
  ok(files.length >= 4, "no figures found"); ok(files.every((f) => f.startsWith("figures")), `read outside the folder: ${files.join(", ")}`);
});
test("clean install: the plugin folder alone works, with no path from the development machine", () => {
  const home = mkdtempSync(join(tmpdir(), "ap-eval-install-")); temps.push(home);
  const inst = join(home, "academic-poster"); cpSync(PLUGIN, inst, { recursive: true });
  // No absolute paths from a developer's machine anywhere in the installed files.
  const walkFiles = (dir) => readdirSync(dir).flatMap((n) => { const f = join(dir, n); return statSync(f).isDirectory() ? walkFiles(f) : [f]; });
  for (const f of walkFiles(inst).filter((f) => /\.(mjs|md|json|html|svg)$/.test(f))) ok(!/\/home\/[a-z]|\/Users\/|\/tmp\/claude|C:\\\\Users/.test(readFileSync(f, "utf8")), `${f} has a machine path`);
  // From a research folder with no paper: new poster, render, evidence check, all with the copied plugin.
  const ws = workdir(), sc = join(inst, "skills", "academic-poster", "scripts");
  const node = (script, a) => spawnSync(process.execPath, [join(sc, script), ...a, ...(UNSANDBOXED ? ["--allow-unsandboxed"] : [])], { cwd: ws, encoding: "utf8", env: { ...process.env, NODE_PATH: [join(ROOT, "node_modules"), join(HERE, "node_modules"), process.env.NODE_PATH].filter(Boolean).join(":") } });
  eq(node("render.mjs", ["new", "fresh.html", "--size", "A1-portrait"]).status, 0, "new poster from the installed template");
  eq(node("claims.mjs", ["poster.html"]).status, 0, "claims.mjs from the installed copy");
  const r = node("render.mjs", ["poster.html", "--layout", "keep", "--no-png"]);
  ok(r.status === 0, `render from the installed copy: ${r.stderr.slice(-200)}`); ok(existsSync(join(ws, "poster.pdf")), "PDF written");
  eq(node("health.mjs", ["poster.html"]).status, 0, "health.mjs from the installed copy: PRINT_READY");
  // Claude Code's validator, when it is on this machine.
  const v = spawnSync("claude", ["plugin", "validate", inst], { encoding: "utf8" });
  if (!v.error) eq(v.status, 0, `claude plugin validate: ${(v.stdout + v.stderr).slice(-300)}`);
}, ["browser"]);
test("drafts: two identical drafts fail --require-distinct", () => {
  const d = workdir();
  cpSync(join(d, "poster.html"), join(d, "b.html"));
  eq(run("drafts.mjs", [join(d, "poster.html"), join(d, "b.html"), "--layout", "keep", "--require-distinct", "--out", join(d, "g.html")]).code, 1, "exit code");
}, ["browser"]);
test("style: reads a palette from a poster image", () => {
  const r = run("style.mjs", [join(FIX, "fig", "f1-by-text.png"), "--json"]);
  eq(r.code, 0, "exit code"); ok(/^#[0-9a-f]{6}$/.test(r.json.background), "background colour");
}, ["browser"]);
test("reports: a JSON report larger than a pipe's buffer arrives whole", () => {
  // Node can cut off output written just before the process exits; a long report (many claims) must still parse.
  const d = mkdtempSync(join(tmpdir(), "ap-eval-")); temps.push(d);
  writeFileSync(join(d, "big.mjs"), `import { printJson } from ${JSON.stringify(join(SCRIPTS, "lib.mjs"))};\nprintJson({ items: Array.from({ length: 6000 }, (_, i) => ({ id: "C" + i, text: "x".repeat(40) })) });\nprocess.exit(0);\n`);
  const r = spawnSync(process.execPath, [join(d, "big.mjs")], { encoding: "utf8", maxBuffer: 1 << 26 });
  eq(r.status, 0, "exit code"); ok(r.stdout.length > 300000, `only ${r.stdout.length} characters arrived`);
  eq(JSON.parse(r.stdout).items.length, 6000, "items");
});
test("settings: save, show, forget, and refuse bad values", () => {
  const d = mkdtempSync(join(tmpdir(), "ap-eval-")); temps.push(d);
  const at = ["--file", join(d, "style.json")];
  eq(run("settings.mjs", ["save", "--size", "48x36in", "--style", "editorial", "--colour", "1a5c38", ...at]).code, 0, "save");
  const s = run("settings.mjs", ["show", "--json", ...at]).json;
  eq(s.settings.colour, "#1a5c38", "colour"); eq(s.settings.style, "editorial", "style");
  eq(run("settings.mjs", ["save", "--colour", "red", ...at]).code, 2, "bad colour");
  eq(run("settings.mjs", ["--help"]).code, 0, "help");
  run("settings.mjs", ["forget", ...at]);
  ok(!existsSync(join(d, "style.json")), "forget removes the file");
});

/* ---------- Layout: figures keep their room, and a second render changes nothing ---------- */
// Posters built without an agent from the benchmark package (development cases only) or from synthetic text.
const buildRef = await import(join(ROOT, "academic-poster-benchmark-v1", "tools", "build-reference.mjs"));
function casePoster(caseId, board, columns) {
  const d = mkdtempSync(join(tmpdir(), "ap-eval-")); temps.push(d);
  buildRef.buildCase({ caseId, skillDir: SKILL, outDir: d, board, columns });
  return join(d, caseId, "poster.html");
}
const render = (p, ...a) => run("render.mjs", [p, "--no-pdf", "--no-png", "--draft", "--json", ...a]);
test("render: auto layout never leaves a figure collapsed or text overflowing when the content fits", () => {
  for (const [id, board, size, cols] of [["bio-01", "A0-landscape", "A0-landscape", 3], ["cs-05", "A0-portrait", "A0-portrait", 2], ["bio-02", "A1-landscape", "A1-landscape", 3]]) {
    const r = render(casePoster(id, board, cols), "--size", size);
    eq(check(r, "figure-size").state === "FAIL", false, `${id} figure-size: ${check(r, "figure-size").detail}`);
    eq(check(r, "overflow").state, "PASS", `${id} overflow: ${check(r, "overflow").detail}`);
  }
}, ["browser"]);
test("render: rendering an unchanged poster again writes the same file", () => {
  for (const [id, board, cols] of [["ml-04", "A0-landscape", 4], ["cs-04", "A1-landscape", 4], ["xd-05", "A1-portrait", 2]]) {
    const p = casePoster(id, board, cols), first = render(p, "--size", board), html = readFileSync(p, "utf8"), second = render(p, "--size", board);
    eq(JSON.stringify([second.json.layout.scale, second.json.layout.rows, second.json.layout.cols]), JSON.stringify([first.json.layout.scale, first.json.layout.rows, first.json.layout.cols]), `${id}: layout of the second render`);
    ok(readFileSync(p, "utf8") === html, `${id}: the second render changed the file`);
  }
}, ["browser"]);
test("render: a very wide figure in a narrow column gets a band of its own; a named preset keeps its grid", async () => {
  const L = await import(join(HERE, "benchmark", "lib.mjs"));
  const d = mkdtempSync(join(tmpdir(), "ap-eval-")); temps.push(d);
  mkdirSync(join(d, "case", "input", "fig"), { recursive: true });
  writeFileSync(join(d, "case", "input", "fig", "wide.svg"), L.chartSvg(1600, 200));
  const text = (id, heading, k) => ({ id, heading, kind: "text", statements: L.statements(id, 68, k) });
  const ref = L.basePoster({ title: "A synthetic poster with one figure of aspect 8 to one", sections: [
    text("background", "Background", 1), text("method", "Method", 2),
    { id: "results", heading: "Results", kind: "figure", figure: { file: "input/fig/wide.svg", caption: { sid: "cap", text: "A synthetic trace drawn for this layout test.", facts: [] } }, statements: L.statements("results", 58, 3) },
    text("analysis", "Analysis", 4), text("limits", "Limitations", 5), text("conclusions", "Conclusions", 6),
  ] });
  buildRef.buildReference({ ref, caseDir: join(d, "case"), skillDir: SKILL, outDir: join(d, "out"), board: "A0-portrait", columns: 3 });
  const p = join(d, "out", "poster.html"), start = readFileSync(p, "utf8");
  const r = render(p), html = readFileSync(p, "utf8");
  ok(check(r, "figure-size").state !== "FAIL", `figure-size: ${check(r, "figure-size").detail}`);
  eq(r.json.reordered, null, "the panels moved out of order");
  ok(r.json.layout.regridded?.from === "3-3" && r.json.grid.after !== "3-3", `the report does not say the grid changed: ${JSON.stringify(r.json.layout.regridded)}`);
  render(p); ok(readFileSync(p, "utf8") === html, "the second render changed the file");
  writeFileSync(p, start);
  eq(render(p, "--preset", "columns-3").json.grid.after, "3-3", "grid of --preset columns-3");
}, ["browser"]);
test("render: a caption printed over the text below, and any text over other text, is overflow", () => {
  const d = workdir(), p = join(d, "poster.html"), keep = ["--layout", "keep", "--dry-run", "--no-png", "--json"];
  const addCss = (css) => writeFileSync(p, readFileSync(join(FIX, "poster.html"), "utf8").replace("</head>", `<style>${css}</style></head>`));
  addCss(".fig { flex: 0 0 0 !important; overflow: visible; }");
  eq(check(run("render.mjs", [p, ...keep]), "overflow").state, "FAIL", "overflow with figure boxes of no height");
  addCss(".byline { margin-top: -2em; }");
  const r = run("render.mjs", [p, ...keep]);
  eq(check(r, "overflow").state, "FAIL", "overflow with the byline over the main finding"); ok(/text over text in masthead/.test(check(r, "overflow").detail), check(r, "overflow").detail);
}, ["browser"]);
test("render: a panel title cut at the panel's edge is overflow, and auto layout widens the column", () => {
  const p = casePoster("mat-03", "700x1000mm-portrait", 3);
  writeFileSync(p, readFileSync(p, "utf8").replace(/--cols:[^;"]*/, "--cols: 0.12fr 1fr 1fr"));
  eq(check(run("render.mjs", [p, "--size", "70x100cm", "--layout", "keep", "--dry-run", "--no-png", "--json"]), "overflow").state, "FAIL", "overflow with a title wider than its panel");
  const r = render(p, "--size", "70x100cm"), w = r.json.facts;
  eq(check(r, "overflow").state, "PASS", "overflow after auto layout"); ok(w.layout.cols[0] !== "0.353fr 1.000fr 0.877fr", "the column that cuts the title was chosen again");
}, ["browser"]);
test("render: a header over a quarter of the page is advised, with what to shorten", () => {
  const d = workdir(), p = join(d, "poster.html"), keep = ["--layout", "keep", "--dry-run", "--no-png", "--json"];
  const plain = check(run("render.mjs", [p, ...keep]), "density");
  ok(!/header takes/.test(plain.detail), `the fixture's header is reported: ${plain.detail}`);
  writeFileSync(p, readFileSync(p, "utf8").replace(/(<h1\b[^>]*>)[\s\S]*?<\/h1>/, (_, open) => `${open}${"placeholder words of a very long title ".repeat(14)}</h1>`));
  const c = check(run("render.mjs", [p, ...keep]), "density");
  eq(c.state, "ADVICE", "density"); ok(/header takes \d/.test(c.detail) && /shorten the title/.test(c.detail), c.detail);
}, ["browser"]);
test("render: small lettering in an SVG figure is advised at its printed size, never failed", () => {
  const d = workdir(), p = join(d, "poster.html"), keep = ["--layout", "keep", "--dry-run", "--no-png", "--json"];
  writeFileSync(p, readFileSync(p, "utf8").replace(/fig\/f1-by-text\.png/g, "fig/drawn.svg"));
  // The size sits in a style sheet and the group is scaled by a half; the index is small by design.
  const svg = (px) => writeFileSync(join(d, "fig", "drawn.svg"), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 900"><style>.t { font-size: ${px}px }</style><rect width="900" height="900" fill="#eee"/><g transform="scale(0.5)"><text class="t" x="100" y="800">axis<tspan font-size="2">i</tspan></text></g></svg>`);
  svg(12); const small = check(run("render.mjs", [p, ...keep]), "figure-size");
  eq(small.state, "ADVICE", "figure-size with small lettering"); ok(/drawn\.svg [\d.]+ pt/.test(small.detail), small.detail);
  svg(200); const large = check(run("render.mjs", [p, ...keep]), "figure-size");
  ok(!/drawn\.svg [\d.]+ pt/.test(large.detail), `large lettering is reported: ${large.detail}`);
}, ["browser"]);

/* ---------- a small PDF made here, from the author's own figures ---------- */
async function makePdf(out, dir) {
  const pw = lib.loadPlaywright([ROOT, HERE]);
  const html = join(dir, "paper.html");
  const para = (n) => `<p>${"This paragraph of running text describes the evaluation of entity extraction from historical pages in some detail. ".repeat(n)}</p>`;
  writeFileSync(html, `<!doctype html><html><head><meta charset="utf-8"><style>
    body { font: 10pt/1.4 "DejaVu Serif", Georgia, serif; margin: 0; } section { padding: 1in; break-after: page; }
    img { width: 60%; display: block; margin: 12pt auto 6pt; } .cap { font-size: 10pt; }
  </style></head><body>
  <section>${para(3)}<img src="fig/f1-by-text.png"><p class="cap">Figure 1: Value F1 by input text on the locked test pages.</p>${para(3)}<p>As Figure 3 shows in the appendix, the results hold.</p></section>
  <section><img src="fig/link-recall.png"><p class="cap">Figure 2: Link recall with a plain lookup.</p>${para(4)}</section>
  </body></html>`);
  const b = await pw.chromium.launch(); const p = await b.newPage();
  await p.goto("file://" + html); await p.pdf({ path: out, format: "A4" }); await b.close();
}

/* ---------- run ---------- */
const need = { browser: HAS_BROWSER, poppler: HAS_POPPLER };
const required = { browser: argv.includes("--require-browser"), poppler: argv.includes("--require-poppler") };
let pass = 0, fail = 0, skip = 0;
const t0 = Date.now();
for (const t of tests) {
  if (only && !t.name.includes(only)) continue;
  const missing = t.needs.filter((n) => !need[n]);
  if (missing.length) {
    if (missing.some((n) => required[n])) { fail++; console.log(`✗ ${t.name}\n    required tool missing: ${missing.join(", ")}`); }
    else { skip++; if (verbose) console.log(`- ${t.name} (skipped: no ${missing.join(", ")})`); }
    continue;
  }
  const s = Date.now();
  try { await t.fn(); pass++; console.log(`✓ ${t.name}${verbose ? ` (${Date.now() - s} ms)` : ""}`); }
  catch (e) { fail++; console.log(`✗ ${t.name}\n    ${e instanceof Fail ? e.message : e.stack}`); }
}
for (const d of temps) rmSync(d, { recursive: true, force: true });
console.log(`\n${pass} passed, ${fail} failed, ${skip} skipped in ${((Date.now() - t0) / 1000).toFixed(1)} s` +
  `${skip ? ` (browser: ${HAS_BROWSER ? "yes" : "no"}, Playwright: ${HAS_PLAYWRIGHT ? "yes" : "no"}, Poppler: ${HAS_POPPLER ? "yes" : "no"})` : ""}`);
process.exit(fail ? 1 : 0);
