// Render a poster to PDF and a preview PNG, and check it: overflow, sparse boxes, small type,
// low-resolution images and numbers with no source. Part of the academic-poster plugin.
//
//   node render.mjs <poster.html> [--size A1-portrait|48x36in|140x90cm] [--out <dir>] [--no-pdf] [--no-png] [--json]
//   node render.mjs --init <poster.html>   (copy the template there to start a poster)
//
// It uses Playwright when it can be imported (the project's, or a global install). Without it,
// it falls back to a Chrome or Chromium on the machine, run headless from the command line: that
// prints the PDF and the preview but cannot measure, so the checks are skipped and it says so.
// By default it first lays the poster out for the least empty space (row heights, box widths and the type scale,
// never below the five sizes, nothing overflowing) and saves that layout into the HTML file, then checks it.
// --reorder also lets it swap two boxes when that saves real space (drafts); --keep-layout skips the layout step;
// --dry-run writes nothing back.
// --preset <name> regrids the boxes to a preset layout first. --palette <#hex[,#accent]> sets the colours from the
// person's colour (a school's or lab's, or one read from their earlier poster).
// --fit-type also reports the largest type scale (all five sizes together) that still fits, with its rows.
// Exit code: 0 when the checks succeed (or were skipped), 1 when they fail (or CJK text has no font), 2 when nothing could render.
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { platform } from "node:os";

const SIZES = {
  "A1-portrait": { mm: [594, 841], px: [2245, 3179] },
  "A1-landscape": { mm: [841, 594], px: [3179, 2245] },
  "A0-portrait": { mm: [841, 1189], px: [3179, 4494] },
  "A0-landscape": { mm: [1189, 841], px: [4494, 3179] },
};

