#!/usr/bin/env node
// Render a poster to PDF and a preview PNG, and check it: overflow, sparse boxes, small type,
// low-resolution images and numbers with no source. Part of the academic-poster plugin.
//
//   node render.mjs <poster.html> [--size A1-portrait] [--out <dir>] [--no-pdf] [--no-png] [--json]
//
// It uses Playwright when it can be imported (the project's, or a global install). Without it,
// it falls back to a Chrome or Chromium on the machine, run headless from the command line: that
// prints the PDF and the preview but cannot measure, so the checks are skipped and it says so.
// --fit-type also reports the largest type scale (all five sizes together) that still fits, with its rows.
// Exit code: 0 when the checks pass (or were skipped), 1 when they fail (or CJK text has no font), 2 when nothing could render.
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { basename, dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { tmpdir, platform } from "node:os";

const SIZES = {
  "A1-portrait": { mm: [594, 841], px: [2245, 3179] },
  "A1-landscape": { mm: [841, 594], px: [3179, 2245] },
  "A0-portrait": { mm: [841, 1189], px: [3179, 4494] },
  "A0-landscape": { mm: [1189, 841], px: [4494, 3179] },
};

const args = process.argv.slice(2);
const takesValue = new Set(["--size", "--out"]);
const opts = {}, flags = new Set(), positional = [];
for (let i = 0; i < args.length; i++) {
  if (takesValue.has(args[i])) opts[args[i].slice(2)] = args[++i];
  else if (args[i].startsWith("--")) flags.add(args[i].slice(2));
  else positional.push(args[i]);
}
const flag = (name) => flags.has(name);
const opt = (name) => opts[name];
const file = positional[0];
if (!file || !existsSync(file)) {
  console.error("usage: node render.mjs <poster.html> [--size A1-portrait|A1-landscape|A0-portrait|A0-landscape] [--out dir] [--no-pdf] [--no-png] [--json]");
  process.exit(2);
}
const html = resolve(file);
const name = basename(html).replace(/\.html?$/, "");
const outDir = resolve(opt("out") ?? dirname(html));
mkdirSync(outDir, { recursive: true });
// The size is the one on <body>; the template's CSS also names every size, so match the tag, not the first hit.
const BODY_SIZE = /(<body\b[^>]*?\bdata-size=")([^"]+)(")/i;
const declared = readFileSync(html, "utf8").match(BODY_SIZE)?.[2];
const sizeName = opt("size") ?? declared ?? "A1-portrait";
const size = SIZES[sizeName];
if (!size) { console.error(`unknown size ${sizeName}; one of ${Object.keys(SIZES).join(", ")}`); process.exit(2); }
const pdfPath = join(outDir, `${name}.pdf`);
const pngPath = join(outDir, `${name}-preview.png`);

function loadPlaywright() {
  const tries = [process.cwd(), dirname(html), import.meta.dirname ?? dirname(new URL(import.meta.url).pathname)];
  for (const base of tries) {
    for (const mod of ["playwright", "playwright-core"]) {
      try { return createRequire(join(base, "noop.js"))(mod); } catch {}
    }
  }
  try { // a global install: `npm root -g`
    const root = execFileSync("npm", ["root", "-g"], { encoding: "utf8" }).trim();
    for (const mod of ["playwright", "playwright-core"]) { try { return createRequire(join(root, "noop.js"))(mod); } catch {} }
  } catch {}
  return null;
}

function findChrome() {
  const env = process.env.CHROME_PATH;
  if (env && existsSync(env)) return env;
  const known = {
    darwin: ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"],
    win32: [`${process.env["PROGRAMFILES"]}\\Google\\Chrome\\Application\\chrome.exe`, `${process.env["PROGRAMFILES(X86)"]}\\Google\\Chrome\\Application\\chrome.exe`, `${process.env["PROGRAMFILES(X86)"]}\\Microsoft\\Edge\\Application\\msedge.exe`],
  }[platform()] ?? [];
  for (const p of known) if (p && existsSync(p)) return p;
  for (const cmd of ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "/opt/pw-browsers/chromium/chrome-linux/chrome"]) {
    try { const p = cmd.startsWith("/") ? (existsSync(cmd) ? cmd : "") : execFileSync("which", [cmd], { encoding: "utf8" }).trim(); if (p) return p; } catch {}
  }
  return null;
}

