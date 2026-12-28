// Render an Academic Poster: lay it out in a real browser, export an exact-size PDF and a preview, and run the
// layout and print checks. It never calls a poster print-ready on its own: evidence is checked by claims.mjs,
// and health.mjs gives the verdict.
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  TEMPLATE, parseArgs, parseBoard, boardFromHtml, boardNames, parseLength, pdfPages, mmToPt, ptToMm,
  loadPlaywright, loadPackage, isInside, INSTALL_HINT, noLink, withPolicy, activeContent, sha256File, mathFontAvailable, printChecks, offline, launchBrowser, namesOf, printJson } from "./lib.mjs";

const USAGE = `usage:
  node render.mjs new <poster.html> [--size <board>] [--force]
  node render.mjs <poster.html> [options]

options:
  --size <board>        A0-portrait, A1-landscape, ... or width x height with a unit: 48x36in, 140x90cm
  --layout auto|keep    auto (default) sets rows, columns and type for the least empty space; keep leaves them
  --preset <name>       columns-2, columns-3, rows, results-first, story, hero, side-by-side, or best (tries all)
  --keep-order          with --preset: regrid without moving any panel out of the order it was written in
  --style <name>        classic, editorial, bold, minimal, scholarly, split (masthead, panels, type, page tone)
  --palette <colours>   "#band[,#accent]", or a name: navy, teal, forest, plum, ember, slate, ochre, ink
  --masthead band|plain|split|centered     --panels card|open|bar|side
  --type sans|serif|mixed                  --paper white|tinted
  --bleed <length>      print bleed on every side, e.g. 3mm or 0.125in
  --round <n>           repair round (1-3); round 4 is refused
  --out <dir>           where the PDF, preview and report go (default: next to the poster)
  --portable            also write <name>-portable.html: one file with its images embedded, to send or archive
  --dry-run             check only: change no file and write no PDF, preview or report
  --draft               a working draft: write the usual file names even when a check fails
                        (without it, a failed version is saved under "-draft" names and the files
                        that were there are left as they were)
  --no-pdf, --no-png    skip an output
  --chrome <path>       a Chrome, Chromium or Edge binary for Playwright to drive, instead of its own
  --allow-unsandboxed   render although Chromium's sandbox cannot start; for the person to decide, in an
                        environment that is already isolated. The report records it
  --json                print the report as JSON

exit codes: 0 no failed check · 1 a check failed · 2 usage error · 3 could not verify (no browser)`;

const args = parseArgs(process.argv.slice(2), ["size", "layout", "preset", "palette", "masthead", "panels", "type", "paper", "style", "bleed", "round", "out", "chrome"]);
if (args.has("help") || !args.positional.length) { console.log(USAGE); process.exit(args.has("help") ? 0 : 2); }
const fail = (msg) => { console.error(msg); process.exit(2); };

