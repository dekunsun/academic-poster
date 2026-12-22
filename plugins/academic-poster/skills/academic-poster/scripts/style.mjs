// Reads an earlier poster (PDF, PNG or JPEG) and suggests a style to carry over: the main colour,
// an accent, the masthead style and the number of columns. Only the style: never the content.
//
//   node style.mjs <old-poster.pdf|png|jpg> [--page 1] [--json]
//
// Prints the render.mjs options to use, for example: --palette "#1a5c38,#e8b33a" --masthead band --preset columns-3
// Exit: 0 ok · 2 usage error · 3 cannot read the file (no browser, or no Poppler for a PDF)
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { loadPlaywright, parseArgs, offline, launchBrowser } from "./lib.mjs";

const USAGE = "usage: node style.mjs <old-poster.pdf|png|jpg> [--page 1] [--chrome <path>] [--allow-unsandboxed] [--json]";
const args = parseArgs(process.argv.slice(2), ["page", "chrome"]);
if (args.has("help")) { console.log(USAGE); process.exit(0); }
const input = args.positional[0] && resolve(args.positional[0]);
if (!input || !existsSync(input)) { console.error(USAGE); process.exit(2); }
const ext = extname(input).toLowerCase();
const MIME = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" };
if (ext !== ".pdf" && !MIME[ext]) { console.error("style.mjs reads PDF, PNG, JPEG or WebP"); process.exit(2); }

// A PDF page becomes a small PNG first; colours and gutters survive 60 dpi.
let imgPath = input, scratch = null;
if (ext === ".pdf") {
  scratch = mkdtempSync(join(dirname(input), ".academic-poster-style-"));
  const page = String(Math.max(1, parseInt(args.get("page") || "1", 10)));
  try { execFileSync("pdftoppm", ["-f", page, "-l", page, "-r", "100", "-png", input, join(scratch, "p")], { stdio: "ignore" }); }
  catch { console.error("Reading a PDF needs Poppler (pdftoppm). Install it, or export the poster as PNG."); process.exit(3); }
  const out = readdirSync(scratch).find((f) => f.endsWith(".png"));
  if (!out) { console.error(`page ${page} not found in the PDF`); process.exit(2); }
  imgPath = join(scratch, out);
}
const dataUrl = `data:${MIME[extname(imgPath).toLowerCase()] || "image/png"};base64,${readFileSync(imgPath).toString("base64")}`;
if (scratch) rmSync(scratch, { recursive: true, force: true });