// QR codes are decoded from the render itself, at print scale, when jsqr and pngjs can be imported
// (npm i -D jsqr pngjs). Returns null when they cannot.
async function decodeQr(page) {
  let jsQR, PNG;
  for (const base of [process.cwd(), dirname(html)]) {
    try { const req = createRequire(join(base, "noop.js")); jsQR = req("jsqr"); PNG = req("pngjs").PNG; break; } catch {}
  }
  if (!jsQR) return null;
  const out = [];
  for (const el of await page.$$(".qr img, img[data-qr]")) {
    const png = PNG.sync.read(await el.screenshot());
    const hit = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
    out.push({ src: await el.getAttribute("src"), data: hit?.data ?? null });
  }
  return out;
}

async function withPlaywright(pw) {
  const browser = await pw.chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  try {
    const page = await browser.newPage({ viewport: { width: size.px[0], height: size.px[1] } });
    await page.goto(pathToFileURL(html).href, { waitUntil: "load" });
    await page.evaluate(async (s) => { document.body.dataset.size = s; await document.fonts?.ready; }, sizeName);
    await page.waitForTimeout(500);
    await page.addStyleTag({ content: ".tools,.grip{display:none!important}" });
    const report = await page.evaluate(() => (window.posterAPI?.check ? window.posterAPI.check() : null));
    if (report) report.suggest = await page.evaluate(() => window.posterAPI.suggestRows?.());
    if (report && flag("fit-type")) report.fitType = await page.evaluate(() => window.posterAPI.fitType?.());
    if (report) report.qr = await decodeQr(page);
    if (!flag("no-pdf")) await page.pdf({ path: pdfPath, width: `${size.mm[0]}mm`, height: `${size.mm[1]}mm`, printBackground: true, margin: { top: "0", right: "0", bottom: "0", left: "0" } });
    if (!flag("no-png")) {
      const small = await browser.newPage({ viewport: { width: size.px[0], height: size.px[1] }, deviceScaleFactor: 0.5 });
      await small.goto(pathToFileURL(html).href, { waitUntil: "load" });
      await small.evaluate((s) => { document.body.dataset.size = s; }, sizeName);
      await small.addStyleTag({ content: ".tools,.grip{display:none!important}" });
      await small.waitForTimeout(300);
      await small.screenshot({ path: pngPath, clip: { x: 0, y: 0, width: size.px[0], height: size.px[1] } });
    }
    return report;
  } finally { await browser.close(); }
}

function withChromeCli(chrome) {
  // Chrome's command line prints with the page's own @page rule, so a copy carries the size.
  const tmp = join(tmpdir(), `poster-${process.pid}`); mkdirSync(tmp, { recursive: true });
  const copy = join(dirname(html), `.${name}.print.html`);
  const src = readFileSync(html, "utf8").replace("</head>", `<style>@page{size:${size.mm[0]}mm ${size.mm[1]}mm;margin:0}.tools,.grip{display:none!important}body{padding:0!important}</style></head>`).replace(BODY_SIZE, `$1${sizeName}$3`);
  writeFileSync(copy, src);
  const base = ["--headless", "--no-sandbox", "--disable-gpu", "--hide-scrollbars", `--user-data-dir=${tmp}`, "--virtual-time-budget=4000"];
  try {
    if (!flag("no-pdf")) execFileSync(chrome, [...base, "--no-pdf-header-footer", `--print-to-pdf=${pdfPath}`, pathToFileURL(copy).href], { stdio: "ignore" });
    if (!flag("no-png")) execFileSync(chrome, [...base, `--window-size=${size.px[0]},${size.px[1]}`, "--force-device-scale-factor=0.5", `--screenshot=${pngPath}`, pathToFileURL(copy).href], { stdio: "ignore" });
  } finally { rmSync(copy, { force: true }); rmSync(tmp, { recursive: true, force: true }); }
}

// Chinese, Japanese or Korean text needs a CJK font on the machine that prints, or it comes out as boxes.
const CJK_FONT_HINT = "install one (Linux: apt install fonts-noto-cjk, or fonts-wqy-microhei; macOS and Windows ship one)";
function cjkFontWarning() {
  if (!/[\u2e80-\u9fff\uf900-\ufaff]/.test(readFileSync(html, "utf8").replace(/<(style|script)\b[\s\S]*?<\/\1>/gi, ""))) return null;
  if (platform() === "darwin" || platform() === "win32") return null;
  try { return execFileSync("fc-list", [":lang=zh", "family"], { encoding: "utf8" }).trim() ? null : `the poster has CJK text and this machine has no CJK font: ${CJK_FONT_HINT}`; }
  catch { return null; } // no fontconfig to ask; the Playwright check still draws each character
}

