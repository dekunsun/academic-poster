#!/usr/bin/env node
// Platform-neutral checks of a delivered out/ folder. No browser is needed.
//
//   node graders/artifact.mjs --out <dir> [--board A0-portrait] [--json]
//
// It reads <dir>/poster.html and <dir>/poster.pdf and reports
//   { checks: { <name>: { state: "PASS" | "FAIL" | "NOT_VERIFIED", detail } }, metrics }
// The PDF checks beyond "is it a PDF" use Poppler (pdfinfo, pdffonts, pdftotext) when it is on PATH; without it
// they are NOT_VERIFIED and their metrics are null. Exit code: 0 no FAIL, 1 a FAIL, 2 usage error.
import { htmlToBlocks } from "./lib/text.mjs";
import { execFileSync } from "node:child_process";
import { existsSync, openSync, readSync, closeSync, readFileSync, statSync } from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";

/* ---------- Boards ---------- */
const SERIES = { A0: [841, 1189], A1: [594, 841], A2: [420, 594], A3: [297, 420] };
const UNIT_MM = { mm: 1, cm: 10, in: 25.4 };
// "A0-portrait", "A1-landscape", "A0" (portrait), "36x48in", "48x36in", "24x36in", "700x1000mm",
// "700x1000mm-landscape" (the two sides are put in the order the orientation asks for).
// Returns { name, mm: [w, h], unit, orientation, skillName }, where skillName is the spelling the Academic
// Poster skill takes for --size; or null.
export function parseBoard(name) {
  const raw = String(name ?? "").trim();
  const m = raw.match(/^(.*?)(?:[-_ ](portrait|landscape))?$/i);
  const base = m[1].replace(/\s+/g, "").replace(/[×X]/g, "x"), orient = m[2]?.toLowerCase() || null;
  let mm, unit = "mm", sides = null;
  const key = base.toUpperCase();
  if (SERIES[key]) mm = SERIES[key].slice();
  else {
    const d = base.match(/^(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)(mm|cm|in)$/i);
    if (!d) return null;
    unit = d[3].toLowerCase(); sides = [+d[1], +d[2]];
    mm = sides.map((v) => v * UNIT_MM[unit]);
    if (!(mm[0] >= 100 && mm[1] >= 100 && mm[0] <= 5000 && mm[1] <= 5000)) return null;
  }
  const swap = (orient === "landscape" && mm[0] < mm[1]) || (orient === "portrait" && mm[0] > mm[1]);
  if (swap) { mm.reverse(); if (sides) sides.reverse(); }
  const orientation = mm[0] > mm[1] ? "landscape" : mm[0] < mm[1] ? "portrait" : "square";
  const skillName = SERIES[key] ? `${key}-${orientation}` : `${sides[0]}x${sides[1]}${unit}`;
  return { name: raw, mm, unit, orientation, skillName };
}

/* ---------- HTML ---------- */
const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const CONTAINER = /^(div|section|article|main|table|ul|ol|figure|header|footer|span|a)$/;
const DROP = new Set(["script", "style", "template", "noscript"]);
const ENT = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", times: "×", minus: "−", ndash: "–", mdash: "—", plusmn: "±", le: "≤", ge: "≥", deg: "°", micro: "µ", middot: "·", hellip: "…", thinsp: " ", ensp: " ", emsp: " " };
export const decodeEntities = (s) => String(s)
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&([a-z]+);/gi, (all, n) => ENT[n] ?? ENT[n.toLowerCase()] ?? all);

