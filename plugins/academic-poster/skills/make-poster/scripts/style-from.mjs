#!/usr/bin/env node
// Read the style of a poster someone made before (a PDF or an image), so a new poster can follow it.
// Part of the academic-poster plugin.
//
//   node style-from.mjs <reference.pdf|png|jpg> [--json] [--chrome <browser binary>]
//
// It measures, from the pixels: the board's shape (portrait or landscape, and which size it is closest to); the
// header band's colour and height; the background; the tint behind box titles; the strongest accent colour; and
// the grid, as rows of boxes with each row's height and its boxes' widths, in the template's own --rows and
// --cols units. It prints the commands and values to carry them over. It cannot read fonts or meaning: look at
// the reference yourself for the header layout, the box-title style, the figure-to-text balance and the tone.
//
// Needs Playwright (the image is analysed in a browser page); a PDF also needs pdftoppm (poppler-utils).
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tmpdir } from "node:os";

const args = process.argv.slice(2);
const file = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--chrome");
const asJson = args.includes("--json");
const chrome = args.includes("--chrome") ? args[args.indexOf("--chrome") + 1] : null;
if (!file || !existsSync(file)) { console.error("usage: node style-from.mjs <reference.pdf|png|jpg> [--json]"); process.exit(2); }

let image = resolve(file), tmp = null;
if (/\.pdf$/i.test(file)) {
  tmp = mkdtempSync(join(tmpdir(), "poster-style-"));
  try { execFileSync("pdftoppm", ["-png", "-r", "40", "-f", "1", "-l", "1", image, join(tmp, "page")], { stdio: "ignore" }); }
  catch { console.error("Reading a PDF needs pdftoppm (Linux: apt install poppler-utils; macOS: brew install poppler). Or export the poster's first page as a PNG and pass that."); process.exit(2); }
  const png = readdirSync(tmp).find((f) => f.endsWith(".png"));
  if (!png) { console.error("pdftoppm wrote no image"); process.exit(2); }
  image = join(tmp, png);
}

function loadPlaywright() {
  for (const base of [process.cwd(), dirname(image), dirname(fileURLToPath(import.meta.url))]) {
    for (const mod of ["playwright", "playwright-core"]) { try { return createRequire(join(base, "noop.js"))(mod); } catch {} }
  }
  try {
    const root = execFileSync("npm", ["root", "-g"], { encoding: "utf8" }).trim();
    for (const mod of ["playwright", "playwright-core"]) { try { return createRequire(join(root, "noop.js"))(mod); } catch {} }
  } catch {}
  return null;
}
const pw = loadPlaywright();
if (!pw) { console.error("style-from.mjs needs Playwright (npm i -D playwright && npx playwright install chromium). Without it, look at the reference yourself and pick a preset colour and a recipe."); process.exit(2); }

let browser;
try { browser = await pw.chromium.launch(chrome ? { executablePath: chrome } : {}); }
catch (e) { console.error(`The browser could not start (${String(e.message).split("\n")[0]}). Inside an agent's sandbox, run this command with the sandbox lifted for it.`); process.exit(2); }
const page = await browser.newPage();
await page.goto(pathToFileURL(image).href);
const style = await page.evaluate(analyse);
await browser.close();
if (tmp) rmSync(tmp, { recursive: true, force: true });

