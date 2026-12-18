// Poster health check: measurable rules a poster should meet before it is printed, scored 0 to 100.
//   node eval.mjs <poster.html|poster.pdf> [--json] [--chrome <browser binary>]
// An HTML poster built from this skill's template is measured in a browser page (all checks). Any other poster,
// exported from PowerPoint, LaTeX, Canva or this skill, can be checked as a PDF: words, type sizes, text colours,
// image resolution and contrast come from the first page (poppler-utils: pdfinfo, pdftohtml, pdftotext, pdfimages, pdftoppm).
// Each check passes (full weight), warns (half) or fails (none); a check that cannot be measured is left out.
// Exit code: 0 when nothing fails, 1 when a check fails, 2 when the poster could not be read.
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const args = process.argv.slice(2);
const asJson = args.includes("--json");
const chrome = args.includes("--chrome") ? args[args.indexOf("--chrome") + 1] : null;
const file = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--chrome");
if (!file || !existsSync(file) || !/\.(html?|pdf)$/i.test(file)) {
  console.error("usage: node eval.mjs <poster.html|poster.pdf> [--json] [--chrome <browser binary>]");
  process.exit(2);
}
const path = resolve(file);
const isPdf = /\.pdf$/i.test(path);

function loadPlaywright() {
  for (const base of [process.cwd(), dirname(path)]) {
    for (const mod of ["playwright", "playwright-core"]) { try { return createRequire(join(base, "noop.js"))(mod); } catch {} }
  }
  try {
    const root = execFileSync("npm", ["root", "-g"], { encoding: "utf8" }).trim();
    for (const mod of ["playwright", "playwright-core"]) { try { return createRequire(join(root, "noop.js"))(mod); } catch {} }
  } catch {}
  return null;
}

// Shared by both paths, run inside the page: WCAG contrast and colour-blind simulation (Machado et al. 2009,
// full severity, applied in linear RGB).
const COLOUR_LIB = `
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const M = {
    protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
    deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
    tritanopia: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]],
  };
  const unlin = (v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
  const sim = (c, m) => { const l = c.map(lin); return m.map((row) => Math.max(0, Math.min(255, unlin(Math.max(0, Math.min(1, row[0] * l[0] + row[1] * l[1] + row[2] * l[2])))))); };
  const worstSim = (fg, bg) => Math.min(...Object.values(M).map((m) => ratio(sim(fg, m), sim(bg, m))));
`;

