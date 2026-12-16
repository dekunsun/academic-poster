#!/usr/bin/env node
// Put several poster drafts side by side, so the person picks one by looking rather than by reading.
// Part of the academic-poster plugin.
//
//   node gallery.mjs <variant.html> <variant.html> ... [--out gallery.html] [--keep-layout]
//
// Each variant is first laid out for the least empty space (render.mjs --auto-layout --write; --keep-layout skips
// this) and rendered (preview and checks, no PDF). The gallery page shows the previews as
// cards with the variant's name, its one-line pitch, its board size and the check result; it links each card
// to the variant's HTML, which opens in the editor. With Playwright, it also writes gallery.png, one image of
// the whole page to show in a chat.
//
// A variant names itself in its <head>:
//   <meta name="poster-variant" content="B · Results first">
//   <meta name="poster-pitch" content="The headline number and the three charts take the top half.">
import { createRequire } from "node:module";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const files = [];
let outArg = "gallery.html", keepLayout = false, chrome = null, noPlaywright = false;
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i] === "--out") outArg = process.argv[++i];
  else if (process.argv[i] === "--chrome") chrome = process.argv[++i];
  else if (process.argv[i] === "--no-playwright") noPlaywright = true;
  else if (process.argv[i] === "--keep-layout") keepLayout = true;
  else files.push(process.argv[i]);
}
const out = resolve(outArg);
if (files.length < 2) { console.error("usage: node gallery.mjs <variant.html> <variant.html> ... [--out gallery.html]"); process.exit(2); }
for (const f of files) if (!existsSync(f)) { console.error(`no such file: ${f}`); process.exit(2); }

const render = join(dirname(fileURLToPath(import.meta.url)), "render.mjs");
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const meta = (src, name) => src.match(new RegExp(`<meta\\s+name="${name}"\\s+content="([^"]*)"`, "i"))?.[1];

const cards = [];
for (const f of files) {
  const html = resolve(f);
  const src = readFileSync(html, "utf8");
  const run = spawnSync(process.execPath, [render, html, "--no-pdf", "--json", "--out", dirname(out), ...(keepLayout ? ["--keep-layout"] : ["--reorder"]), ...(chrome ? ["--chrome", chrome] : []), ...(noPlaywright ? ["--no-playwright"] : [])], { encoding: "utf8" });
  let res = null;
  try { res = JSON.parse(run.stdout); } catch {}
  if (!res) { console.error(`${f}: render failed\n${run.stderr.trim()}`); process.exit(2); }
  const r = res.report;
  const issues = r ? [
    r.mainOverflowPx > 2 && "bottom cut off",
    r.overflow?.length && `${r.overflow.length} box${r.overflow.length > 1 ? "es" : ""} overflow`,
    r.smallText?.length && "type too small",
    r.missingImages?.length && "missing images",
    r.missingGlyphs?.length && "missing font",
  ].filter(Boolean) : null;
  const notes = r ? [
    r.sparse?.length && `${r.sparse.length} sparse box${r.sparse.length > 1 ? "es" : ""}`,
    r.lowResImages?.length && "low-dpi images",
    r.letterboxed?.length && "figure not filling its frame",
    r.changedNumbers?.length && `${r.changedNumbers.length} number${r.changedNumbers.length > 1 ? "s" : ""} edited by hand`,
    r.unsourcedNumbers?.length && `${r.unsourcedNumbers.length} unsourced number${r.unsourcedNumbers.length > 1 ? "s" : ""}`,
  ].filter(Boolean) : [];
  const name = basename(html).replace(/\.html?$/, "");
  cards.push({
    label: meta(src, "poster-variant") ?? name,
    pitch: meta(src, "poster-pitch") ?? "",
    size: res.size,
    href: relative(dirname(out), html).split("\\").join("/"),
    img: relative(dirname(out), join(dirname(out), `${name}-preview.png`)).split("\\").join("/"),
    issues, notes,
  });
  console.log(`${issues === null ? "-" : issues.length ? "✗" : "✓"} ${cards.at(-1).label}${issues?.length ? `: ${issues.join(", ")}` : ""}`);
}

