// Measures the delivered HTML in a browser: text cut off, running out of its box or the page, or printed over
// other text; smallest text; pictures drawn out of proportion. It shares no code with the product's own layout
// checks and knows nothing about its class names, so the two can disagree.
// Needs a Playwright module the caller can resolve; without one the result is null ("not measured").
// usage: node graders/geometry.mjs --poster <poster.html> --width-mm 841 --height-mm 1189 [--json]
import { createRequire } from "node:module";
import { resolve, dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { writeFileSync } from "node:fs";

/** Runs in the page. Tolerances: 2 CSS px, or a quarter of the letter height for line boxes. */
function measure([W, H]) {
  const lines = [], small = [], images = [];
  const block = (e) => { while (e.parentElement && getComputedStyle(e).display.startsWith("inline")) e = e.parentElement; return e; };
  // Text for screen readers only: a box of a pixel or two that hides what is in it.
  const hiddenForSight = (e) => { for (let a = e; a && a !== document.body; a = a.parentElement) { const r = a.getBoundingClientRect(); if (r.width <= 2 && r.height <= 2 && getComputedStyle(a).overflow !== "visible") return true; } return false; };
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement;
    if (!n.data.trim() || !el || el.closest("svg,script,style,template,noscript,[aria-hidden=true]")) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility !== "visible" || Number(cs.opacity) === 0) continue;
    if (hiddenForSight(el)) continue;
    const size = parseFloat(cs.fontSize), range = document.createRange();
    range.selectNodeContents(n);
    for (const r of range.getClientRects()) {
      if (r.width < 1 || r.height < 1) continue;
      const mid = (r.top + r.bottom) / 2; // the letters, without the line spacing around them
      lines.push({ el, block: block(el), size, text: n.data.trim().replace(/\s+/g, " ").slice(0, 60), l: r.left, r: r.right, t: mid - size * 0.36, b: mid + size * 0.36 });
    }
  }
  const out = { off_page: [], clipped: [], escaped: [], overlaps: [] };
  const past = (x, c, tol) => x.l < c.left - tol || x.r > c.right + tol || x.t < c.top - tol || x.b > c.bottom + tol;
  for (const x of lines) {
    if (x.l < -2 || x.t < -2 || x.r > W + 2 || x.b > H + 2) out.off_page.push(x.text);
    let boxed = false;
    for (let a = x.el; a && a !== document.body; a = a.parentElement) {
      const s = getComputedStyle(a);
      if (s.display.startsWith("inline") && s.display !== "inline-block") continue;
      const c = a.getBoundingClientRect(), tol = Math.max(2, x.size * 0.25);
      if (/hidden|clip|auto|scroll/.test(s.overflowX + s.overflowY) && past(x, c, tol)) { out.clipped.push(x.text); break; }
      const drawn = (s.backgroundColor !== "rgba(0, 0, 0, 0)" && s.backgroundColor !== "transparent") || (parseFloat(s.borderBottomWidth) > 0 && parseFloat(s.borderLeftWidth) > 0);
      if (drawn && !boxed) { boxed = true; if (past(x, c, tol)) { out.escaped.push(x.text); break; } }
    }
  }
  const sorted = lines.slice().sort((a, b) => a.t - b.t);
  for (let i = 0; i < sorted.length; i++) for (let j = i + 1; j < sorted.length && sorted[j].t < sorted[i].b; j++) {
    const a = sorted[i], b = sorted[j];
    if (a.block === b.block || a.block.contains(b.block) || b.block.contains(a.block)) continue;
    const w = Math.min(a.r, b.r) - Math.max(a.l, b.l), h = Math.min(a.b, b.b) - Math.max(a.t, b.t);
    if (w > 2 && h > 2 && w * h > 0.15 * Math.min((a.r - a.l) * (a.b - a.t), (b.r - b.l) * (b.b - b.t))) out.overlaps.push([a.text, b.text]);
  }
  for (const im of document.images) {
    const r = im.getBoundingClientRect(), s = getComputedStyle(im);
    if (!r.width || !r.height || !im.naturalWidth || !im.naturalHeight) continue;
    images.push({ natural: im.naturalWidth / im.naturalHeight, drawn: r.width / r.height, distorted: s.objectFit === "fill" && Math.abs(Math.log((r.width / r.height) / (im.naturalWidth / im.naturalHeight))) > 0.02, page_share: (r.width * r.height) / (W * H) });
  }
  const sizes = lines.map((x) => x.size * 0.75);
  return { ...out, lines: lines.length, min_font_pt: sizes.length ? Math.min(...sizes) : null, distorted_images: images.filter((i) => i.distorted).length, images };
}

/** @returns {Promise<object|null>} null when no browser can be started */
export async function measureGeometry({ poster, widthMm, heightMm, from = import.meta.url, launch = {} }) {
  let chromium;
  for (const base of [from, pathToFileURL(join(process.cwd(), "x.js")).href]) { try { ({ chromium } = createRequire(base)("playwright")); break; } catch { /* try the next place */ } }
  if (!chromium) return null;
  const W = Math.round((widthMm * 96) / 25.4), H = Math.round((heightMm * 96) / 25.4);
  let browser;
  try { browser = await chromium.launch(launch); } catch { return null; }
  try {
    const page = await (await browser.newContext({ viewport: { width: W, height: H }, offline: true })).newPage();
    await page.emulateMedia({ media: "print" });
    await page.goto(pathToFileURL(resolve(poster)).href, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready.then(() => true));
    const m = await page.evaluate(measure, [W, H]);
    return { ...m, overflow: m.off_page.length + m.clipped.length + m.escaped.length + m.overlaps.length > 0 };
  } finally { await browser.close(); }
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const get = (n) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : null; };
  if (!get("poster") || !get("width-mm") || !get("height-mm")) { console.error("usage: node graders/geometry.mjs --poster <poster.html> --width-mm 841 --height-mm 1189 [--json]"); process.exit(2); }
  const m = await measureGeometry({ poster: get("poster"), widthMm: +get("width-mm"), heightMm: +get("height-mm") });
  if (process.argv.includes("--json")) writeFileSync(1, JSON.stringify(m, null, 2) + "\n");
  else console.log(m ? `off page ${m.off_page.length}, clipped ${m.clipped.length}, escaped ${m.escaped.length}, overlaps ${m.overlaps.length}, min font ${m.min_font_pt} pt, distorted images ${m.distorted_images}` : "not measured: no browser");
}