// Words: Latin words, plus CJK characters at two per word (a common rough equivalence).
const countWords = (t) => (t.match(/[A-Za-z0-9][A-Za-z0-9'’.\-]*/g) || []).length + Math.round((t.match(/[\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff]/g) || []).length / 2);
const PT_PER_MM = 72 / 25.4;
const median = (pairs) => { // [[value, weight]] → weighted median
  const s = pairs.filter(([v, w]) => w > 0).sort((a, b) => a[0] - b[0]); const total = s.reduce((t, [, w]) => t + w, 0);
  let acc = 0; for (const [v, w] of s) { acc += w; if (acc >= total / 2) return v; } return NaN;
};

async function launch(pw) {
  try { return await pw.chromium.launch(chrome ? { executablePath: chrome } : {}); }
  catch (e) { console.error(`The browser could not start (${String(e.message).split("\n")[0]}). Inside an agent's sandbox, run this command with the user's permission outside it.`); process.exit(2); }
}

// ---- HTML: measured in the page ----
async function measureHtml(pw) {
  const browser = await launch(pw);
  try {
    const page = await browser.newPage({ viewport: { width: 2400, height: 3400 } });
    await page.route(/^https?:\/\//i, (route) => route.abort());
    await page.goto(pathToFileURL(path).href, { waitUntil: "load" });
    await page.evaluate(async () => { await document.fonts?.ready; });
    await page.waitForTimeout(400);
    return await page.evaluate(`(() => {
      ${COLOUR_LIB}
      const body = document.body, poster = document.querySelector(".poster") || body;
      const cs = getComputedStyle(body);
      const mmW = parseFloat(cs.getPropertyValue("--pmw")), mmH = parseFloat(cs.getPropertyValue("--pmh"));
      const pxPerMm = mmW ? poster.offsetWidth / mmW : null;
      const rgb = (s) => (s.match(/[\\d.]+/g) || []).map(Number);
      const bgOf = (el) => { // composite background colours from the root down; null under an image or gradient
        const chain = []; for (let e = el; e; e = e.parentElement) chain.push(e);
        let c = [255, 255, 255];
        for (const e of chain.reverse()) {
          const s = getComputedStyle(e);
          if (s.backgroundImage && s.backgroundImage !== "none") return null;
          const [r, g, b, a = 1] = rgb(s.backgroundColor);
          if (r === undefined || a === 0) continue;
          c = [r * a + c[0] * (1 - a), g * a + c[1] * (1 - a), b * a + c[2] * (1 - a)];
        }
        return c;
      };
      const items = [];
      for (const el of poster.querySelectorAll("*")) {
        if (el.closest(".tools, .grip, script, style, noscript")) continue;
        const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(" ").replace(/\\s+/g, " ").trim();
        if (!own) continue;
        const s = getComputedStyle(el), r = el.getBoundingClientRect();
        if (s.visibility === "hidden" || s.display === "none" || r.width === 0 || r.height === 0) continue;
        const fg = rgb(s.color).slice(0, 3), bg = bgOf(el);
        items.push({ text: own, px: parseFloat(s.fontSize), inBody: !!el.closest(".box-body"), heading: /^H[1-3]$/.test(el.tagName),
          contrast: bg ? +ratio(fg, bg).toFixed(2) : null, cvd: bg ? +worstSim(fg, bg).toFixed(2) : null });
      }
      const finding = document.querySelector(".finding, [data-role=finding]");
      return { mmW, mmH, pxPerMm, items, check: window.posterAPI?.check?.() ?? null,
        finding: finding ? { text: finding.textContent.replace(/\\s+/g, " ").trim(), px: parseFloat(getComputedStyle(finding).fontSize) } : null };
    })()`);
  } finally { await browser.close(); }
}

// ---- PDF: first page through poppler, contrast sampled from a raster ----
function measurePdf(pw) {
  const tool = (cmd, a) => { try { return execFileSync(cmd, a, { encoding: "utf8", maxBuffer: 64 << 20 }); } catch { return null; } };
  const info = tool("pdfinfo", ["-f", "1", "-l", "1", path]);
  if (info === null) { console.error("Reading a PDF needs poppler-utils (Linux: apt install poppler-utils; macOS: brew install poppler)."); process.exit(2); }
  const m = info.match(/Page\s+1 size:\s+([\d.]+) x ([\d.]+) pts/) || info.match(/Page size:\s+([\d.]+) x ([\d.]+) pts/);
  if (!m) { console.error("pdfinfo gave no page size"); process.exit(2); }
  const [wPt, hPt] = [+m[1], +m[2]];
  const xml = tool("pdftohtml", ["-xml", "-i", "-zoom", "1", "-f", "1", "-l", "1", "-stdout", path]) || "";
  const fonts = Object.fromEntries([...xml.matchAll(/<fontspec id="(\d+)" size="([\d.]+)"[^>]*color="(#[0-9a-fA-F]{6})"/g)].map((f) => [f[1], { size: +f[2], color: f[3] }]));
  const unescape = (t) => t.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  const words = [...xml.matchAll(/<text top="([\d.-]+)" left="([\d.-]+)" width="([\d.]+)" height="([\d.]+)" font="(\d+)">([\s\S]*?)<\/text>/g)]
    .map((t) => ({ y0: +t[1], x0: +t[2], x1: +t[2] + +t[3], y1: +t[1] + +t[4], size: fonts[t[5]]?.size ?? +t[4], color: fonts[t[5]]?.color ?? "#000000", text: unescape(t[6]).trim() }))
    .filter((w) => w.text);
  const plain = tool("pdftotext", ["-f", "1", "-l", "1", path, "-"]) || "";
  const imgs = (tool("pdfimages", ["-list", "-f", "1", "-l", "1", path]) || "").split("\n").slice(2)
    .map((l) => l.trim().split(/\s+/)).filter((c) => c.length > 13 && c[2] === "image").map((c) => ({ w: +c[3], h: +c[4], ppi: Math.min(+c[12], +c[13]) }));
  return { wPt, hPt, words, imgs, plain };
}

async function pdfContrast(pw, words, wPt, hPt) {
  const tmp = mkdtempSync(join(dirname(path), ".poster-eval-"));
  try {
    try { execFileSync("pdftoppm", ["-png", "-r", "72", "-f", "1", "-l", "1", path, join(tmp, "page")], { stdio: "ignore" }); } catch { return null; }
    const png = readdirSync(tmp).find((f) => f.endsWith(".png")); if (!png) return null;
    const browser = await launch(pw);
    try {
      const page = await browser.newPage();
      await page.goto(pathToFileURL(join(tmp, png)).href);
      return await page.evaluate(`((words, wPt, hPt) => {
        ${COLOUR_LIB}
        const img = document.querySelector("img"), c = document.createElement("canvas");
        c.width = img.naturalWidth; c.height = img.naturalHeight; const g = c.getContext("2d"); g.drawImage(img, 0, 0);
        const sx = c.width / wPt, sy = c.height / hPt, out = [];
        for (const w of words) {
          const x = Math.floor(w.x0 * sx), y = Math.floor(w.y0 * sy), ww = Math.max(2, Math.ceil((w.x1 - w.x0) * sx)), hh = Math.max(2, Math.ceil((w.y1 - w.y0) * sy));
          const d = g.getImageData(x, y, ww, hh).data, px = [];
          for (let i = 0; i < d.length; i += 4) px.push([d[i], d[i + 1], d[i + 2]]);
          // Both colours come from the raster (pdftohtml misreports some text colours, grey ones for one):
          // the background is the most common colour in the text's box, the ink the pixel that differs most from it.
          const hist = new Map();
          for (const p of px) { const k = p.map((v) => v >> 4).join(","); const e = hist.get(k); if (e) { e.n++; e.sum[0] += p[0]; e.sum[1] += p[1]; e.sum[2] += p[2]; } else hist.set(k, { n: 1, sum: [...p] }); }
          const top = [...hist.values()].sort((a, b) => b.n - a.n)[0];
          const bg = top.sum.map((v) => v / top.n);
          let fg = bg, best = 1;
          for (const p of px) { const r = ratio(p, bg); if (r > best) { best = r; fg = p; } }
          out.push({ text: w.text.slice(0, 30), contrast: +best.toFixed(2), cvd: +worstSim(fg, bg).toFixed(2) });
        }
        return out;
      })(${JSON.stringify(words)}, ${wPt}, ${hPt})`);
    } finally { await browser.close(); }
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

// ---- Rules ----
const checks = [];
// The title floor scales with the board: 48 pt on A1 (0.5 m²), about 68 pt on A0, about 72 pt on 48 x 36 in.
const titleFloor = (areaM2) => 48 * Math.sqrt(areaM2 / 0.4996);
const add = (id, title, weight, status, detail, fix) => checks.push({ id, title, weight, status, detail, ...(fix && status !== "pass" && { fix }) });
const grade = (v, passIf, warnIf) => (passIf(v) ? "pass" : warnIf(v) ? "warn" : "fail");

const pw = loadPlaywright();
let source;
if (!isPdf) {
  if (!pw) { console.error("Checking an HTML poster needs Playwright (npm i -D playwright && npx playwright install chromium). Or export a PDF and check that."); process.exit(2); }
  const r = await measureHtml(pw);
  source = "html";
  if (!r.pxPerMm) { console.error("This HTML page carries no board size (it was not built from this skill's template); export it as a PDF and check that."); process.exit(2); }
  const ptOf = (px) => (px / r.pxPerMm) * PT_PER_MM;
  const areaM2 = (r.mmW * r.mmH) / 1e6;
  const words = r.items.reduce((t, i) => t + countWords(i.text), 0);
  const bodyPx = median(r.items.filter((i) => i.inBody && !i.heading).map((i) => [i.px, i.text.length])) || median(r.items.map((i) => [i.px, i.text.length]));
  const titlePx = Math.max(...r.items.map((i) => i.px));
  const minPx = Math.min(...r.items.map((i) => i.px));
  const density = words / areaM2;
  add("density", "Words per square metre", 15, grade(density, (d) => d <= 400, (d) => d <= 780), `${words} words on ${areaM2.toFixed(2)} m² = ${Math.round(density)} words/m² (aim for 300–400; the least-liked posters in one study averaged 782)`, "cut text, or move detail into a QR-linked page");
  add("body-size", "Body type at print size", 15, grade(ptOf(bodyPx), (p) => p >= 24, (p) => p >= 18), `body text ${ptOf(bodyPx).toFixed(1)} pt printed (aim for 24 pt or more)`, "fewer words at a larger type scale (render.mjs --fit-type)");
  const tf = titleFloor(areaM2);
  add("smallest", "Smallest and largest text", 5, ptOf(minPx) >= 12 && ptOf(titlePx) >= tf ? "pass" : ptOf(minPx) >= 9 && ptOf(titlePx) >= tf * 0.75 ? "warn" : "fail",
    `smallest ${ptOf(minPx).toFixed(1)} pt, title ${ptOf(titlePx).toFixed(0)} pt (aim for 12 pt or more, title ${Math.round(tf)} pt or more on this board)`, "enlarge notes and captions, or the title");
  const measured = r.items.filter((i) => i.contrast !== null);
  const lowC = measured.filter((i) => i.contrast < (i.px >= bodyPx * 1.5 ? 3 : 4.5));
  add("contrast", "Text contrast (WCAG AA)", 15, measured.length ? grade(lowC.length, (n) => n === 0, (n) => n <= 2) : "n/a",
    measured.length ? (lowC.length ? `${lowC.length} of ${measured.length} text elements below 4.5:1 (3:1 for large text): ${lowC.slice(0, 3).map((i) => `"${i.text.slice(0, 30)}" ${i.contrast}:1`).join("; ")}` : `all ${measured.length} text elements meet 4.5:1 (3:1 for large text)`) : "no text on a plain background to measure",
    "darken the text or lighten its background; render.mjs --palette keeps titles at 4.5:1");
  const need = (i) => (i.px >= bodyPx * 1.5 ? 3 : 4.5);
  const lowCvd = measured.filter((i) => i.contrast >= need(i) && i.cvd < need(i));
  add("colour-blind", "Readable with colour blindness", 10, measured.length ? grade(lowCvd.length, (n) => n === 0, (n) => n <= 2) : "n/a",
    measured.length ? (lowCvd.length ? `${lowCvd.length} text elements pass normally but drop below 4.5:1 (3:1 for large text) under simulated protanopia, deuteranopia or tritanopia: ${lowCvd.slice(0, 3).map((i) => `"${i.text.slice(0, 30)}" ${i.cvd}:1`).join("; ")}` : "every text element keeps 4.5:1 (3:1 for large text) under all three simulations") : "nothing to measure",
    "separate text and background by lightness, not by hue alone");
  const f = r.finding;
  const fWords = f ? countWords(f.text) : 0;
  add("key-finding", "One clear key finding", 10, !f || !f.text ? "fail" : fWords <= 35 && f.px >= bodyPx * 1.3 ? "pass" : "warn",
    !f || !f.text ? "no key-finding sentence on the poster" : `"${f.text.slice(0, 90)}${f.text.length > 90 ? "…" : ""}" (${fWords} words, ${ptOf(f.px).toFixed(0)} pt; aim for 35 words or fewer, larger than body text)`,
    "state the main result in one sentence with its number, in the header");
  const c = r.check;
  if (c) {
    add("sources", "Every number has a source", 15, c.changedNumbers.length ? "fail" : c.unsourcedNumbers.length ? "warn" : "pass",
      [c.unsourcedNumbers.length && `${c.unsourcedNumbers.length} headline number(s) without data-src: ${c.unsourcedNumbers.slice(0, 4).join(", ")}`,
       c.changedNumbers.length && `${c.changedNumbers.length} number(s) edited by hand, not yet checked against the source: ${c.changedNumbers.slice(0, 3).map((n) => `"${n.text.slice(0, 40)}"`).join("; ")}`].filter(Boolean).join("; ") || "every headline number names its source; no hand-edited numbers",
      "check each flagged number against the paper, then update data-nums (and data-src)");
    const layoutBad = c.mainOverflowPx > 2 || c.overflow.length || c.missingImages.length || c.missingGlyphs.length;
    add("layout", "Nothing overflows or goes missing", 10, layoutBad ? "fail" : "pass",
      layoutBad ? [c.mainOverflowPx > 2 && `page overflows by ${c.mainOverflowPx}px`, c.overflow.length && `${c.overflow.length} box(es) overflow`, c.missingImages.length && `${c.missingImages.length} image(s) missing`, c.missingGlyphs.length && `characters with no font: ${c.missingGlyphs.join("")}`].filter(Boolean).join("; ") : "no overflow, every image and character renders",
      "run render.mjs to lay out again, or cut words");
    add("images", "Images print sharp (150 dpi)", 5, c.lowResImages.length ? "warn" : "pass",
      c.lowResImages.length ? c.lowResImages.map((i) => `${i.src} ${i.dpi} dpi`).join("; ") : "every image prints at 150 dpi or more", "use the original figure files (vector or higher resolution)");
  }
} else {
  source = "pdf";
  const r = measurePdf(pw);
  const areaM2 = (r.wPt / PT_PER_MM) * (r.hPt / PT_PER_MM) / 1e6;
  // pdftohtml's font size is exact for common fonts and reads up to about 10% high for some (Inter, for one).
  const sizes = r.words.map((w) => [w.size, w.text.length]);
  const words = countWords(r.plain); // pdftohtml splits words into fragments; count from the plain text
  if (!r.words.length) add("text", "Readable text", 0, "warn", "no text found on page 1 (text converted to outlines or an image); type and density cannot be measured");
  else {
    const density = words / areaM2, body = median(sizes), title = Math.max(...sizes.map(([v]) => v)), small = Math.min(...sizes.map(([v]) => v));
    add("density", "Words per square metre", 15, grade(density, (d) => d <= 400, (d) => d <= 780), `${words} words on ${areaM2.toFixed(2)} m² = ${Math.round(density)} words/m² (aim for 300–400; the least-liked posters in one study averaged 782)`, "cut text, or move detail into a QR-linked page");
    add("body-size", "Body type at print size", 15, grade(body, (p) => p >= 24, (p) => p >= 18), `body text about ${body.toFixed(1)} pt printed (aim for 24 pt or more; from the PDF's fonts)`, "fewer words at a larger type size");
    const tf = titleFloor(areaM2);
    add("smallest", "Smallest and largest text", 5, small >= 12 && title >= tf ? "pass" : small >= 9 && title >= tf * 0.75 ? "warn" : "fail",
      `smallest about ${small.toFixed(1)} pt, largest about ${title.toFixed(0)} pt (aim for 12 pt or more, title ${Math.round(tf)} pt or more on this board)`, "enlarge notes and captions");
    const cc = pw ? await pdfContrast(pw, r.words, r.wPt, r.hPt) : null;
    if (cc) {
      const low = cc.filter((x) => x.contrast < 4.5).length, lowCvd = cc.filter((x) => x.contrast >= 4.5 && x.cvd < 4.5).length;
      add("contrast", "Text contrast (WCAG AA, sampled)", 15, grade(low / cc.length, (s) => s <= 0.02, (s) => s <= 0.1), `${low} of ${cc.length} text runs below 4.5:1 (colours sampled from a 72 dpi render)${low ? ": " + cc.filter((x) => x.contrast < 4.5).slice(0, 3).map((x) => `"${x.text}" ${x.contrast}:1`).join("; ") : ""}`, "darken the text or lighten its background");
      add("colour-blind", "Readable with colour blindness (sampled)", 10, grade(lowCvd / cc.length, (s) => s <= 0.02, (s) => s <= 0.1), `${lowCvd} of ${cc.length} text runs pass normally but drop below 4.5:1 under simulated colour blindness (approximate)${lowCvd ? ": " + cc.filter((x) => x.contrast >= 4.5 && x.cvd < 4.5).slice(0, 3).map((x) => `"${x.text}" ${x.cvd}:1`).join("; ") : ""}`, "separate text and background by lightness, not by hue alone");
    } else add("contrast", "Text contrast", 0, "n/a", "needs Playwright and pdftoppm to sample colours");
  }
  const low = r.imgs.filter((i) => i.ppi < 150);
  if (r.imgs.length) add("images", "Images print sharp (150 dpi)", 5, low.length ? "warn" : "pass", low.length ? `${low.length} of ${r.imgs.length} images under 150 ppi (lowest ${Math.min(...low.map((i) => i.ppi))})` : `all ${r.imgs.length} images at 150 ppi or more`, "use the original figure files");
  add("key-finding", "One clear key finding", 10, "n/a", "only measured on posters built by this skill");
  add("sources", "Every number has a source", 15, "n/a", "only measured on posters built by this skill (data-src)");
}

const scored = checks.filter((c) => c.status !== "n/a" && c.weight > 0);
const total = scored.reduce((t, c) => t + c.weight, 0);
const got = scored.reduce((t, c) => t + c.weight * (c.status === "pass" ? 1 : c.status === "warn" ? 0.5 : 0), 0);
const score = total ? Math.round((100 * got) / total) : null;
const failed = checks.some((c) => c.status === "fail");

if (asJson) console.log(JSON.stringify({ file: path, source, score, checks }, null, 2));
else {
  const mark = { pass: "✓", warn: "!", fail: "✗", "n/a": "-" };
  console.log(`Poster check: ${score ?? "-"}/100  (${source === "pdf" ? "PDF, page 1" : "HTML, measured in the browser"})`);
  for (const c of checks) console.log(`${mark[c.status]} ${c.title}: ${c.detail}${c.fix ? `\n    → ${c.fix}` : ""}`);
  console.log("Scoring: pass = full weight, ! = half, ✗ = none; - = not measured, left out of the score.");
}
process.exit(failed ? 1 : 0);