const pw = loadPlaywright();
if (!pw) { console.error("style.mjs needs Playwright (npm i playwright)."); process.exit(3); }
let browser;
try { browser = await launchBrowser(pw, args.get("chrome"), args.has("allow-unsandboxed")); } catch (e) { console.error(e.message); process.exit(3); }
const page = await offline(await browser.newPage());
await page.setContent("<!doctype html><body></body>");
const found = await page.evaluate(async (src) => {
  const img = new Image();
  img.src = src;
  await img.decode();
  const W = 480, H = Math.max(40, Math.round((img.naturalHeight / img.naturalWidth) * W));
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(img, 0, 0, W, H);
  const px = g.getImageData(0, 0, W, H).data;
  const at = (x, y) => { const i = (y * W + x) * 4; return [px[i], px[i + 1], px[i + 2]]; };
  const hsl = ([r, gg, b]) => {
    r /= 255; gg /= 255; b /= 255;
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), l = (mx + mn) / 2, d = mx - mn;
    if (!d) return [0, 0, l];
    const s = d / (1 - Math.abs(2 * l - 1));
    const h = mx === r ? ((gg - b) / d + 6) % 6 : mx === gg ? (b - r) / d + 2 : (r - gg) / d + 4;
    return [h * 60, s, l];
  };
  const hex = (c) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

  // Background: the most common colour, in coarse bins.
  const bins = new Map();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const p = at(x, y), k = p.map((v) => v >> 4).join(",");
    const e = bins.get(k) || { n: 0, sum: [0, 0, 0] };
    e.n++; e.sum = e.sum.map((v, i) => v + p[i]); bins.set(k, e);
  }
  const sorted = [...bins.values()].sort((a, b) => b.n - a.n);
  const bg = sorted[0].sum.map((v) => v / sorted[0].n);

  // Colours: saturated pixels grouped by hue (12 sectors) and lightness, weighted by area.
  const groups = new Map();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const p = at(x, y), [h, s, l] = hsl(p);
    if (s < 0.25 || l < 0.08 || l > 0.92 || dist(p, bg) < 30) continue;
    const k = `${Math.round(h / 30) % 12}:${l < 0.45 ? "d" : "l"}`;
    const e = groups.get(k) || { n: 0, sum: [0, 0, 0] };
    e.n++; e.sum = e.sum.map((v, i) => v + p[i]); groups.set(k, e);
  }
  const colours = [...groups.entries()].map(([k, e]) => ({ bin: k, share: e.n / (W * H), rgb: e.sum.map((v) => v / e.n) }))
    .filter((c) => c.share > 0.001).sort((a, b) => b.share - a.share);
  // Headings and rules carry a poster's colour; pale fills cover more area but follow it.
  const strong = colours.filter((c) => { const [, sat, l] = hsl(c.rgb); return sat >= 0.3 && l >= 0.12 && l <= 0.6; });
  const pool = strong.length ? strong : colours;
  const main = pool[0] || null;
  const hueOf = (c) => +c.bin.split(":")[0];
  const hueGap = (a, b) => { const d = Math.abs(hueOf(a) - hueOf(b)) % 12; return Math.min(d, 12 - d); };
  const accent = main ? pool.find((c) => c !== main && hueGap(c, main) >= 2) || colours.find((c) => c !== main && hueGap(c, main) >= 2 && hsl(c.rgb)[2] <= 0.75) || null : null;

  // Masthead: the top rows until the colour returns to the background.
  const rowMean = (y, x0 = 0, x1 = W) => { const s = [0, 0, 0]; for (let x = x0; x < x1; x++) at(x, y).forEach((v, i) => (s[i] += v)); return s.map((v) => v / (x1 - x0)); };
  let top = 0;
  while (top < H * 0.35 && dist(rowMean(top), bg) > 40) top++;
  let masthead = "plain";
  if (top > H * 0.04) {
    const left = [0, 0, 0], right = [0, 0, 0];
    for (let y = 0; y < top; y++) { rowMean(y, 0, W >> 1).forEach((v, i) => (left[i] += v / top)); rowMean(y, W >> 1, W).forEach((v, i) => (right[i] += v / top)); }
    masthead = dist(left, right) > 60 ? "split" : "band";
  }
  // Its colour is the commonest one in the band (a mean would mix in the title text).
  let mastRgb = null;
  if (top > H * 0.04) {
    const mb = new Map();
    for (let y = 0; y < top; y++) for (let x = 0; x < W; x++) { const p = at(x, y), k = p.map((v) => v >> 4).join(","); const e = mb.get(k) || { n: 0, sum: [0, 0, 0] }; e.n++; e.sum = e.sum.map((v, i) => v + p[i]); mb.set(k, e); }
    const best = [...mb.values()].sort((a, b) => b.n - a.n)[0];
    mastRgb = best.sum.map((v) => v / best.n);
  }

  // Columns: vertical runs below the masthead that are almost all background are gutters.
  const y0 = Math.max(top, Math.round(H * 0.12)), y1 = Math.round(H * 0.95);
  const clear = [];
  for (let x = 0; x < W; x++) {
    let n = 0;
    for (let y = y0; y < y1; y++) if (dist(at(x, y), bg) < 24) n++;
    clear.push(n / (y1 - y0) > 0.93);
  }
  let cols = 0, inCol = false, width = 0;
  for (let x = 0; x < W; x++) {
    if (!clear[x]) { if (!inCol) { inCol = true; width = 0; } width++; }
    else if (inCol) { inCol = false; if (width > W * 0.08) cols++; }
  }
  if (inCol && width > W * 0.08) cols++;
  return {
    pixels: [img.naturalWidth, img.naturalHeight],
    orientation: img.naturalWidth > img.naturalHeight ? "landscape" : "portrait",
    background: hex(bg),
    main: main && { hex: hex(main.rgb), sharePct: +(100 * main.share).toFixed(1) },
    accent: accent && { hex: hex(accent.rgb), sharePct: +(100 * accent.share).toFixed(1) },
    masthead, mastheadColour: mastRgb && hex(mastRgb), mastheadHeightPct: +(100 * top / H).toFixed(1),
    columns: cols || null,
  };
}, dataUrl);
await browser.close();

const preset = found.columns >= 3 ? "columns-3" : found.columns === 2 ? "columns-2" : null;
const mainHex = found.masthead !== "plain" && found.mastheadColour ? found.mastheadColour : found.main?.hex;
const palette = mainHex ? [mainHex, found.accent?.hex].filter(Boolean).join(",") : null;
// The nearest named style: a coloured band reads as classic, two-part top as split, a white top as editorial.
const style = { band: "classic", split: "split", plain: "editorial" }[found.masthead] || "classic";
const options = [`--style ${style}`, palette && `--palette "${palette}"`, preset && `--preset ${preset}`].filter(Boolean).join(" ");
const result = {
  file: input, ...found, suggestion: { style, palette, masthead: found.masthead, preset, renderOptions: options },
  note: "Style only. Nothing from the old poster's text, figures or numbers goes on the new one.",
};
if (args.has("json")) console.log(JSON.stringify(result, null, 2));
else {
  console.log(`${found.orientation}, background ${found.background}`);
  console.log(`main colour ${found.main ? `${found.main.hex} (${found.main.sharePct}% of the page)` : "none (mostly neutral)"}${found.accent ? `, accent ${found.accent.hex} (${found.accent.sharePct}%)` : ""}`);
  console.log(`masthead ${found.masthead}${found.mastheadColour ? ` ${found.mastheadColour}, ${found.mastheadHeightPct}% of the height` : ""}`);
  console.log(`columns ${found.columns ?? "not clear (mixed or full-width layout)"}`);
  console.log(`→ render.mjs <poster.html> ${options}`);
  console.log(result.note);
}
