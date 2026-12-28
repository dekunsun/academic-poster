// The work's own figures, at print quality, each with where it came from and its SHA-256.
//
//   node figures.mjs <paper.pdf | latex-folder | workspace-folder | image...> --out fig [--dpi 600] [--json]
//   node figures.mjs <paper.pdf> --crop <page>:<x0>,<y0>,<x1>,<y1> [--name fig-3] --out fig
//   node figures.mjs --check <poster.html> [--manifest fig/figures.json] [--json]
//
// PDF: each "Figure N" / "Fig. N" caption is found, and the region above it, back to the text before it, is drawn
// at --dpi. LaTeX: each \includegraphics is followed to its file (PDF figures also drawn as SVG and PNG). Workspace:
// figure files are collected. Every output is listed in <out>/figures.json. --check compares the poster's images
// with that list. Poppler (pdftotext, pdftocairo) is needed only for PDF input.
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import { parseArgs, printJson, pdfPages, isInside, noLink } from "./lib.mjs";

const USAGE = `usage:
  node figures.mjs <paper.pdf | latex-folder | workspace-folder | image...> --out <dir> [--dpi 600] [--json]
  node figures.mjs <paper.pdf> --crop <page>:<x0>,<y0>,<x1>,<y1> [--name fig-3] --out <dir>
  node figures.mjs --check <poster.html> [--manifest <dir>/figures.json] [--json]`;
const args = parseArgs(process.argv.slice(2), ["out", "dpi", "manifest", "crop", "name"]);
if (args.has("help")) { console.log(USAGE); process.exit(0); }
const bad = (m) => { console.error(m); process.exit(2); };

const sha256 = (file) => createHash("sha256").update(readFileSync(file)).digest("hex");
const IMAGE_EXT = new Set([".png", ".jpg", ".jpeg", ".svg", ".pdf", ".gif", ".webp"]);
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "figure";

function imagePixels(file) {
  try {
    const b = readFileSync(file);
    if (b.toString("ascii", 1, 4) === "PNG") return [b.readUInt32BE(16), b.readUInt32BE(20)];
    if (b[0] === 0xff && b[1] === 0xd8) {
      for (let i = 2; i < b.length - 9;) {
        if (b[i] !== 0xff) { i++; continue; }
        const mk = b[i + 1], len = b.readUInt16BE(i + 2);
        if (mk >= 0xc0 && mk <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(mk)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
        i += 2 + len;
      }
    }
    if (/\.svg$/i.test(file)) {
      const t = b.toString("utf8", 0, 4000);
      const vb = t.match(/viewBox="[\d.\s-]*?([\d.]+)\s+([\d.]+)"/);
      if (vb) return [Math.round(+vb[1]), Math.round(+vb[2])];
    }
  } catch {}
  return null;
}

function needPoppler(tool) {
  try { execFileSync(tool, ["-v"], { stdio: "ignore" }); }
  catch (e) {
    if (e.code === "ENOENT") bad(`${tool} not found. PDF input needs Poppler: apt install poppler-utils (Linux), brew install poppler (macOS), or use a LaTeX folder or figure files instead.`);
  }
}
const run = (cmd, a) => execFileSync(cmd, a, { encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] });

/* ---------- --check ---------- */
if (args.has("check")) {
  const posterPath = args.positional[0];
  if (!posterPath || !existsSync(posterPath)) bad(USAGE);
  const html = readFileSync(posterPath, "utf8");
  const dir = dirname(resolve(posterPath));
  const manifestPath = resolve(args.get("manifest") || join(dir, "fig", "figures.json"));
  const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : null;
  const byFile = new Map();
  if (manifest) for (const f of manifest.figures || []) byFile.set(resolve(dirname(manifestPath), f.file), f);
  const items = [];
  // Images inside figure elements; logos and QR codes are the person's own marks, not the work's figures.
  const body = html.slice(html.search(/<body\b/i));
  for (const m of body.matchAll(/<figure\b[^>]*class="[^"]*\bfig\b[^"]*"[^>]*>([\s\S]*?)<\/figure>/gi)) {
    for (const im of m[1].matchAll(/<img\b[^>]*\bsrc="([^"]+)"/gi)) {
      const src = im[1];
      if (/^(data:|https?:)/i.test(src)) { items.push({ src, state: "FAIL", detail: "embedded or remote image: save it as a file and list it" }); continue; }
      const abs = resolve(dir, decodeURIComponent(src));
      if (!existsSync(abs)) { items.push({ src, state: "FAIL", detail: "file missing" }); continue; }
      const rec = byFile.get(abs);
      if (!rec) { items.push({ src, state: "FAIL", detail: `not listed in ${relative(dir, manifestPath)}` }); continue; }
      const now = sha256(abs);
      items.push(now === rec.sha256 ? { src, state: "PASS", detail: `matches ${rec.origin?.file || "its source"}${rec.origin?.page ? ` p.${rec.origin.page}` : ""}` } : { src, state: "FAIL", detail: "SHA-256 differs from figures.json: the file changed after it was extracted" });
    }
  }
  const failed = items.filter((i) => i.state === "FAIL");
  const state = !items.length ? "PASS" : !manifest ? "NOT_VERIFIED" : failed.length ? "FAIL" : "PASS";
  const detail = !items.length ? "no figures on the poster" : !manifest ? `no ${relative(dir, manifestPath)}: run figures.mjs on the source first` : failed.length ? `${failed.length} of ${items.length} figures fail: ${failed.map((f) => `${f.src} (${f.detail})`).join("; ")}` : `all ${items.length} figures match figures.json`;
  const out = { check: "figure-provenance", state, detail, manifest: manifest ? manifestPath : null, items };
  if (args.has("json")) printJson(out);
  else { console.log(`${state === "PASS" ? "✓" : state === "FAIL" ? "✗" : "?"} figure-provenance: ${detail}`); }
  process.exit(state === "FAIL" ? 1 : state === "NOT_VERIFIED" ? 3 : 0);
}