/* ---------- new ---------- */
if (args.positional[0] === "new") {
  const target = args.positional[1];
  if (!target) fail(USAGE);
  if (existsSync(target) && !args.has("force")) fail(`${target} exists; pass --force to replace it`);
  let html = readFileSync(TEMPLATE, "utf8");
  if (args.get("size")) {
    if (!parseBoard(args.get("size"))) fail(`unknown board "${args.get("size")}": use ${boardNames().join(", ")} or width x height with a unit (48x36in)`);
    html = html.replace(/(<body\b[^>]*\bdata-board=")[^"]*"/i, `$1${args.get("size")}"`);
  }
  mkdirSync(dirname(resolve(target)), { recursive: true });
  writeFileSync(noLink(target), withPolicy(html));
  console.log(`created ${target} (${boardFromHtml(html)}) from the template`);
  process.exit(0);
}

/* ---------- render ---------- */
const htmlPath = resolve(args.positional[0]);
if (!existsSync(htmlPath)) fail(`no such file: ${htmlPath}`);
const source = readFileSync(htmlPath, "utf8");
if (!/window\.poster|id="poster-script"/.test(source)) fail(`${basename(htmlPath)} was not made from the Academic Poster template (no poster script); start from "render.mjs new"`);

const boardName = args.get("size") || boardFromHtml(source) || "A1-portrait";
if (!args.get("size") && !boardFromHtml(source)) console.error(`note: ${basename(htmlPath)} has no data-board on <body>; using A1-portrait (pass --size to choose)`);
const board = parseBoard(boardName);
if (!board) fail(`unknown board "${boardName}": use ${boardNames().join(", ")} or width x height with a unit (48x36in)`);
const layoutMode = args.get("layout") || "auto";
if (!["auto", "keep"].includes(layoutMode)) fail("--layout is auto or keep");
const bleedMm = args.get("bleed") ? parseLength(args.get("bleed")) : 0;
if (args.get("bleed") && !(bleedMm > 0 && bleedMm <= 25)) fail("--bleed takes a length up to 25 mm, such as 3mm, 5mm or 0.125in");
const round = args.get("round") ? parseInt(args.get("round"), 10) : null;
if (round !== null && !(round >= 1)) fail("--round takes 1, 2 or 3");
if (round > 3) {
  const out = { verdict: "STOP_AFTER_3_ROUNDS", round, message: "Three repair rounds are done. Stop patching: report the remaining failures and suggest another preset, a larger board, or less content." };
  args.has("json") ? printJson(out) : console.log(`STOP_AFTER_3_ROUNDS: ${out.message}`);
  process.exit(1);
}
// Named palettes: plain, deep colours with no institution behind them.
const PALETTES = { navy: "#12305f", teal: "#0e5560", forest: "#1d4d31", plum: "#4f2457", ember: "#7d2a1c", slate: "#2b3646", ochre: "#6b4a0c", ink: "#1b1f27" };
const palette = args.get("palette") ? args.get("palette").split(",").map((s) => PALETTES[s.trim().toLowerCase()] || s.trim()) : null;
if (palette && !palette.every((c) => /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(c))) fail(`--palette takes hex colours ("#12305f" or "#12305f,#0b6e4f") or a name: ${namesOf(PALETTES).join(", ")}`);
const STYLE_VALUES = { masthead: ["band", "plain", "split", "centered"], panels: ["card", "open", "bar", "side"], type: ["sans", "serif", "mixed"], paper: ["white", "tinted"] };
const STYLE_NAMES = ["classic", "editorial", "bold", "minimal", "scholarly", "split"];
const styleName = args.get("style");
if (styleName && !STYLE_NAMES.includes(styleName)) fail(`--style is one of ${STYLE_NAMES.join(", ")}`);
const styleParts = {};
for (const k of namesOf(STYLE_VALUES)) if (args.get(k)) { if (!STYLE_VALUES[k].includes(args.get(k))) fail(`--${k} is ${STYLE_VALUES[k].join(", ")}`); styleParts[k] = args.get(k); }

const outDir = resolve(args.get("out") || dirname(htmlPath));
mkdirSync(outDir, { recursive: true });
const stem = basename(htmlPath, extname(htmlPath));
const pdfPath = join(outDir, `${stem}.pdf`);
const pngPath = join(outDir, `${stem}-preview.png`);
const reportPath = join(outDir, `${stem}-report.json`);
// Nothing the person already has is touched until this run has succeeded: the PDF and preview are made in a
// private hidden folder inside the output folder and moved into place at the end. --dry-run moves nothing and writes no report file.
const dryRun = args.has("dry-run");
const workDir = mkdtempSync(join(outDir, ".academic-poster-render-"));
process.on("exit", () => { try { rmSync(workDir, { recursive: true, force: true }); } catch {} });
const wPdf = join(workDir, `${stem}.pdf`), wPng = join(workDir, `${stem}-preview.png`);
const px = board.mm.map((v) => Math.round((v / 25.4) * 96));
// With a bleed, the sheet is rounded up to Chromium's 0.01 in grid, so the page and the sheet are the same size and
// nothing is centred on it.
const sheetIn = bleedMm
  ? board.mm.map((v) => Math.ceil(((v + 2 * bleedMm) / 25.4) * 100 - 1e-6) / 100)
  : board.mm.map((v) => v / 25.4);

const checks = [];
const add = (id, state, detail, extra = {}) => checks.push({ id, state, detail, ...extra });
let facts = null, layoutResult = null, reorder = null, gridBefore = null, gridAfter = null, wrote = false, engine = null, qr = [], svgPt = new Map(), sandboxed = null, newHtml = null;

// The layout code and the checks always come from this skill's template, never from the poster file: an old
// or hand-edited copy of the script inside a poster must not decide whether that poster passes.
const SCRIPT_RE = /<script id="poster-script">[\s\S]*?<\/script>/;
const currentScript = readFileSync(TEMPLATE, "utf8").match(SCRIPT_RE)?.[0];
// The template's own stylesheet is upgraded the same way, so new styles and fixes reach older posters.
// (Poster-specific CSS belongs in a separate <style> block, which is left alone.)
const STYLE_RE = /<style id="poster-style">[\s\S]*?<\/style>/;
const currentStyle = readFileSync(TEMPLATE, "utf8").match(STYLE_RE)?.[0];
let upgraded = currentScript ? source.replace(SCRIPT_RE, () => currentScript) : source;
if (currentStyle && STYLE_RE.test(upgraded)) upgraded = upgraded.replace(STYLE_RE, () => currentStyle);
upgraded = withPolicy(upgraded);
// Anything in the file that could run or load, besides the plugin's own script, stops the render. This reads the
// text exactly as the browser will get it, after every replacement above.
const active = activeContent(upgraded);
const scriptChanged = upgraded !== source;

// The poster as the page holds it now. It is scanned again, because reading a file and writing it back can change it.
async function saved(page) {
  const html = withPolicy(await page.evaluate(() => window.poster.savedHtml())), found = activeContent(html);
  if (found.length) throw new Error(`the poster was not saved: after layout the file contains ${found.join(", ")}`);
  return html;
}
async function withPlaywright(pw) {
  let browser;
  try { browser = await launchBrowser(pw, args.get("chrome"), args.has("allow-unsandboxed")); }
  catch (e) { const err = new Error(String(e.message).split("\n")[0]); err.launch = true; err.sandbox = !!e.sandbox; throw err; }
  try {
    sandboxed = browser.sandboxed;
    const page = await offline(await browser.newPage({ viewport: { width: px[0], height: px[1] } }));
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    // Load a copy beside the poster (so relative image paths still work) that carries the current script.
    const checkCopy = join(dirname(htmlPath), `.${stem}.check-${process.pid}.html`);
    writeFileSync(noLink(checkCopy), upgraded);
    try { await page.goto(pathToFileURL(checkCopy).href, { waitUntil: "load" }); } finally { rmSync(checkCopy, { force: true }); }
    await page.evaluate(async (b) => {
      if (document.body.dataset.board !== b) { document.body.dataset.board = b; window.poster.applyBoard(b); }
      await document.fonts?.ready;
      await Promise.all([...document.images].map((i) => (i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; }))));
    }, boardName);
    if (errors.length) throw new Error(`the poster's script failed: ${errors[0]}`);

    const changed = { layout: false };
    const orderBefore = await page.evaluate(() => window.poster.check().panels.map((p) => p.title));
    gridBefore = (await page.evaluate(() => window.poster.skeleton())).split("|")[0];
    // A named style first, then any single part given on its own.
    if (styleName) { await page.evaluate((n) => window.poster.applyStyle(n), styleName); changed.layout = true; }
    if (namesOf(styleParts).length) { await page.evaluate((p) => window.poster.applyStyle(p), styleParts); changed.layout = true; }
    if (palette) { await page.evaluate((p) => window.poster.setPalette(...p), palette); changed.layout = true; }
    if (args.get("preset")) {
      layoutResult = await page.evaluate(([n, keepOrder]) => window.poster.applyPreset(n, { keepOrder }), [args.get("preset"), args.has("keep-order")]);
      if (!layoutResult) fail(`unknown preset "${args.get("preset")}": ${namesOf(await page.evaluate(() => window.poster.presets)).join(", ")}`);
      changed.layout = true;
    } else if (layoutMode === "auto") {
      layoutResult = await page.evaluate(() => window.poster.autoLayout());
      changed.layout = true;
    }
    if (boardName !== boardFromHtml(source) || scriptChanged) changed.layout = true;
    facts = await page.evaluate(() => window.poster.check());
    const orderAfter = facts.panels.map((p) => p.title);
    gridAfter = (await page.evaluate(() => window.poster.skeleton())).split("|")[0];
    if (orderAfter.join("\n") !== orderBefore.join("\n")) reorder = { before: orderBefore, after: orderAfter };

    // Write the layout back, so the HTML, the PDF and the preview agree.
    if (changed.layout && !dryRun) {
      newHtml = await saved(page);
    }

    svgPt = await svgLettering(page, browser);

    // QR codes, decoded from the rendered page when jsqr and pngjs are available.
    qr = await decodeQr(page);

    if (!args.has("no-pdf")) {
      if (bleedMm) await page.evaluate(([b, inch]) => {
        const p = document.querySelector(".poster"), mast = p.querySelector(".masthead");
        const paper = getComputedStyle(p).backgroundColor;
        const st = document.createElement("style");
        // The document stops a pixel short of the sheet: a fraction over would start a second page.
        st.textContent = `@page { size: ${inch[0]}in ${inch[1]}in; margin: 0; }
          html { background: ${paper} !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          html, body { width: ${Math.floor(inch[0] * 96) - 1}px !important; height: ${Math.floor(inch[1] * 96) - 1}px !important; overflow: hidden !important; margin: 0 !important; padding: 0 !important; }
          body { background: transparent !important; }
          .poster { position: absolute !important; left: ${b}px !important; top: ${b}px !important; margin: 0 !important; transform: none !important; z-index: 1; }`;
        document.head.appendChild(st);
        const page = document.getElementById("poster-page"); if (page) page.textContent = "";
        // A full-width masthead band runs out into the top, left and right bleed.
        if (mast && (document.body.dataset.masthead || "band") === "band" && mast.offsetTop === 0) {
          const strip = document.createElement("div");
          strip.style.cssText = `position: fixed; left: 0; right: 0; top: 0; height: ${mast.offsetHeight + b}px; background: ${getComputedStyle(mast).backgroundColor}; z-index: 0;`;
          document.body.prepend(strip);
        }
      }, [(bleedMm / 25.4) * 96, sheetIn]);
      await page.pdf({ path: wPdf, width: `${sheetIn[0]}in`, height: `${sheetIn[1]}in`, printBackground: true, preferCSSPageSize: false, margin: { top: "0", right: "0", bottom: "0", left: "0" } });
    }

    if (!args.has("no-png")) {
      // The preview is a fresh load of the written file (or a temporary copy), at half scale.
      const temp = join(dirname(htmlPath), `.${stem}.preview-${process.pid}.html`);
      writeFileSync(noLink(temp), newHtml ?? await saved(page));
      const previewSrc = temp;
      const small = await offline(await browser.newPage({ viewport: { width: px[0], height: px[1] }, deviceScaleFactor: 0.5 }));
      await small.goto(pathToFileURL(previewSrc).href, { waitUntil: "load" });
      await small.evaluate(async (b) => { if (document.body.dataset.board !== b) { document.body.dataset.board = b; window.poster.applyBoard(b); } await document.fonts?.ready; }, boardName);
      await small.waitForTimeout(150);
      try { await small.screenshot({ path: wPng, clip: { x: 0, y: 0, width: px[0], height: px[1] } });
      } finally { rmSync(temp, { force: true }); }
    }
  } finally { await browser.close(); }
}

// The smallest lettering of each SVG figure, in points as printed. Each file is opened on an empty page under a
// policy that runs and loads nothing, so that nested scales and style sheets are resolved by the browser.
// Figures whose letters are drawn as paths have no known size and are left out.
async function svgLettering(page, browser) {
  const out = new Map();
  const drawn = (facts.figures || []).filter((x) => /\.svg([?#].*)?$/i.test(x.src) && !/^[a-z]+:/i.test(x.src));
  if (!drawn.length) return out;
  const measure = await page.evaluate(() => window.poster.svgTextPt.toString());
  const lab = await offline(await browser.newPage({ viewport: { width: 1000, height: 1000 } }));
  try {
    await lab.setContent(`<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><body style="margin:0"></body>`);
    await lab.evaluate(`window.svgTextPt = ${measure}; null`);
    for (const x of drawn) {
      let text; try { text = readFileSync(resolve(dirname(htmlPath), decodeURIComponent(x.src.replace(/[?#].*$/, ""))), "utf8"); } catch { continue; }
      const m = await lab.evaluate((t) => {
        const d = new DOMParser().parseFromString(t, "image/svg+xml"), svg = d.documentElement;
        if (svg.localName !== "svg") return null;
        svg.querySelectorAll("script, foreignObject").forEach((e) => e.remove());
        document.body.replaceChildren(document.importNode(svg, true));
        const el = document.body.firstElementChild, w = el.getBoundingClientRect().width;
        const pt = window.svgTextPt(el);
        return pt && w ? { pt, w } : null;
      }, text).catch(() => null);
      // The figure's width on the page over its width here is how much it was scaled.
      if (m) out.set(x, +(m.pt * ((x.wPct / 100) * facts.board.px[0]) / m.w).toFixed(1));
    }
  } finally { await lab.close(); }
  return out;
}

async function decodeQr(page) {
  const imgs = await page.locator(".qr img").all();
  if (!imgs.length) return [];
  const qrModule = loadPackage("jsqr"), jsQR = qrModule?.default ?? qrModule, PNG = loadPackage("pngjs")?.PNG;
  if (!jsQR || !PNG) return imgs.map((_, i) => ({ index: i, decoded: null, reason: "jsqr and pngjs not installed" }));
  const out = [];
  for (const [i, el] of imgs.entries()) {
    try {
      const png = PNG.sync.read(await el.screenshot());
      const code = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
      out.push({ index: i, decoded: code ? code.data : null, reason: code ? null : "not readable" });
    } catch (e) { out.push({ index: i, decoded: null, reason: e.message }); }
  }
  return out;
}

/* ---------- Run ---------- */
const pw = args.has("no-playwright") || active.length ? null : loadPlaywright();
let browserNote = null;
if (pw) {
  try { await withPlaywright(pw); engine = "playwright"; }
  catch (e) { if (!e.launch) { console.error(e.message); process.exit(2); } browserNote = e.sandbox ? e.message : `Playwright could not start Chromium: ${e.message}`; }
}

/* ---------- Checks ---------- */
const notVerified = (id, why) => add(id, "NOT_VERIFIED", why);
const noBrowser = !facts;
const why = active.length ? "not rendered: the file contains active content" : browserNote || `Playwright with Chromium is needed to render and measure: ${INSTALL_HINT}`;

if (noBrowser) {
  for (const id of ["overflow", "images", "figure-size", "fonts", "whitespace", "alignment", "density", "type", "figures", "colours", "resolution", "main-finding", "contrast"])
    notVerified(id, why);
} else {
  const f = facts;
  // Hard gates owned by the renderer.
  const over = [...f.overflow.map((o) => (o.over ? `text over text in ${o.panel} ("${o.over[0]}" and "${o.over[1]}")` : `${o.panel} +${o.px}px`)), ...(f.gridOverflowPx > 1 ? [`grid +${f.gridOverflowPx}px`] : [])];
  add("overflow", over.length ? "FAIL" : "PASS", over.length ? `content overflows or overlaps: ${over.join("; ")}` : "no text is clipped, overflows or overlaps");
  // A figure squeezed to a sliver is as broken as a missing one.
  const figs = f.figures || [];
  // Small by height, or small on the page whatever its shape: under 2.5% of the page area a paper figure's
  // lettering is rarely readable from a poster's distance.
  const gone = figs.filter((x) => x.hPct < 3), tiny = figs.filter((x) => x.hPct >= 3 && (x.hPct < 8 || (x.areaPct !== undefined && x.areaPct < 2.5)));
  // A figure cropped from a paper carries the paper's lettering, about 7 pt there. How large it prints follows
  // from the crop's resolution and the resolution it is printed at; under 12 pt it is hard to read on a poster.
  const lettering = [];
  for (const dir of [dirname(htmlPath), dirname(dirname(htmlPath))]) {
    let man = null; try { man = JSON.parse(readFileSync(join(dir, "fig", "figures.json"), "utf8")); } catch { continue; }
    const recs = new Map((man.figures || []).map((x) => [x.file, x]));
    for (const x of figs) {
      const rec = recs.get(String(x.src).replace(/^fig\//, "")), ppi = f.images.find((i) => i.src === x.src)?.ppi;
      const cropDpi = rec?.origin?.page != null ? rec.origin.dpi ?? man.dpi : null; // only a crop from a PDF page has a paper size
      if (cropDpi && ppi && 7 * cropDpi / ppi < 12) lettering.push(`${x.src} ≈${(7 * cropDpi / ppi).toFixed(0)} pt`);
    }
    break;
  }
  // An SVG carries its own text sizes, so there the size in print is measured, not estimated.
  const svgSmall = [...[...svgPt].map(([x, pt]) => [x.src, pt]), ...(f.inlineSvg || []).map((v) => [`the drawing in "${v.panel}"`, v.textPt])].filter(([, pt]) => pt < 12).map(([what, pt]) => `${what} ${pt} pt`);
  const letteringNote = [
    lettering.length ? `figure lettering likely under 12 pt in print: ${lettering.join(", ")} (paper figures use about 7 pt; print them larger, crop to the part that matters, or redraw from the numbers)` : "",
    svgSmall.length ? `smallest text in SVG figures under 12 pt in print: ${svgSmall.join(", ")} (give the figure a wider panel, or redraw it with larger text)` : "",
  ].filter(Boolean).join("; ");
  add("figure-size", gone.length ? "FAIL" : tiny.length || letteringNote ? "ADVICE" : figs.length ? "PASS" : "PASS",
    gone.length ? `figure(s) squeezed to almost nothing: ${gone.map((x) => `${x.src} ${x.hPct}% of the page height`).join(", ")} (cut words, change preset, or drop a figure)`
      : tiny.length ? `small figure(s): ${tiny.map((x) => `${x.src} ${x.hPct < 8 ? `${x.hPct}% of the page height (aim for 8% or more)` : `${x.areaPct}% of the page area (aim for 2.5% or more)`}`).join("; ")}: give the panel more room, or crop the figure to the part that matters${letteringNote ? `; ${letteringNote}` : ""}`
        : letteringNote || (figs.length ? `every figure is ${Math.min(...figs.map((x) => x.hPct)).toFixed(1)}% of the page height or more` : "no figures"));
  const broken = f.images.filter((i) => !i.loaded).map((i) => i.src);
  add("images", broken.length ? "FAIL" : "PASS", broken.length ? `images not loading: ${broken.join(", ")}` : `all ${f.images.length} images load`);
  const mathOk = f.glyphs.hasMath ? mathFontAvailable() : true;
  add("fonts", f.glyphs.missing.length ? "FAIL" : mathOk === false ? "ADVICE" : "PASS",
    f.glyphs.missing.length ? `characters with no font: ${f.glyphs.missing.join(" ")} (Linux: apt install fonts-noto-cjk for CJK)`
      : mathOk === false ? "MathML on a machine with no maths font: equations will print in mixed fonts (apt install fonts-stix)"
        : `every character has a font (${f.glyphs.checked} non-ASCII characters checked)`);
  // Advice.
  // Blank blocks a person would see: the largest empty rectangles inside the panels. One of 3% of the page, or
  // 6% in all, shows even when the page as a whole is well filled.
  const blanks = (f.holes || []).slice().sort((x, y) => y.pct - x.pct);
  const blankAll = f.holesPct || 0, blankBig = blanks.filter((h) => h.pct >= 3);
  const blankNote = blankBig.length || blankAll >= 6
    ? `; blank blocks take ${blankAll}% of the page: ${Object.entries((blankBig.length ? blankBig : blanks.slice(0, 3)).reduce((o, h) => ((o[h.panel] = o[h.panel] || []).push(h), o), {})).map(([panel, hs]) => `"${panel}" ${hs.length > 1 ? `${hs.length} blocks, ${+hs.reduce((t, h) => t + h.pct, 0).toFixed(2)}%` : `${hs[0].pct}% (${hs[0].wPct}% of the panel's width by ${hs[0].hPct}% of its height)`}`).join(", ")}. Give that panel less room, add to it, or let its figure or table grow`
    : "";
  add("whitespace", f.wastePct > 12 || blankNote ? "ADVICE" : "PASS", `${f.wastePct}% of the page carries nothing (aim for 12% or less)${blankNote}`);
  add("alignment", f.bandSpreadPct > 1 ? "ADVICE" : "PASS", `column bottoms within a row differ by ${f.bandSpreadPct}% of the page height`);
  // The header's limit is a quarter of the page. Measured with evals/benchmark/stress-title.mjs: a title of up to
  // 24 words stays under it even with 24 authors; 48 words pass it on a landscape board with any author list.
  const h = f.header, tall = h && h.pct > 25;
  const cuts = tall ? [...(h.titleWords > 15 ? [[h.titlePct, "shorten the title to about 15 words"]] : []), [h.leadPct, "shorten the main finding"], [h.bylinePct, "give each affiliation as its institute only"]].sort((x, y) => y[0] - x[0]) : [];
  const headerNote = tall ? `; the header takes ${h.pct}% of the page height (aim for 25% or less): title ${h.titlePct}% (${h.titleWords} words), main finding ${h.leadPct}%, authors and affiliations ${h.bylinePct}%. First ${cuts[0][1]}, then ${cuts[1][1]}` : "";
  add("density", f.wordsPerM2 > 600 || tall ? "ADVICE" : "PASS", `${f.words} words on ${f.areaM2} m² = ${f.wordsPerM2} per m² (aim for 400 to 600)${headerNote}`);
  const bodyFloor = +(24 * Math.sqrt((board.mm[0] * board.mm[1]) / (841 * 1189))).toFixed(1);
  const typeBad = f.bodyPt < bodyFloor || f.minPt < f.notePt - 0.2;
  add("type", typeBad ? "ADVICE" : "PASS", `body ${f.bodyPt} pt (aim for ${bodyFloor} pt or more on this board); smallest ${f.minPt} pt (note size ${f.notePt} pt)`);
  add("figures", f.figuresFromWork < 2 ? "ADVICE" : "PASS", `${f.figuresFromWork} figure${f.figuresFromWork === 1 ? "" : "s"} from the work (two or more reads as a research poster)`);
  add("colours", f.hueFamilies > 2 ? "ADVICE" : "PASS", `${f.hueFamilies} main hue famil${f.hueFamilies === 1 ? "y" : "ies"} besides neutrals (aim for two or fewer)`);
  // A vector file has no pixels to run short of: its nominal size says nothing about how it prints.
  const lowRes = f.images.filter((i) => i.role === "figure" && i.loaded && i.ppi && i.ppi < 150 && !/\.svg(\?|#|$)/i.test(i.src));
  add("resolution", lowRes.length ? "ADVICE" : "PASS", lowRes.length ? `under 150 ppi at print size: ${lowRes.map((i) => `${i.src} ${i.ppi} ppi`).join(", ")}` : "every figure has 150 ppi or more at print size");
  add("main-finding", !f.mainFinding.present || f.mainFinding.words > 35 ? "ADVICE" : "PASS", f.mainFinding.present ? `main finding: ${f.mainFinding.words} words (aim for 35 or fewer)` : "no main finding in the masthead (.lead)");
  const cLow = f.contrast.lowCount, cvd = f.contrast.cvdLowCount;
  add("contrast", cLow || cvd ? "ADVICE" : "PASS", cLow || cvd ? `${cLow} text element(s) under WCAG AA; ${cvd} more only under simulated colour blindness${f.contrast.low[0] ? ` (e.g. "${f.contrast.low[0].text}" ${f.contrast.low[0].ratio}:1)` : ""}` : `all ${f.contrast.checked} text elements meet WCAG AA, also under simulated colour blindness`);
}

// Print size, read from the PDF itself.
if (!args.has("no-pdf") && existsSync(wPdf) && engine) {
  const { count, sizePt } = pdfPages(wPdf);
  const want = bleedMm ? sheetIn.map((v) => v * 72) : board.mm.map(mmToPt);
  const tol = bleedMm || board.unit === "in" ? 0.75 : mmToPt(0.2) + 0.75; // Chromium rounds pages to 0.01 in (0.72 pt)
  const ok = count === 1 && sizePt && Math.abs(sizePt[0] - want[0]) <= tol && Math.abs(sizePt[1] - want[1]) <= tol;
  add("print-size", ok ? "PASS" : "FAIL",
    `${count} page${count === 1 ? "" : "s"}, ${sizePt ? sizePt.map((v) => ptToMm(v).toFixed(1)).join(" × ") : "?"} mm; board ${board.mm.map((v) => +v.toFixed(1)).join(" × ")} mm${bleedMm ? ` + ${+bleedMm.toFixed(2)} mm bleed each side` : ""}`);
} else {
  notVerified("print-size", args.has("no-pdf") ? "no PDF requested (--no-pdf)" : why);
}

// QR codes.
if (facts && qr.length) {
  const unread = qr.filter((q) => !q.decoded);
  if (unread.length && unread.every((q) => q.reason === "jsqr and pngjs not installed")) notVerified("qr", "QR codes not decoded: npm install --prefix ~/.academic-poster jsqr pngjs");
  else add("qr", unread.length ? "FAIL" : "PASS", unread.length ? `${unread.length} QR code(s) not readable` : `QR → ${qr.map((q) => q.decoded).join(", ")}`);
}
// Evidence is not this script's job; say so, so nobody mistakes a clean render for a checked poster.
notVerified("evidence", "numbers are checked against their sources by claims.mjs (health.mjs runs everything)");

add("active-content", active.length ? "FAIL" : "PASS", active.length ? `not rendered: the file contains ${active.join(", ")}. A poster may run only the plugin's own script; remove the rest` : "no scripts, handlers, frames or forms besides the plugin's own script");

/* ---------- Put the results in place ---------- */
// Only now are files written, and which files depends on the checks. When every hard gate this script owns
// passed, the poster, PDF and preview are replaced. When one failed, the files that were there are left as they
// were, and this failed version is saved beside them under "-draft" names, so a good version is never replaced
// by a failed one. --draft (used for galleries of working drafts) writes the usual names either way.
// A file this plugin wrote before (its hash is in its last report) is replaced; any other file with the same
// name is kept as a .bak copy first.
const draftReportPath = join(outDir, `${stem}-draft-report.json`);
const readReport = (p) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return null; } };
const previous = readReport(reportPath), previousDraft = readReport(draftReportPath);
const ours = new Set([previous, previousDraft].flatMap((r) => Object.values(r?.outputs || {})).map((o) => o?.sha256).filter(Boolean));
const backups = [], outputs = {};
function place(from, to, slot) {
  if (!existsSync(from)) return;
  noLink(to);
  if (existsSync(to) && !ours.has(sha256File(to))) {
    let bak = `${to}.bak`; for (let k = 2; existsSync(bak); k++) bak = `${to}.bak-${k}`;
    copyFileSync(to, noLink(bak)); backups.push(bak);
  }
  copyFileSync(from, to);
  outputs[slot] = { path: to, sha256: sha256File(to) };
}
let wPortable = null;
if (!dryRun && facts && args.has("portable")) {
  // One file that opens anywhere: every local image becomes a data: URL. The checked poster stays the
  // poster.html beside its fig/ folder; this copy is for sending and archiving.
  const MIME = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".svg": "image/svg+xml" };
  // Only images that lie in the poster's folder, and only files that really are images: the copy is made to be sent.
  const isImage = (b, mime) => mime === "image/svg+xml" ? /<svg[\s>]/i.test(b.toString("utf8", 0, 65536))
    : mime === "image/png" ? b.readUInt32BE(0) === 0x89504e47 : mime === "image/jpeg" ? b.readUInt16BE(0) === 0xffd8
    : mime === "image/gif" ? b.toString("latin1", 0, 4) === "GIF8" : b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP";
  const missing = [], outside = [];
  const html = (newHtml ?? readFileSync(htmlPath, "utf8")).replace(/(<img\b[^>]*?\bsrc=")([^"]+)(")/gi, (all, a, src, z) => {
    if (/^(data:|https?:|blob:)/i.test(src)) return all;
    const file = resolve(dirname(htmlPath), decodeURIComponent(src)), mime = MIME[extname(file).toLowerCase()];
    if (!mime || !existsSync(file)) { missing.push(src); return all; }
    if (!isInside(dirname(htmlPath), file)) { outside.push(src); return all; }
    const bytes = readFileSync(file);
    if (bytes.length < 12 || !isImage(bytes, mime)) { missing.push(`${src} (not an image)`); return all; }
    return `${a}data:${mime};base64,${bytes.toString("base64")}${z}`;
  });
  wPortable = join(workDir, `${stem}-portable.html`);
  writeFileSync(wPortable, html);
  if (missing.length || outside.length) add("portable", "FAIL", [missing.length && `could not embed: ${missing.join(", ")}`, outside.length && `outside the poster's folder, copy into fig/ first: ${outside.join(", ")}`].filter(Boolean).join("; "));
}

const failed = checks.filter((c) => c.state === "FAIL");
const verdict = failed.length ? "NEEDS_REPAIR" : "DRAFT";
// Layout and print checks that did not run (the evidence is health.mjs's part, and QR decoding is optional).
const notRun = checks.filter((c) => c.state === "NOT_VERIFIED" && !["evidence", "qr"].includes(c.id)).map((c) => c.id);
// A failed version goes to "-draft" names unless this run is itself a working draft.
const asDraft = failed.length > 0 && !args.has("draft");
const tag = asDraft ? "-draft" : "";
const writtenReportPath = asDraft ? draftReportPath : reportPath;
let draftHtml = null;
if (!dryRun && facts) {
  if (asDraft) {
    if (newHtml !== null) { const w = join(workDir, `${stem}-draft.html`); writeFileSync(w, newHtml); place(w, join(dirname(htmlPath), `${stem}-draft.html`), "html"); draftHtml = outputs.html.path; }
  } else {
    if (newHtml !== null) { writeFileSync(noLink(htmlPath), newHtml); wrote = true; }
    // The run passed: drafts left by earlier failed runs are stale. Remove the ones this plugin wrote: only
    // "-draft" files in these two folders, whatever the report names.
    for (const o of Object.values(previousDraft?.outputs || {})) {
      const f = o?.path && resolve(dirname(draftReportPath), o.path);
      if (f && [outDir, dirname(htmlPath)].includes(dirname(f)) && basename(f).startsWith(`${stem}-draft`) && existsSync(f) && sha256File(f) === o.sha256) rmSync(f, { force: true });
    }
    if (previousDraft) rmSync(draftReportPath, { force: true });
  }
  if (!args.has("no-pdf")) place(wPdf, join(outDir, `${stem}${tag}.pdf`), "pdf");
  if (!args.has("no-png")) place(wPng, join(outDir, `${stem}${tag}-preview.png`), "preview");
  if (wPortable) place(wPortable, join(outDir, `${stem}${tag}-portable.html`), "portable");
}
const report = {
  verdict,
  note: `${notRun.length ? `${notRun.length} layout and print check(s) did not run: ${notRun.join(", ")}. ` : ""}render.mjs checks layout and print only; run health.mjs for the full verdict and coverage`,
  engine: engine || "none",
  browserSandbox: sandboxed,
  board: { name: boardName, mm: board.mm.map((v) => +v.toFixed(2)), bleedMm: bleedMm || 0, sheetIn: bleedMm ? sheetIn : null },
  round,
  reordered: reorder,
  grid: gridBefore && gridAfter ? { before: gridBefore, after: gridAfter } : null,
  layout: layoutResult ? { mode: args.get("preset") ? `preset:${args.get("preset")}` : layoutMode, chosen: layoutResult.preset ?? null, tried: layoutResult.tried ?? undefined, regridded: layoutResult.regridded ?? undefined, fits: layoutResult.fits, scale: layoutResult.scale, rows: layoutResult.rows, cols: layoutResult.cols, wastePct: { before: layoutResult.before?.wastePct, after: layoutResult.after?.wastePct } } : { mode: layoutMode },
  wroteLayout: wrote,
  dryRun,
  // True when a hard gate failed: the files that were there were left alone and this version has "-draft" names.
  savedAsDraft: asDraft && !dryRun && !!facts,
  skeleton: facts?.skeleton ?? null,
  style: facts?.style ?? null,
  figures: facts ? (facts.figures || []).map((x) => ({ ...x, ppi: facts.images.find((i) => i.src === x.src)?.ppi ?? null })) : null,
  // The poster file these outputs were made from, so a later check can tell whether the PDF is still current.
  source: { path: htmlPath, sha256: sha256File(htmlPath) },
  outputs,
  backups,
  files: { html: htmlPath, pdf: outputs.pdf?.path ?? null, preview: outputs.preview?.path ?? null },
  checks,
  facts,
};
if (round === 3 && failed.length) report.stop = "This was round 3. Stop patching: report the failures and suggest another preset, a larger board, or less content.";
// The report file names its files relative to itself, so a shared folder shows no machine paths and still
// checks out after it is moved.
if (!dryRun && facts) {
  const rel = (p) => (p ? relative(dirname(writtenReportPath), p).split("\\").join("/") : p);
  const onDisk = { ...report, source: { ...report.source, path: rel(report.source.path) }, outputs: Object.fromEntries(Object.entries(outputs).map(([k, o]) => [k, { ...o, path: rel(o.path) }])), backups: backups.map(rel), files: Object.fromEntries(Object.entries(report.files).map(([k, v]) => [k, rel(v)])) };
  writeFileSync(noLink(writtenReportPath), JSON.stringify(onDisk, null, 2));
}

if (args.has("json")) printJson(report);
else {
  console.log(`engine: ${report.engine} · board: ${boardName} (${report.board.mm.join(" × ")} mm)${bleedMm ? ` · bleed ${+bleedMm.toFixed(2)} mm` : ""}${round ? ` · round ${round}` : ""}`);
  if (layoutResult) console.log(`layout: ${report.layout.mode}, empty space ${layoutResult.before?.wastePct}% → ${facts?.wastePct ?? layoutResult.after?.wastePct}%, type scale ${layoutResult.scale}${wrote ? `; written to ${basename(htmlPath)}` : args.has("dry-run") ? " (dry run, not written)" : ""}`);
  if (gridBefore && gridAfter && gridBefore !== gridAfter) console.log(`note: the grid changed from ${gridBefore} to ${gridAfter} panels a band${reorder ? "" : "; the panels kept their order"}${layoutResult?.regridded ? ": in the old grid some text overflowed or a figure had no room" : ""}.`);
  if (reorder) console.log(`note: the panels changed order: ${reorder.after.join(" → ")} (was ${reorder.before.join(" → ")}). Check that the story still reads in order, or add --keep-order.`);
  for (const k of ["pdf", "preview"]) if (report.files[k]) console.log(`wrote ${report.files[k]}`);
  if (outputs.portable) console.log(`wrote ${outputs.portable.path}`);
  for (const b of backups) console.log(`kept the file that was there as ${b}`);
  if (report.savedAsDraft) console.log(`a check failed: ${basename(htmlPath)} and its earlier PDF and preview were left as they were; this version is saved under "-draft" names`);
  printChecks(checks);
  // This script checks layout and print only, so its own verdict is never more than DRAFT. Say what that means, and
  // never that checks passed when they did not run.
  const closing = verdict !== "DRAFT" ? verdict
    : !facts ? `NOT VERIFIED · nothing was rendered: ${notRun.length} layout and print checks did not run, and no PDF was made`
    : notRun.length ? `THE CHECKS THAT RAN PASS · did not run: ${notRun.join(", ")} · no verdict yet: run health.mjs, which also checks the evidence`
    : "LAYOUT AND PRINT CHECKS PASS · no verdict yet: run health.mjs, which also checks the evidence";
  console.log(`${closing}${report.stop ? ` · ${report.stop}` : ""}${!dryRun && facts ? ` (report: ${writtenReportPath})` : dryRun ? " (dry run: nothing written)" : ""}`);
}
process.exit(!facts ? 3 : failed.length ? 1 : 0);
