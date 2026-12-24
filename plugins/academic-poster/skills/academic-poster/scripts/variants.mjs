// Many looks for one finished poster, side by side, so the person can pick one. The content never changes:
// only the style, the palette and the grid. Numbers checked once stay checked.
//
//   node variants.mjs <poster.html> [--count 12] [--out variants] [--keep-grid] [--keep-colour] [--colour "#hex"] [--json]
//   node variants.mjs pick <poster.html> <letter> [--out variants]
//
// Writes <out>/<letter>.html for each look, <out>/index.html and <out>/index.png (a gallery). Looks that fail a
// hard layout gate (clipped text, a squeezed figure) are dropped, not shown. "pick" copies the chosen look back
// onto poster.html (the old file is kept as poster.before-<letter>.html).
// Exit: 0 ok · 1 no look passed · 2 usage error · 3 no browser
import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import { INSTALL_HINT, ADVICE_CHIPS, SCRIPT_DIR, boardFromHtml, galleryHtml, loadPlaywright, parseArgs, parseBoard, offline, launchBrowser, printJson, noLink } from "./lib.mjs";

const USAGE = `usage:
  node variants.mjs <poster.html> [--count 12] [--out variants] [--keep-grid] [--keep-colour] [--keep-order] [--colour "#hex"] [--chrome <path>] [--allow-unsandboxed] [--json]
  --keep-order   looks regrid without moving any panel out of the order it was written in
  --keep-colour  every look keeps the poster's own colours (when the colour is settled); --keep-grid keeps its grid
  node variants.mjs pick <poster.html> <letter> [--out variants]`;
const args = parseArgs(process.argv.slice(2), ["count", "out", "colour", "color", "chrome"]);
if (args.has("help")) { console.log(USAGE); process.exit(0); }
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/* ---------- pick ---------- */
if (args.positional[0] === "pick") {
  const [, posterArg, letterArg] = args.positional;
  if (!posterArg || !letterArg || !existsSync(posterArg)) { console.error(USAGE); process.exit(2); }
  const poster = resolve(posterArg), letter = letterArg.trim().toUpperCase();
  const outDir = resolve(args.get("out") || join(dirname(poster), "variants"));
  const src = join(outDir, `${letter}.html`);
  if (!existsSync(src)) { console.error(`no look ${letter} in ${relative(process.cwd(), outDir) || "."}/`); process.exit(2); }
  const stem = basename(poster, extname(poster));
  const backup = join(dirname(poster), `${stem}.before-${letter}.html`);
  copyFileSync(poster, noLink(backup));
  // The look's file points its images one folder up; the poster sits there, so the pointer goes.
  writeFileSync(noLink(poster), readFileSync(src, "utf8").replace(/\s*<base\b[^>]*\bdata-variant-base\b[^>]*>/gi, ""));
  console.log(`Look ${letter} applied to ${basename(poster)} (the previous file is ${basename(backup)}).`);
  console.log(`Next: node render.mjs ${basename(poster)} --layout keep, then health.mjs.`);
  process.exit(0);
}

/* ---------- make looks ---------- */
const posterArg = args.positional[0];
if (!posterArg || !existsSync(posterArg)) { console.error(USAGE); process.exit(2); }
const poster = resolve(posterArg);
const source = readFileSync(poster, "utf8");
if (!/id="poster-script"/.test(source)) { console.error(`${basename(poster)} was not made from the Academic Poster template`); process.exit(2); }
const count = Math.max(2, Math.min(24, parseInt(args.get("count") || "12", 10) || 12));
const outDir = resolve(args.get("out") || join(dirname(poster), "variants"));
const own = args.get("colour") || args.get("color");
if (own && !/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(own)) { console.error('--colour takes a hex colour such as "#1a5c38"'); process.exit(2); }

const board = parseBoard(boardFromHtml(source) || "A1-portrait");
const landscape = board && board.mm[0] > board.mm[1];
const STYLES = ["classic", "editorial", "bold", "minimal", "scholarly", "split"];
const PALETTES = ["navy", "teal", "plum", "forest", "ember", "slate", "ochre", "ink"];
const PRESETS = args.has("keep-grid") ? [null]
  : landscape ? ["best", "columns-3", "story", "hero", "results-first", "side-by-side"]
    : ["best", "columns-2", "story", "hero", "results-first", "side-by-side"];

