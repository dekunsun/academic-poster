// Shared helpers for the academic-poster scripts. No network access, no dependencies beyond Node.
import { createHash } from "node:crypto";
import { existsSync, lstatSync, readFileSync, realpathSync, unlinkSync, writeSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { homedir, platform } from "node:os";

export const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
export const SKILL_DIR = resolve(SCRIPT_DIR, "..");
export const TEMPLATE = join(SKILL_DIR, "assets", "poster.html");

/* ---------- Arguments ---------- */
export function parseArgs(argv, valued = []) {
  const flags = new Set(), values = {}, positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const [k, inline] = a.slice(2).split(/=(.*)/s);
      if (valued.includes(k)) values[k] = inline ?? argv[++i];
      else flags.add(k);
    } else positional.push(a);
  }
  return { flags, values, positional, has: (k) => flags.has(k), get: (k) => values[k] };
}

/* ---------- Output ---------- */
// A report printed just before the process exits can be cut off at the size of the pipe it is written to (64 KiB
// on Linux), because Node queues the rest. Written piece by piece, synchronously, it always arrives whole.
export function printJson(value) {
  const buf = Buffer.from(JSON.stringify(value, null, 2) + "\n");
  for (let off = 0; off < buf.length;) {
    try { off += writeSync(1, buf, off, Math.min(16384, buf.length - off)); }
    catch (e) { if (e.code !== "EAGAIN") throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5); } // the reader is behind: wait a moment
  }
}

/* ---------- Boards ---------- */
const PRESET_BOARDS = {
  "A0-portrait": [841, 1189], "A0-landscape": [1189, 841],
  "A1-portrait": [594, 841], "A1-landscape": [841, 594],
  "A2-portrait": [420, 594], "A2-landscape": [594, 420],
};
const UNIT_MM = { mm: 1, cm: 10, in: 25.4 };

export function parseBoard(name) {
  const raw = String(name ?? "").trim();
  if (PRESET_BOARDS[raw]) return { name: raw, mm: PRESET_BOARDS[raw].slice(), unit: "mm" };
  const m = raw.replace(/\s+/g, "").replace(/[×X]/g, "x").match(/^(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)(mm|cm|in)$/i);
  if (!m) return null;
  const unit = m[3].toLowerCase(), f = UNIT_MM[unit];
  const w = +m[1] * f, h = +m[2] * f;
  if (!(w >= 100 && h >= 100 && w <= 5000 && h <= 5000)) return null;
  return { name: raw, mm: [w, h], unit };
}
export const namesOf = (o) => Object.entries(o).map(([name]) => name);
export const boardNames = () => namesOf(PRESET_BOARDS);

export function boardFromHtml(html) {
  const m = html.match(/<body\b[^>]*\bdata-board="([^"]+)"/i);
  return m ? m[1] : null;
}

// A length such as 3mm, 0.5cm or 0.125in, in mm.
export function parseLength(s) {
  const m = String(s ?? "").trim().match(/^(\d+(?:\.\d+)?)\s*(mm|cm|in)?$/i);
  return m ? +m[1] * UNIT_MM[(m[2] || "mm").toLowerCase()] : NaN;
}

