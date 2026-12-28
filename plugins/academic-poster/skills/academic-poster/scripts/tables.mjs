// Takes each table of a paper PDF out on its own, cell by cell, as text that claims.json can cite.
//
//   node tables.mjs <paper.pdf> [--out tables.txt] [--json]
//
// `pdftotext -layout` on a whole page runs a table's rows into the text beside it, and separates tight columns
// by a single space, so a value cannot be pinned to its column. Here every "Table N" caption is found, the rows
// next to it are read from their positions on the page, and each row is written with " | " between cells:
//
//   ## Table 2 (page 7): Results on the held-out set.
//   Method | Acc@1 | Acc@5 | F1
//   Ours | 0.907 | 0.660 | 4.639
//
// A cell the table leaves empty is written "–", so the n-th cell of every row is the n-th column, and a claim
// can pin its value with "cell": n.
//
// A table is a guess at where its rows start and end: open the file and compare it with the paper before
// citing a row. Exit: 0 tables written · 1 none found · 2 usage error · 3 Poppler missing.
import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { parseArgs, printJson, noLink } from "./lib.mjs";

const USAGE = "usage: node tables.mjs <paper.pdf> [--out tables.txt] [--json]";
const args = parseArgs(process.argv.slice(2), ["out"]);
if (args.has("help")) { console.log(USAGE); process.exit(0); }
const pdf = args.positional[0] && resolve(args.positional[0]);
if (!pdf || !/\.pdf$/i.test(pdf) || !existsSync(pdf)) { console.error(USAGE); process.exit(2); }
let xml;
try { xml = execFileSync("pdftotext", ["-bbox-layout", pdf, "-"], { encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] }); }
catch { console.error("tables.mjs needs Poppler (pdftotext). Install it, or copy the table's rows into a text file by hand."); process.exit(3); }

const unesc = (s) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const pages = [...xml.matchAll(/<page width="([\d.]+)" height="([\d.]+)">([\s\S]*?)<\/page>/g)].map((pm, pi) => {
  const words = [...pm[3].matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<\/word>/g)]
    .map((w) => ({ x0: +w[1], y0: +w[2], x1: +w[3], y1: +w[4], text: unesc(w[5]) })).filter((w) => w.text.trim());
  // Rows: words whose vertical centres agree.
  const rows = [];
  for (const w of words.slice().sort((a, b) => (a.y0 + a.y1) - (b.y0 + b.y1))) {
    const c = (w.y0 + w.y1) / 2, r = rows.find((r) => Math.abs(r.c - c) < Math.max(2, (w.y1 - w.y0) * 0.35));
    if (r) { r.words.push(w); r.c = (r.c * (r.words.length - 1) + c) / r.words.length; } else rows.push({ c, words: [w] });
  }
  for (const r of rows) {
    r.words.sort((a, b) => a.x0 - b.x0);
    r.x0 = r.words[0].x0; r.x1 = Math.max(...r.words.map((w) => w.x1)); r.y0 = Math.min(...r.words.map((w) => w.y0)); r.y1 = Math.max(...r.words.map((w) => w.y1));
    r.h = r.words.reduce((t, w) => t + (w.y1 - w.y0), 0) / r.words.length;
    r.text = r.words.map((w) => w.text).join(" ");
  }
  rows.sort((a, b) => a.c - b.c);
  return { n: pi + 1, w: +pm[1], h: +pm[2], rows };
});

// Cells of a row within an x-range: a gap wider than half the letter height starts a new cell.
function cellsOf(row, x0, x1) {
  const ws = row.words.filter((w) => w.x1 > x0 - 1 && w.x0 < x1 + 1);
  const cells = [];
  for (const w of ws) {
    const last = cells[cells.length - 1];
    if (last && w.x0 - last.x1 <= Math.max(3.2, row.h * 0.5)) { last.text += " " + w.text; last.x1 = w.x1; }
    else cells.push({ text: w.text, x0: w.x0, x1: w.x1 });
  }
  // "2 / 0", "81.5 ± 1.0", "0.91 (0.03)": one value written in parts with wide spaces is one cell.
  for (let i = 1; i < cells.length; i++) {
    const a = cells[i - 1], b = cells[i], near = b.x0 - a.x1 <= row.h * 1.4;
    if (near && (/^[\/±]/.test(b.text) || /[\/±]$/.test(a.text) || (/^\(.*\)$/.test(b.text) && /\d$/.test(a.text)))) { a.text += " " + b.text; a.x1 = b.x1; cells.splice(i, 1); i--; }
  }
  return cells;
}
const NUM = /(?<![\w.])[-−+]?\d[\d,]*(?:\.\d+)?%?(?![\w])/g;
const CAP = /^Table\s+(\d+)\s*[:.|]/i, ANYCAP = /^(?:Table|Figure|Fig\.?)\s*\d+\s*[:.|]/i;