// Runs in the page, on the image the page shows.
function analyse() {
  const img = document.querySelector("img");
  const long = 800, W = Math.round(img.naturalWidth >= img.naturalHeight ? long : long * img.naturalWidth / img.naturalHeight), H = Math.round(W * img.naturalHeight / img.naturalWidth);
  const c = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const g = c.getContext("2d"); g.drawImage(img, 0, 0, W, H);
  const px = g.getImageData(0, 0, W, H).data;
  const at = (x, y) => { const i = (y * W + x) * 4; return [px[i], px[i + 1], px[i + 2]]; };
  const hex = (rgb) => "#" + rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const hsl = ([r, g2, b]) => { r /= 255; g2 /= 255; b /= 255; const mx = Math.max(r, g2, b), mn = Math.min(r, g2, b), l = (mx + mn) / 2; const s = mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1)); return { s, l }; };
  // Colour buckets: 4 bits a channel, each with its pixel count and mean colour.
  const buckets = (x0, y0, x1, y1, keep = () => true) => {
    const m = new Map();
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const p = at(x, y); if (!keep(p)) continue;
      const k = (p[0] >> 4) << 8 | (p[1] >> 4) << 4 | (p[2] >> 4);
      const e = m.get(k) || { n: 0, r: 0, g: 0, b: 0 }; e.n++; e.r += p[0]; e.g += p[1]; e.b += p[2]; m.set(k, e);
    }
    return [...m.values()].map((e) => ({ n: e.n, rgb: [e.r / e.n, e.g / e.n, e.b / e.n] })).sort((a, b) => b.n - a.n);
  };
  const all = buckets(0, 0, W, H);
  const bg = all[0].rgb;
  // Header band: the rows from the top whose commonest colour is one non-background colour.
  // Header band: the colour that fills the top rows; the band ends where that colour stops appearing for a while
  // (large white title text interrupts it, so a single row without it does not end the band).
  const first = buckets(0, Math.round(H * 0.005), W, Math.round(H * 0.02))[0];
  const bandish = first && dist(first.rgb, bg) > 40;
  const share = (y, col) => { let n = 0; for (let x = 0; x < W; x++) if (dist(at(x, y), col) < 40) n++; return n / W; };
  let top = 0;
  if (bandish) { let miss = 0; for (let y = 0; y < H * 0.5; y++) { if (share(y, first.rgb) > 0.08) { top = y + 1; miss = 0; } else if (++miss > H * 0.01) break; } }
  const band = bandish ? hex(first.rgb) : null;
  const headerFrac = bandish ? top / H : 0;
  // Grid: in the body, rows are bands of background across the full width; boxes are separated by background
  // columns within a row.
  const near = (p) => dist(p, bg) < 18;
  const y0 = Math.ceil(top) + 2, edge = Math.round(W * 0.01);
  const lineBg = (y) => { let n = 0; for (let x = edge; x < W - edge; x++) if (near(at(x, y))) n++; return n / (W - 2 * edge); };
  const runs = (flags, min) => { const out = []; let s = -1; flags.forEach((f, i) => { if (f && s < 0) s = i; if ((!f || i === flags.length - 1) && s >= 0) { const e = f ? i : i - 1; if (e - s + 1 >= min) out.push([s, e]); s = -1; } }); return out; };
  const ys = []; for (let y = y0; y < H; y++) ys.push(lineBg(y) > 0.985);
  const hGaps = runs(ys, 2).map(([a, b]) => [a + y0, b + y0]);
  const rowSpans = []; let cur = y0;
  for (const [a, b] of hGaps) { if (a - cur > H * 0.04) rowSpans.push([cur, a]); cur = b + 1; }
  if (H - cur > H * 0.04) rowSpans.push([cur, H]);
  let rows = rowSpans.map(([a, b]) => {
    const xs = []; for (let x = 0; x < W; x++) { let n = 0; for (let y = a; y < b; y++) if (near(at(x, y))) n++; xs.push(n / (b - a) > 0.97); }
    const gaps = runs(xs, 2);
    const boxes = []; let x = 0;
    for (const [ga, gb] of gaps) { if (ga - x > W * 0.06) boxes.push([x, ga]); x = gb + 1; }
    if (W - x > W * 0.06) boxes.push([x, W]);
    return { heightFrac: (b - a) / H, widths: boxes.map(([p, q]) => (q - p) / W) };
  }).filter((r) => r.widths.length);
  // Box-title tint and grid. Most posters (this template too) open each box with a tinted title bar: find the
  // bars, group them by height on the page into rows; each bar's width is its box's width. Figures can have light
  // backgrounds too, so each of the commonest light colours is tried and the one that makes rows of bars wins.
  const body = buckets(0, y0, W, H);
  const candidates = body.filter((e) => dist(e.rgb, bg) > 6 && hsl(e.rgb).l > 0.82 && e.n > W * H * 0.001).slice(0, 6);
  const titleRows = (softRgb) => {
    const tint = (x, y) => dist(at(x, y), softRgb) < 10;
    const segs = [];
    for (let y = y0; y < H; y++) { let s0 = -1; for (let x = 0; x <= W; x++) { const on = x < W && tint(x, y); if (on && s0 < 0) s0 = x; if (!on && s0 >= 0) { if (x - s0 > W * 0.08) segs.push({ y, x0: s0, x1: x }); s0 = -1; } } }
    const bars = [];
    // Title text breaks a bar's rows into pieces; pieces on the next line that overlap a bar join it.
    for (const sg of segs) {
      const b = bars.find((b) => b.y1 >= sg.y - 2 && Math.min(b.x1, sg.x1) - Math.max(b.x0, sg.x0) > 0.3 * (sg.x1 - sg.x0));
      if (b) { b.y1 = sg.y; b.x0 = Math.min(b.x0, sg.x0); b.x1 = Math.max(b.x1, sg.x1); } else bars.push({ x0: sg.x0, x1: sg.x1, y0: sg.y, y1: sg.y });
    }
    let titles = bars.filter((b) => { const h = b.y1 - b.y0 + 1; return h >= H * 0.008 && h <= H * 0.035; }).sort((a, b) => a.y0 - b.y0);
    if (!titles.length) return [];
    // Box titles share one height; tinted cards inside boxes come in other heights. Keep the commonest height,
    // weighted by width: box titles run the width of their box, number cards are narrow.
    const weight = (h) => titles.filter((t) => Math.abs(t.y1 - t.y0 + 1 - h) <= 1).reduce((w, t) => w + t.x1 - t.x0, 0);
    const mode = titles.map((b) => b.y1 - b.y0 + 1).sort((a, b) => weight(b) - weight(a))[0];
    titles = titles.filter((b) => Math.abs(b.y1 - b.y0 + 1 - mode) <= Math.max(1, mode * 0.3));
    const groups = [];
    for (const t of titles) { const g2 = groups.find((g2) => Math.abs(g2.y - t.y0) < H * 0.012); if (g2) g2.bars.push(t); else groups.push({ y: t.y0, bars: [t] }); }
    // A row of boxes starts at the left margin and spans most of the width; tinted cards inside a box do not.
    const wide = groups.filter((g2) => g2.bars.reduce((t, b) => t + b.x1 - b.x0, 0) > W * 0.5 && Math.min(...g2.bars.map((b) => b.x0)) < W * 0.08);
    return wide.filter((g2, i) => i === 0 || g2.y - wide[i - 1].y > H * 0.05);
  };
  let soft = candidates[0] ?? null, rowsT = [];
  for (const cnd of candidates) { const r = titleRows(cnd.rgb); if (r.length > rowsT.length) { rowsT = r; soft = cnd; } }
  let gridFrom = "background gaps", titleInk = null;
  if (rowsT.length) {
    gridFrom = "box-title bars";
    // The box titles' text colour is the poster's accent, more reliably than the commonest strong colour.
    const ink = new Map();
    for (const g2 of rowsT) for (const b of g2.bars) for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x < b.x1; x++) {
      const p = at(x, y); if (dist(p, soft.rgb) < 60) continue;
      const k = (p[0] >> 4) << 8 | (p[1] >> 4) << 4 | (p[2] >> 4); const e = ink.get(k) || { n: 0, r: 0, g: 0, b: 0 }; e.n++; e.r += p[0]; e.g += p[1]; e.b += p[2]; ink.set(k, e);
    }
    // Anti-aliased edges are lighter than the text itself: take the commonest of the dark colours.
    const darks = [...ink.values()].filter((e) => hsl([e.r / e.n, e.g / e.n, e.b / e.n]).l < 0.42).sort((a, b) => b.n - a.n);
    const lumOf = (e) => hsl([e.r / e.n, e.g / e.n, e.b / e.n]).l;
    const top1 = darks.filter((e) => e.n >= (darks[0]?.n ?? 0) * 0.25).sort((a, b) => lumOf(a) - lumOf(b))[0];
    if (top1) titleInk = [top1.r / top1.n, top1.g / top1.n, top1.b / top1.n];
    rows = rowsT.map((g2, i) => ({ heightFrac: ((rowsT[i + 1]?.y ?? H * 0.985) - g2.y) / H, widths: g2.bars.sort((a, b) => a.x0 - b.x0).map((b) => (b.x1 - b.x0) / W) }));
  }
  // Accent: the commonest saturated mid-tone colour in the body (titles, numbers, highlights).
  const accent = body.find((e) => { const h = hsl(e.rgb); return h.s > 0.3 && h.l > 0.12 && h.l < 0.75 && e.n > W * H * 0.0008; });
  const ink = 1 - body.filter((e) => dist(e.rgb, bg) < 18).reduce((t, e) => t + e.n, 0) / (W * (H - y0));
  return {
    aspect: img.naturalWidth / img.naturalHeight, band, headerFrac, background: hex(bg),
    soft: soft ? hex(soft.rgb) : null, accent: titleInk ? hex(titleInk) : accent ? hex(accent.rgb) : null, ink, rows, gridFrom,
  };
}