/* ---------- PDF ---------- */
// Page boxes of a PDF in points, read from its MediaBox entries (enough for the PDFs Chromium writes).
export function pdfPages(path) {
  const buf = readFileSync(path).toString("latin1");
  const boxes = [...buf.matchAll(/\/MediaBox\s*\[\s*([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s*\]/g)]
    .map((m) => [+m[3] - +m[1], +m[4] - +m[2]]);
  const count = (buf.match(/\/Type\s*\/Page\b(?!s)/g) || []).length;
  return { count: count || boxes.length, sizePt: boxes[0] || null };
}
export const mmToPt = (mm) => (mm / 25.4) * 72;
export const ptToMm = (pt) => (pt / 72) * 25.4;

/* ---------- Browsers ---------- */
// Packages the person installed (Playwright, the QR decoder) are taken from fixed places only: the skill's own
// folder, ~/.academic-poster, and Node's global places (NODE_PATH included). Never from the current folder, beside
// the poster, or a folder above the skill: a package is code, and a project's folder often comes from someone else.
// None ("") for an account without a home folder, or with one given as a relative path: that is the current folder.
export const HOME = (() => { try { const h = homedir(); return isAbsolute(h) ? h : ""; } catch { return ""; } })();
export const MODULE_HOME = join(HOME, ".academic-poster");
export const INSTALL_HINT = "npm install --prefix ~/.academic-poster playwright && npm exec --prefix ~/.academic-poster -- playwright install chromium";
// Playwright's optional speed-ups for its connection: Node would look for them in every folder above it.
process.env.WS_NO_BUFFER_UTIL = process.env.WS_NO_UTF_8_VALIDATE = "1";
// Windows looks for a program such as pdftotext in the current folder first, unless this is set.
process.env.NoDefaultCurrentDirectoryInExePath = "1";
export function loadPackage(name, extraDirs = []) {
  const load = createRequire(import.meta.url);
  // Node reads a relative NODE_PATH entry against the current folder, for Playwright's own optional packages too.
  if ((Module.globalPaths ?? []).some((d) => !isAbsolute(d))) { console.error("NODE_PATH has a relative entry, so no package was loaded: use full paths, or unset it."); return null; }
  const folders = [...[SCRIPT_DIR, SKILL_DIR, MODULE_HOME, ...extraDirs].map((d) => join(d, "node_modules")), ...(Module.globalPaths ?? []).filter((d) => !/[\\/]\.node_(?:modules|libraries)$/.test(d))].filter((d) => isAbsolute(d));
  for (const at of folders.map((d) => join(d, name))) if (existsSync(at)) { try { return load(at); } catch { /* broken: try the next place */ } }
  return null;
}
export function loadPlaywright(extraDirs = []) {
  for (const mod of ["playwright", "playwright-core", "@playwright/test"]) { const m = loadPackage(mod, extraDirs); if (m?.chromium) return m; }
  return null;
}
// Whether a file really lies inside a folder, with symbolic links followed.
export function isInside(dir, file) {
  try { const rel = relative(realpathSync(dir), realpathSync(file)); return rel !== "" && rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel); } catch { return false; }
}

// A file about to be written: a symbolic link under that name is taken away first, so that nothing is written to
// the place it points to. The file it pointed to is left as it is.
export function noLink(file) {
  try { if (lstatSync(file).isSymbolicLink()) unlinkSync(file); } catch { /* nothing there */ }
  return file;
}

/* ---------- Fonts ---------- */
// On Linux, MathML needs an OpenType maths font; macOS and Windows ship one.
export function mathFontAvailable() {
  if (platform() !== "linux") return true;
  try { return /STIX Two Math|STIX Math|Latin Modern Math|Cambria Math|Libertinus Math|Fira Math|Noto Sans Math/i.test(execFileSync("fc-list", [":", "family"], { encoding: "utf8" })); }
  catch { return null; }
}

/* ---------- Reports ---------- */
export const STATES = ["PASS", "ADVICE", "FAIL", "NOT_VERIFIED"];
export const MARK = { PASS: "✓", ADVICE: "!", FAIL: "✗", NOT_VERIFIED: "?" };
export function printChecks(checks) {
  for (const c of checks) console.log(`${MARK[c.state] ?? "-"} ${c.id}: ${c.detail}`);
}

/* ---------- Galleries (drafts and looks) ---------- */
// Cards: { letter, name, desc, img (path relative to the gallery), chips: [{ text, tone: "ok" | "bad" | "" }] }
const escHtml = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
export function galleryHtml({ title, lead, cards, cols = 3 }) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escHtml(title)}</title>
<style>
  :root { --ink: #1b2233; --muted: #5d6679; --line: #dfe3ea; --well: #e9ecf2; --bg: #f6f7f9; --ok: #1d6b3a; --bad: #a3261b; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 32px; background: var(--bg); color: var(--ink); font: 16px/1.45 Inter, "Helvetica Neue", Arial, system-ui, sans-serif; }
  h1 { font-size: 30px; margin: 0 0 8px; letter-spacing: -0.01em; }
  p.lead { margin: 0 0 28px; color: var(--muted); font-size: 18px; }
  .grid { display: grid; grid-template-columns: repeat(${cols}, minmax(0, 1fr)); gap: 28px; align-items: start; }
  .card { margin: 0; background: #fff; border: 1px solid var(--line); border-radius: 16px; overflow: hidden; }
  .well { background: var(--well); padding: 18px 18px 14px; display: grid; place-items: center; }
  .well img { width: 100%; height: auto; display: block; box-shadow: 0 2px 10px rgba(20, 30, 50, 0.18); }
  .body { padding: 16px 20px 18px; }
  .name { font-size: 22px; font-weight: 800; margin: 0 0 6px; }
  .desc { color: var(--muted); margin: 0 0 12px; font-size: 16px; }
  .chips { display: flex; flex-wrap: wrap; gap: 8px; }
  .chip { border: 1.5px solid var(--line); border-radius: 999px; padding: 3px 12px; font-size: 14px; color: var(--ink); background: #fff; }
  .chip.ok { border-color: var(--ok); color: var(--ok); }
  .chip.bad { border-color: var(--bad); color: var(--bad); }
  @media (max-width: 820px) { body { padding: 16px; } .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; } }
</style></head><body>
<h1>${escHtml(title)}</h1>
<p class="lead">${escHtml(lead)}</p>
<div class="grid">${cards.map((c) => `
  <figure class="card">
    <div class="well">${c.img ? `<img src="${escHtml(c.img)}" alt="${escHtml(`${c.letter} · ${c.name}`)}">` : ""}</div>
    <figcaption class="body">
      <p class="name">${escHtml(c.letter)} · ${escHtml(c.name)}</p>
      ${c.desc ? `<p class="desc">${escHtml(c.desc)}</p>` : ""}
      <div class="chips">${(c.chips || []).map((ch) => `<span class="chip ${ch.tone || ""}">${escHtml(ch.text)}</span>`).join("")}</div>
    </figcaption>
  </figure>`).join("")}
</div>
</body></html>
`;
}
// Plain words for the advice a gallery card can show.
export const ADVICE_CHIPS = { resolution: "low-dpi images", "figure-size": "small figures", whitespace: "empty space", alignment: "uneven columns", density: "many words", type: "small type", contrast: "low contrast", figures: "few figures", colours: "many colours", "main-finding": "no main finding" };

/* ---------- Offline browsing ---------- */
// Every browser page the scripts open may load local files and inline data only. A poster that points at a
// web address gets nothing back, so rendering never makes a network request.
export async function offline(page) {
  let home = null; // where the poster is ("" for this computer); null until it has been opened
  // Set for the page's whole context, so that a window opened from it is covered too.
  await (page.context?.() ?? page).route("**/*", (route) => {
    const q = route.request(), u = q.url();
    let ok = /^(file|data|blob|about):/i.test(u);
    // A file: address can name another computer (file://host/share). Only the poster itself may be on one, with
    // its own figures: anything else on another host stays unopened.
    // Once the poster is open, nothing may lead to another page: that one was never checked.
    if (q.isNavigationRequest()) { ok = ok && home === null; if (ok) home = fileHost(u); }
    else if (/^file:/i.test(u)) ok = fileHost(u) === "" || fileHost(u) === fileHost(q.frame().url());
    return ok ? route.continue() : route.abort("blockedbyclient");
  });
  // Playwright before 1.48 cannot do this; there the poster's own policy still forbids every connection.
  await page.context?.().routeWebSocket?.(/.*/, (ws) => ws.close());
  return page;
}

const fileHost = (u) => { try { const x = new URL(u); return x.host || x.pathname.match(/^\/\/+([^/]*)/)?.[1] || ""; } catch { return "?"; } };

/* ---------- Launching the browser ---------- */
// Chromium's own sandbox is required. Playwright leaves it off by default, so it is asked for here; when it
// cannot start (the process is root, or the system refuses it) nothing is rendered. The one way round is for
// the person to say so themselves: --allow-unsandboxed, for an environment that is already
// isolated, such as a disposable container. The report records which way the browser ran.
export const SANDBOX_HELP = "Chromium's sandbox could not start, so nothing was rendered. Run as a normal user (not root) on a system that lets Chromium use its sandbox. If --chrome names a script that starts the browser, name the browser itself: the script may turn the sandbox off. In an environment that is already isolated, such as a disposable container, add --allow-unsandboxed to render without it; the report will say so.";
// Asking for the sandbox is not proof of getting it: a wrapper around the browser can turn it off. So the running
// browser is asked for its real command line, and counts as sandboxed only if that can be read and leaves it on.
async function reallySandboxed(browser) {
  try {
    const cdp = await browser.newBrowserCDPSession();
    const { arguments: line } = await cdp.send("Browser.getBrowserCommandLine");
    await cdp.detach().catch(() => {});
    return Array.isArray(line) && !line.some((a) => /^(?:--?|\/)(?:no-(?:zygote-)?sandbox|disable-(?:setuid|namespace|seccomp-filter)-sandbox|single-process)\b/i.test(a.trim()));
  } catch { return false; }
}
export async function launchBrowser(pw, executablePath, allowUnsandboxed = false) {
  // --enable-automation lets the browser report its own command line.
  const opts = { ...(executablePath ? { executablePath } : {}), args: ["--enable-automation"] };
  let first;
  try {
    const b = await pw.chromium.launch({ ...opts, chromiumSandbox: true });
    if (await reallySandboxed(b)) { b.sandboxed = true; return b; }
    await b.close().catch(() => {}); first = new Error("the browser started with its sandbox off");
  } catch (e) { first = e; }
  if (!allowUnsandboxed) {
    // Tell a missing or broken browser apart from a refused sandbox: only the second is worth the advice above.
    const text = String(first?.message || "");
    const missing = /Executable doesn't exist|ENOENT|EACCES|Failed to launch.*spawn/i.test(text) && !/sandbox|root/i.test(text);
    const err = new Error(missing ? text.split("\n")[0] : SANDBOX_HELP); err.launch = true; err.sandbox = !missing; throw err;
  }
  const b = await pw.chromium.launch(opts); b.sandboxed = false; return b;
}

/* ---------- Active content ---------- */
// A poster may run exactly one script: this plugin's own, identified by its SHA-256 in a Content-Security-Policy
// that also forbids loading anything from the web. The policy travels with the file, so it also applies when a
// person opens the poster in their own browser.
// "Its own" means the template's script, character for character: the policy's hash and the one script the check
// allows both come from the template, never from the poster.
// Line ends are compared as a browser reads them.
const lf = (t) => t.replace(/\r\n?/g, "\n");
const OWN_SCRIPT = lf(readFileSync(TEMPLATE, "utf8")).match(/<script id="poster-script">([\s\S]*?)<\/script>/) || ["", ""];
const OWN_HASH = createHash("sha256").update(OWN_SCRIPT[1], "utf8").digest("base64");
// HTML's own white space. JavaScript's \s holds more (a no-break space), and would cut attributes in other places.
const WS = "[\\t\\n\\f\\r ]";
// The start of the file, as every poster this plugin writes has it: doctype, <html>, <head>, with nothing between
// them. The policy goes right after that <head>, so it comes before anything the poster holds.
const ATTRS = `(?:${WS}+[a-zA-Z][\\w:-]*(?:${WS}*=${WS}*(?:"[^"<>]*"|'[^'<>]*'|[^\\s"'<>=\`]+))?)*${WS}*`;
const DOC_START = new RegExp(`^\\uFEFF?${WS}*<!doctype html>${WS}*<html${ATTRS}>${WS}*<head${ATTRS}>`, "i");
export function withPolicy(html) {
  const cleaned = lf(html).replace(/\s*<meta\b[^>]*http-equiv\s*=\s*["']?content-security-policy["']?[^>]*>/gi, "");
  const start = cleaned.match(DOC_START)?.[0];
  if (!start) return cleaned; // no safe place for the policy: activeContent reports it, and the poster is refused
  const hash = OWN_SCRIPT[0] && cleaned.includes(OWN_SCRIPT[0]) ? OWN_HASH : null;
  const policy = `default-src 'none'; script-src ${hash ? `'sha256-${hash}'` : "'none'"}; style-src 'unsafe-inline'; img-src file: data: blob:; font-src file: data:; base-uri file:; form-action 'none'`;
  const rest = cleaned.slice(start.length).replace(/^\s*<meta charset=["']?utf-8["']?\s*\/?>/i, "");
  return `${start}\n<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${policy}">${rest}`;
}
// Every start tag the text could hold, however a browser reads the parts around it: a tag is read from each "<"
// that a letter follows, by HTML's rules for attributes. Comments, styles and attribute values are not skipped,
// because where they end is for the browser to say. So markup in a comment counts too.
const SPACE = new Set(["\t", "\n", "\f", "\r", " "]);
function* startTags(html) {
  const open = /<([a-zA-Z][^\t\n\f\r />]*)/g;
  // Tags left open are each read to the end of the file, so many of them take time that grows with the square of
  // their number. No real poster needs this much reading; one that does is refused instead of read.
  let spent = 0; const most = 20 * html.length + 2e7;
  for (let m; (m = open.exec(html));) {
    const attrs = []; let i = open.lastIndex;
    const until = (from, stop) => { let j = from; while (j < html.length && !SPACE.has(html[j]) && !stop.includes(html[j])) j++; return j; };
    const spaces = (from, also = "") => { let j = from; while (j < html.length && (SPACE.has(html[j]) || (also && html[j] === also))) j++; return j; };
    while ((i = spaces(i, "/")) < html.length) {
      if (html[i] === ">") break;
      const end = until(i + 1, "/>="), name = html.slice(i, end).toLowerCase(); let value = "";
      i = spaces(end);
      if (html[i] === "=") {
        i = spaces(i + 1);
        const q = html[i];
        if (q === '"' || q === "'") { const e = html.indexOf(q, i + 1); if (e < 0) { attrs.push([name, html.slice(i + 1, i + 1000)]); break; } value = html.slice(i + 1, e); i = e + 1; }
        else { const e = until(i, ">"); value = html.slice(i, e); i = e; }
      }
      attrs.push([name, value]);
    }
    if ((spent += i - open.lastIndex) > most) { yield { tag: "", attrs: [], tangled: true }; return; }
    // A tag with no end is reported as well: what ends it in a browser may be the plugin's own script, left out here.
    yield { tag: m[1].toLowerCase(), attrs };
  }
}
// A link as the browser reads it: character references decoded, spaces and control characters dropped.
const NAMED = { colon: ":", tab: "", newline: "", sol: "/", bsol: "\\" };
const linkText = (v) => v
  .replace(/&#(?:x([0-9a-f]+)|(\d+));?/gi, (_, h, d) => { const n = parseInt(h ?? d, h ? 16 : 10); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ""; })
  .replace(/&(colon|tab|newline|sol|bsol);/gi, (_, n) => NAMED[n.toLowerCase()])
  .replace(/[\u0000-\u0020]/g, "").toLowerCase();
const LINK_ATTRS = new Set(["href", "src", "action", "formaction", "xlink:href", "data", "to", "from", "by", "values", "background", "poster"]);
const FRAMES = new Set(["iframe", "frame", "frameset", "object", "embed", "applet", "portal", "fencedframe"]);
// Anything else that could run or load: other scripts, inline event handlers, javascript: links, frames,
// plug-ins, refreshes, forms. Returns a list of findings; an empty list means the file is plain content.
export function activeContent(html) {
  const n = {};
  const hit = (what) => { n[what] = (n[what] || 0) + 1; };
  for (const { tag, attrs, tangled } of startTags(OWN_SCRIPT[0] ? lf(html).replace(OWN_SCRIPT[0], () => " ") : html)) {
    if (tangled) hit("run(s) of unclosed markup too long to read");
    const get = (k) => linkText(attrs.find(([a]) => a === k)?.[1] ?? "");
    if (tag === "script" || tag.endsWith(":script")) hit("script(s) that are not the plugin's own");
    if (attrs.some(([a]) => /^on[a-z]/.test(a))) hit("inline event handler(s)");
    if (attrs.some(([a, v]) => LINK_ATTRS.has(a) && /(?:^|;)(?:javascript|vbscript):/.test(linkText(v)))) hit("javascript: link(s)");
    if (FRAMES.has(tag)) hit("frame(s) or plug-in(s)");
    if (tag === "noscript") hit("noscript block(s)");
    if (tag === "form") hit("form(s)");
    if (tag === "meta") {
      const equiv = get("http-equiv");
      if (equiv === "refresh") hit("page refresh(es)");
      if ((attrs.some(([a]) => a === "charset") && get("charset") !== "utf-8") || (equiv === "content-type" && !/charset=utf-8$/.test(get("content")))) hit("character set(s) other than UTF-8");
    }
    if ((tag === "link" || tag === "base") && /^(?:(?:https?:)?[\\/]{2}|file:(?:[\\/]{2}(?![\\/])|[\\/]{4}))/.test(get("href"))) hit("link(s) to the web in the page head");
  }
  const found = Object.entries(n).map(([what, k]) => `${k} ${what}`);
  if (!DOC_START.test(html)) found.push("a start other than <!doctype html>, <html>, <head>, which leaves the security policy no safe place");
  return found;
}
export const sha256File = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");