// A small tolerant reader: elements, attributes, text. Script, style and template content and comments are
// dropped. `unbalanced` counts end tags with no open element and container elements never closed.
export function parseHtml(src) {
  const root = { tag: "#root", attrs: {}, children: [], parent: null };
  let cur = root, unbalanced = 0, elements = 0;
  const re = /<!--[\s\S]*?-->|<!doctype[^>]*>|<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>|<\/?([a-zA-Z][\w:-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*\/?>|([^<]+|<)/gi;
  for (const m of src.matchAll(re)) {
    if (m[1] || /^<!/.test(m[0])) continue;
    if (m[4] !== undefined) { cur.children.push({ text: m[4] }); continue; }
    const tag = m[2].toLowerCase();
    if (m[0].startsWith("</")) {
      let n = cur, skipped = 0;
      while (n && n.tag !== tag) { if (CONTAINER.test(n.tag)) skipped++; n = n.parent; }
      if (n && n.parent) { cur = n.parent; unbalanced += skipped; } else unbalanced++;
      continue;
    }
    const attrs = {};
    for (const a of (m[3] || "").matchAll(/([^\s=>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) attrs[a[1].toLowerCase()] = decodeEntities(a[2] ?? a[3] ?? a[4] ?? "");
    // An open <p> or <li> ends where the next block starts, as in HTML.
    if (/^(p|li|div|section|ul|ol|table|h[1-6]|figure|header|footer|main|article|blockquote)$/.test(tag) && cur.tag === "p") cur = cur.parent;
    if (tag === "li" && cur.tag === "li") cur = cur.parent;
    if ((tag === "td" || tag === "th") && (cur.tag === "td" || cur.tag === "th")) cur = cur.parent;
    if (tag === "tr" && cur.tag === "tr") cur = cur.parent;
    const el = { tag, attrs, children: [], parent: cur };
    cur.children.push(el); elements++;
    if (!VOID.has(tag) && !m[0].endsWith("/>")) cur = el;
  }
  for (let n = cur; n && n !== root; n = n.parent) if (CONTAINER.test(n.tag)) unbalanced++;
  return { root, unbalanced, elements };
}
function* walk(n) { yield n; for (const c of n.children || []) if (c.tag) yield* walk(c); }
const hidden = (n) => n.attrs && ("hidden" in n.attrs || n.attrs["aria-hidden"] === "true");
const textOf = (n) => n.text !== undefined ? decodeEntities(n.text) : hidden(n) || DROP.has(n.tag) || n.tag === "svg" ? "" : n.children.map(textOf).join(n.tag === "br" ? " " : "") + (/^(p|li|td|th|div|br|h[1-6]|figcaption|dt|dd)$/.test(n.tag) ? " " : "");

// Normalized text, as SPEC.md section 5 defines it.
export const normalize = (s) => String(s).normalize("NFKC")
  .replace(/[–—−‒﹣－]/g, "-").replace(/[∼～≈≃]/g, "~").replace(/[×✕]/g, "x").replace(/％/g, "%")
  .replace(/(\d),(?=\d{3}(?!\d))/g, "$1").replace(/\s+/g, " ").trim().toLowerCase();
// For comparing text that went through a PDF: letters and digits only, so line breaks, hyphenation at line
// ends, ligatures and spacing do not matter.
const squash = (s) => normalize(s).replace(/[^\p{L}\p{N}]+/gu, "");
const CJK_RUN = /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff]+/g;
// The runs of a text in one script: each word, cut where CJK and other characters meet. pdftotext can read a
// line that mixes CJK and Latin type as separate pieces in another order, so such text is compared run by run.
const scriptRuns = (s) => normalize(s).split(/\s+/).flatMap((w) => [...(w.match(CJK_RUN) || []), ...w.split(CJK_RUN)]).map(squash).filter((w) => w.length > 1);

const BLOCK = new Set(["p", "li", "td", "th", "figcaption", "h1", "h2", "h3", "h4", "h5", "h6", "dt", "dd", "blockquote", "div", "section", "caption"]);
// The text blocks of a poster: one per leaf block-level element; a block element that holds other blocks and
// text of its own gives that own text as a block too.
export function blocksOf(root) { return taggedBlocks(root).map((b) => b.text); }
// The same blocks with the tag of the element each came from.
export function taggedBlocks(root) {
  const out = [];
  const visit = (n) => {
    if (!n.tag || hidden(n) || DROP.has(n.tag)) return;
    if (BLOCK.has(n.tag)) {
      const inner = [...walk(n)].slice(1).some((x) => BLOCK.has(x.tag));
      if (!inner) { const t = normalize(textOf(n)); if (t) out.push({ text: t, tag: n.tag }); return; }
      const own = normalize(n.children.filter((c) => c.text !== undefined || !([...walk(c)].some((x) => BLOCK.has(x.tag)))).map(textOf).join(" "));
      if (own) out.push({ text: own, tag: n.tag });
    }
    for (const c of n.children) visit(c);
  };
  visit(root);
  return out;
}

const WEB = /^\s*(?:https?:)?\/\//i;
// Everything the page would load: [{ kind, url }]. Links in text (<a href>) are not loads.
export function resourcesOf(root, src) {
  const res = [];
  for (const n of walk(root)) {
    if (!n.tag) continue;
    const a = n.attrs;
    if (n.tag === "img" || n.tag === "source" || n.tag === "video" || n.tag === "audio" || n.tag === "iframe" || n.tag === "embed" || n.tag === "input" || n.tag === "track") {
      if (a.src) res.push({ kind: n.tag, url: a.src });
      if (a.srcset) for (const part of a.srcset.split(",")) { const u = part.trim().split(/\s+/)[0]; if (u) res.push({ kind: `${n.tag} srcset`, url: u }); }
      if (a.poster) res.push({ kind: "video poster", url: a.poster });
    }
    if (n.tag === "object" && a.data) res.push({ kind: "object", url: a.data });
    if (n.tag === "link" && a.href && !/^(canonical|author|license|alternate|help|next|prev)$/i.test(a.rel || "")) res.push({ kind: `link ${a.rel || ""}`.trim(), url: a.href });
    if ((n.tag === "image" || n.tag === "use" || n.tag === "feimage") && (a.href || a["xlink:href"])) res.push({ kind: `svg ${n.tag}`, url: a.href || a["xlink:href"] });
    if (a.style) for (const u of a.style.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/gi)) res.push({ kind: "style url()", url: u[1] });
  }
  // Scripts and stylesheets are dropped by the reader; read them from the source text.
  for (const m of src.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']?([^"'\s>]+)/gi)) res.push({ kind: "script", url: m[1] });
  for (const st of src.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
    for (const u of st[1].matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/gi)) res.push({ kind: "css url()", url: u[1] });
    for (const u of st[1].matchAll(/@import\s+(?:url\(\s*)?["']?([^"');\s]+)/gi)) res.push({ kind: "css @import", url: u[1] });
  }
  return res;
}

/* ---------- Poppler ---------- */
function tool(name, args) {
  try { return { ok: true, out: execFileSync(name, args, { encoding: "utf8", maxBuffer: 1 << 26, stdio: ["ignore", "pipe", "pipe"] }) }; }
  catch (e) { return { ok: false, missing: e.code === "ENOENT", out: String(e.stdout || ""), err: String(e.stderr || e.message || "") }; }
}
const have = (name) => { const r = tool(name, ["-v"]); return r.ok || !r.missing; };
const ptToMm = (pt) => (pt / 72) * 25.4;

/* ---------- The checks ---------- */
export function gradeArtifact({ outDir, board = null, html = "poster.html", pdf = "poster.pdf" }) {
  const checks = {}, metrics = {};
  const set = (name, state, detail) => { checks[name] = { state, detail }; };
  const dir = resolve(outDir);
  const htmlPath = join(dir, html), pdfPath = join(dir, pdf);
  const b = board ? parseBoard(board) : null;
  if (board && !b) throw new Error(`unknown board "${board}"`);
  let title = null, blocks = [];

  // poster.html
  if (!existsSync(htmlPath) || !statSync(htmlPath).isFile()) {
    for (const k of ["html_exists", "html_parses", "html_title", "html_sections", "html_self_contained", "html_images_exist"]) set(k, k === "html_exists" ? "FAIL" : "NOT_VERIFIED", `no ${html} in the folder`);
  } else {
    const src = readFileSync(htmlPath, "utf8");
    metrics.html_bytes = Buffer.byteLength(src);
    set("html_exists", src.trim() ? "PASS" : "FAIL", src.trim() ? `${html}, ${metrics.html_bytes} bytes` : `${html} is empty`);
    const { root, unbalanced, elements } = parseHtml(src);
    const all = [...walk(root)].filter((n) => n.tag);
    const bodyish = all.some((n) => n.tag === "body") || /<html\b|<!doctype html/i.test(src);
    metrics.html_elements = elements; metrics.html_unbalanced_tags = unbalanced;
    set("html_parses", elements > 0 && bodyish && unbalanced === 0 ? "PASS" : "FAIL",
      elements === 0 ? "no elements" : !bodyish ? "no <html> or <body>" : unbalanced ? `${unbalanced} container tag(s) not closed or closed twice` : `${elements} elements, containers balanced`);
    const visible = all.filter((n) => !DROP.has(n.tag) && !closestHidden(n));
    const h1 = visible.find((n) => n.tag === "h1");
    const docTitle = (src.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i) || [])[1];
    title = normalize(h1 ? textOf(h1) : "") || normalize(decodeEntities(docTitle || "")) || null;
    metrics.title = title;
    metrics.title_words = title ? (title.match(/[a-z0-9\u00c0-\u024f]+/g) || []).length + (title.match(/[\u3400-\u9fff]/g) || []).length : 0;
    set("html_title", h1 && normalize(textOf(h1)) ? "PASS" : title ? "PASS" : "FAIL", h1 && normalize(textOf(h1)) ? `<h1>: ${title.slice(0, 80)}` : title ? `no <h1>; <title>: ${title.slice(0, 80)}` : "no <h1> and no <title>");
    const heads = visible.filter((n) => /^h[2-4]$/.test(n.tag) && normalize(textOf(n)));
    metrics.section_headings = heads.length;
    set("html_sections", heads.length >= 3 ? "PASS" : "FAIL", `${heads.length} section heading(s) (h2-h4); 3 or more expected`);
    const res = resourcesOf(root, src);
    const web = res.filter((r) => WEB.test(r.url));
    metrics.web_resources = web.length;
    set("html_self_contained", web.length ? "FAIL" : "PASS", web.length ? `loads from the web: ${web.slice(0, 4).map((r) => `${r.kind} ${r.url.slice(0, 60)}`).join(", ")}` : "nothing is loaded from the web");
    const local = res.filter((r) => !WEB.test(r.url) && !/^(data:|blob:|#|about:)/i.test(r.url.trim()));
    const missing = [], outside = [];
    for (const r of local) {
      let p; try { p = decodeURIComponent(r.url.split(/[?#]/)[0]); } catch { p = r.url.split(/[?#]/)[0]; }
      if (/^file:/i.test(p) || isAbsolute(p)) { outside.push(r.url); continue; }
      const full = resolve(dir, p), rel = relative(dir, full);
      if (rel.startsWith("..") || isAbsolute(rel)) { outside.push(r.url); continue; }
      if (!existsSync(full) || !statSync(full).isFile() || statSync(full).size === 0) missing.push(r.url);
    }
    metrics.images = visible.filter((n) => n.tag === "img").length;
    metrics.inline_svg = visible.filter((n) => n.tag === "svg").length;
    metrics.local_resources = local.length; metrics.missing_resources = missing; metrics.outside_resources = outside;
    set("html_images_exist", missing.length || outside.length ? "FAIL" : "PASS",
      missing.length ? `missing or empty: ${missing.slice(0, 5).join(", ")}` : outside.length ? `outside the delivered folder: ${outside.slice(0, 5).join(", ")}` : `${local.length} local file(s) referenced, all present`);
    blocks = taggedBlocks(root);
    metrics.html_blocks = blocks.length;
    metrics.html_words = blocks.map((x) => x.text).join(" ").split(/\s+/).filter(Boolean).length;
  }

  // poster.pdf
  const pdfChecks = ["pdf_pages", "pdf_mediabox", "pdf_fonts_embedded", "pdf_title_text", "text_pdf_consistency"];
  for (const k of ["pdf_pages", "pdf_page_mm", "pdf_fonts", "pdf_fonts_not_embedded", "pdf_text_chars", "text_pdf_share", "text_pdf_share_strict", "text_pdf_blocks"]) metrics[k] = null;
  if (!existsSync(pdfPath) || !statSync(pdfPath).isFile()) {
    set("pdf_exists", "FAIL", `no ${pdf} in the folder`);
    set("pdf_header", "NOT_VERIFIED", "no PDF");
    for (const k of pdfChecks) set(k, "NOT_VERIFIED", "no PDF");
    return { checks, metrics };
  }
  const size = statSync(pdfPath).size;
  metrics.pdf_bytes = size;
  set("pdf_exists", size > 0 ? "PASS" : "FAIL", `${pdf}, ${size} bytes`);
  const head = Buffer.alloc(8), fd = openSync(pdfPath, "r");
  const tail = Buffer.alloc(Math.min(2048, size));
  readSync(fd, head, 0, 8, 0); readSync(fd, tail, 0, tail.length, Math.max(0, size - tail.length)); closeSync(fd);
  const isPdf = head.toString("latin1").startsWith("%PDF-"), eof = tail.toString("latin1").includes("%%EOF");
  set("pdf_header", isPdf && eof ? "PASS" : "FAIL", isPdf ? (eof ? `starts with ${head.toString("latin1").trim()} and ends with %%EOF` : "starts with %PDF but has no %%EOF at the end (cut off?)") : "does not start with %PDF");
  if (!isPdf) { for (const k of pdfChecks) set(k, "NOT_VERIFIED", "not a PDF"); return { checks, metrics }; }
  if (!have("pdfinfo")) { for (const k of pdfChecks) set(k, "NOT_VERIFIED", "Poppler (pdfinfo) is not on PATH"); return { checks, metrics }; }

  const info = tool("pdfinfo", ["-box", pdfPath]);
  if (!info.ok) { for (const k of pdfChecks) set(k, k === "pdf_pages" ? "FAIL" : "NOT_VERIFIED", `pdfinfo could not read the file: ${info.err.split("\n")[0]}`); return { checks, metrics }; }
  const pages = +(info.out.match(/^Pages:\s+(\d+)/m) || [])[1];
  metrics.pdf_pages = Number.isFinite(pages) ? pages : null;
  set("pdf_pages", pages === 1 ? "PASS" : "FAIL", `${pages} page(s); exactly 1 expected`);
  const mb = info.out.match(/^MediaBox:\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)/m);
  const rot = +(info.out.match(/^Page rot:\s+(\d+)/m) || [0, 0])[1];
  if (mb) {
    let wh = [ptToMm(+mb[3] - +mb[1]), ptToMm(+mb[4] - +mb[2])];
    if (rot === 90 || rot === 270) wh.reverse();
    metrics.pdf_page_mm = wh.map((v) => +v.toFixed(2));
    if (!b) set("pdf_mediabox", "NOT_VERIFIED", `page is ${metrics.pdf_page_mm.join(" x ")} mm; no board was given to compare with`);
    else {
      const d = [Math.abs(wh[0] - b.mm[0]), Math.abs(wh[1] - b.mm[1])];
      metrics.pdf_board_mm = b.mm.map((v) => +v.toFixed(2)); metrics.pdf_size_error_mm = +Math.max(...d).toFixed(2);
      const turned = Math.abs(wh[0] - b.mm[1]) <= 1 && Math.abs(wh[1] - b.mm[0]) <= 1 && b.mm[0] !== b.mm[1];
      set("pdf_mediabox", d[0] <= 1 && d[1] <= 1 ? "PASS" : "FAIL", `page ${metrics.pdf_page_mm.join(" x ")} mm; board ${metrics.pdf_board_mm.join(" x ")} mm (${board})${d[0] <= 1 && d[1] <= 1 ? "" : turned ? "; the page has the other orientation" : `; off by ${metrics.pdf_size_error_mm} mm`}`);
    }
  } else set("pdf_mediabox", "NOT_VERIFIED", "pdfinfo printed no MediaBox");

  if (have("pdffonts")) {
    const f = tool("pdffonts", [pdfPath]);
    const lines = f.ok ? f.out.split("\n").slice(2).filter((l) => l.trim()) : [];
    // Columns: name, type, encoding, emb, sub, uni, object ID. "emb" is the fourth field from the end.
    const fonts = lines.map((l) => { const t = l.trim().split(/\s+/); return { name: t[0], emb: t[t.length - 5] }; });
    const not = fonts.filter((x) => x.emb !== "yes").map((x) => x.name);
    metrics.pdf_fonts = fonts.length; metrics.pdf_fonts_not_embedded = not;
    set("pdf_fonts_embedded", !f.ok ? "NOT_VERIFIED" : not.length ? "FAIL" : fonts.length ? "PASS" : "NOT_VERIFIED",
      !f.ok ? "pdffonts could not read the file" : not.length ? `not embedded: ${not.slice(0, 6).join(", ")}` : fonts.length ? `${fonts.length} font(s), all embedded` : "the PDF uses no fonts (no text layer)");
  } else set("pdf_fonts_embedded", "NOT_VERIFIED", "Poppler (pdffonts) is not on PATH");

  if (have("pdftotext")) {
    const t = tool("pdftotext", ["-enc", "UTF-8", pdfPath, "-"]);
    if (!t.ok) { set("pdf_title_text", "NOT_VERIFIED", "pdftotext could not read the file"); set("text_pdf_consistency", "NOT_VERIFIED", "pdftotext could not read the file"); }
    else {
      const pdfText = squash(t.out);
      metrics.pdf_text_chars = pdfText.length;
      if (!title) set("pdf_title_text", "NOT_VERIFIED", "the HTML gave no title to look for");
      else {
        const whole = pdfText.includes(squash(title));
        const words = scriptRuns(title);
        const found = words.filter((w) => pdfText.includes(w)).length;
        metrics.pdf_title_word_share = words.length ? +(found / words.length).toFixed(3) : null;
        set("pdf_title_text", whole || (words.length && found / words.length >= 0.9) ? "PASS" : "FAIL", whole ? "the PDF's text holds the title" : `${found} of ${words.length} title words (or runs of CJK characters) are in the PDF's text; the title is not there as one run`);
      }
      // Blocks as the fidelity grader reads them, without figure text, whose labels the PDF places freely. A block
      // counts when nine tenths of its words are in the PDF's text: pdftotext mixes columns, cells and formulas, so whole
      // sentences need not survive. A word is a run of letters or of digits; Chinese, Japanese and Korean text, which has
      // no spaces, is compared by pairs of neighbouring characters. text_pdf_share_strict wants the block as one run.
      const long = (existsSync(htmlPath) ? htmlToBlocks(readFileSync(htmlPath, "utf8")).blocks : []).filter((x) => x.kind === "block" && !x.figure && x.text.length >= 20);
      if (!long.length) set("text_pdf_consistency", "NOT_VERIFIED", "the HTML has no text block of 20 characters or more");
      else {
        const words = (t) => (normalize(t.replace(/\u00ad/g, "")).match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]+|(?:(?![\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af])\p{L})+|\p{N}+/gu) || [])
          .flatMap((w) => (/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(w) ? [...w].slice(1).map((c, i) => [...w][i] + c) : [w])).filter((w) => w.length > 1);
        const strict = (x) => pdfText.includes(squash(x.text));
        const byWord = (x) => { const w = words(x.text); return w.length > 0 && w.filter((t) => pdfText.includes(t)).length >= 0.9 * w.length; };
        const hit = long.filter((x) => strict(x) || byWord(x)), lost = long.filter((x) => !strict(x) && !byWord(x));
        metrics.text_pdf_blocks = long.length; metrics.text_pdf_share = +(hit.length / long.length).toFixed(3);
        metrics.text_pdf_share_strict = +(long.filter(strict).length / long.length).toFixed(3);
        metrics.text_pdf_missing_examples = lost.slice(0, 3).map((x) => x.text.slice(0, 80));
        set("text_pdf_consistency", metrics.text_pdf_share >= 0.9 ? "PASS" : "FAIL", `${hit.length} of ${long.length} HTML text blocks (20+ characters) are in the PDF's text (${(100 * metrics.text_pdf_share).toFixed(0)}%; 90% or more passes)`);
      }
    }
  } else { set("pdf_title_text", "NOT_VERIFIED", "Poppler (pdftotext) is not on PATH"); set("text_pdf_consistency", "NOT_VERIFIED", "Poppler (pdftotext) is not on PATH"); }
  return { checks, metrics };
}
function closestHidden(n) { for (let p = n; p; p = p.parent) if (p.tag && (hidden(p) || DROP.has(p.tag))) return true; return false; }

/* ---------- Command line ---------- */
function cli(argv) {
  const opt = {}; let json = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--json") json = true;
    else if (["--out", "--board", "--html", "--pdf"].includes(argv[i])) opt[argv[i].slice(2)] = argv[++i];
    else if (argv[i] === "--help") { console.log("usage: node graders/artifact.mjs --out <dir> [--board A0-portrait] [--json]"); process.exit(0); }
    else { console.error(`unknown argument ${argv[i]}\nusage: node graders/artifact.mjs --out <dir> [--board A0-portrait] [--json]`); process.exit(2); }
  }
  if (!opt.out || !existsSync(opt.out)) { console.error("usage: node graders/artifact.mjs --out <dir> [--board A0-portrait] [--json]"); process.exit(2); }
  let r;
  try { r = gradeArtifact({ outDir: opt.out, board: opt.board || null, html: opt.html || "poster.html", pdf: opt.pdf || "poster.pdf" }); }
  catch (e) { console.error(e.message); process.exit(2); }
  if (json) console.log(JSON.stringify(r, null, 2));
  else {
    for (const [k, c] of Object.entries(r.checks)) console.log(`${c.state === "PASS" ? "PASS" : c.state === "FAIL" ? "FAIL" : "  ? "} ${k}: ${c.detail}`);
    console.log(`text-PDF share: ${r.metrics.text_pdf_share ?? "not measured"} · page: ${r.metrics.pdf_page_mm ? r.metrics.pdf_page_mm.join(" x ") + " mm" : "not measured"}`);
  }
  process.exit(Object.values(r.checks).some((c) => c.state === "FAIL") ? 1 : 0);
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) cli(process.argv.slice(2));