/* ---------- Extraction ---------- */
const inputs = args.positional;
if (!inputs.length || !args.get("out")) bad(USAGE);
for (const i of inputs) if (!existsSync(i)) bad(`no such file or folder: ${i}`);
const outDir = resolve(args.get("out"));
mkdirSync(outDir, { recursive: true });
const dpi = Math.max(72, Math.min(1200, parseInt(args.get("dpi") || "600", 10) || 600));
const figures = [];
const used = new Set();
// A name that is a symbolic link in the output folder is passed over: writing to it would write somewhere else.
const isLink = (n) => { try { return lstatSync(join(outDir, n)).isSymbolicLink(); } catch { return false; } };
const uniqueName = (base, ext) => { let n = `${base}${ext}`, k = 2; while (used.has(n) || isLink(n)) n = `${base}-${k++}${ext}`; used.add(n); return n; };
function record(file, kind, origin) {
  const abs = join(outDir, file);
  figures.push({ id: `F${figures.length + 1}`, file, sha256: sha256(abs), kind, pixels: imagePixels(abs), origin });
}

// Poppler's complaints about a PDF are kept, not thrown away: a crop drawn from a damaged page can come out blank.
const warnings = [];
function runPoppler(cmd, a, what) {
  const r = spawnSync(cmd, a, { encoding: "utf8", maxBuffer: 1 << 28 });
  if (r.status !== 0) { warnings.push(`${what}: ${cmd} failed: ${String(r.stderr || r.error?.message || "").trim().split("\n")[0]}`); return null; }
  // Font errors mean lettering can be missing from the picture, even though the command succeeded.
  const fontErrs = (r.stderr || "").split("\n").filter((l) => /error/i.test(l) && /font|language pack/i.test(l));
  if (fontErrs.length && !/trim probe/.test(what)) warnings.push(`${what}: ${fontErrs.length} font error(s) from Poppler (e.g. "${fontErrs[0].trim()}"): labels may be blank in this crop; open it, and install the missing fonts (poppler-data) or crop from another source`);
  return r.stdout;
}
function readPdfPages(pdf) {
  const xml = run("pdftotext", ["-bbox-layout", pdf, "-"]);
  return [...xml.matchAll(/<page width="([\d.]+)" height="([\d.]+)">([\s\S]*?)<\/page>/g)].map((pm, pi) => {
    const lines = [];
    for (const bm of pm[3].matchAll(/<block xMin="[\d.]+" yMin="[\d.]+" xMax="[\d.]+" yMax="[\d.]+">([\s\S]*?)<\/block>/g)) {
      const block = [];
      for (const lm of bm[1].matchAll(/<line xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([\s\S]*?)<\/line>/g)) {
        const words = [...lm[5].matchAll(/<word xMin="[\d.]+" yMin="([\d.]+)" xMax="[\d.]+" yMax="([\d.]+)">([^<]*)<\/word>/g)];
        const text = words.map((w) => w[3]).join(" ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
        block.push({ x0: +lm[1], y0: +lm[2], x1: +lm[3], y1: +lm[4], text, words: words.length, h: words.length ? words.reduce((t, w) => t + (+w[2] - +w[1]), 0) / words.length : 0 });
      }
      block.forEach((l, i) => { l.block = block; l.index = i; });
      lines.push(...block);
    }
    return { n: pi + 1, w: +pm[1], h: +pm[2], lines };
  });
}

// The content box inside a crop: rows and columns that hold anything darker than near-white, plus a margin.
function trimBox(pdf, page, box) {
  const r = 72, [X0, Y0, X1, Y1] = box;
  const tmp = join(outDir, `.trim-${process.pid}`);
  const ok = runPoppler("pdftoppm", ["-gray", "-r", String(r), "-singlefile", "-f", String(page), "-l", String(page), "-x", String(Math.round(X0)), "-y", String(Math.round(Y0)), "-W", String(Math.max(1, Math.round(X1 - X0))), "-H", String(Math.max(1, Math.round(Y1 - Y0))), pdf, tmp], "trim probe");
  const file = `${tmp}.pgm`;
  if (ok === null || !existsSync(file)) return null;
  let buf; try { buf = readFileSync(file); } finally { try { unlinkSync(file); } catch {} }
  const head = buf.toString("latin1", 0, 64).match(/^P5\s+(?:#.*\s+)*(\d+)\s+(\d+)\s+(\d+)\s/);
  if (!head) return null;
  const [w, h] = [+head[1], +head[2]], off = head[0].length;
  let minX = w, maxX = -1, minY = h, maxY = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (buf[off + y * w + x] < 235) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  if (maxX < 0) return null;
  // A thin strip of ink on the top or bottom edge, with blank rows between it and the picture, is the edge of a
  // neighbouring line of text (the tops of the caption's letters, the tails of the paragraph above): cut it off.
  const inked = (y) => { for (let x = 0; x < w; x++) if (buf[off + y * w + x] < 235) return true; return false; };
  let cut = false;
  for (const dir of [1, -1]) {
    const edge = dir === 1 ? minY : maxY;
    if (dir === 1 ? edge > 1 : edge < h - 2) continue; // the ink does not touch this edge of the box
    let run = 0; while (run < 8 && inked(edge + dir * run)) run++;
    if (run >= 8) continue;
    let gap = 0; while (gap < 40 && edge + dir * (run + gap) >= 0 && edge + dir * (run + gap) < h && !inked(edge + dir * (run + gap))) gap++;
    if (gap >= 2 && gap < 40) { if (dir === 1) minY = edge + run + gap; else maxY = edge - run - gap; cut = true; }
  }
  if (cut) { minX = w; maxX = -1; for (let y = minY; y <= maxY; y++) for (let x = 0; x < w; x++) if (buf[off + y * w + x] < 235) { if (x < minX) minX = x; if (x > maxX) maxX = x; } if (maxX < 0) return null; }
  const m = 4, nb = [X0 + Math.max(0, minX - m), Y0 + Math.max(0, minY - m), X0 + Math.min(w, maxX + 1 + m), Y0 + Math.min(h, maxY + 1 + m)];
  const saved = 1 - ((nb[2] - nb[0]) * (nb[3] - nb[1])) / ((X1 - X0) * (Y1 - Y0));
  if (cut) { nb[1] = Math.max(nb[1], Y0 + minY - (minY > 0 ? Math.min(m, 1) : 0)); nb[3] = Math.min(nb[3], Y0 + maxY + 1 + 1); }
  return cut || saved > 0.08 ? nb : null;
}

function cropPage(pdf, page, box, name, origin) {
  const [X0, Y0, X1, Y1] = box, k = dpi / 72;
  if (!(X1 - X0 >= 8 && Y1 - Y0 >= 8)) { warnings.push(`${name}.png (page ${page}): the region found is too small to draw; crop it by hand with --crop`); return false; }
  const out = runPoppler("pdftocairo", ["-png", "-r", String(dpi), "-singlefile", "-f", String(page), "-l", String(page),
    "-x", String(Math.round(X0 * k)), "-y", String(Math.round(Y0 * k)), "-W", String(Math.round((X1 - X0) * k)), "-H", String(Math.round((Y1 - Y0) * k)), pdf, join(outDir, name)], `${name}.png (page ${page})`);
  // A failed draw can leave an empty file behind; it is not a figure.
  if (out === null || !existsSync(join(outDir, `${name}.png`)) || statSync(join(outDir, `${name}.png`)).size === 0) { try { unlinkSync(join(outDir, `${name}.png`)); } catch {} return false; }
  // Trim white margins, found on a small grey render of the same box; redraw if they are worth removing.
  const trimmed = origin.manual ? null : trimBox(pdf, page, box);
  if (trimmed) {
    box = trimmed;
    const [T0, T1, T2, T3] = box;
    runPoppler("pdftocairo", ["-png", "-r", String(dpi), "-singlefile", "-f", String(page), "-l", String(page),
      "-x", String(Math.round(T0 * k)), "-y", String(Math.round(T1 * k)), "-W", String(Math.round((T2 - T0) * k)), "-H", String(Math.round((T3 - T1) * k)), pdf, join(outDir, name)], `${name}.png (page ${page}, trimmed)`);
  }
  used.add(`${name}.png`);
  record(`${name}.png`, origin.manual ? "pdf-crop-manual" : "pdf-crop", { file: basename(pdf), page, bbox_pt: box.map((v) => +v.toFixed(1)), dpi, ...origin });
  return true;
}

function fromPdf(pdf) {
  needPoppler("pdftotext"); needPoppler("pdftocairo"); needPoppler("pdftoppm");
  const pages = readPdfPages(pdf);
  // Running heads and page numbers sit at the same height on most pages; they are not part of any figure.
  if (pages.length >= 4) {
    const seen = new Map();
    for (const p of pages) for (const y of new Set(p.lines.filter((l) => l.y1 < p.h * 0.1 || l.y0 > p.h * 0.92).map((l) => Math.round(l.y0)))) seen.set(y, (seen.get(y) || 0) + 1);
    const fixed = new Set([...seen].filter(([, n]) => n >= pages.length * 0.5).map(([y]) => y));
    for (const p of pages) { p.headBottom = Math.max(0, ...p.lines.filter((l) => l.y1 < p.h * 0.1 && fixed.has(Math.round(l.y0))).map((l) => l.y1)); p.lines = p.lines.filter((l) => !fixed.has(Math.round(l.y0)) || (l.y1 >= p.h * 0.1 && l.y0 <= p.h * 0.92)); }
  }
  // Body text size from the pages before the references, so a long small-type appendix does not skew it.
  const refPage = pages.find((p) => p.n > 1 && p.lines.some((l) => /^\s*(references|bibliography)\s*$/i.test(l.text)))?.n || pages.length + 1;
  const mainPages = pages.filter((p) => p.n < refPage);
  const allH = (mainPages.length ? mainPages : pages).flatMap((p) => p.lines.filter((l) => l.words >= 6).map((l) => l.h)).sort((a, b) => a - b);
  const bodyH = allH[Math.floor(allH.length / 2)] || 10;
  const isBody = (l) => l.words >= 6 && Math.abs(l.h - bodyH) <= bodyH * 0.18;
  // The document's usual top margin, for figures that start at the top of a page.
  const bodyTops = pages.flatMap((p) => p.lines.filter(isBody).map((l) => l.y0)).sort((a, b) => a - b);
  const docTop = (bodyTops[Math.floor(bodyTops.length * 0.01)] ?? 58) - 8;
  const bodyLines = (mainPages.length ? mainPages : pages).flatMap((p) => p.lines.filter(isBody));
  const pct = (v, q) => v.sort((a, b) => a - b)[Math.min(v.length - 1, Math.floor(v.length * q))];
  const docLeft = bodyLines.length ? pct(bodyLines.map((l) => l.x0), 0.02) : Infinity, docRight = bodyLines.length ? pct(bodyLines.map((l) => l.x1), 0.98) : -Infinity;
  const candidates = new Map(); // figure number -> [{page, box, caption, textCover}]
  const mentioned = new Set();
  for (const p of pages) {
    for (const l of p.lines) for (const m of l.text.matchAll(/\b(?:Figure|Fig\.?)\s*(\d+)/gi)) if (p.n < refPage) mentioned.add(m[1]);
    const text = p.lines.filter(isBody);
    if (!text.length) continue;
    // A page whose text sits beside a column of figures is narrower than the document's text block.
    const left = Math.min(docLeft, ...text.map((l) => l.x0)), right = Math.max(docRight, ...text.map((l) => l.x1));
    const mid = (left + right) / 2, width = right - left;
    const twoCol = text.filter((l) => l.x1 < mid + 4 || l.x0 > mid - 4).length > text.length * 0.6;
    for (const cap of p.lines) {
      const m = cap.text.match(/^(?:Figure|Fig\.?)\s*(\d+)\s*[:.|]/i);
      if (!m) continue;
      // The caption runs on from its first line while the lines keep the same left edge.
      const capLines = [cap];
      for (const n of cap.block.slice(cap.index + 1)) { if (Math.abs(n.x0 - cap.x0) > 14) break; capLines.push(n); }
      const cx0 = Math.min(...capLines.map((l) => l.x0)), cx1 = Math.max(...capLines.map((l) => l.x1));
      const wide = cx1 - cx0 > width * 0.55 || (twoCol && cx0 < mid - 20 && cx1 > mid + 20);
      // A short centred caption still belongs to a figure as wide as its column. A short caption at one side
      // of a one-column page can also sit under a figure that text wraps around, so that narrower region is
      // tried as well and the one holding less running text wins.
      let regions = [wide || !twoCol ? [left, right] : cx1 <= mid + 6 ? [left, mid] : [mid, right]];
      if (!wide && !twoCol && (cx0 > left + width * 0.3 || cx1 < right - width * 0.3)) regions.push([Math.max(left, cx0 - 6), Math.min(right, cx1 + 6)]);
      // Two captions side by side (a figure beside a figure or a table): each keeps its own side.
      const beside = p.lines.filter((l) => l !== cap && !capLines.includes(l) && /^(?:Figure|Fig\.?|Table)\s*\d+\s*[:.|]/i.test(l.text) && Math.abs(l.y0 - cap.y0) < 60 && (l.x0 > cx1 || l.x1 < cx0 || l.block !== cap.block && (l.x0 > cx0 + 60 || l.x0 < cx0 - 60)));
      if (beside.length && !wide) {
        const lefts = beside.filter((l) => l.x0 < cx0).map((l) => Math.max(...l.block.filter((o) => Math.abs(o.x0 - l.x0) < 14).map((o) => o.x1)));
        const rights = beside.filter((l) => l.x0 > cx0).map((l) => l.x0);
        const a = lefts.length ? (Math.max(...lefts) + cx0) / 2 : left, b = rights.length ? (cx1 + Math.min(...rights)) / 2 : right;
        if (b - a > 60) regions = [[Math.max(left, a), Math.min(right, b)]];
      }
      const found = [];
      for (const [x0, x1] of regions) {
        const narrow = x1 - x0 < width * 0.7 && !twoCol;
        const overlapX = (l) => Math.min(l.x1, x1) - Math.max(l.x0, x0);
        // Running text reaches both edges of its column; the last line of a paragraph follows a line that does,
        // and its first line may be indented. Labels inside a figure do neither, however long they are.
        const reaches = (l) => l.x1 >= x1 - 10 && l.x0 <= x0 + 28;
        const sentenceLike = (l) => isBody(l) && !/^\(?[a-h]\)|\s\([a-h]\)\s/.test(l.text) && (l.text.match(/\b[a-z]{3,}\b/g) || []).length >= 4;
        const running = (l) => {
          // The short last line of a paragraph: body-sized, at the column's left edge, straight under a full line.
          const up = l.block[l.index - 1];
          if (!narrow && Math.abs(l.h - bodyH) <= bodyH * 0.18 && l.x0 <= x0 + 10 && up && isBody(up) && reaches(up) && l.y0 - up.y0 < bodyH * 2.2 && l.y0 > up.y0) return true;
          if (!sentenceLike(l)) return false;
          if (narrow) return overlapX(l) > (x1 - x0) * 0.5 && l.x1 - l.x0 > (x1 - x0) * 0.9;
          if (reaches(l)) return true;
          const prev = l.block[l.index - 1], next = l.block[l.index + 1];
          const near = (o) => o && Math.abs(o.y0 - l.y0) < bodyH * 2.2 && isBody(o) && reaches(o);
          if (l.x0 <= x0 + 28 && (near(prev) || near(next))) return true;
          // A justified block set in from the column edges, such as an abstract: three lines with the same two edges.
          return l.x1 - l.x0 > (x1 - x0) * 0.5 && l.block.filter((o) => isBody(o) && Math.abs(o.x0 - l.x0) < 3 && Math.abs(o.x1 - l.x1) < 3).length >= 3;
        };
        // A table is a stop only when the page has a table caption above this figure: rows of numbers with no
        // such caption are a heat map or a labelled chart, which belong to the figure.
        const tableCap = p.lines.filter((l) => /^Table\s*\d+\s*[:.|]/i.test(l.text) && l.y1 < cap.y0 && overlapX(l) > 0).sort((a, b) => b.y0 - a.y0)[0];
        const rowOf = (l) => p.lines.filter((o) => Math.abs((o.y0 + o.y1) / 2 - (l.y0 + l.y1) / 2) < 2.5 && Math.min(o.x1, x1) - Math.max(o.x0, x0) > 0).map((o) => o.text).join(" ");
        const tableRow = (l) => { if (!tableCap || l.y0 < tableCap.y0 || l.h < bodyH * 0.6) return false; const t = rowOf(l); return t.split(/\s+/).length >= 4 && (t.match(/(?<![\w.])-?\d+\.\d+(?![\w.])/g) || []).length >= 3; };
        const atLeft = (l) => l.x0 <= x0 + 10;
        // A numbered heading can come as two lines at one height: "3.3" and its title.
        const headingRow = (l) => {
          if (l.h < bodyH * 0.95) return false;
          const row = p.lines.filter((o) => Math.abs((o.y0 + o.y1) / 2 - (l.y0 + l.y1) / 2) < 2.5).sort((a, b) => a.x0 - b.x0);
          return row[0].x0 <= x0 + 10 && row.length <= 3 && /^\d+(\.\d+)*\.?\s+[A-Z]/.test(row.map((o) => o.text).join(" "));
        };
        const stop = (l) => l.y1 <= cap.y0 - 1 && !capLines.includes(l) && overlapX(l) > 0
          && (running(l) || tableRow(l) || l === tableCap || headingRow(l) || (isBody(l) && /https?:|www\.|github\.|project page/i.test(l.text) && atLeft(l))
            || (!narrow && atLeft(l) && overlapX(l) > (x1 - x0) * 0.3 && ((l.h >= bodyH * 1.15 && l.words >= 2 && /^(\d+(\.\d+)*\s+)?[A-Z]/.test(l.text) && !l.block.some((o) => o !== l && o.h < bodyH * 0.9)) || /^(abstract|\d+(\.\d+)*\s+[A-Z])/i.test(l.text) && l.h >= bodyH * 0.98))
            // Another figure's caption above this one ends this figure's room.
            || (/^(?:Figure|Fig\.?)\s*\d+\s*[:.|]/i.test(l.text) && l !== cap));
        const stops = p.lines.filter(stop).sort((a, b) => b.y1 - a.y1);
        let above = stops[0];
        // A caption above runs on for several lines: start below its last line.
        if (above && /^(?:Figure|Fig\.?|Table)\s*\d+\s*[:.|]/i.test(above.text)) {
          // Its later lines may be centred, so they are followed by their spacing, not their left edge.
          for (const n of above.block.slice(above.index + 1)) { if (n.y0 - above.y1 > bodyH * 0.9 || n.y1 > cap.y0 - 36 || n.h > bodyH * 1.2) break; above = n; }
        }
        const y0 = above ? above.y1 + 2 : Math.max(p.headBottom ? p.headBottom + 2 : 0, Math.min(docTop, ...p.lines.filter((l) => l.y1 <= cap.y0 && overlapX(l) > 0 && l.y0 > docTop - 30).map((l) => l.y0 - 4)));
        const y1 = cap.y0 - 2;
        if (y1 - y0 < 36) continue;
        // How much of the region is running text: a real figure has little; an in-text "Figure 2." has a lot.
        const area = (x1 - x0) * (y1 - y0);
        const covered = text.filter((l) => l.y0 >= y0 && l.y1 <= y1 && l.x0 >= x0 - 2 && l.x1 <= x1 + 2 && sentenceLike(l) && (l.x1 - l.x0) > (x1 - x0) * 0.25).reduce((t, l) => t + (l.x1 - l.x0) * (l.y1 - l.y0), 0);
        // A wrap figure can be wider than its caption: it runs from the text beside it to the edge of the text block.
        let fx0 = x0, fx1 = x1;
        if (narrow) {
          const beside = text.filter((l) => l.y1 > y0 && l.y0 < y1);
          fx0 = Math.min(x0, Math.max(left, ...beside.filter((l) => l.x1 <= cx0 + 2).map((l) => l.x1 + 4)));
          fx1 = Math.max(x1, Math.min(right, ...beside.filter((l) => l.x0 >= cx1 - 2).map((l) => l.x0 - 4)));
        }
        const pad = 3, X = Math.max(0, fx0 - pad), X1 = Math.min(p.w, fx1 + pad);
        found.push({ page: p.n, box: [X, y0, X1, y1], caption: capLines.map((l) => l.text).join(" ").slice(0, 300), textCover: covered / area, narrow });
      }
      if (!found.length) continue;
      // The full-width region unless running text fills part of it and the narrower one is clean.
      const pick = found.length > 1 && found[0].textCover > 0.12 && found[1].textCover < found[0].textCover ? found[1] : found[0];
      const list = candidates.get(m[1]) || [];
      list.push(pick);
      candidates.set(m[1], list);
    }
  }
  const got = new Set();
  for (const [num, list] of [...candidates].sort((a, b) => +a[0] - +b[0])) {
    const best = list.sort((a, b) => a.textCover - b.textCover)[0];
    if (best.textCover > 0.35) continue; // mostly text: an in-text mention, not a figure
    const name = uniqueName(`figure-${num}`, "");
    if (cropPage(pdf, best.page, best.box, name, { caption: best.caption, number: +num })) got.add(num);
  }
  const lost = [...mentioned].filter((n) => !got.has(n)).sort((a, b) => a - b);
  if (lost.length) warnings.push(`${basename(pdf)}: Figure ${lost.join(", ")} mentioned in the text but not extracted (a wrap figure, a caption in an odd place, or a figure that is all text). Crop it by hand: --crop <page>:<x0>,<y0>,<x1>,<y1> in PDF points`);
}

// A hand-made crop, recorded with the same provenance as an automatic one.
function manualCrop(pdf, spec, name) {
  const m = String(spec).match(/^(\d+):([\d.]+),([\d.]+),([\d.]+),([\d.]+)$/);
  if (!m) bad("--crop takes <page>:<x0>,<y0>,<x1>,<y1> in PDF points from the top-left, e.g. 4:72,90,540,380");
  const [page, ...box] = m.slice(1).map(Number);
  if (!(box[2] > box[0] && box[3] > box[1])) bad("--crop: x1 must exceed x0 and y1 must exceed y0");
  if (!cropPage(pdf, page, box, uniqueName(slug(name || `page-${page}-crop`), ""), { manual: true })) bad(`could not crop page ${page}: ${warnings.at(-1) || "unknown error"}`);
}

function texFiles(dir) {
  const out = [];
  const walk = (d) => { for (const n of readdirSync(d)) { if (n.startsWith(".") || n === "node_modules") continue; const p = join(d, n); if (lstatSync(p).isSymbolicLink()) continue; statSync(p).isDirectory() ? walk(p) : /\.tex$/i.test(n) && out.push(p); } };
  walk(dir); return out;
}

function fromLatex(dir) {
  const files = texFiles(dir);
  const graphicsPaths = [];
  for (const f of files) for (const m of readFileSync(f, "utf8").matchAll(/\\graphicspath\{((?:\{[^}]*\})+)\}/g)) graphicsPaths.push(...[...m[1].matchAll(/\{([^}]*)\}/g)].map((x) => x[1]));
  const done = new Map();
  for (const f of files) {
    const src = readFileSync(f, "utf8").replace(/(^|[^\\])%.*$/gm, "$1");
    const envs = [...src.matchAll(/\\begin\{(figure\*?|wrapfigure|subfigure|SCfigure)\}([\s\S]*?)\\end\{\1\}/g)].map((m) => ({ from: m.index, to: m.index + m[0].length, body: m[2] }));
    for (const m of src.matchAll(/\\includegraphics\s*(?:\[[^\]]*\])?\s*\{([^}]+)\}/g)) {
      const ref = m[1].trim();
      const env = envs.find((e) => m.index >= e.from && m.index < e.to);
      let file = null;
      for (const base of [dirname(f), dir, ...graphicsPaths.map((g) => resolve(dir, g)), ...graphicsPaths.map((g) => resolve(dirname(f), g))]) {
        for (const ext of ["", ".pdf", ".png", ".jpg", ".jpeg", ".eps", ".svg"]) { const p = resolve(base, ref + ext); if (existsSync(p) && statSync(p).isFile()) { file = p; break; } }
        if (file) break;
      }
      const line = src.slice(0, m.index).split("\n").length;
      const origin = { file: relative(dir, f), line, include: ref };
      if (env) {
        origin.label = env.body.match(/\\label\{([^}]+)\}/)?.[1];
        const cap = env.body.match(/\\caption(?:\[[^\]]*\])?\{((?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*)\}/)?.[1];
        if (cap) origin.caption = cap.replace(/\\[a-zA-Z]+\*?(\[[^\]]*\])?/g, "").replace(/[{}~]/g, " ").replace(/\s+/g, " ").trim().slice(0, 300);
      }
      if (!file) { figures.push({ id: `F${figures.length + 1}`, file: null, missing: true, origin }); continue; }
      if (done.has(file)) continue;
      done.set(file, true);
      // As in a workspace scan, a file outside the folder the person named is not copied.
      if (!isInside(dir, file)) { figures.push({ id: `F${figures.length + 1}`, file: null, missing: true, origin: { ...origin, note: "outside the LaTeX folder; run again on the folder that holds both" } }); continue; }
      origin.source = relative(dir, file);
      const ext = extname(file).toLowerCase(), base = slug(basename(file, ext));
      if (ext === ".pdf") {
        needPoppler("pdftocairo");
        const svg = uniqueName(base, ".svg"), png = uniqueName(base, ".png");
        run("pdftocairo", ["-svg", "-f", "1", "-l", "1", file, join(outDir, svg)]);
        run("pdftocairo", ["-png", "-r", String(dpi), "-singlefile", "-f", "1", "-l", "1", file, join(outDir, png.replace(/\.png$/, ""))]);
        record(svg, "latex-vector", origin);
        record(png, "latex-vector-raster", { ...origin, dpi });
      } else if ([".png", ".jpg", ".jpeg", ".svg"].includes(ext)) {
        const name = uniqueName(base, ext);
        copyFileSync(file, join(outDir, name));
        record(name, "latex-file", origin);
      } else {
        figures.push({ id: `F${figures.length + 1}`, file: null, missing: true, origin: { ...origin, note: `${ext} is not converted; export it as PDF or SVG` } });
      }
    }
  }
}

