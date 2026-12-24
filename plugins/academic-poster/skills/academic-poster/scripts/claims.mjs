// Check every number on a poster against claims.json, and every Verified claim against its source file.
//
//   node claims.mjs <poster.html> [--claims claims.json] [--sources <folder>] [--json]
//
// The status written in claims.json is a claim about the evidence; this script tests it. A Verified quote must be
// in its source file (ignoring Markdown emphasis, table pipes and line breaks) and must contain the value. A source
// that cannot be opened is NOT_VERIFIED, never a pass.
// Exit: 0 pass · 1 a check failed · 2 usage error · 3 nothing failed but something could not be verified.
import { existsSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { parseArgs, namesOf, printJson } from "./lib.mjs";

const USAGE = "usage: node claims.mjs <poster.html> [--claims claims.json] [--sources <folder>] [--accept-edits] [--json]";
const args = parseArgs(process.argv.slice(2), ["claims", "sources"]);
if (args.has("help")) { console.log(USAGE); process.exit(0); }
const posterPath = args.positional[0];
if (!posterPath || !existsSync(posterPath)) { console.error(USAGE); process.exit(2); }
const posterDir = dirname(resolve(posterPath));
const claimsPath = resolve(args.get("claims") || [join(posterDir, "claims.json"), join(posterDir, "..", "claims.json")].find(existsSync) || join(posterDir, "claims.json"));

/* ---------- A small HTML reader: elements, attributes and text, enough for the template ---------- */
const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
function parseHtml(src) {
  const root = { tag: "#root", attrs: {}, children: [], parent: null };
  let cur = root;
  const re = /<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>|<\/?([a-zA-Z][\w:-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*\/?>|([^<]+)/g;
  for (const m of src.matchAll(re)) {
    if (m[0].startsWith("<!--") || m[1]) continue;
    if (m[4] !== undefined) { cur.children.push({ text: m[4] }); continue; }
    const tag = m[2].toLowerCase();
    if (m[0].startsWith("</")) {
      let n = cur; while (n && n.tag !== tag) n = n.parent;
      if (n && n.parent) cur = n.parent;
      continue;
    }
    const attrs = {};
    for (const a of (m[3] || "").matchAll(/([^\s=>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) attrs[a[1].toLowerCase()] = a[2] ?? a[3] ?? a[4] ?? "";
    const el = { tag, attrs, children: [], parent: cur };
    cur.children.push(el);
    if (!VOID.has(tag) && !m[0].endsWith("/>")) cur = el;
  }
  return root;
}
const decode = (s) => s.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
// The text as a reader sees it: a block or a line break separates words, an inline tag such as <span> does not,
// so "(p = <span>0.41</span>)" reads "(p = 0.41)".
const BLOCK = new Set(["p", "li", "ul", "ol", "br", "div", "section", "article", "header", "footer", "figure", "figcaption", "blockquote", "table", "caption", "thead", "tbody", "tr", "td", "th", "dl", "dt", "dd", "h1", "h2", "h3", "h4"]);
const textOf = (n) => {
  if (n.text !== undefined) return decode(n.text);
  const inner = (n.tag === "sup" ? "^" : "") + n.children.map(textOf).join("");
  return BLOCK.has(n.tag) ? ` ${inner} ` : inner;
};
const hasClass = (n, c) => (n.attrs?.class || "").split(/\s+/).includes(c);
function* walk(n) { yield n; for (const c of n.children || []) if (c.tag) yield* walk(c); }
const closest = (n, pred) => { for (let p = n; p; p = p.parent) if (p.tag && pred(p)) return p; return null; };

/* ---------- Normalising text and numbers ---------- */
// Same text for matching: no Markdown emphasis, no table pipes or bullets, one kind of dash and minus, single spaces.
// Full-width digits, letters and signs (99％, ～) are read as their usual forms; the full-width comma is not,
// because it separates numbers and never groups thousands.
const plainCased = (s) => String(s)
  .replace(/[０-９Ａ-Ｚａ-ｚ％＋－＜＞＝～]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0)).replace(/〜/g, "~").replace(/≦/g, "<=").replace(/≧/g, ">=").replace(/(?<=\d)．(?=\d)/g, ".")
  .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]+/g, (m) => "^" + [...m].map((ch) => "0123456789+-"["⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻".indexOf(ch)]).join(""))
  .replace(/[\u2212\u2012\u2013\u2014]/g, "-").replace(/[\u00a0\u2009\u202f\u2007]/g, " ").replace(/≤/g, "<=").replace(/≥/g, ">=")
  .replace(/[*_`]/g, "").replace(/\|/g, " ").replace(/^\s*[-+>#]+\s+/gm, " ")
  .replace(/\$([^$]*)\$/g, "$1").replace(/\\(?:rightarrow|to)\b/g, "→")
  .replace(/\s+/g, " ").trim();
const plain = (s) => plainCased(s).toLowerCase();
// Numbers as written. 1,234 is 1234 (commas or thin spaces only, so table cells "1.76 312.0" stay apart).
// A minus counts only when it is not a hyphen inside a name: "GPT-4" and "rank-256" are 4 and 256.
// Number words (one … twenty, thirty … ninety, hundred) count as numbers, so "nine" never matches "eight".
const WORDS = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, twice: 2, thrice: 3, half: 0.5, single: 1, double: 2, triple: 3 };
const WORD_RE = new RegExp(`\\b(${namesOf(WORDS).join("|")})\\b`, "g");
// Names are written in scripts with capitals (GPT-4, H2O, β2). A number beside a letter of any other script
// (Chinese, Japanese, Korean, …) is running text: those languages put no space around it.
const IN_NAME = /[\p{LC}@#_]/u;
// LaTeX as it is in a source file: 45\%, 8{,}000, 1\,234, 3.5\times10^{-9}, \num{1.2e3}, $0.37$--$0.45$. Only the
// reading of numbers uses this; a quote must still be in the source as it is written there.
const TEX_SIGN = { le: "<=", leq: "<=", leqslant: "<=", lesssim: "<=", ge: ">=", geq: ">=", geqslant: ">=", gtrsim: ">=", lt: "<", gt: ">", sim: "≈", simeq: "≈", approx: "≈", times: "×", cdot: "·", pm: "±", mu: "µ", textmu: "µ", percent: "%" };
const TEX_SIGN_RE = new RegExp(`\\\\(${namesOf(TEX_SIGN).join("|")})(?![A-Za-z])\\s?`, "g");
const TEX_FONT = /\\(?:text(?:bf|it|rm|sf|tt|normal)?|math(?:bf|it|rm|sf)|emph|bm|boldsymbol|num)\s*(?:\[[^\]]*\])?\{([^{}]*)\}/g;
const readTex = (s) => s
  .replace(/(?<=\d)\{,\}(?=\d{3}(?!\d))/g, ",").replace(/\^\{\s*([-+−]?\d+)\s*\}/g, "^$1").replace(/\{([-+−])\}/g, "$1")
  .replace(TEX_FONT, "$1").replace(TEX_FONT, "$1").replace(/\\(?:SI|qty)\s*(?:\[[^\]]*\])?\{([^{}]*)\}\s*\{([^{}]*)\}/g, "$1 $2")
  .replace(/\\%/g, "%").replace(/\\[,;:]/g, "\u2009").replace(/\\!/g, "").replace(TEX_SIGN_RE, (_, name) => TEX_SIGN[name])
  .replace(/(?<=\d)\s?·\s?(?=10[\^⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻])/g, "×")
  // "--" between two numbers is a dash, unless the first is negative: "-0.5--0.2" may end at -0.2.
  .replace(/\$--\$(?=[-−\d.])/g, "$ - $").replace(/(?<![-−\d.])(\d[\d.,]*(?:\s?%)?\$?)--(?=\$?\d)/g, "$1 - ");
// Does the text end with a number that a range can start from: "35", "35%", "5 ms", "10^-3"? Not when that number
// is part of a name (claude-3-5, ViT-L/14-336) or of an identifier (0000-0002).
const ONE = "\\d+(?:\\.\\d+)?(?:e[+-]?\\d+|\\s?[x×]\\s?10\\^[+-]?\\d+|\\^[+-]?\\d+)?";
const RANGE_UNIT = "%|x|×|ns|µs|μs|us|ms|s|sec|min|h|hr|ng|µg|μg|ug|mg|g|kg|nm|µm|μm|um|mm|cm|km|µl|μl|ml|l|°c|°|k|m|bn|hz|khz|mhz|ghz|mev|kev|ev|mw|kw|w|mv|kv|v|pa|kpa|mpa|gpa|db|pp|px|kb|mb|gb|tb";
const RANGE_START = new RegExp(`(?<![\\p{LC}\\d._@#/^]|[\\p{LC}\\d._@#/]-)-?(?:${ONE}[-/])*${ONE}(?:\\s?(?:${RANGE_UNIT}))?$`, "u");
function rangeEndsAt(s, dash) {
  const left = s.slice(Math.max(0, dash - 60), dash), right = s.slice(dash + 1, dash + 12);
  if (!RANGE_START.test(left)) return false;
  if (/(?:^|\D)(?:1[89]|20)\d\d(?:-\d{1,2})?$/.test(left) && /^\d{1,2}(?!\d|\.\d|\s?%)/.test(right)) return false; // 2024-05-12, 2019-21
  if (/^0\d/.test(right) || /(?:^|[^\d.])0\d+$/.test(left) || /\b(?:isbn|issn|orcid|tel|phone)[\s:.\d-]*$/.test(left)) return false;
  return true;
}
// A unit written straight after the digits: 500ms, 3.2GHz, 40mAh. Case counts (mM is not mm). Left out because they
// are also names: G, T, A, B, M, D, F, S, L, C, N, J (5G, 3T, 2A, 7B, 3D, 16S), k, d, m, pm and in. For K see isKelvin.
const UNIT_AFTER = new RegExp("^(?:" + [
  "[fpnµμum]?s|secs?|mins?|hrs?|h|yrs?", "[fnµμumck]m", "[pnµμumk]?g", "[pnµμumk]?mol", "[pnµμum]M", "[nµμumd][Ll]", "[kM]?Da",
  "[kMGT]?Hz", "[mkMG]?eV", "[mkMGh]?Pa", "[nµμumk]?V", "[nµμumkMG]?W", "[mkMGT]?Wh", "[nµμumk]A", "m?Ah", "[mkM]J", "k?cal", "[mkM]N", "[mµμun]T", "[mµμ]K", "[mkM]?[ΩΩ]",
  "[kKMGTP]i?B", "[kMG]bp?", "bp|bps|[kMGT]bps", "dB[mi]?", "pp[mbt]?", "rpm|fps|mph|dpi|ppi|px", "wt%|at%|vol%", "lbs?|oz|ft",
].join("|") + ")(?![\\p{L}\\d]|[_@#])", "u");
// 300K is a temperature, 4K a screen and "ImageNet 21K" a name. A joined K counts beside a word for temperature, and
// otherwise from two digits (or a decimal) on, unless a capitalised name stands before it.
const KELVIN_NEAR = /[温溫]度|[低高室常][温溫]|退火|冷却|冷卻|temperature|cryogenic|cooled|heated|annealed|kelvin/i;
const START_WORD = /(?:^|[^\p{L}])(?:At|From|To|In|Near|Below|Above|Between|Around|About|Only|Over|Under)\s$/u;
const isKelvin = (t) => /^K(?![\p{LC}\d_@#])/u.test(t.tail)
  && (KELVIN_NEAR.test(t.lead + " " + t.tail) || (/^-?(?:\d{2,}|\d+\.\d+)$/.test(t.value) && (!/\p{Lu}[\p{LC}\d-]*\s$/u.test(t.lead) || START_WORD.test(t.lead))));
// The same before Chinese, Japanese or Korean text, where the unit ends at the script change.
const hasUnit = (tail) => UNIT_AFTER.test(tail.replace(/[^\P{L}\p{LC}]/gu, " "));
function numberParts(raw) {
  // An em dash after a letter, or a double one, is punctuation: "准确率——95%" is not -95%.
  const cased = plainCased(readTex(String(raw)).replace(/(?<=\p{L})[—―]+(?=\d)|[—―]{2,}(?=\d)/gu, "— ").replace(/(\d)[\u2009\u202f](?=\d{3}\b)/g, "$1")).replace(/(?<![\d.])(\d{1,3})((?:,\d{3})+)(?![\d])/g, (_, a, b) => a + b.replace(/,/g, ""));
  const s = cased.toLowerCase();
  const out = [];
  // A number, with an exponent if it has one: 1e-3, 2 × 10^-3, 10^-3 (superscripts were turned into ^).
  for (const m of s.matchAll(/(-?)(\d+(?:\.\d+)?)(?:e(?=[+-]?\d)([+-]?\d+)|\s?[x×]\s?10\^([+-]?\d+)|\^([+-]?\d+))?/g)) {
    const before = s[m.index - 1] || " ", after = s[m.index + m[0].length] || " ";
    const range = !!m[1] && rangeEndsAt(s, m.index); // the upper end of 35-99%
    if (!range && /[\d.^]/.test(before)) continue; // the tail of something else: a version 1.2.3, an exponent, a date
    const minus = m[1] && !range && !/[\p{LC}\d)\]]/u.test(before);
    let num = m[2].replace(/^0+(?=\d)/, "");
    const exp = m[3] ?? m[4];
    if (exp !== undefined) num += "e" + String(+exp); else if (m[5] !== undefined) num += "^" + String(+m[5]);
    const named = !range && IN_NAME.test(before); // GPT-4, L2, x86, rank-256, hit@50
    // What qualifies the number: a comparison sign before it, a percent sign or a unit word after it.
    const lead = s.slice(Math.max(0, m.index - 3), m.index + (m[1] && !minus ? 0 : 0));
    // The signs a source may write differently are read as one: ∼ and ≃ as ≈, ≤ as <=, ≥ as >=.
    // A tilde between two numbers (35~99%) is a range, not "about".
    const tilde = lead.match(/[~∼](\s?)$/), beforeTilde = tilde && s.slice(Math.max(0, m.index - 60), m.index - tilde[0].length);
    const cmp = tilde && beforeTilde.endsWith(tilde[1]) && RANGE_START.test(beforeTilde.slice(0, beforeTilde.length - tilde[1].length)) ? "" : ({ "∼": "≈", "~": "≈", "≃": "≈", "≤": "<=", "≥": ">=", "≲": "<=", "≳": ">=" })[(lead.match(/(<=|>=|≤|≥|≲|≳|<|>|≈|≃|∼|~)\s?$/) || [])[1]] ?? ((lead.match(/(<=|>=|<|>|≈)\s?$/) || [])[1] || "");
    const tail = s.slice(m.index + m[0].length, m.index + m[0].length + 14);
    const pct = /^\s?%/.test(tail);
    const unit = pct ? "%" : (tail.match(/^\s?([\p{LC}µ°][\p{LC}µ°/]{0,11}|\p{L}{1,12})/u) || [])[1] || ""; // "5 mg的" is in mg
    out.push({ value: (minus ? "-" : "") + num, index: m.index + (range ? 1 : 0), length: m[0].length - (range ? 1 : 0), named, range, unitAfter: after, lead: cased.slice(Math.max(0, m.index - 24), m.index + (range ? 1 : 0)), tail: cased.slice(m.index + m[0].length, m.index + m[0].length + 24), cmp, pct, unit });
  }
  for (const m of s.matchAll(WORD_RE)) out.push({ value: String(WORDS[m[1]]), index: m.index, length: m[0].length, named: false, word: true, cmp: "", pct: false, unit: "" });
  return { text: s, parts: out };
}
// How to file a number the source has in another form.
const CONVERTED = "If it is the source's number in another unit, or rounded to tens, record that number as its own claim and this one as Derived (formula \"C1 * 60\", or \"C1\" with \"decimals\": -1)";
const numbers = (s) => numberParts(s).parts.map((t) => t.value);

/* ---------- Load ---------- */
const html = readFileSync(posterPath, "utf8");
const doc = parseHtml(html);
const bodyNode = [...walk(doc)].find((n) => n.tag === "body") || doc;
const bound = [...walk(bodyNode)].filter((n) => n.attrs && "data-claim" in n.attrs);
// Does the reader see this claim's number as a percentage although its tag holds the digits only? Everywhere it is
// shown: a % right after it (or after the other end of its range, or its ±), or in the head of its table column or row.
const PERCENT_NEXT = /^\s?(?:(?:[-–—~～±]|to\b|and\b|[至到和])\s?[-+−]?\d+(?:\.\d+)?\s?)?[%％]/;
const textAfter = (n) => {
  let out = "";
  for (let p = n; p.parent && !BLOCK.has(p.tag) && out.length < 40; p = p.parent) out += p.parent.children.slice(p.parent.children.indexOf(p) + 1).map(textOf).join("");
  return out;
};
const cellHeads = (n) => {
  const cell = closest(n, (p) => p.tag === "td"), row = cell && closest(cell, (p) => p.tag === "tr"), table = row && closest(row, (p) => p.tag === "table");
  const cells = (tr) => tr.children.filter((x) => x.tag === "td" || x.tag === "th"), first = table && [...walk(table)].find((x) => x.tag === "tr");
  const plainRows = first && ![...cells(first), ...cells(row)].some((x) => x.attrs.colspan); // merged cells: the column is not known
  const head = plainRows && first !== row ? cells(first)[cells(row).indexOf(cell)] : null;
  const rowHead = row ? cells(row)[0] : null;
  return `${head ? textOf(head) : ""} ${rowHead && rowHead !== cell ? textOf(rowHead) : ""}`;
};
const percentShown = (id) => { const at = bound.filter((n) => n.attrs["data-claim"] === id); return at.length > 0 && at.every((n) => PERCENT_NEXT.test(textAfter(n)) || /[%％]/.test(cellHeads(n))); };
const statValues = [...walk(bodyNode)].filter((n) => hasClass(n, "stat-value"));

const items = [];   // one row per claim or problem
const add = (state, code, message, extra = {}) => items.push({ state, code, message, ...extra });

let ledger = null;
if (!existsSync(claimsPath)) {
  add("FAIL", "NO_CLAIMS_FILE", `no claims.json at ${relative(process.cwd(), claimsPath)}: list every number with its source before layout`);
} else {
  try { ledger = JSON.parse(readFileSync(claimsPath, "utf8")); }
  catch (e) { console.error(`claims.json is not valid JSON: ${e.message}`); process.exit(2); }
}

const accepted = []; // ids whose hand-edit mark may be cleared
const counts = { verified: 0, derived: 0, unverified: 0, conflicting: 0, userModified: 0, notVerified: 0 };
const qualifierItems = [];

if (ledger) {
  const claims = Array.isArray(ledger.claims) ? ledger.claims : [];
  const byId = new Map();
  const sourceRoot = args.get("sources") ? resolve(args.get("sources"))
    : ledger.sources?.root ? (isAbsolute(ledger.sources.root) ? ledger.sources.root : resolve(dirname(claimsPath), ledger.sources.root)) : null;
  // claims.json may come from someone else: a root it names must lie inside its own folder. Anything wider
  // has to be chosen by the person running the check, with --sources.
  const declaredOutside = !args.get("sources") && sourceRoot && (() => { const rel = relative(dirname(claimsPath), sourceRoot); return rel.startsWith("..") || isAbsolute(rel); })();
  const rootOk = !declaredOutside && sourceRoot && existsSync(sourceRoot) && statSync(sourceRoot).isDirectory();
  const fileCache = new Map();
  const readSource = (rel) => {
    if (!rootOk) return null;
    // The file must be inside the sources folder after resolving symbolic links: "../source2/x" and a link
    // pointing outside are both treated as unreadable.
    let p;
    try { p = realpathSync(resolve(sourceRoot, rel)); } catch { return null; }
    const inside = relative(realpathSync(sourceRoot), p);
    if (inside === "" || inside.startsWith("..") || isAbsolute(inside)) return null;
    if (!fileCache.has(p)) {
      const raw = statSync(p).isFile() ? readFileSync(p, "utf8") : null;
      // A word broken across lines ("evalu-\nation") matches either way.
      fileCache.set(p, raw === null ? null : [plain(raw), plain(raw.replace(/(\p{L})-[ \t]*\r?\n\s*(?=\p{L})/gu, "$1"))]);
    }
    return fileCache.get(p);
  };

  for (const c of claims) {
    if (!c.id || !c.value || !c.status) { add("FAIL", "MALFORMED", `a claim needs id, value and status: ${JSON.stringify(c).slice(0, 80)}`); continue; }
    if (byId.has(c.id)) add("FAIL", "DUPLICATE_ID", `claim id ${c.id} appears twice`, { id: c.id });
    byId.set(c.id, c);
  }

  // Evidence for each claim, as the source shows it, not as the record says.
  const settled = new Map(); // id → "Verified" | "Derived" | other
  for (const c of claims) {
    if (!c.id || !c.value) continue;
    const label = `${c.id} (${c.value}${c.unit ? ` ${c.unit}` : ""})`;
    switch (c.status) {
      case "Verified": {
        const src = c.source || {};
        if (!src.file || !src.quote) { add("FAIL", "NO_SOURCE", `${label} is Verified but has no source file or quote`, { id: c.id }); counts.conflicting++; break; }
        const text = readSource(src.file);
        if (text === null) {
          add("NOT_VERIFIED", "SOURCE_UNAVAILABLE", `${label}: cannot open ${src.file}${rootOk ? "" : declaredOutside ? " (claims.json points outside its own folder: pass --sources <folder> to allow it)" : sourceRoot ? ` (no folder ${sourceRoot})` : " (no sources root: set sources.root in claims.json or pass --sources)"}`, { id: c.id });
          counts.notVerified++; break;
        }
        const parts = String(src.quote).split(/\.\.\.|…/).map(plain).filter((p) => p.length > 0);
        // Parts of a quote split with ... must appear in order, within a short stretch of the source.
        // (PDF text can interleave figure labels, so every occurrence of the first part is tried.)
        const inOrder = (t) => {
          if (!t.includes(parts[0])) return parts[0];
          let worst = parts[parts.length - 1];
          for (let start = t.indexOf(parts[0]); start >= 0; start = t.indexOf(parts[0], start + 1)) {
            let at = start + parts[0].length, ok = true;
            for (const p of parts.slice(1)) { const i = t.indexOf(p, at); if (i < 0 || i - start > 3000) { ok = false; worst = p; break; } at = i + p.length; }
            if (ok) return null;
          }
          return worst;
        };
        const miss = text.map(inOrder);
        if (miss.every((m) => m !== null)) { add("FAIL", "QUOTE_NOT_IN_SOURCE", `${label}: the quote is not in ${src.file}${parts.length > 1 ? " (in this order, close together)" : ""}: "${miss[0].slice(0, 90)}"`, { id: c.id }); counts.conflicting++; break; }
        // Every number of the value must be in the quote exactly as written: same digits, same sign, same
        // exponent, with the same comparison sign and the same percent sign or unit word. Rounding is accepted
        // only when the record says so ("rounded": true in source).
        const want = numberParts(c.value).parts, have = numberParts(src.quote).parts;
        const dec = (v) => (v.split("e")[0].split(".")[1] || "").length;
        const roundsTo = (q, w) => src.rounded === true && !/[e^]/.test(q + w) && dec(q) > dec(w) && Math.abs(+(+q).toFixed(dec(w)) - +w) < 1e-9 && (+q < 0) === (+w < 0);
        const problems = [];
        const matchIn = (parts) => {
          for (const w of want) {
            const same = parts.filter((q) => q.value === w.value || roundsTo(q.value, w.value));
            if (!same.length) {
              const flipped = parts.some((q) => q.value.replace(/^-/, "") === w.value.replace(/^-/, ""));
              const near = parts.some((q) => !/[e^]/.test(q.value + w.value) && dec(q.value) > dec(w.value) && Math.abs(+(+q.value).toFixed(dec(w.value)) - +w.value) < 1e-9);
              problems.push(["VALUE_NOT_IN_QUOTE", `${w.value} is not in its quote from ${src.file}${flipped ? " (the quote has it with the other sign)" : near ? ' (the quote has a longer number: record "rounded": true in source if rounding is intended)' : `. ${CONVERTED}`}`]);
              continue;
            }
            if (!same.some((q) => q.cmp === w.cmp)) problems.push(["COMPARATOR_DIFFERS", `${w.cmp || "no sign"} before ${w.value}, but the quote has ${[...new Set(same.map((q) => q.cmp || "no sign"))].join(" or ")}`]);
            else if (!same.some((q) => q.cmp === w.cmp && q.pct === w.pct) && !(!w.pct && percentShown(c.id))) problems.push(["UNIT_DIFFERS", `${w.value}${w.pct ? "%" : ""} is ${w.pct ? "a percentage" : "not a percentage"} here, but ${w.pct ? "not " : ""}in the quote`]);
            else if (w.unit && w.unit !== "%" && !same.some((q) => q.unit === w.unit)) problems.push(["UNIT_DIFFERS", `"${w.value} ${w.unit}" is not in the quote (the quote has ${[...new Set(same.map((q) => `"${q.value} ${q.unit}"`))].join(" or ")})`]);
          }
        };
        // For a table row, source.cell (1-based, counting non-empty cells split by | or 2+ spaces) pins the column.
        if (Number.isInteger(src.cell)) {
          const cells = String(src.quote).split(/\s*\|\s*|\s{2,}/).map((x) => x.trim()).filter(Boolean);
          const cell = cells[src.cell - 1];
          matchIn(have);
          if (!problems.length) {
            const before = problems.length;
            if (cell == null) problems.push(["WRONG_CELL", `cell ${src.cell} of the quoted row is missing`]);
            else { const inCell = numberParts(cell).parts; const saved = problems.length; matchIn(inCell); if (problems.length > saved) { problems.length = before; problems.push(["WRONG_CELL", `cell ${src.cell} of the quoted row is "${cell}", not ${c.value}`]); } }
          }
        } else matchIn(have);
        if (problems.length) { add("FAIL", problems[0][0], `${label}: ${problems[0][1]}`, { id: c.id }); counts.conflicting++; break; }
        settled.set(c.id, "Verified"); counts.verified++;
        add("PASS", "VERIFIED", `${label} ← ${src.file}${src.locator ? `, ${src.locator}` : ""}`, { id: c.id });
        break;
      }
      case "Derived": break; // after all Verified claims are known
      case "Unverified": counts.unverified++; add("NOT_VERIFIED", "UNVERIFIED", `${label} is Unverified: it may appear on a draft, not on a print-ready poster`, { id: c.id }); break;
      case "Conflicting": counts.conflicting++; add("FAIL", "CONFLICTING", `${label} is marked Conflicting: fix the poster or the record`, { id: c.id }); break;
      case "User-modified": counts.userModified++; add("NOT_VERIFIED", "USER_MODIFIED", `${label} was edited by hand: re-check it against the source`, { id: c.id }); break;
      default: add("FAIL", "BAD_STATUS", `${label}: unknown status "${c.status}"`, { id: c.id });
    }
  }
  // Derived claims: the formula must reproduce the value from settled inputs.
  const numOf = (c) => { const n = numbers(c.value); return n.length === 1 ? +n[0] : NaN; };
  let pending = claims.filter((c) => c.status === "Derived");
  for (let sweep = 0; sweep < 5 && pending.length; sweep++) {
    const next = [];
    for (const c of pending) {
      const d = c.derived || {}, label = `${c.id} (${c.value})`;
      const from = Array.isArray(d.from) ? d.from : [];
      if (!from.length || !d.formula) { add("FAIL", "DERIVED_SPEC", `${label} needs derived.from and derived.formula`, { id: c.id }); counts.conflicting++; continue; }
      if (from.some((id) => byId.get(id)?.status === "Derived" && !settled.has(id))) { next.push(c); continue; }
      const bad = from.filter((id) => !["Verified", "Derived"].includes(settled.get(id)));
      if (bad.length) { add(bad.some((id) => !byId.has(id)) ? "FAIL" : "NOT_VERIFIED", "DERIVED_INPUT", `${label} depends on ${bad.join(", ")}, which ${bad.length > 1 ? "are" : "is"} not verified`, { id: c.id }); counts.notVerified++; continue; }
      let expr = String(d.formula);
      for (const id of [...from].sort((a, b) => b.length - a.length)) expr = expr.split(id).join(`(${numOf(byId.get(id))})`);
      if (!/^[\d\s.+\-*/()eE]+$/.test(expr)) { add("FAIL", "DERIVED_FORMULA", `${label}: formula may use + - * / ( ), numbers and claim ids only`, { id: c.id }); counts.conflicting++; continue; }
      let got; try { got = Function(`"use strict"; return (${expr});`)(); } catch { got = NaN; }
      // "decimals": -1 rounds to tens, -2 to hundreds.
      const roundTo = (v, n) => (n < 0 ? Math.round(v / 10 ** -n) * 10 ** -n : +v.toFixed(Math.min(n, 20)));
      const decimals = Number.isInteger(d.decimals) ? d.decimals : (String(numbers(c.value)[0] || "").split(".")[1] || "").length;
      const want = numOf(c);
      if (!Number.isFinite(got) || !Number.isFinite(want) || Math.abs(roundTo(got, decimals) - want) > (decimals < 0 ? 1e-9 : 10 ** -decimals / 2 + 1e-9)) {
        add("FAIL", "DERIVED_MISMATCH", `${label}: ${d.formula} gives ${Number.isFinite(got) ? roundTo(got, Math.max(decimals, 0) + 2) : "nothing"}, not ${c.value}`, { id: c.id }); counts.conflicting++; continue;
      }
      settled.set(c.id, "Derived"); counts.derived++;
      add("PASS", "DERIVED", `${label} = ${d.formula}`, { id: c.id });
    }
    pending = next;
  }
  for (const c of pending) { add("FAIL", "DERIVED_CYCLE", `${c.id}: derived inputs never settle (a cycle?)`, { id: c.id }); counts.conflicting++; }

  // The poster: every bound number shows its record's value, and keeps its qualifiers nearby.
  for (const n of bound) {
    const id = n.attrs["data-claim"], c = byId.get(id), shown = textOf(n).trim();
    if (!c) { add("FAIL", "UNKNOWN_ID", `the poster shows "${shown}" as ${id}, which is not in claims.json`, { id }); continue; }
    if ("data-edited" in n.attrs && n.attrs["data-edited"] === "true") {
      // A hand edit stays flagged until claims.json agrees with it and its source check passes; then
      // --accept-edits clears the mark in the poster file.
      const agrees = ["Verified", "Derived"].includes(settled.get(id)) && plain(shown).replace(/\s+/g, "").replace(/^\+/, "") === plain(c.value).replace(/\s+/g, "").replace(/^\+/, "");
      if (agrees && args.has("accept-edits")) accepted.push(id);
      else add("NOT_VERIFIED", "EDITED_ON_POSTER", `${id} was edited in the browser: "${shown}"; ${agrees ? "it now matches its verified record: run again with --accept-edits to clear the mark" : "update claims.json so its record and source quote support the new value"}`, { id });
    }
    // The poster must show the record's value itself: same digits, signs, comparison signs and units.
    const squash = (t) => plain(t).replace(/\s+/g, "").replace(/^\+/, "");
    if (squash(shown) !== squash(c.value)) add("FAIL", "SHOWN_DIFFERS", `${id}: the poster shows "${shown}", the record says "${c.value}"`, { id });
    // A qualifier must sit with its number: the same sentence block, list item, stat card or table row
    // (a table's caption and header row count for every row).
    const NEAR = new Set(["p", "li", "tr", "figcaption", "caption", "dd", "h1", "h2", "h3", "blockquote"]);
    const block = closest(n, (p) => NEAR.has(p.tag) || ["stat", "callout", "note", "lede"].some((k) => hasClass(p, k))) || closest(n, (p) => hasClass(p, "panel") || hasClass(p, "masthead")) || bodyNode;
    let nearText = textOf(block);
    if (block.tag === "tr") { const table = closest(block, (p) => p.tag === "table"); if (table) nearText += " " + [...walk(table)].filter((x) => x.tag === "caption" || x.tag === "thead" || x.tag === "th").map(textOf).join(" "); const fig = table && closest(table, (p) => p.tag === "figure"); if (fig) nearText += " " + [...walk(fig)].filter((x) => x.tag === "figcaption").map(textOf).join(" "); }
    // A table or a group of stat cards also takes the sentence right before it, which frames all of it.
    const group = closest(n, (p) => p.tag === "table" || hasClass(p, "stats"));
    if (group?.parent) { const sibs = group.parent.children.filter((x) => x.tag); const prev = sibs[sibs.indexOf(group) - 1]; if (prev && !hasClass(prev, "stats") && prev.tag !== "table") nearText += " " + textOf(prev); }
    // So does the panel's lead sentence (.lede), which frames the whole panel.
    const panel = closest(n, (p) => hasClass(p, "panel"));
    if (panel) nearText += " " + [...walk(panel)].filter((x) => hasClass(x, "lede")).map(textOf).join(" ");
    nearText = plain(nearText);
    for (const q of c.qualifiers || []) {
      const ok = nearText.includes(plain(q));
      qualifierItems.push({ state: ok ? "PASS" : "FAIL", id, qualifier: q });
      if (!ok) add("FAIL", "QUALIFIER_DROPPED", `${id}: "${q}" is not beside "${shown}" (same sentence, list item, card or table row, or the panel's lead sentence)`, { id });
    }
  }
}

// An untagged number that passes only because some claim has the same value: nothing ties it to that claim,
// so a person should look. Reported, not failed.
const sameValue = [];
// Every other number in the poster's visible text must be the value of some claim. Exempt: panel numbers,
// figure and table labels ("Fig. 3", "Table 2"), names with digits (GPT-4, L2, 3D), maths, and anything inside
// an element marked data-noclaim (use it only for numbers that are not findings: dates, section numbers).
if (ledger) {
  const claimValues = new Set((ledger.claims || []).flatMap((c) => numbers(c.value || "")));
  const SKIP_TAGS = new Set(["script", "style", "math", "svg", "img", "title", "head", "template", "noscript"]);
  const skip = (n) => (n.tag && SKIP_TAGS.has(n.tag)) || n.tag === "sub" || (n.tag === "sup" && /^\^?[\d\s,;*†‡§¶]{1,12}$/.test(textOf(n).trim()) && closest(n, (p) => hasClass(p, "masthead") || hasClass(p, "authors") || hasClass(p, "byline") || p.tag === "header")) || (n.attrs && ("data-claim" in n.attrs || "data-noclaim" in n.attrs || hasClass(n, "num") || hasClass(n, "toolbar") || hasClass(n, "qr") || (n.attrs["aria-hidden"] === "true")));
  const LABEL = /(?:§|\b(?:arxiv|doi|isbn)\s*:?|\b(?:fig(?:ure)?s?|tab(?:le)?s?|eq(?:uation)?s?|sec(?:tion)?s?|§|app(?:endix)?|alg(?:orithm)?|thm|theorem|lemma|corollary|corollaries|prop(?:osition)?s?|def(?:inition)?s?|theorems|lemmas|steps|stages|panels|rows|columns|lines|stage|level|track|panel|phase|part|round|ref|chapter|line|row|col(?:umn)?|version|label|seed|fold|layer|class|subject|config)\.?)\s*$/;
  const LABEL_LIST = /\b(?:figs?|figures?|tabs?|tables?|eqs?|equations?|secs?|sections?|appendix|appendices|algs?|algorithms?|theorems?|lemmas?|corollar(?:y|ies)|propositions?|definitions?|steps?|stages?|panels?|rows?|cols?|columns?|lines?)\.?\s*\d+(?:\.\d+)*[a-z]?(?:\s*(?:,|and|&|or|to|–|-)\s*\d+(?:\.\d+)*[a-z]?)*\s*(?:,|and|&|or|to|–|-|,\s*and)\s*$/i;
  // The same in Chinese, Japanese and Korean: 图2, 表1, 第3节, 图2、3和4, 2024年5月, 2.0版. One-character words count
  // only where they stand alone, so 代表5类 and 发表12篇 stay findings; so does a label word before a count (图5张).
  const CJK_LABEL = /(?:(?:^|[^\p{L}]|[见見如由在和与與及从從据據附对對看于於上下、\p{Script=Hiragana}])[图圖図表]|公式|方程|方程式|定理|引理|推论|推論|命题|命題|定义|定義|算法|演算法|アルゴリズム|附录|附錄|付録|步骤|步驟|阶段|階段|段階|ステップ|版本|バージョン|(?<!\p{L})(?:그림|표|식|부록|정리|단계|알고리즘))\s?$/u;
  const CJK_LIST = /^(.*?)(\d+(?:\.\d+)?\s?(?:[-~、和与與及至到と]|와|과)\s?)+$/u;
  const COUNTED = /^\s?(?:%|[例名个個张張篇幅条條次位人种種只隻株份件枚项項倍万萬亿億点點분명개장건]|[年月日小时時分秒度]|\p{LC})/u;
  const ORDINAL = /^\s?(?:[节節章页頁步轮輪行列层層类類组組折届屆卷期版条條款项項回절장행열층회]|阶段|階段|段階|部分|단계)/u;
  const isCjkLabel = (text, t) => {
    const before = text.slice(Math.max(0, t.index - 48), t.index), after = text.slice(t.index + t.length, t.index + t.length + 16);
    if (/^\s?版/.test(after)) return true; // 2.0版
    if (/^\s?[节節]/.test(after) && t.value.includes(".")) return true; // 见3.2节
    if (+t.value <= 12 && /^\s?月(?!间|間)/.test(after) || +t.value <= 31 && /月\s?$/.test(before) && /^\s?[日号號]/.test(after)) return true; // 5月12日
    if (+t.value <= 12 && /^\s?월/.test(after) || +t.value <= 31 && /월\s?$/.test(before) && /^\s?일/.test(after)) return true;
    if (!/^[1-9]\d?(?:\.\d{1,2})?$/.test(t.value) || t.cmp) return false;
    const list = before.match(CJK_LIST), head = list ? list[1] : before;
    if (/[第제]\s?$/.test(head)) return ORDINAL.test(after.replace(/^(?:\s?[-~、和与與及至到と]\s?\d{1,2})+/, ""));
    return CJK_LABEL.test(head) && !COUNTED.test(after);
  };
  const untraced = [];
  const visit = (n) => {
    if (n.text !== undefined) {
      const { text, parts } = numberParts(decode(n.text));
      let labelEnd = -1; // where the last label number ended: in "layer 3-5" the 5 is one too
      for (const t of parts) {
        if (t.named || t.word) continue;
        if (/^x (?:genomics|visium|chromium|multiome|xenium)\b/i.test(t.tail) && t.value === "10") continue; // the company 10x Genomics
        if (/^[35]$/.test(t.value) && /^['’′][\s-]?(?:end|utr|cap|terminus|untranslated|overhang)/i.test(t.tail)) continue; // 5' end
        if (/^s\b/.test(t.tail) && /^[1-9]0$/.test(t.value) && /\b(?:the|their|his|her|early|late)\s$/.test(text.slice(0, t.index))) continue; // in their 70s
        if (/^\p{LC}/u.test(t.unitAfter) && !hasUnit(t.tail) && !isKelvin(t) && !/^[x×]\b/i.test(t.unitAfter + text.slice(t.index + t.length + 1, t.index + t.length + 2))) continue; // 3D, 27B, 4o are names; 2x and 500ms count
        const lead = text.slice(Math.max(0, t.index - 14), t.index);
        if (LABEL.test(lead) || isCjkLabel(text, t)) { labelEnd = t.index + t.length; continue; }
        if (t.range && t.index === labelEnd + 1 && /^\d+$/.test(t.value) && !t.pct) continue;
        // "Tables 1 and 2", "Figs. 3, 4 and 5", "Sections 2–4": the later numbers of a label list.
        if (LABEL_LIST.test(text.slice(Math.max(0, t.index - 48), t.index))) continue;
        // A confidence level is a convention, not a finding: "95% CI", "95% confidence interval".
        if (/^\s?%\s*(CI\b|confidence|credible|(?:置信|可信|信赖|信賴|信頼|信用)(?:区间|區間|区間|水平|水準|度|上限|下限)|신뢰)/i.test(text.slice(t.index + t.length, t.index + t.length + 16))) continue;
        // A name written with a slash, such as ViT-B/16 or DiT-XL/2.
        if (/[A-Za-z]\/$/.test(lead) && /^\d{1,3}$/.test(t.value) && !/[%x×]/.test(t.unitAfter)) continue;
        if (/^(1[89]|20)\d\d$/.test(t.value) && !/[%x×例名个個张張篇条條次位人种種只隻株份件枚组組倍万萬명개장건]/.test(t.unitAfter)) continue; // a year
        const v = t.value.replace(/^-/, "");
        if (claimValues.has(t.value) || claimValues.has(v)) { sameValue.push({ value: t.value, context: text.slice(Math.max(0, t.index - 30), t.index + t.length + 20).trim() }); continue; }
        untraced.push({ value: t.value, context: text.slice(Math.max(0, t.index - 30), t.index + t.length + 20).trim() });
      }
      return;
    }
    if (skip(n)) return;
    for (const c of n.children || []) visit(c);
  };
  visit(bodyNode);
  for (const [i, u] of untraced.entries()) add("FAIL", "UNTRACED_NUMBER", `"${u.value}" has no claim: …${u.context}… (add it to claims.json and wrap it in data-claim; if it is part of a name, a version or a label, not a finding, mark it data-noclaim)${i === 0 ? `. ${CONVERTED}` : ""}`);
  if (untraced.length) counts.untraced = untraced.length;
}

for (const n of statValues) {
  const inner = [n, ...[...walk(n)].slice(1)].some((x) => x.attrs && "data-claim" in x.attrs);
  if (!inner) add("FAIL", "UNTRACED_NUMBER", `headline number "${textOf(n).trim()}" has no data-claim`);
}

if (accepted.length) {
  // Remove the mark only on the opening tags of the accepted claims.
  let out = html;
  for (const id of new Set(accepted)) {
    const esc = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(new RegExp(`<[^<>]*\\bdata-claim="${esc}"[^<>]*>`, "g"), (tag) => tag.replace(/\s+data-edited="true"/, "").replace(/\s+data-original="[^"]*"/, ""));
  }
  if (out !== html) writeFileSync(posterPath, out);
}
const fails = items.filter((i) => i.state === "FAIL");
const evidenceFails = fails.filter((i) => i.code !== "QUALIFIER_DROPPED");
const unsettled = items.filter((i) => i.state === "NOT_VERIFIED");
const evidence = {
  id: "evidence",
  state: evidenceFails.length ? "FAIL" : unsettled.length ? "NOT_VERIFIED" : "PASS",
  detail: evidenceFails.length ? `${evidenceFails.length} problem(s): ${evidenceFails.slice(0, 3).map((i) => i.message).join("; ")}`
    : unsettled.length ? `${unsettled.length} claim(s) not settled: ${unsettled.slice(0, 3).map((i) => i.message).join("; ")}`
      : `${counts.verified} verified against their sources, ${counts.derived} derived; ${bound.length} numbers on the poster match`,
};
const qualifiers = {
  id: "qualifiers",
  state: !ledger ? "NOT_VERIFIED" : qualifierItems.some((q) => q.state === "FAIL") ? "FAIL" : "PASS",
  detail: !ledger ? "no claims.json" : qualifierItems.length ? `${qualifierItems.filter((q) => q.state === "PASS").length} of ${qualifierItems.length} qualifiers kept beside their numbers` : "no qualifiers recorded",
};
// What no script can judge: whether each number's unit, baseline and conditions are the ones the poster states.
const humanReview = (ledger?.claims || []).filter((c) => c.id && (c.conditions || c.unit)).map((c) => ({ id: c.id, value: c.value, unit: c.unit || "", conditions: c.conditions || "" }));
const out = { humanReview, untaggedMatches: sameValue, claimsFile: existsSync(claimsPath) ? claimsPath : null, checks: [evidence, qualifiers], counts, bound: bound.length, acceptedEdits: [...new Set(accepted)], items };
if (args.has("json")) printJson(out);
else {
  for (const c of out.checks) console.log(`${c.state === "PASS" ? "✓" : c.state === "FAIL" ? "✗" : "?"} ${c.id}: ${c.detail}`);
  for (const i of items.filter((i) => i.state !== "PASS")) console.log(`   ${i.state === "FAIL" ? "✗" : "?"} [${i.code}] ${i.message}`);
  if (sameValue.length) console.log(`   ! ${sameValue.length} number(s) carry no data-claim and pass only because a claim has the same value: ${sameValue.slice(0, 6).map((s) => `"${s.value}" in …${s.context}…`).join("; ")}${sameValue.length > 6 ? "; …" : ""}. Check each is that claim's number, and tag it.`);
  console.log(`claims: ${counts.verified} verified · ${counts.derived} derived · ${counts.unverified} unverified · ${counts.conflicting} conflicting · ${counts.userModified} user-modified · ${counts.notVerified} source not checked${counts.untraced ? ` · ${counts.untraced} untraced number(s)` : ""}`);
}
process.exit(fails.length ? 1 : unsettled.length ? 3 : 0);