// Closest board, by shape.
const shapes = { "A-series (A0/A1)": Math.SQRT2, "48 x 36 in / 36 x 48 in": 4 / 3, "16:9 screen": 16 / 9 };
const ratio = Math.max(style.aspect, 1 / style.aspect);
const [shape] = Object.entries(shapes).sort((a, b) => Math.abs(a[1] - ratio) - Math.abs(b[1] - ratio))[0];
const orientation = style.aspect < 1 ? "portrait" : "landscape";
const fr = (xs) => xs.map((x) => `${(x * 10).toFixed(2)}fr`).join(" ");
const out = {
  orientation, closestShape: shape, aspect: +style.aspect.toFixed(3),
  colours: { band: style.band, accent: style.accent, tint: style.soft, background: style.background },
  header: style.band ? `${Math.round(style.headerFrac * 100)}% of the height, coloured band` : "no coloured band (light header)",
  grid: style.rows.map((r) => ({ height: +(r.heightFrac * 100).toFixed(1), boxes: r.widths.map((w) => +(w * 100).toFixed(1)) })),
  rows: fr(style.rows.map((r) => r.heightFrac)), cols: style.rows.map((r) => fr(r.widths)),
  density: style.ink > 0.45 ? "dense" : style.ink > 0.3 ? "medium" : "airy",
};
const brand = [out.colours.band, out.colours.accent && out.colours.accent !== out.colours.band ? out.colours.accent : null].filter(Boolean).join(",");
out.paletteArg = brand || null;