// Spread the combinations: every style before any repeats, palettes and grids rotating at other rates, so no
// two neighbours share more than one of the three. The person's own colour comes first, if given.
const palettes = args.has("keep-colour") ? [null] : own ? [own, ...PALETTES] : PALETTES;
// Twice as many candidates as wanted: some will not fit, and the cleanest are shown.
const want = Math.min(36, count * 2);
const plan = [];
for (let i = 0; plan.length < want && i < want * 4; i++) {
  const look = { style: STYLES[i % STYLES.length], palette: palettes[(i * 3) % palettes.length], preset: PRESETS[(i * 5 + Math.floor(i / STYLES.length)) % PRESETS.length] };
  if (!plan.some((p) => p.style === look.style && p.palette === look.palette && p.preset === look.preset)) plan.push(look);
}

// Clear only what an earlier run of this script wrote here; nothing else in the folder is touched.
mkdirSync(outDir, { recursive: true });
// variants.json lists the files an earlier run wrote. Those are removed; a file with one of our names that is
// not on that list belongs to someone else, and the run stops rather than overwrite it.
const manifestFile = join(outDir, "variants.json");
let mine = []; try { mine = JSON.parse(readFileSync(manifestFile, "utf8")).files || []; } catch {}
for (const f of mine) if (/^[\w.-]+$/.test(f)) rmSync(join(outDir, f), { force: true });
const wanted = ["index.html", "index.png", ...[...LETTERS.slice(0, count)].flatMap((l) => [`${l}.html`, `${l}.png`])];
const taken = wanted.filter((f) => existsSync(join(outDir, f)));
if (taken.length) { console.error(`${relative(process.cwd(), outDir) || "."}/ already has ${taken.slice(0, 4).join(", ")}${taken.length > 4 ? "…" : ""}, which this script did not write. Choose another --out folder.`); process.exit(2); }
// Each look is a copy one folder down; a <base> tag keeps the poster's relative image paths working.
// The <base> points from the looks folder back to the poster's folder, wherever --out is.
const back = relative(outDir, dirname(poster)).split("\\").join("/");
const baseTag = `<base href="${back ? back + "/" : "./"}" data-variant-base>`;
const withBase = source.replace(/<head>/i, (h) => `${h}\n${baseTag}`);

const runRender = (file, look) => new Promise((done) => {
  const a = [join(SCRIPT_DIR, "render.mjs"), file, "--style", look.style, "--no-pdf", "--draft", "--json", "--out", outDir];
  if (look.palette) a.push("--palette", look.palette);
  if (look.preset) a.push("--preset", look.preset);
  if (look.preset && args.has("keep-order")) a.push("--keep-order");
  if (args.get("chrome")) a.push("--chrome", args.get("chrome"));
  if (args.has("allow-unsandboxed")) a.push("--allow-unsandboxed");
  const child = spawn(process.execPath, a, { stdio: ["ignore", "pipe", "pipe"] });
  let out = "";
  child.stdout.on("data", (d) => (out += d));
  child.on("close", (code) => { try { done({ code, rep: JSON.parse(out) }); } catch { done({ code, rep: null }); } });
});

// Four at a time: each render runs its own browser.
const tmpNames = plan.map((_, i) => join(outDir, `look-${process.pid}-${i + 1}.html`));
plan.forEach((_, i) => writeFileSync(noLink(tmpNames[i]), withBase));
const results = new Array(plan.length);
let next = 0;
await Promise.all(Array.from({ length: Math.min(4, plan.length) }, async () => {
  while (next < plan.length) { const i = next++; results[i] = await runRender(tmpNames[i], plan[i]); }
}));
if (results.every((r) => r.code === 3 || r.rep?.engine === "none")) { console.error(`variants.mjs needs a browser: ${INSTALL_HINT}`); process.exit(3); }

// The poster as it is now, measured the same way: its panel order, and a score to compare the looks with.
const baseFile = join(outDir, `look-${process.pid}-base.html`);
writeFileSync(noLink(baseFile), withBase);
const base = await new Promise((done) => {
  const a = [join(SCRIPT_DIR, "render.mjs"), baseFile, "--layout", "keep", "--dry-run", "--no-png", "--json"];
  if (args.get("chrome")) a.push("--chrome", args.get("chrome"));
  if (args.has("allow-unsandboxed")) a.push("--allow-unsandboxed");
  const child = spawn(process.execPath, a, { stdio: ["ignore", "pipe", "pipe"] });
  let out = ""; child.stdout.on("data", (d) => (out += d));
  child.on("close", () => { try { done(JSON.parse(out)); } catch { done(null); } });
});
const orderOf = (rep) => (rep?.skeleton || "").split("|")[1] || "";
// A paper figure under 4% of the page is hard to read from a poster's distance; the smaller, the worse.
const smallFigure = (rep) => { const a = (rep?.figures || []).map((f) => f.areaPct).filter((v) => typeof v === "number"); return a.length ? Math.max(0, 4 - Math.min(...a)) : 0; };