const args = process.argv.slice(2);
// --init <poster.html>: copy the template there, so an agent needs only this script's path to start.
if (args[0] === "--init") {
  const dest = resolve(args[1] ?? "poster.html");
  const template = join(dirname(fileURLToPath(import.meta.url)), "..", "assets", "template.html");
  if (existsSync(dest)) { console.error(`${dest} exists; not overwriting it`); process.exit(2); }
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, readFileSync(template));
  console.log(`wrote ${dest} from ${resolve(template)}`);
  process.exit(0);
}
const takesValue = new Set(["--size", "--out", "--palette", "--preset", "--chrome", "--bleed"]);
const values = new Map(), flags = new Set(), positional = [];
for (let i = 0; i < args.length; i++) {
  if (takesValue.has(args[i])) values.set(args[i].slice(2), args[++i]);
  else if (args[i].startsWith("--")) flags.add(args[i].slice(2));
  else positional.push(args[i]);
}
const flag = (name) => flags.has(name);
const opt = (name) => values.get(name);
const file = positional[0];
if (!file || !existsSync(file)) {
  console.error("usage: node render.mjs <poster.html> [--size A1-portrait|A1-landscape|A0-portrait|A0-landscape|48x36in|140x90cm] [--out dir] [--no-pdf] [--no-png] [--preset name] [--palette #hex[,#accent]] [--reorder] [--keep-layout] [--bleed 3mm] [--dry-run] [--fit-type] [--json]\n       node render.mjs --init <poster.html>");
  process.exit(2);
}
const html = resolve(file);
const name = basename(html).replace(/\.html?$/, "");
const outDir = resolve(opt("out") ?? dirname(html));
mkdirSync(outDir, { recursive: true });
// The size is the one on <body>; the template's CSS also names every size, so match the tag, not the first hit.
// Comments are blanked first (same length, so indexes hold): an agent editing the file can leave a <body ...> in one.
const BODY_SIZE = /(<body\b[^>]*?\bdata-size=")([^"]+)(")/i;
const bodySizeMatch = (src) => BODY_SIZE.exec(src.replace(/<!--[\s\S]*?-->/g, (c) => " ".repeat(c.length)));
const withBodySize = (src, value) => {
  const m = bodySizeMatch(src); if (!m) return src;
  const at = m.index + m[1].length;
  return src.slice(0, at) + value + src.slice(at + m[2].length);
};
const declared = bodySizeMatch(readFileSync(html, "utf8"))?.[2];
const sizeName = opt("size") ?? declared ?? "A1-portrait";
const sizeNote = opt("size") || declared ? null : "the body tag sets no data-size, so this rendered at A1 portrait: set the board's size there (or use --size) before printing";
// Any other board is width x height with its unit (48x36in, 140x90cm, 1189x841mm), as the template reads it.
function customSize(name) {
  const m = String(name).trim().replace("×", "x").match(/^(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)\s*(in|cm|mm)$/i);
  if (!m) return null;
  const unit = { in: 25.4, cm: 10, mm: 1 }[m[3].toLowerCase()];
  const mm = [+m[1] * unit, +m[2] * unit];
  if (mm.some((v) => v < 100 || v > 3000)) return null;
  const px = mm.map((v) => Math.round(v / 25.4 * 96));
  // Set directly as well, so posters built from an older template (which only knows the four A sizes) render too.
  const vars = { "--pw": `${px[0]}px`, "--ph": `${px[1]}px`, "--pmw": `${+mm[0].toFixed(2)}mm`, "--pmh": `${+mm[1].toFixed(2)}mm`, "--base": Math.sqrt((mm[0] * mm[1]) / (594 * 841)).toFixed(3) };
  return { mm, px, vars };
}
const size = SIZES[sizeName] ?? customSize(sizeName);
// Print bleed: the PDF grows by this much on every side, and the page background and the header band run out
// to the new edge, so trimming leaves no white line. The poster itself, and the PNG preview, are unchanged.
const bleedMm = (() => {
  if (!opt("bleed")) return 0;
  const m = String(opt("bleed")).trim().match(/^(\d+(?:\.\d+)?)\s*(mm|cm|in)?$/i);
  const v = m ? +m[1] * ({ mm: 1, cm: 10, in: 25.4 })[(m[2] || "mm").toLowerCase()] : NaN;
  if (!(v > 0 && v <= 25)) { console.error("--bleed takes a length up to 25 mm, such as 3mm, 5mm or 0.125in"); process.exit(2); }
  return v;
})();
// With a bleed the sheet is rounded up to Chromium's 0.01 in grid, so the page and the sheet are the same size
// and nothing is centred; the extra (under 0.25 mm) goes to the right and bottom bleed.
const bleedIn = bleedMm ? size.mm.map((v) => Math.ceil(((v + 2 * bleedMm) / 25.4) * 100 - 1e-6) / 100) : null;
if (!size) { console.error(`unknown size ${sizeName}: use A1-portrait, A1-landscape, A0-portrait, A0-landscape, or width x height with a unit (48x36in, 36x48in, 24x36in, 84x42in, 140x90cm), each side 10 cm to 3 m`); process.exit(2); }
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

// A browser binary given with --chrome, else the usual install places.
function findChrome() {
  const given = opt("chrome");
  if (given && existsSync(given)) return given;
  const os = platform();
  const mac = ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"];
  const windows = ["C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe", "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe"];
  const known = os === "darwin" ? mac : os === "win32" ? windows : [];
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

// A browser that cannot start is usually an agent's sandbox (Codex, Antigravity and others run commands in one):
// say so plainly instead of printing a stack trace.
const SANDBOX_HINT = "The browser could not start. Inside an agent's sandbox this is expected: run this command again with the sandbox lifted for it (Codex: approve it when asked, or allow it for this command; Antigravity and other agents: allow the terminal command), or run it yourself in a terminal. The poster's own Check button and the browser's Print (margins none, background graphics on) work without this script.";
let autoResult = null, paletteResult = null, layoutToWrite = null, presetResult = null, presetMain = null;
// A preset changes the grid itself (rows and which boxes are in each), so the whole <main> is written back.
function writeMain(file, mainHtml) {
  const src = readFileSync(file, "utf8");
  const blank = src.replace(/<!--[\s\S]*?-->/g, (c) => " ".repeat(c.length));
  const a = /<main\b[^>]*>/i.exec(blank), b = a && blank.indexOf("</main>", a.index);
  if (!a || b < 0) return false;
  writeFileSync(file, src.slice(0, a.index) + mainHtml + src.slice(b + "</main>".length));
  return true;
}
// Write a layout (type scale, row heights, each row's box widths) into the poster's own tags, leaving the rest of
// the file as it is. Comments are blanked first, as for the size.
function setVar(tag, name, value) {
  const m = tag.match(/\bstyle="([^"]*)"/);
  if (!m) return tag.replace(/>$/, ` style="${name}:${value}">`);
  const rest = m[1].split(";").map((x) => x.trim()).filter((x) => x && !x.startsWith(`${name}:`));
  return tag.replace(m[0], `style="${[`${name}:${value}`, ...rest].join(";")}"`);
}
function writeLayout(file, l) {
  const src = readFileSync(file, "utf8");
  const blank = src.replace(/<!--[\s\S]*?-->/g, (c) => " ".repeat(c.length));
  const edits = [];
  const body = /<body\b[^>]*>/i.exec(blank), main = /<main\b[^>]*>/i.exec(blank);
  const pal = l.palette ? [["--band", l.palette.band], ["--accent", l.palette.accent], ["--soft", l.palette.soft], ["--band-ink", l.palette.bandInk]].filter(([, v]) => v) : [];
  if (body) edits.push([body.index, body[0].length, (t) => pal.reduce((acc, [k, v]) => setVar(acc, k, v), setVar(t, "--k", l.fontScale))]);
  if (main && l.rows) edits.push([main.index, main[0].length, (t) => setVar(t, "--rows", l.rows)]);
  const rowTags = [...blank.matchAll(/<div\b[^>]*\bclass="row"[^>]*>/gi)];
  if (rowTags.length === l.cols.length) rowTags.forEach((m, i) => l.cols[i] && edits.push([m.index, m[0].length, (t) => setVar(t, "--cols", l.cols[i])]));
  // A new box order: each box's whole <section> moves to its new place, and its number follows the place.
  const secs = [...blank.matchAll(/<section\b[^>]*\bclass="box"[^>]*>[\s\S]*?<\/section>/gi)];
  if (l.order && l.order.length === secs.length && l.order.some((i, k) => i !== k)) {
    secs.forEach((m, k) => {
      const text = src.slice(secs[l.order[k]].index, secs[l.order[k]].index + secs[l.order[k]][0].length)
        .replace(/(<span class="n">)(\d+)(<\/span>)/, (_, a, n, b) => a + String(k + 1).padStart(n.length, "0") + b);
      edits.push([m.index, m[0].length, () => text]);
    });
  }
  let out = src;
  for (const [at, len, f] of edits.sort((a, b) => b[0] - a[0])) out = out.slice(0, at) + f(out.slice(at, at + len)) + out.slice(at + len);
  writeFileSync(file, out);
  return rowTags.length === l.cols.length;
}

async function withPlaywright(pw) {
  let browser;
  try { browser = await pw.chromium.launch(opt("chrome") ? { executablePath: opt("chrome") } : {}); }
  catch (e) { const err = new Error(String(e.message).split("\n")[0]); err.launch = true; throw err; }
  try {
    const page = await browser.newPage({ viewport: { width: size.px[0], height: size.px[1] } });
    await page.addInitScript(() => { window.setVars = (v) => { if (!v) return; for (const [k, x] of Object.entries(v)) document.body.style.setProperty(k, x);
      const r = document.getElementById("page-size") || document.head.appendChild(Object.assign(document.createElement("style"), { id: "page-size" })); r.textContent = `@page{size:${v["--pmw"]} ${v["--pmh"]};margin:0}`; }; });
    await page.goto(pathToFileURL(html).href, { waitUntil: "load" });
    await page.evaluate(async ([s, v]) => { document.body.dataset.size = s; setVars(v); await document.fonts?.ready; }, [sizeName, size.vars ?? null]);
    await page.waitForTimeout(500);
    await page.addStyleTag({ content: ".tools,.grip{display:none!important}body{padding:0!important}" });
    if (opt("palette")) paletteResult = await page.evaluate((c) => window.posterAPI?.setPalette?.(...c.split(",")) ?? null, opt("palette"));
    if (opt("preset")) {
      presetResult = await page.evaluate((n) => window.posterAPI?.applyPreset?.(n) ?? null, opt("preset"));
      if (presetResult) presetMain = await page.evaluate(() => { const m = document.querySelector("main").cloneNode(true); m.querySelectorAll("[data-i],[data-nums]").forEach((e) => { e.removeAttribute("data-i"); e.removeAttribute("data-nums"); }); return m.outerHTML; });
    }
    if (!flag("keep-layout")) autoResult = await page.evaluate((reorder) => window.posterAPI?.autoLayout?.({ reorder }) ?? null, flag("reorder"));
    if (!flag("dry-run")) layoutToWrite = await page.evaluate(() => window.posterAPI?.getLayout?.() ?? null);
    const report = await page.evaluate(() => (window.posterAPI?.check ? window.posterAPI.check() : null));
    if (report) report.suggest = await page.evaluate(() => window.posterAPI.suggestRows?.());
    if (report && flag("fit-type")) report.fitType = await page.evaluate(() => window.posterAPI.fitType?.());
    if (report) report.qr = await decodeQr(page);
    if (bleedMm && !flag("no-pdf")) await page.evaluate(([b, inch]) => {
      const p = document.querySelector(".poster"), band = p.querySelector(":scope>.band, :scope>header");
      const w = Math.floor(inch[0] * 96) - 1, h = Math.floor(inch[1] * 96) - 1; // a pixel short: a fraction over starts a second page
      const st = document.createElement("style");
      // The @page size must grow too, or Chromium centres the trimmed page on the sheet and leaves the bleed white.
      st.textContent = `@page{size:${inch[0]}in ${inch[1]}in;margin:0}
        html{background:${getComputedStyle(p).backgroundColor}!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}
        html,body{width:${w}px!important;height:${h}px!important;overflow:hidden!important;margin:0!important;padding:0!important}
        body{background:transparent!important}
        .poster{position:absolute!important;left:${b}px!important;top:${b}px!important;margin:0!important;transform:none!important}`;
      document.head.appendChild(st);
      const ps = document.getElementById("page-size"); if (ps) ps.textContent = "";
      if (band && Math.abs(band.getBoundingClientRect().top - p.getBoundingClientRect().top) < 1) { // a header band on the top edge runs out into the top, left and right bleed
        const d = document.createElement("div");
        d.style.cssText = `position:fixed;left:0;right:0;top:0;height:${band.offsetHeight + b}px;background:${getComputedStyle(band).backgroundColor};z-index:0`;
        document.body.insertBefore(d, p); p.style.zIndex = "1";
      }
    }, [bleedMm / 25.4 * 96, bleedIn]);
    if (!flag("no-pdf")) // Inches, not mm: Playwright's mm conversion adds up to 0.4 mm; Chromium then rounds to 0.01 in (0.1 mm at most).
    await page.pdf({ path: pdfPath, width: `${bleedIn ? bleedIn[0] : size.mm[0] / 25.4}in`, height: `${bleedIn ? bleedIn[1] : size.mm[1] / 25.4}in`, printBackground: true, margin: { top: "0", right: "0", bottom: "0", left: "0" } });
    if (!flag("no-png")) {
      const small = await browser.newPage({ viewport: { width: size.px[0], height: size.px[1] }, deviceScaleFactor: 0.5 });
      await small.addInitScript(() => { window.setVars = (v) => { if (!v) return; for (const [k, x] of Object.entries(v)) document.body.style.setProperty(k, x);
      const r = document.getElementById("page-size") || document.head.appendChild(Object.assign(document.createElement("style"), { id: "page-size" })); r.textContent = `@page{size:${v["--pmw"]} ${v["--pmh"]};margin:0}`; }; });
      await small.goto(pathToFileURL(html).href, { waitUntil: "load" });
      // A preset changed the rows themselves, so the preview takes the regridded <main> before the sizes.
      await small.evaluate(([s, v, l, m]) => { document.body.dataset.size = s; setVars(v);
        if (m) { const cur = document.querySelector("main"), t = document.createElement("div"); t.innerHTML = m; const n = t.firstElementChild; cur.innerHTML = n.innerHTML; cur.setAttribute("style", n.getAttribute("style") || ""); window.posterAPI?.renumber?.(); }
        if (l) window.posterAPI?.setLayout?.(l); }, [sizeName, size.vars ?? null, autoResult ?? (paletteResult && { palette: paletteResult }), presetResult?.fits ? presetMain : null]);
      await small.addStyleTag({ content: ".tools,.grip{display:none!important}body{padding:0!important}" });
      await small.waitForTimeout(300);
      await small.screenshot({ path: pngPath, clip: { x: 0, y: 0, width: size.px[0], height: size.px[1] } });
    }
    return report;
  } finally { await browser.close(); }
}

function withChromeCli(chrome) {
  // Chrome's command line prints with the page's own @page rule, so a copy carries the size.
  rmSync(pdfPath, { force: true });
  const tmp = join(outDir, `.poster-browser-${process.pid}`); mkdirSync(tmp, { recursive: true });
  const copy = join(dirname(html), `.${name}.print.html`);
  const head = readFileSync(html, "utf8").replace("</head>", `<style>@page{size:${size.mm[0]}mm ${size.mm[1]}mm;margin:0}.tools,.grip{display:none!important}body{padding:0!important${size.vars ? Object.entries(size.vars).map(([k, v]) => `;${k}:${v}!important`).join("") : ""}}</style></head>`);
  const src = withBodySize(head, sizeName);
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

// MathML needs a maths font (one with an OpenType MATH table) or sums, integrals and fractions come out small and
// mixed. macOS ships STIX Two Math and Windows Cambria Math; on Linux, ask fontconfig.
const MATH_FONTS = /STIX Two Math|STIX Math|Latin Modern Math|Cambria Math|Noto Sans Math|Libertinus Math|Fira Math/i;
function mathFontWarning() {
  if (!/<math[\s>]/i.test(readFileSync(html, "utf8"))) return null;
  if (platform() === "darwin" || platform() === "win32") return null;
  try { return MATH_FONTS.test(execFileSync("fc-list", [":", "family"], { encoding: "utf8" })) ? null : "the poster has maths (MathML) and this machine has no maths font, so equations print in mixed fonts: install one (apt install fonts-stix or fonts-lmodern) and render again"; }
  catch { return null; }
}

const pw = flag("no-playwright") ? null : loadPlaywright();
let report = null, engine;
let launchError = null;
if (pw) {
  try { engine = "playwright"; report = await withPlaywright(pw); }
  catch (e) { if (!e.launch) throw e; launchError = e.message; }
}
if (!pw || launchError) {
  const chrome = findChrome();
  if (launchError && !chrome) { console.error(`Playwright: ${launchError}\n${SANDBOX_HINT}`); process.exit(2); }
  if (!chrome) {
    console.error("No Playwright and no Chrome or Chromium found. Either install Playwright (npm i -D playwright && npx playwright install chromium) or give --chrome with the path to a Chrome binary. In a browser, the poster's own Check button runs the same checks, and the browser's Print (margins none, background graphics on) makes the PDF.");
    process.exit(2);
  }
  engine = `chrome-cli (${chrome})`;
  try { withChromeCli(chrome); }
  catch { console.error(`${launchError ? `Playwright: ${launchError}\n` : ""}${chrome} exited with an error.\n${SANDBOX_HINT}`); process.exit(2); }
  if (!flag("no-pdf") && !existsSync(pdfPath)) { console.error(`${chrome} wrote no PDF.\n${SANDBOX_HINT}`); process.exit(2); }
}
const fontWarning = report ? null : cjkFontWarning();
const mathWarning = mathFontWarning();
let wroteLayout = false;
if (presetResult && !flag("dry-run") && presetResult.fits) writeMain(html, presetMain);
if (layoutToWrite && (autoResult ? autoResult.fits : presetResult ? presetResult.fits : paletteResult)) wroteLayout = writeLayout(html, presetResult ? { ...layoutToWrite, order: null } : layoutToWrite);

if (report?.qr?.some((q) => !q.data)) report.ok = false;
const made = [!flag("no-pdf") && existsSync(pdfPath) && pdfPath, !flag("no-png") && existsSync(pngPath) && pngPath].filter(Boolean);
const failed = (report && !report.ok) || !!fontWarning;
if (flag("json")) { console.log(JSON.stringify({ engine, size: sizeName, files: made, report, ...(fontWarning && { fontWarning }), ...(mathWarning && { mathWarning }), ...(sizeNote && { sizeNote }), ...(autoResult && { autoLayout: { ...autoResult, written: wroteLayout } }) }, null, 2)); process.exit(failed ? 1 : 0); }

console.log(`engine: ${engine}\nsize: ${sizeName} (${size.mm.map((v) => +v.toFixed(1)).join(" x ")} mm)`);
if (bleedMm) console.log(engine === "playwright" ? `bleed: ${+bleedMm.toFixed(2)} mm each side; the PDF is ${bleedIn.map((v) => +(v * 25.4).toFixed(1)).join(" x ")} mm, to be trimmed to the size above` : "! --bleed needs Playwright; this PDF has no bleed");
if (sizeNote) console.log(`! ${sizeNote}`);
if (opt("preset")) console.log(presetResult ? (presetResult.fits ? `layout: ${presetResult.label}, empty space ${presetResult.emptyAfter}% of the page${!flag("dry-run") ? `; written to ${basename(html)}` : " (dry run, not written)"}` : `layout: ${presetResult.label} does not fit this content (overflow); not written`) : `! --preset ${opt("preset")}: unknown; one of two-columns, three-columns, story, results-first, hero, zigzag, full-width`);
if (opt("palette")) console.log(paletteResult ? `colours: band ${paletteResult.band}, titles ${paletteResult.accent}, tint ${paletteResult.soft}, header text ${paletteResult.bandInk}${wroteLayout ? `; written to ${basename(html)}` : " (not written)"}` : `! --palette ${opt("palette")}: not a colour (#rrggbb, or #band,#accent)`);
if (!flag("keep-layout") && !autoResult && report) console.log("! no automatic layout: this page has no posterAPI.autoLayout (built from an older template?)");
if (autoResult) console.log(autoResult.fits
  ? `auto layout: empty space ${autoResult.emptyBefore}% → ${autoResult.emptyAfter}%, figures ${autoResult.figuresBefore}% → ${autoResult.figuresAfter}% of the page, type scale ${autoResult.fontScale}${wroteLayout ? `; written to ${basename(html)}` : flag("dry-run") ? " (dry run, not written)" : "; NOT written (rows in the file did not match)"}`
  : "auto layout: nothing fits without overflow; cut words or a figure");
if (autoResult?.swaps?.length) console.log(`  boxes swapped (numbers follow the new order): ${autoResult.swaps.map(([a, b]) => `"${a}" with "${b}"`).join("; ")}; run without --reorder to keep the order`);
for (const f of made) console.log(`wrote ${f}`);
if (fontWarning) console.log(`✗ ${fontWarning}`);
if (mathWarning) console.log(`! ${mathWarning}`);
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
if (report.changedNumbers?.length) console.log(`! numbers edited by hand since the poster was built; check each against the paper (or the fact sheet), then set that element's data-nums to the new numbers: ${report.changedNumbers.map((c) => `"${c.was}" → "${c.now}"${c.src ? ` (source: ${c.src})` : ""} in "${c.text}"`).join("; ")}`);
console.log(`${report.unsourcedNumbers.length ? "!" : "✓"} every headline number names its source (data-src)${report.unsourcedNumbers.length ? `: ${report.unsourcedNumbers.join("; ")}` : ""}`);
console.log(`${report.letterboxed.length ? "!" : "✓"} figures fill their frames (image over 70% of its frame)${report.letterboxed.length ? `: ${report.letterboxed.map((i) => `${i.src} ${Math.round(i.fill * 100)}%`).join("; ")}` : ""}`);
if (report.qr === null) console.log("- QR codes not decoded (npm i -D jsqr pngjs to decode them here); decode them from the preview before printing");
else for (const q of report.qr ?? []) console.log(`${q.data ? "✓" : "✗"} QR ${q.src}: ${q.data ?? "does not decode at print size"}`);
const oneRow = report.suggest && !String(report.suggest.rows ?? "").trim().includes(" ");
if ((report.sparse.length || report.letterboxed.length) && report.suggest && oneRow) console.log("  one row: row heights cannot help here; narrow the sparse box (or widen the figure's box) in that row's --cols");
else if ((report.sparse.length || report.letterboxed.length) && report.suggest) console.log(report.suggest.fits ? `  suggested row heights: <main style="--rows:${report.suggest.rows}">${report.suggest.sparePct >= 8 ? ` (${report.suggest.sparePct}% of the page is spare: run --fit-type for larger type, or add content)` : ""}` : `  the current layout fits (no overflow); figures are drawn smaller than their full width, which would need ${-report.suggest.spare}px more than the page has (see the frames line above)`);
if (report.fitType) console.log(report.fitType.fits ? `  type that fills the page: <body style="--k:${report.fitType.fontScale}"> with <main style="--rows:${report.fitType.rows}">` : "  the content does not fit even at type scale 1 (the five sizes): cut words or a figure");
console.log(report.ok ? "PASS (warnings marked ! are for you to judge)" : "FAIL");
process.exit(report.ok ? 0 : 1);