if (asJson) { console.log(JSON.stringify(out, null, 2)); process.exit(0); }
console.log(`board: ${orientation}, shaped like ${shape} (aspect ${out.aspect})`);
console.log(`header: ${out.header}`);
console.log(`colours: band ${out.colours.band ?? "none"}, accent ${out.colours.accent ?? "none"}, box-title tint ${out.colours.tint ?? "none"}, background ${out.colours.background}`);
console.log(`grid: ${out.grid.length} row${out.grid.length === 1 ? "" : "s"} (found from ${style.gridFrom})`);
out.grid.forEach((r, i) => console.log(`  row ${i + 1}: ${r.height}% of the height, ${r.boxes.length} box${r.boxes.length === 1 ? "" : "es"} (${r.boxes.map((b) => `${b}%`).join(" | ")})`));
console.log(`density: ${out.density} (${Math.round(style.ink * 100)}% of the body is not background)`);
console.log("\nto carry it over:");
if (brand) console.log(`  colours: node render.mjs poster.html --palette "${brand}" --write`);
console.log(`  <main style="--rows:${out.rows}">`);
out.cols.forEach((c, i) => console.log(`  row ${i + 1}: <div class="row" style="--cols:${c}">`));
console.log("then look at the reference for what pixels cannot say: the header's layout, box-title style, figure sizes, tone.");