// Drop looks that fail a hard layout gate. Rank the rest: small figures and empty space count most against a
// look. Then take them round-robin by style, so every style that fits is shown before any style twice.
const HARD = ["overflow", "images", "figure-size", "fonts"];
const PENALTY = { "figure-size": 4, whitespace: 3, alignment: 1, density: 1, type: 2, contrast: 2 };
const REORDER = 2; // a look that changes the order the author gave the panels
const scoreOf = (rep, advice, hole) => +(advice.reduce((t, a) => t + (PENALTY[a] || 0), 0) + (rep.layout?.wastePct?.after ?? rep.facts?.wastePct ?? 0) / 10 + 2 * hole + smallFigure(rep) + (base && orderOf(rep) !== orderOf(base) ? REORDER : 0)).toFixed(2);
const HOLE_MAX = 2; // % of the page left blank inside a single panel
const kept = [], dropped = [], ok = [];
results.forEach((r, i) => {
  const fails = r.rep ? r.rep.checks.filter((c) => HARD.includes(c.id) && c.state === "FAIL") : [{ id: "render", detail: "render failed" }];
  if (fails.length) { dropped.push({ ...plan[i], why: fails.map((f) => f.id).join(", ") }); rmSync(tmpNames[i], { force: true }); return; }
  const advice = r.rep.checks.filter((c) => c.state === "ADVICE").map((c) => c.id);
  // The largest blank left inside any one panel, as a share of the page. A look can pass the whole-page
  // whitespace check and still have one panel that is visibly half empty.
  const hole = Math.max(0, ...(r.rep.facts?.panels || []).map((p) => (p.unusedPct || 0) + (p.sideEmptyPct || 0)));
  ok.push({ i, r, advice, hole, score: scoreOf(r.rep, advice, hole), reordered: !!base && orderOf(r.rep) !== orderOf(base) });
});
ok.sort((a, b) => a.score - b.score);
const chosen = [], byStyle = new Map();
for (const o of ok) { const k = plan[o.i].style; if (!byStyle.has(k)) byStyle.set(k, []); byStyle.get(k).push(o); }
// Within a style, prefer a grid not shown yet, so the looks differ in layout as well as colour and type.
const gridOf = (o) => (o.r.rep.skeleton || "").split("|")[0];
const gridsSeen = new Map();
// Only a clean look (no small figures, no empty space, no part-empty panel) earns its place by being a new
// grid. Clean looks from every style are used up first; the rest fill in only if there are too few.
// Short text in a wide panel leaves the same gap in every look, so a look is part empty only when it leaves
// clearly more than the fullest one does.
const holeFloor = ok.length ? Math.min(...ok.map((o) => o.hole)) : 0;
const clean = (o) => !o.advice.includes("figure-size") && o.hole <= Math.max(HOLE_MAX, holeFloor + 0.5) && (!o.advice.includes("whitespace") || holeFloor > 4);
for (const stage of ["clean", "rest"]) {
  const left = (l) => l.filter((o) => (stage === "clean" ? clean(o) : true));
  while (chosen.length < count && [...byStyle.values()].some((l) => left(l).length)) for (const l of byStyle.values()) {
    const c = left(l);
    if (!c.length || chosen.length >= count) continue;
    let o = c.find((x) => !gridsSeen.has(gridOf(x)));
    if (!o) o = c.reduce((best, x) => ((gridsSeen.get(gridOf(x)) || 0) < (gridsSeen.get(gridOf(best)) || 0) ? x : best), c[0]);
    l.splice(l.indexOf(o), 1);
    gridsSeen.set(gridOf(o), (gridsSeen.get(gridOf(o)) || 0) + 1);
    chosen.push(o);
  }
}
const unused = ok.filter((o) => !chosen.includes(o));
for (const o of unused) { rmSync(tmpNames[o.i], { force: true }); rmSync(join(outDir, `look-${process.pid}-${o.i + 1}-preview.png`), { force: true }); }
for (const { i, r, advice, hole, score, reordered } of chosen) {
  const letter = LETTERS[kept.length];
  const file = join(outDir, `${letter}.html`);
  copyFileSync(tmpNames[i], noLink(file)); rmSync(tmpNames[i], { force: true });
  const prevSrc = r.rep.files.preview, prev = join(outDir, `${letter}.png`);
  if (prevSrc && existsSync(prevSrc)) { copyFileSync(prevSrc, noLink(prev)); rmSync(prevSrc, { force: true }); }
  rmSync(join(outDir, `look-${process.pid}-${i + 1}-report.json`), { force: true });
  kept.push({ letter, ...plan[i], file, preview: existsSync(prev) ? prev : null, emptyPct: r.rep.layout?.wastePct?.after ?? null, advice, hole, score, reordered });
}
for (const f of readdirSync(outDir)) if (f.startsWith(`look-${process.pid}-`)) rmSync(join(outDir, f), { force: true });