const tables = [], seen = new Set(), found = [], mixed = [];
for (const p of pages) {
  const bodyH = (() => { const hs = p.rows.filter((r) => r.words.length >= 6).map((r) => r.h).sort((a, b) => a - b); return hs[Math.floor(hs.length / 2)] || 10; })();
  const left = Math.min(...p.rows.map((r) => r.x0)), right = Math.max(...p.rows.map((r) => r.x1));
  for (let i = 0; i < p.rows.length; i++) {
    const cap = p.rows[i]; const m = cap.text.match(CAP);
    if (!m) continue;
    // The caption runs on while the rows stay close and start at the same left edge or are centred under it.
    let capEnd = i;
    while (p.rows[capEnd + 1] && p.rows[capEnd + 1].y0 - p.rows[capEnd].y1 < bodyH * 0.9 && p.rows[capEnd + 1].x0 >= cap.x0 - 30 && p.rows[capEnd + 1].x1 <= Math.max(cap.x1, right) + 2 && !ANYCAP.test(p.rows[capEnd + 1].text) && cellsOf(p.rows[capEnd + 1], left, right).length <= 2) capEnd++;
    const caption = p.rows.slice(i, capEnd + 1).map((r) => r.text).join(" ");
    const capX0 = Math.min(...p.rows.slice(i, capEnd + 1).map((r) => r.x0)), capX1 = Math.max(...p.rows.slice(i, capEnd + 1).map((r) => r.x1));
    // A row of the table: several cells, or a line under one that has several (a wrapped header or a group label).
    const tabular = (r, x0, x1) => { const c = cellsOf(r, x0, x1); return c.length >= 3 || (c.length === 2 && (r.text.match(NUM) || []).length >= 1); };
    // The table sits under its caption or over it: take the side whose next rows look like a table.
    const take = (dir) => {
      const out = [], skipped = []; let k = dir > 0 ? capEnd + 1 : i - 1, prev = dir > 0 ? p.rows[capEnd] : cap, misses = 0;
      // The table's width: the caption's column, widened to the rows found.
      let x0 = capX0 - 40, x1 = capX1 + 40;
      for (; k >= 0 && k < p.rows.length; k += dir) {
        const r = p.rows[k];
        if (r.x1 < x0 - 60 || r.x0 > x1 + 60) continue; // another column of the page
        const gap = dir > 0 ? r.y0 - prev.y1 : prev.y0 - r.y1;
        if (gap > bodyH * (out.length ? 2.6 : 4)) break;
        if (ANYCAP.test(r.text)) break;
        const sentence = r.words.length >= 9 && (r.text.match(/\b[a-z]{3,}\b/g) || []).length >= 6 && cellsOf(r, x0 - 60, x1 + 60).length <= 2;
        if (sentence) { if (out.length) break; if (++misses > 1) break; prev = r; continue; }
        if (!tabular(r, x0 - 60, x1 + 60) && !out.length) { if (++misses > 2) break; skipped.push(r); prev = r; continue; }
        out.push(r); prev = r; x0 = Math.min(x0, r.x0); x1 = Math.max(x1, r.x1);
      }
      // A header passed over while the table's width was still the caption's: it is a row once the width is known.
      const head = skipped.filter((r) => tabular(r, x0, x1) && r.x0 >= x0 - 2 && r.x1 <= x1 + 2);
      const all = [...head, ...out];
      return { rows: (dir > 0 ? all : all.reverse()).sort((a, b) => a.c - b.c), x0, x1 };
    };
    const score = (t) => t.rows.filter((r) => tabular(r, t.x0, t.x1)).length;
    const below = take(1), above = take(-1);
    found.push({ p, number: m[1], caption, tabular, below, above, sBelow: score(below), sAbove: score(above) });
  }
}
// A paper puts every caption on the same side of its table. Deciding table by table would hand a caption the
// larger table next to it, which between two tables is the wrong one: the side is settled once, from the
// captions that have rows on one side only, and a caption with no table on that side is left out, not guessed.
const votes = found.reduce((v, f) => v + (f.sBelow >= 2 && f.sAbove < 2 ? 1 : f.sAbove >= 2 && f.sBelow < 2 ? -1 : 0), 0);
const side = votes < 0 ? "above" : "below";
for (const f of found) {
  if (seen.has(f.number)) continue;
  const best = f[side], { p, tabular } = f, caption = f.caption, m = [null, f.number];
  if ((side === "below" ? f.sBelow : f.sAbove) < 2) continue;
  {
    // Trailing lines that are not table rows (a note under the table) are dropped.
    while (best.rows.length && !tabular(best.rows[best.rows.length - 1], best.x0, best.x1) && best.rows[best.rows.length - 1].words.length >= 6) best.rows.pop();
    // Columns: taken from the rows with the usual number of cells, so that a row with a cell missing (a header
    // with an empty corner, a row with a blank) keeps its values under the right columns.
    const cellRows = best.rows.map((r) => cellsOf(r, best.x0, best.x1));
    const counts = new Map(); for (const c of cellRows) counts.set(c.length, (counts.get(c.length) || 0) + 1);
    // The table's width in cells: the largest count that a fifth of the rows have. Rows with a blank have fewer.
    const usual = Math.max(0, ...[...counts].filter(([n, k]) => n >= 2 && k >= Math.max(1, cellRows.length * 0.2)).map(([n]) => n));
    const model = cellRows.filter((c) => c.length === usual);
    const cols = Array.from({ length: usual }, (_, k) => ({ x0: Math.min(...model.map((c) => c[k].x0)), x1: Math.max(...model.map((c) => c[k].x1)) }));
    const rows = cellRows.map((cells) => {
      if (!usual || cells.length === usual) return cells.map((c) => c.text);
      const out = Array(usual).fill("");
      for (const c of cells) {
        // The column this cell overlaps most; failing any overlap, the nearest.
        let k = -1, bestOv = 0;
        cols.forEach((col, j) => { const ov = Math.min(c.x1, col.x1) - Math.max(c.x0, col.x0); if (ov > bestOv) { bestOv = ov; k = j; } });
        if (k < 0) k = cols.reduce((bj, col, j) => (Math.abs((col.x0 + col.x1) / 2 - (c.x0 + c.x1) / 2) < Math.abs((cols[bj].x0 + cols[bj].x1) / 2 - (c.x0 + c.x1) / 2) ? j : bj), 0);
        out[k] = out[k] ? `${out[k]} ${c.text}` : c.text;
      }
      // An empty cell is written as a dash, so that a value's position in its row is its column.
      return out.map((c) => c || "–");
    });
    // Running text on the same lines (a table set beside a paragraph) comes out as a long cell at a row's edge.
    // Such rows cannot be trusted cell by cell, so the table is named as not taken out.
    const wordy = (c) => c && c.split(/\s+/).length >= 4 && !/\d/.test(c) && c.split(/\s+/).filter((x) => /^[a-z][a-z,.;:-]*$/.test(x)).length >= 3;
    if (rows.filter((r) => wordy(r[0]) || wordy(r[r.length - 1])).length >= Math.max(2, rows.length * 0.25)) { mixed.push(+m[1]); seen.add(m[1]); continue; }
    seen.add(m[1]);
    tables.push({ number: +m[1], page: p.n, caption: caption.slice(0, 300), bbox_pt: [best.x0, Math.min(...best.rows.map((r) => r.y0)), best.x1, Math.max(...best.rows.map((r) => r.y1))].map((v) => +v.toFixed(1)), rows });
  }
}
tables.sort((a, b) => a.number - b.number);
const mentioned = new Set(); for (const p of pages) for (const r of p.rows) for (const m of r.text.matchAll(/\bTable\s+(\d+)/g)) mentioned.add(+m[1]);
const missing = [...new Set([...mentioned, ...found.map((f) => +f.number)])].filter((n) => !tables.some((t) => t.number === n)).sort((a, b) => a - b);
const text = tables.map((t) => `## ${t.caption.replace(/\s+/g, " ")} (page ${t.page})\n${t.rows.map((r) => r.join(" | ")).join("\n")}\n`).join("\n");
const outPath = args.get("out") ? resolve(args.get("out")) : null;
if (outPath && tables.length) writeFileSync(noLink(outPath), `Tables of ${basename(pdf)}, one row a line, cells separated by " | ". Compare each with the paper before citing it.\n\n${text}`);
if (args.has("json")) printJson({ file: basename(pdf), out: outPath, captionSide: side === "below" ? "above the table" : "below the table", tables, missing, besideText: mixed });
else {
  for (const t of tables) console.log(`✓ Table ${t.number} ← page ${t.page} · ${t.rows.length} rows · ${t.caption.slice(0, 70)}`);
  if (missing.length) console.log(`! Table ${missing.join(", ")} not taken out (${mixed.length ? `Table ${mixed.join(", ")} shares its lines with running text; ` : ""}otherwise an image of a table, two tables side by side, or a caption in an odd place): copy the rows you need by hand.`);
  if (outPath && tables.length) console.log(`→ ${outPath}. Compare each table with the paper before citing a row.`);
  else if (!outPath) console.log(text);
}
process.exit(tables.length ? 0 : 1);