function fromWorkspace(dir) {
  const walk = (d) => {
    for (const n of readdirSync(d).sort()) {
      if (n.startsWith(".") || ["node_modules", "__pycache__", "venv", ".venv", "dist", "build"].includes(n)) continue;
      const p = join(d, n);
      if (resolve(p) === outDir) continue;
      if (lstatSync(p).isSymbolicLink()) continue; // links could lead outside the folder
      if (statSync(p).isDirectory()) { walk(p); continue; }
      const ext = extname(n).toLowerCase();
      if (!IMAGE_EXT.has(ext) || statSync(p).size < 2048) continue;
      if (ext === ".pdf") {
        // A one-page PDF is a figure saved as a vector file: a browser cannot show it, so it is drawn as SVG and
        // PNG, as a LaTeX figure is. A longer PDF is a document; its figures are cropped by running this
        // script on that file.
        // Poppler counts the pages; the file's own page objects are read when it is not there to ask.
        let pages = 0;
        const info = spawnSync("pdfinfo", [p], { encoding: "utf8" });
        if (info.status === 0) pages = +(info.stdout.match(/^Pages:\s*(\d+)/m) || [])[1] || 0;
        else { try { pages = pdfPages(p).count; } catch {} }
        if (pages !== 1) { warnings.push(`${relative(dir, p)}: ${pages ? `a ${pages}-page PDF` : "a PDF whose pages could not be counted"} is taken for a document, not a figure, and was left out. To take figures from it: figures.mjs ${relative(dir, p)} --out <dir>`); continue; }
        needPoppler("pdftocairo");
        const base = slug(relative(dir, p).replace(/\.[^.]+$/, "")), svg = uniqueName(base, ".svg"), png = uniqueName(base, ".png");
        const okSvg = runPoppler("pdftocairo", ["-svg", "-f", "1", "-l", "1", p, join(outDir, svg)], svg) !== null && existsSync(join(outDir, svg));
        const okPng = runPoppler("pdftocairo", ["-png", "-r", String(dpi), "-singlefile", "-f", "1", "-l", "1", p, join(outDir, png.replace(/\.png$/, ""))], png) !== null && existsSync(join(outDir, png));
        if (okSvg) record(svg, "workspace-vector", { file: relative(dir, p) });
        if (okPng) record(png, "workspace-vector-raster", { file: relative(dir, p), dpi });
        continue;
      }
      const name = uniqueName(slug(relative(dir, p).replace(/\.[^.]+$/, "")), ext);
      copyFileSync(p, join(outDir, name));
      record(name, "workspace-file", { file: relative(dir, p) });
    }
  };
  walk(dir);
}