/* ---------- gallery ---------- */
const STYLE_DESC = {
  classic: "Coloured band and boxed panels: the familiar conference look.",
  editorial: "White top, serif titles and ruled sections, like a journal page.",
  bold: "Solid title bars on a tinted page: strong from across the room.",
  minimal: "Centred title and a thin rule per panel: the figures lead.",
  scholarly: "All serif, centred and ruled: quiet, for theory and position papers.",
  split: "The main finding sits beside the title, on a tinted page.",
};
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);
const cols = landscape ? 3 : 4;
const html = galleryHtml({
  title: "Poster looks",
  lead: `${kept.length} looks of the same poster: same text, same checked numbers, same figures. Pick one by its letter.${dropped.length || unused.length ? ` ${dropped.length + unused.length} more were tried and left out.` : ""}`,
  cols,
  cards: kept.map((k) => ({
    letter: k.letter, name: `${cap(k.style)}`, desc: STYLE_DESC[k.style],
    img: k.preview ? basename(k.preview) : null,
    chips: [{ text: !k.palette ? "current colours" : /^#/.test(k.palette) ? k.palette : cap(k.palette) }, { text: k.preset === "best" ? "best-fitting grid" : k.preset || "current grid" }, { text: "passes checks", tone: "ok" }, ...(k.hole > HOLE_MAX ? [{ text: "a panel is part empty" }] : []), ...k.advice.filter((a) => ADVICE_CHIPS[a]).map((a) => ({ text: ADVICE_CHIPS[a] }))],
  })),
});
const indexHtml = join(outDir, "index.html"), indexPng = join(outDir, "index.png");
writeFileSync(noLink(indexHtml), html);
const pw = loadPlaywright();
if (pw && kept.length) {
  try {
    const browser = await launchBrowser(pw, args.get("chrome"), args.has("allow-unsandboxed"));
    const page = await offline(await browser.newPage({ viewport: { width: cols * 480 + 60, height: 900 }, deviceScaleFactor: 1 }));
    await page.goto("file://" + indexHtml, { waitUntil: "load" });
    await page.screenshot({ path: noLink(indexPng), fullPage: true });
    await browser.close();
  } catch (e) { if (!e.launch) throw e; console.error(e.message); }
}

const baseAdvice = base ? base.checks.filter((c) => c.state === "ADVICE").map((c) => c.id) : [];
const current = base ? { score: scoreOf(base, baseAdvice, Math.max(0, ...(base.facts?.panels || []).map((p) => (p.unusedPct || 0) + (p.sideEmptyPct || 0)))), advice: baseAdvice } : null;
writeFileSync(noLink(manifestFile), JSON.stringify({ current, looks: kept.map((k) => ({ letter: k.letter, style: k.style, palette: k.palette, preset: k.preset, score: k.score, advice: k.advice, reordered: k.reordered })), files: ["variants.json", "index.html", ...(existsSync(indexPng) ? ["index.png"] : []), ...kept.flatMap((k) => [`${k.letter}.html`, ...(k.preview ? [`${k.letter}.png`] : [])])] }, null, 2));
const result = { gallery: indexHtml, image: existsSync(indexPng) ? indexPng : null, current, looks: kept.map(({ file, preview, ...k }) => ({ ...k, file: relative(dirname(poster), file), preview: preview && relative(dirname(poster), preview) })), dropped };
if (args.has("json")) printJson(result);
else {
  for (const k of kept) console.log(`${k.letter}  ${k.style.padEnd(9)} ${String(k.palette || "own").padEnd(8)} ${(k.preset || "current grid").padEnd(14)} score ${k.score}${k.reordered ? "   panels reordered" : ""}${k.advice.length ? `   advice: ${k.advice.join(", ")}` : ""}`);
  if (current) console.log(`The poster as it is now scores ${current.score}${current.advice.length ? ` (advice: ${current.advice.join(", ")})` : ""}. Lower is better; a look that does not beat it is not an improvement.`);
  for (const d of dropped) console.log(`-  ${d.style.padEnd(9)} ${String(d.palette || "own").padEnd(8)} ${d.preset || "current grid"}   dropped: ${d.why}`);
  console.log(`→ ${indexHtml}${result.image ? `\n→ ${result.image}` : ""}`);
  console.log(`Pick one: node variants.mjs pick ${basename(poster)} <letter>`);
}
process.exit(kept.length ? 0 : 1);