// Landscape boards get wider cards, so their thumbnails are not tiny.
const landscape = cards.filter((c) => /landscape/.test(c.size)).length > cards.length / 2;
const cardMin = landscape ? 460 : 300;
const page = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Poster drafts</title>
<style>
:root{--ink:#14161a;--muted:#5b616b;--line:#d9dde3;--bg:#f3f4f6;--ok:#067647;--bad:#b42318}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif}
header{padding:24px 28px 8px}
h1{margin:0 0 4px;font-size:22px}
header p{margin:0;color:var(--muted)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(${cardMin}px,1fr));gap:20px;padding:16px 28px 32px;align-items:start}
.card{background:#fff;border:1px solid var(--line);border-radius:12px;overflow:hidden;display:flex;flex-direction:column;text-decoration:none;color:inherit;transition:box-shadow .15s,transform .15s}
.card:hover{box-shadow:0 8px 24px rgba(0,0,0,.12);transform:translateY(-2px)}
.thumb{background:#e5e7eb;display:flex;align-items:center;justify-content:center;padding:12px}
.thumb img{display:block;max-width:100%;max-height:420px;box-shadow:0 1px 4px rgba(0,0,0,.18);background:#fff}
.info{padding:12px 14px 14px;display:flex;flex-direction:column;gap:6px}
.label{font-weight:700;font-size:17px}
.pitch{color:var(--muted)}
.meta{display:flex;flex-wrap:wrap;gap:6px;font-size:13px}
.tag{border:1px solid var(--line);border-radius:999px;padding:1px 8px}
.tag.ok{color:var(--ok);border-color:currentColor}.tag.bad{color:var(--bad);border-color:currentColor}
</style></head>
<body>
<header><h1>Poster drafts</h1><p>Pick one by its letter, or mix them ("B's layout with D's title"). Click a draft to open it in the editor.</p></header>
<main class="grid">
${cards.map((c) => `<a class="card" href="${esc(c.href)}">
  <div class="thumb"><img src="${esc(c.img)}" alt="Preview of ${esc(c.label)}"></div>
  <div class="info"><div class="label">${esc(c.label)}</div>${c.pitch ? `<div class="pitch">${esc(c.pitch)}</div>` : ""}
  <div class="meta"><span class="tag">${esc(c.size)}</span>${c.issues === null ? `<span class="tag">not checked</span>` : c.issues.length ? c.issues.map((i) => `<span class="tag bad">${esc(i)}</span>`).join("") : `<span class="tag ok">passes checks</span>`}${c.notes.map((n) => `<span class="tag">${esc(n)}</span>`).join("")}</div></div>
</a>`).join("\n")}
</main>
</body></html>
`;
writeFileSync(out, page);
console.log(`wrote ${out}`);

// One image of the gallery for the chat, when Playwright is at hand.
function loadPlaywright() {
  for (const base of [process.cwd(), dirname(out), dirname(fileURLToPath(import.meta.url))]) {
    for (const mod of ["playwright", "playwright-core"]) { try { return createRequire(join(base, "noop.js"))(mod); } catch {} }
  }
  try {
    const root = execFileSync("npm", ["root", "-g"], { encoding: "utf8" }).trim();
    for (const mod of ["playwright", "playwright-core"]) { try { return createRequire(join(root, "noop.js"))(mod); } catch {} }
  } catch {}
  return null;
}
const pw = noPlaywright ? null : loadPlaywright();
if (pw) {
  try {
    const browser = await pw.chromium.launch(chrome ? { executablePath: chrome } : {});
    const perRow = Math.min(cards.length, landscape ? 3 : 4);
    const page2 = await browser.newPage({ viewport: { width: perRow * (cardMin + 40) + 56, height: 300 }, deviceScaleFactor: 2 });
    await page2.goto(pathToFileURL(out).href, { waitUntil: "load" });
    const png = out.replace(/\.html?$/, "") + ".png";
    await page2.screenshot({ path: png, fullPage: true });
    await browser.close();
    console.log(`wrote ${png}`);
  } catch (e) { console.log(`gallery.png skipped: ${String(e.message).split("\n")[0]}`); }
}