if (args.get("crop")) {
  if (inputs.length !== 1 || !/\.pdf$/i.test(inputs[0])) bad("--crop needs exactly one PDF");
  needPoppler("pdftocairo");
  manualCrop(resolve(inputs[0]), args.get("crop"), args.get("name"));
} else for (const input of inputs) {
  const abs = resolve(input);
  if (statSync(abs).isDirectory()) (texFiles(abs).length ? fromLatex : fromWorkspace)(abs);
  else if (/\.pdf$/i.test(abs)) fromPdf(abs);
  else if (IMAGE_EXT.has(extname(abs).toLowerCase()) && !isInside(dirname(abs), abs)) bad(`${input} is a link to a file outside its folder: name that file itself if it is the figure`);
  else if (IMAGE_EXT.has(extname(abs).toLowerCase())) { const name = uniqueName(slug(basename(abs, extname(abs))), extname(abs).toLowerCase()); copyFileSync(abs, join(outDir, name)); record(name, "file", { file: basename(abs) }); }
  else bad(`not a PDF, folder or image: ${input}`);
}

// Merge with an earlier figures.json in the same folder: a rerun or a hand crop never erases other records.
const manifestPath = join(outDir, "figures.json");
let earlier = null; try { earlier = JSON.parse(readFileSync(manifestPath, "utf8")); } catch {}
const fresh = new Set(figures.map((f) => f.file).filter(Boolean));
const kept = (earlier?.figures || []).filter((f) => f.file && !fresh.has(f.file) && existsSync(join(outDir, f.file)));
const allFigures = [...kept, ...figures].map((f, i) => ({ ...f, id: `F${i + 1}` }));
// Input paths are stored relative to the output folder, so a shared poster folder does not reveal where
// the author keeps their files.
const newInputs = inputs.map((i) => ({ path: relative(outDir, resolve(i)).split("\\").join("/"), sha256: statSync(i).isFile() ? sha256(i) : null }));
const manifest = { version: 1, created: new Date().toISOString(), inputs: [...(earlier?.inputs || []).filter((x) => !newInputs.some((n) => n.path === x.path)), ...newInputs], dpi, figures: allFigures, warnings };
writeFileSync(noLink(manifestPath), JSON.stringify(manifest, null, 2));
if (args.has("json")) printJson(manifest);
else {
  for (const f of figures) {
    if (f.missing) { console.log(`✗ ${f.origin.file}:${f.origin.line} ${f.origin.include}: ${f.origin.note || "file not found"}`); continue; }
    const where = f.origin.page ? `page ${f.origin.page}` : f.origin.source || f.origin.file;
    console.log(`✓ ${f.file} ← ${where}${f.pixels ? ` · ${f.pixels.join("×")} px` : ""}${f.origin.caption ? ` · ${f.origin.caption.slice(0, 80)}` : ""}`);
  }
  for (const w of warnings) console.log(`! ${w}`);
  console.log(`${figures.filter((f) => !f.missing).length} figure files in ${relative(process.cwd(), outDir) || "."}/ (list: figures.json). Open each crop before using it: a crop is a guess at where a figure starts.`);
}
