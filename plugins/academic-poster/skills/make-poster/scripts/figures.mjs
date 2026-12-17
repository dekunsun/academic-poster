#!/usr/bin/env node
// Pulls the work's own figures out at print quality, so the poster never uses a screenshot.
//
//   node figures.mjs <paper.pdf | latex-folder> [--out fig] [--dpi 300] [--json]
//
// From a LaTeX or Overleaf folder: every \includegraphics, with its caption and label. A PDF figure is kept as
// vector (SVG) and also drawn as a PNG at --dpi; a PNG or JPEG is copied as it is.
// From a paper PDF: each "Figure N" / "Fig. N" caption is found, and the region above it, up to the text
// before it, is drawn at --dpi (vector figures come out sharp at any size this way). Embedded raster images are
// also pulled out at their own resolution, which is the most there is.
// Needs poppler (pdftocairo, pdftotext, pdfimages): apt install poppler-utils, brew install poppler.
// It writes files into --out and a list (figures.json) of what each file is and where it came from; nothing on
// the poster changes. Check every crop by eye: a crop is a guess at where a figure starts.

import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, relative, resolve } from "node:path";

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const src = args.find((a, i) => !a.startsWith("--") && !["--out", "--dpi"].includes(args[i - 1]));
if (!src || !existsSync(src)) { console.error("usage: node figures.mjs <paper.pdf | latex-folder> [--out fig] [--dpi 300] [--json]"); process.exit(2); }
const out = resolve(opt("out", "fig")), dpi = Math.max(72, +opt("dpi", 300) || 300);
mkdirSync(out, { recursive: true });

const run = (cmd, a, o = {}) => execFileSync(cmd, a, { encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"], ...o });
const has = (cmd) => { try { execFileSync(cmd, ["-v"], { stdio: "ignore" }); return true; } catch (e) { return e.code !== "ENOENT"; } };
for (const t of ["pdftocairo", "pdftotext", "pdfimages"]) if (!has(t)) { console.error(`${t} not found: install poppler (apt install poppler-utils, or brew install poppler)`); process.exit(2); }

const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "figure";
const pngSize = (f) => { const b = readFileSync(f); return b.toString("ascii", 1, 4) === "PNG" ? [b.readUInt32BE(16), b.readUInt32BE(20)] : null; };
const jpgSize = (f) => { const b = readFileSync(f); for (let i = 2; i < b.length - 9;) { if (b[i] !== 0xff) { i++; continue; } const m = b[i + 1], len = b.readUInt16BE(i + 2); if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + len; } return null; };
const pixels = (f) => (/\.png$/i.test(f) ? pngSize(f) : /\.jpe?g$/i.test(f) ? jpgSize(f) : null);
// Widest a raster prints at 150 dpi, the poster's floor for sharp figures.
const printCm = (px) => (px ? +((px[0] / 150) * 2.54).toFixed(1) : null);
const found = [];

if (statSync(src).isDirectory()) fromLatex(src); else fromPdf(src);

function fromLatex(dir) {
  const tex = [];
  const walk = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else if (/\.tex$/i.test(n)) tex.push(p); } };
  walk(dir);
  const exts = ["", ".pdf", ".png", ".jpg", ".jpeg", ".eps", ".svg"];
  const graphicsPath = [];
  for (const f of tex) for (const m of readFileSync(f, "utf8").matchAll(/\\graphicspath\{((?:\{[^}]*\})+)\}/g)) graphicsPath.push(...[...m[1].matchAll(/\{([^}]*)\}/g)].map((x) => x[1]));
  const used = new Set(), stems = new Set();
  for (const f of tex) {
    const text = readFileSync(f, "utf8").replace(/(^|[^\\])%.*$/gm, "$1"); // comments out
    // A figure environment gives the caption and label for the graphics inside it.
    const envs = [...text.matchAll(/\\begin\{(figure\*?|wrapfigure|subfigure)\}([\s\S]*?)\\end\{\1\}/g)].map((m) => ({ from: m.index, to: m.index + m[0].length, body: m[2] }));
    for (const m of text.matchAll(/\\includegraphics\s*(?:\[[^\]]*\])?\s*\{([^}]+)\}/g)) {
      const name = m[1].trim(), env = envs.find((e) => m.index >= e.from && m.index < e.to);
      const bases = [dirname(f), dir, ...graphicsPath.map((g) => resolve(dir, g)), ...graphicsPath.map((g) => resolve(dirname(f), g))];
      let file = null;
      for (const b of bases) { for (const x of exts) { const p = resolve(b, name + x); if (existsSync(p) && statSync(p).isFile()) { file = p; break; } } if (file) break; }
      const caption = env ? (env.body.match(/\\caption(?:\[[^\]]*\])?\{((?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*)\}/)?.[1] ?? "").replace(/\\[a-zA-Z]+\*?(\[[^\]]*\])?/g, "").replace(/[{}~]/g, " ").replace(/\s+/g, " ").trim() : "";
      const label = env?.body.match(/\\label\{([^}]+)\}/)?.[1] ?? "";
      const line = text.slice(0, m.index).split("\n").length;
      const where = `${relative(dir, f)}:${line}`;
      if (!file) { found.push({ source: where, include: name, missing: true }); continue; }
      if (used.has(file)) continue; used.add(file);
      // One file per figure: the file's own name, unless the figure has a single graphic and a label to name it by.
      const many = env && (env.body.match(/\\includegraphics/g) || []).length > 1;
      let stem = slug(!many && label ? label.replace(/^fig:?/i, "") : basename(name, extname(name)));
      for (let k = 2; stems.has(stem); k++) stem = `${stem.replace(/-\d+$/, "")}-${k}`;
      stems.add(stem);
      const e = extname(file).toLowerCase(), item = { source: where, include: name, label, caption: caption.slice(0, 200), from: relative(dir, file) };
      if (e === ".pdf") {
        run("pdftocairo", ["-svg", "-f", "1", "-l", "1", file, join(out, `${stem}.svg`)]);
        run("pdftocairo", ["-png", "-r", String(dpi), "-singlefile", "-f", "1", "-l", "1", file, join(out, stem)]);
        Object.assign(item, { files: [`${stem}.svg`, `${stem}.png`], kind: "vector", pixels: pngSize(join(out, `${stem}.png`)) });
      } else if (e === ".png" || e === ".jpg" || e === ".jpeg") {
        copyFileSync(file, join(out, stem + e));
        const px = pixels(file);
        Object.assign(item, { files: [stem + e], kind: "raster", pixels: px, maxPrintCm: printCm(px) });
      } else Object.assign(item, { files: [], kind: e.slice(1), note: `${e} is not converted here; export it to PDF or SVG` });
      found.push(item);
    }
  }
}