const pw = process.env.POSTER_NO_PLAYWRIGHT ? null : loadPlaywright();
let report = null, engine;
if (pw) { engine = "playwright"; report = await withPlaywright(pw); }
else {
  const chrome = findChrome();
  if (!chrome) {
    console.error("No Playwright and no Chrome or Chromium found. Either install Playwright (npm i -D playwright && npx playwright install chromium) or set CHROME_PATH to a Chrome binary. In a browser, the poster's own Check button runs the same checks, and the browser's Print (margins none, background graphics on) makes the PDF.");
    process.exit(2);
  }
  engine = `chrome-cli (${chrome})`;
  withChromeCli(chrome);
}
const fontWarning = report ? null : cjkFontWarning();

if (report?.qr?.some((q) => !q.data)) report.ok = false;
const made = [!flag("no-pdf") && existsSync(pdfPath) && pdfPath, !flag("no-png") && existsSync(pngPath) && pngPath].filter(Boolean);
const failed = (report && !report.ok) || !!fontWarning;
if (flag("json")) { console.log(JSON.stringify({ engine, size: sizeName, files: made, report, ...(fontWarning && { fontWarning }) }, null, 2)); process.exit(failed ? 1 : 0); }

console.log(`engine: ${engine}\nsize: ${sizeName} (${size.mm.join(" x ")} mm)`);
for (const f of made) console.log(`wrote ${f}`);
if (fontWarning) console.log(`✗ ${fontWarning}`);
if (!report) {
  console.log(pw ? "the page has no posterAPI.check(); it was not built from the template, so nothing was measured" : "checks skipped: the command-line fallback cannot measure the page. Open the poster and press Check, or install Playwright.");
  process.exit(failed ? 1 : 0);
}
const line = (label, items, show) => console.log(`${items.length ? "✗" : "✓"} ${label}${items.length ? `: ${items.map(show).join("; ")}` : ""}`);
console.log(`${report.mainOverflowPx > 2 ? "✗" : "✓"} body fits the page${report.mainOverflowPx > 2 ? ` (rows overflow by ${report.mainOverflowPx}px: the bottom is cut)` : ""}`);
line("no box overflows", report.overflow, (b) => `${b.box} +${b.overflowPx}px`);
line("no type under the note size", report.smallText, (t) => `"${t.text}" ${t.px}px`);
line("every image loads", report.missingImages, (i) => i.src);
if (report.missingGlyphs) line("every character has a font", report.missingGlyphs.length ? [report.missingGlyphs.join("")] : [], (t) => `no installed font draws ${report.missingGlyphs.length} characters (${t.slice(0, 20)}${report.missingGlyphs.length > 20 ? "…" : ""}); ${CJK_FONT_HINT}`);
console.log(`${report.sparse.length ? "!" : "✓"} no sparse box (content under 55% of its height)${report.sparse.length ? `: ${report.sparse.map((b) => `${b.box} ${Math.round(b.fill * 100)}%`).join("; ")}` : ""}`);
console.log(`${report.lowResImages.length ? "!" : "✓"} images print at 150 dpi or more${report.lowResImages.length ? `: ${report.lowResImages.map((i) => `${i.src} ${i.dpi} dpi`).join("; ")}` : ""}`);
console.log(`${report.unsourcedNumbers.length ? "!" : "✓"} every headline number names its source (data-src)${report.unsourcedNumbers.length ? `: ${report.unsourcedNumbers.join("; ")}` : ""}`);
console.log(`${report.letterboxed.length ? "!" : "✓"} figures fill their frames (image over 70% of its frame)${report.letterboxed.length ? `: ${report.letterboxed.map((i) => `${i.src} ${Math.round(i.fill * 100)}%`).join("; ")}` : ""}`);
if (report.qr === null) console.log("- QR codes not decoded (npm i -D jsqr pngjs to decode them here); decode them from the preview before printing");
else for (const q of report.qr ?? []) console.log(`${q.data ? "✓" : "✗"} QR ${q.src}: ${q.data ?? "does not decode at print size"}`);
if ((report.sparse.length || report.letterboxed.length) && report.suggest) console.log(report.suggest.fits ? `  suggested row heights: <main style="--rows:${report.suggest.rows}">${report.suggest.sparePct >= 8 ? ` (${report.suggest.sparePct}% of the page is spare: run --fit-type for larger type, or add content)` : ""}` : `  showing every figure at its full width would need ${-report.suggest.spare}px more than the page has; the figures are drawn smaller instead (see the frames line above)`);
if (report.fitType) console.log(report.fitType.fits ? `  type that fills the page: <body style="--k:${report.fitType.fontScale}"> with <main style="--rows:${report.fitType.rows}">` : "  the content does not fit even at type scale 0.8");
console.log(report.ok ? "PASS (warnings marked ! are for you to judge)" : "FAIL");
process.exit(report.ok ? 0 : 1);