function fromPdf(pdf) {
  // Words and blocks with their boxes, in points.
  const xml = run("pdftotext", ["-bbox-layout", pdf, "-"]);
  const pages = [...xml.matchAll(/<page width="([\d.]+)" height="([\d.]+)">([\s\S]*?)<\/page>/g)].map((p, i) => ({
    n: i + 1, w: +p[1], h: +p[2],
    blocks: [...p[3].matchAll(/<block xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([\s\S]*?)<\/block>/g)].map((b) => {
      const ls = [...b[5].matchAll(/<line xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([\s\S]*?)<\/line>/g)];
      const lines = ls.map((l) => [...l[5].matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<\/word>/g)].map((w) => ({ h: +w[4] - +w[2], t: w[5] })));
      const lineBox = ls.map((l, i) => ({ x0: +l[1], y0: +l[2], x1: +l[3], y1: +l[4], text: lines[i].map((w) => w.t).join(" ") }));
      return { x0: +b[1], y0: +b[2], x1: +b[3], y1: +b[4], lines, lineBox, words: lines.flat(), text: lines.map((l) => l.map((w) => w.t).join(" ")).join(" ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'") };
    }),
  }));
  const heights = pages.flatMap((p) => p.blocks.flatMap((b) => b.words.map((w) => w.h))).sort((a, b) => a - b);
  const body = heights[Math.floor(heights.length / 2)] || 10;
  // Running text: several lines of words at body size. Labels inside a figure are short or small.
  const isText = (b) => b.lines.length >= 3 && b.words.length >= 20 && Math.abs(b.words.map((w) => w.h).sort((x, y) => x - y)[Math.floor(b.words.length / 2)] - body) < body * 0.2;
  const seen = new Set();
  for (const p of pages) {
    const textBlocks = p.blocks.filter(isText);
    const left = Math.min(...textBlocks.map((b) => b.x0), p.w * 0.1), right = Math.max(...textBlocks.map((b) => b.x1), p.w * 0.9);
    const top = Math.min(...textBlocks.map((b) => b.y0), p.h * 0.08);
    const mid = (left + right) / 2;
    const twoCol = textBlocks.filter((b) => b.x1 < mid + 5 || b.x0 > mid - 5).length > textBlocks.length / 2;
    // A caption can start partway down a block (pdftotext merges it with labels beside it), so look line by line.
    const caps = p.blocks.flatMap((b) => b.lineBox.map((l, i) => ({ b, l, i })).filter(({ l }) => /^(?:Figure|Fig\.)\s*\d+\s*[:.|]/i.test(l.text)).map(({ b, l, i }) => {
      // The caption is its first line and the lines after it that start at the same place; a merged block's other
      // lines (a paragraph beside a wrapped figure) are not part of it.
      const cl = [l]; for (const n of b.lineBox.slice(i + 1)) { if (Math.abs(n.x0 - l.x0) > 12 || n.y0 - cl.at(-1).y1 > (l.y1 - l.y0)) break; cl.push(n); }
      return { x0: Math.min(...cl.map((c) => c.x0)), x1: Math.max(...cl.map((c) => c.x1)), y0: l.y0, y1: cl.at(-1).y1, text: cl.map((c) => c.text).join(" "), own: b };
    }));
    for (const cap of caps) {
      const m = cap.text.match(/^(?:Figure|Fig\.)\s*(\d+)\s*[:.|]/i);
      if (!m || seen.has(m[1])) continue;
      // Column of the figure: the whole text width for a wide caption or a one-column page, else the caption's column.
      // A narrow caption on a one-column page is a figure with text wrapped beside it: the caption's width is the figure's.
      const capW = cap.x1 - cap.x0, wide = capW > (right - left) * 0.6 || (twoCol && cap.x0 < mid - 20 && cap.x1 > mid + 20);
      const [cx0, cx1] = wide ? [left, right] : twoCol ? (cap.x1 <= mid + 5 ? [left, mid] : [mid, right]) : [cap.x0, cap.x1];
      const overlaps = (b) => Math.min(b.x1, cx1) - Math.max(b.x0, cx0) > (cx1 - cx0) * 0.3; // text beside a wrapped figure only grazes its column
      // Upwards from the caption to the nearest running text (or the page's top text line).
      const above = textBlocks.filter((b) => b !== cap.own && overlaps(b) && b.y1 <= cap.y0 + 1).sort((a, b) => b.y1 - a.y1)[0];
      const y0 = above ? above.y1 : top, y1 = cap.y0;
      if (y1 - y0 < 40) continue; // no room above: the figure is elsewhere (or below a caption, as for tables)
      seen.add(m[1]);
      const pad = 4, x = Math.max(0, cx0 - pad), y = Math.max(0, y0 + 2), W = Math.min(p.w, cx1 + pad) - x, H = y1 - 2 - y;
      const k = dpi / 72, stem = `figure-${m[1]}`;
      run("pdftocairo", ["-png", "-r", String(dpi), "-singlefile", "-f", String(p.n), "-l", String(p.n), "-x", String(Math.round(x * k)), "-y", String(Math.round(y * k)), "-W", String(Math.round(W * k)), "-H", String(Math.round(H * k)), pdf, join(out, stem)]);
      found.push({ figure: +m[1], page: p.n, caption: cap.text.slice(0, 200), files: [`${stem}.png`], kind: "page crop", pixels: pngSize(join(out, `${stem}.png`)), cropPt: [x, y, W, H].map((v) => +v.toFixed(1)) });
    }
  }
  // Embedded rasters at their own resolution (photos, micrographs, plots saved as images). Tiny ones and masks are skipped.
  const list = run("pdfimages", ["-list", pdf]).split("\n").slice(2).map((l) => l.trim().split(/\s+/)).filter((c) => c.length > 4 && c[2] === "image" && +c[3] >= 300 && +c[4] >= 200);
  if (list.length) {
    const tmp = join(out, ".raw"); mkdirSync(tmp, { recursive: true });
    run("pdfimages", ["-png", "-p", pdf, join(tmp, "img")]);
    const files = readdirSync(tmp).filter((f) => f.endsWith(".png")).sort();
    // pdfimages names them img-<page>-<index>.png in the order of its list.
    const all = run("pdfimages", ["-list", pdf]).split("\n").slice(2).map((l) => l.trim().split(/\s+/)).filter((c) => c.length > 4);
    all.forEach((c, i) => {
      if (!(c[2] === "image" && +c[3] >= 300 && +c[4] >= 200)) return;
      const f = files.find((n) => n === `img-${c[0].padStart(3, "0")}-${String(c[1]).padStart(3, "0")}.png`);
      if (!f) return;
      const name = `image-p${c[0]}-${c[1]}.png`;
      copyFileSync(join(tmp, f), join(out, name));
      found.push({ page: +c[0], files: [name], kind: "embedded image", pixels: [+c[3], +c[4]], maxPrintCm: printCm([+c[3], +c[4]]) });
    });
    execFileSync("rm", ["-rf", tmp]);
  }
}

writeFileSync(join(out, "figures.json"), JSON.stringify({ source: resolve(src), dpi, figures: found }, null, 2));
if (args.includes("--json")) { console.log(JSON.stringify(found, null, 2)); process.exit(0); }
for (const f of found) {
  if (f.missing) { console.log(`✗ ${f.source}: ${f.include} not found in the folder`); continue; }
  const what = f.figure ? `Figure ${f.figure}, page ${f.page}` : f.label || f.include || `page ${f.page}`;
  const size = f.pixels ? `${f.pixels[0]}x${f.pixels[1]} px` : "";
  const note = f.kind === "vector" ? "vector (SVG) + PNG" : f.kind === "page crop" ? `crop at ${dpi} dpi` : f.maxPrintCm ? `prints sharp up to ${f.maxPrintCm} cm wide` : f.note || f.kind;
  console.log(`✓ ${f.files.join(", ") || "(not converted)"}  ← ${what}  ${size}  ${note}${f.caption ? `\n    ${f.caption.slice(0, 110)}` : ""}`);
}
console.log(`${found.filter((f) => !f.missing).length} figures in ${relative(process.cwd(), out) || "."}/ (list in figures.json). Check each crop by eye before using it.`);
