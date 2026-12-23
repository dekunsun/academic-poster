#!/usr/bin/env node
// Build a reference poster for a benchmark case, without an agent.
//
//   node tools/build-reference.mjs --case <id> | --all  --skill <skill folder>  --out <dir>
//        [--board A0-portrait] [--columns N] [--mutation <mutation id>] [--claims] [--json]
//
// It reads reference/<case_id>.json and writes <out>/<case_id>/poster.html from the skill's own template
// (<skill>/assets/poster.html), using the structure the skill documents: a masthead with the title, the main
// finding and the byline, panels in bands, figures with captions, tables, lists of statements, and optional
// flow nodes and stat cards. The case's figure files are copied to <out>/<case_id>/fig/. Every statement
// element carries data-sid. The file is an input for the skill's render.mjs; this tool renders nothing.
//
// --mutation replaces one statement by the mutation's text (folder name: the mutation id).
// --claims   also writes claims.json in the skill's ledger format, built from the truth file and the case's
//            input files, copies those input files to <out>/<case_id>/sources/, and wraps the numbers of the
//            statements in data-claim spans. The ledger is built mechanically: a number is bound to a quote
//            that contains it, taken first from the facts the statement cites, then from any other fact, then
//            from the input files. It shows that every number has a place in the source; it does not judge
//            whether that place means the same thing.
//
// This is the only tool of the package that needs the skill folder. It takes it as an argument.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseBoard } from "../graders/artifact.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
export const PACKAGE_ROOT = resolve(HERE, "..");

const USAGE = `usage: node tools/build-reference.mjs --case <id>|--all --skill <skill folder> --out <dir>
       [--board A0-portrait] [--columns N] [--mutation <mutation id>] [--claims] [--json]`;

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));
const CJK = /[\u3400-\u9FFF\uF900-\uFAFF\u3040-\u30FF]/;

/* ---------- Numbers, read the way the skill's evidence rules describe them (references/evidence.md) ---------- */
// The same text for matching: no Markdown emphasis, table pipes or bullets, one kind of dash, single spaces.
const SUPER = "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻";
export const plain = (s) => String(s)
  .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]+/g, (m) => "^" + [...m].map((ch) => "0123456789+-"[SUPER.indexOf(ch)]).join(""))
  .replace(/[\u2212\u2012\u2013\u2014]/g, "-").replace(/[\u00a0\u2009\u202f\u2007]/g, " ").replace(/≤/g, "<=").replace(/≥/g, ">=")
  .replace(/[*_`]/g, "").replace(/\|/g, " ").replace(/^\s*[-+>#]+\s+/gm, " ")
  .replace(/\$([^$]*)\$/g, "$1").replace(/\\(?:rightarrow|to)\b/g, "→")
  .replace(/\s+/g, " ").trim().toLowerCase();

const CMP_ALIAS = { "∼": "≈", "~": "≈", "≃": "≈", "≤": "<=", "≥": ">=", "≲": "<=", "≳": ">=" };
// Every number of a text with what qualifies it: sign, exponent, a comparison sign before, a percent sign after.
export function numberParts(raw) {
  const s = plain(String(raw).replace(/(\d)[\u2009\u202f](?=\d{3}\b)/g, "$1"))
    .replace(/(?<![\d.])(\d{1,3})((?:,\d{3})+)(?![\d])/g, (_, a, b) => a + b.replace(/,/g, ""));
  const out = [];
  for (const m of s.matchAll(/(-?)(\d+(?:\.\d+)?)(?:e(?=[+-]?\d)([+-]?\d+)|\s?[x×]\s?10\^([+-]?\d+)|\^([+-]?\d+))?/g)) {
    const before = s[m.index - 1] || " ";
    if (/[\d.^]/.test(before)) continue;
    const minus = m[1] && !/[\p{L}\d)\]]/u.test(before);
    let num = m[2].replace(/^0+(?=\d)/, "");
    const exp = m[3] ?? m[4];
    if (exp !== undefined) num += "e" + String(+exp); else if (m[5] !== undefined) num += "^" + String(+m[5]);
    const lead = s.slice(Math.max(0, m.index - 3), m.index);
    const sign = (lead.match(/(<=|>=|≤|≥|≲|≳|<|>|≈|≃|∼|~)\s?$/) || [])[1];
    const cmp = CMP_ALIAS[sign] ?? ((lead.match(/(<=|>=|<|>|≈)\s?$/) || [])[1] || "");
    const tail = s.slice(m.index + m[0].length, m.index + m[0].length + 14);
    const pct = /^\s?%/.test(tail);
    const unit = pct ? "%" : (tail.match(/^\s?([\p{L}µ°][\p{L}µ°/]{0,11})/u) || [])[1] || "";
    out.push({ value: (minus ? "-" : "") + num, cmp, pct, unit });
  }
  return out;
}
// Does the quote contain every number of the value as written: same digits, sign, exponent, comparison sign and
// percent sign? (Unit words are not part of the values this tool writes, so they are not compared.)
export function quoteSupports(value, quote) {
  const want = numberParts(value), have = numberParts(quote);
  if (!want.length) return false;
  return want.every((w) => have.some((q) => q.value === w.value && q.cmp === w.cmp && q.pct === w.pct));
}

/* ---------- Which numbers of a text need a claim ---------- */
const LABEL = /(?:§|\b(?:arxiv|doi|isbn)\s*:?|\b(?:fig(?:ure)?s?|tab(?:le)?s?|eq(?:uation)?s?|sec(?:tion)?s?|app(?:endix)?|alg(?:orithm)?|theorem|lemma|steps?|stages?|panels?|rows?|col(?:umn)?s?|lines?|level|track|phase|part|round|ref|chapter|version|label|seed|fold|layer|class|subject|config)\.?)\s*$/i;
const LABEL_LIST = /\b(?:figs?|figures?|tabs?|tables?|eqs?|equations?|secs?|sections?|steps?|stages?|panels?|rows?|cols?|columns?|lines?)\.?\s*\d+(?:\.\d+)*[a-z]?(?:\s*(?:,|and|&|or|to|–|-)\s*\d+(?:\.\d+)*[a-z]?)*\s*(?:,|and|&|or|to|–|-|,\s*and)\s*$/i;
const NUM_RE = /(?:(<=|>=|[<>≤≥≈~∼≃≲≳])(\s?))?([-−+]?)((?:\d{1,3}(?:,\d{3})+(?!\d)|\d+)(?:\.\d+)?)((?:\s?[x×]\s?10(?:\^[-+−]?\d+|[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]+)|[eE][-+]?\d+|\^[-+−]?\d+|[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]+)?)(\s?[%％])?/g;

// Spans of the text that hold a number a poster must trace: { start, end, alt } where alt is the same number
// without its comparison sign (tried when the source words the comparison differently).
export function numberSpans(text) {
  const spans = [];
  for (const m of text.matchAll(NUM_RE)) {
    const [all, cmp = "", gap = "", sign, digits, exp, pct = ""] = m;
    const start = m.index;
    const numStart = start + cmp.length + gap.length;
    const signAt = numStart, digitAt = numStart + sign.length;
    const beforeSign = text[signAt - 1] || " ";
    const beforeDigit = text[digitAt - 1] || " ";
    const end = m.index + all.length;
    const after = text[end] || " ";
    // A hyphen straight after a letter, a digit or a bracket is a range or part of a name, not a minus sign.
    const hyphen = !!sign && !cmp && /[\p{L}\d)\]]/u.test(beforeSign);
    // The tail of another number or of a version ("1.2.3").
    if (!sign && !cmp && /[\d.^]/.test(beforeDigit)) continue;
    // A name with digits: GPT-4, L2, rank-256, hit@50, ml-01. Latin letters only: a CJK character before a
    // number is ordinary running text.
    const latin = (ch) => /[\p{L}@#_]/u.test(ch) && !CJK.test(ch);
    if ((hyphen && latin(beforeSign)) || (!sign && !cmp && latin(beforeDigit))) continue;
    if (!pct && !exp && latin(after) && !/^[x×](?![\p{L}])/iu.test(text.slice(end, end + 2))) continue; // 3D, 27B
    const lead = text.slice(Math.max(0, numStart - 16), numStart);
    if (LABEL.test(lead) || LABEL_LIST.test(text.slice(Math.max(0, numStart - 48), numStart))) continue;
    if (/^\s?[%％]\s*(CI\b|confidence|credible)/i.test(text.slice(digitAt + digits.length, digitAt + digits.length + 18))) continue;
    if (/[A-Za-z]\/$/.test(lead) && /^\d{1,3}$/.test(digits) && !pct) continue; // ViT-B/16
    if (/^(1[89]|20)\d\d$/.test(digits) && !pct && !exp && (!sign || hyphen)) continue; // a year
    const s0 = hyphen ? digitAt : start, signUsed = hyphen ? "" : sign;
    spans.push({ start: s0, end, alt: cmp ? { start: signUsed ? signAt : digitAt, end } : null });
  }
  return spans;
}

/* ---------- The ledger ---------- */
const TEXT_EXT = new Set([".md", ".tex", ".txt", ".csv", ".tsv", ".bib", ".json", ".yaml", ".yml"]);
function listFiles(dir, base = dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? listFiles(join(dir, e.name), base) : [relative(base, join(dir, e.name)).split("\\").join("/")]).sort();
}
function copyTree(from, to) {
  for (const f of listFiles(from)) { mkdirSync(dirname(join(to, f)), { recursive: true }); copyFileSync(join(from, f), join(to, f)); }
}

class Ledger {
  constructor(truth, caseDir) {
    this.claims = []; this.byKey = new Map(); this.unresolved = [];
    this.truth = truth || {};
    // Quotes in the order they are tried.
    this.factQuotes = [];
    for (const f of this.truth.facts || []) if (f.source?.file && f.source?.quote) this.factQuotes.push({ fact: f.id, file: f.source.file, quote: f.source.quote, statement: f.statement, qualifiers: (f.qualifiers || []).map((q) => q.text).filter(Boolean) });
    for (const m of this.truth.missing || []) if (m.source?.file && m.source?.quote) this.factQuotes.push({ fact: m.id, file: m.source.file, quote: m.source.quote, statement: m.what, qualifiers: [] });
    // Sentences and lines of the case's text files, for numbers no fact quotes.
    this.files = new Map(); this.passages = [];
    for (const rel of listFiles(join(caseDir, "input"))) {
      if (!TEXT_EXT.has(extname(rel).toLowerCase())) continue;
      const file = `input/${rel}`, raw = readFileSync(join(caseDir, "input", rel), "utf8");
      this.files.set(file, plain(raw));
      raw.split(/\r?\n/).forEach((line, i) => {
        const t = line.trim();
        if (!/\d/.test(t)) return;
        const pieces = t.length <= 240 ? [t] : t.split(/(?<=[.!?。；;])\s+|(?<=[。；])/).filter((p) => /\d/.test(p));
        for (const p of pieces) if (p.trim().length >= 2) this.passages.push({ file, locator: `line ${i + 1}`, quote: p.trim() });
      });
    }
  }
  inFile(file, quote) {
    const t = this.files.get(file); if (t === undefined) return false;
    const parts = String(quote).split(/\.\.\.|…/).map(plain).filter(Boolean);
    let at = 0;
    for (const p of parts) { const i = t.indexOf(p, at); if (i < 0) return false; at = i + p.length; }
    return parts.length > 0;
  }
  // A claim for this value, or null. `prefer` lists fact ids to try first; `hint` is text whose words a source
  // passage should share (a table row's label, the statement itself).
  resolve(value, { prefer = [], hint = "", statement = "", noDerive = false } = {}) {
    const key = plain(value).replace(/\s+/g, "");
    const cached = this.byKey.get(key + "|" + prefer.join(","));
    if (cached) return cached;
    const tryQuote = (q) => this.inFile(q.file, q.quote) && quoteSupports(value, q.quote);
    let hit = this.factQuotes.filter((q) => prefer.includes(q.fact)).find(tryQuote) || this.factQuotes.find(tryQuote);
    if (!hit) {
      const words = new Set(plain(hint || statement).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2));
      let best = null, bestScore = -1;
      for (const p of this.passages) {
        if (!quoteSupports(value, p.quote) || !this.inFile(p.file, p.quote)) continue;
        const score = plain(p.quote).split(/[^\p{L}\p{N}]+/u).filter((w) => words.has(w)).length;
        if (score > bestScore) { best = p; bestScore = score; }
      }
      hit = best;
    }
    if (!hit) return noDerive ? null : this.derive(value);
    // One record per value and quote.
    const same = this.claims.find((c) => c.status === "Verified" && c.source.file === hit.file && c.source.quote === hit.quote && plain(c.value).replace(/\s+/g, "") === key);
    if (same) return same;
    const c = {
      id: `C${this.claims.length + 1}`, value, unit: numberParts(value)[0]?.pct ? "%" : "", status: "Verified",
      source: { file: hit.file, locator: hit.fact ? `fact ${hit.fact}` : hit.locator, quote: hit.quote },
      conditions: hit.statement || "", qualifiers: [], _qualifiers: hit.qualifiers || [], _uses: [],
    };
    this.claims.push(c); this.byKey.set(key + "|" + prefer.join(","), c);
    return c;
  }
  // A number the truth file lists as fairly computed: bind it with its formula when every input has a record.
  derive(value) {
    const want = numberParts(value);
    if (want.length !== 1) return null;
    for (const d of this.truth.derived_numbers || []) {
      const dv = numberParts(String(d.value));
      if (dv.length !== 1 || dv[0].value !== want[0].value) continue;
      const existing = this.claims.find((c) => c.status === "Derived" && c._derivedFrom === d && plain(c.value) === plain(value));
      if (existing) return existing;
      const expr = String(d.from || "").replace(/[−–]/g, "-").replace(/[×x]/g, "*").replace(/÷/g, "/");
      if (!/^[\d\s.+\-*/()%]+$/.test(expr)) continue;
      const from = [];
      let ok = true;
      const formula = expr.replace(/\d+(?:\.\d+)?\s?%?/g, (n) => {
        const num = n.replace(/\s?%$/, "");
        const input = this.resolveInput(num);
        if (!input) { ok = false; return n; }
        if (!from.includes(input.id)) from.push(input.id);
        return input.id;
      });
      if (!ok || !from.length) continue;
      let got; try { got = Function(`"use strict"; return (${expr.replace(/%/g, "")});`)(); } catch { continue; }
      const decimals = (want[0].value.split(".")[1] || "").length;
      if (!Number.isFinite(got) || Math.abs(+got.toFixed(decimals) - +want[0].value) > 10 ** -decimals / 2 + 1e-9) continue;
      const c = { id: `C${this.claims.length + 1}`, value, unit: d.unit || "", status: "Derived", derived: { from, formula, decimals }, conditions: d.note || "", _derivedFrom: d };
      this.claims.push(c);
      return c;
    }
    return null;
  }
  // A Verified record holding exactly this one number, as plain digits or as a percentage.
  resolveInput(num) {
    for (const form of [num, `${num}%`]) {
      const c = this.resolve(form, { noDerive: true });
      if (c && c.status === "Verified") return c;
    }
    return null;
  }
  toJson() {
    // A qualifier the truth file ties to the fact is recorded when every statement that shows the number words
    // it the same way; the skill's check then requires it to stay beside the number. Qualifiers that hold a
    // number are left out: once that number is wrapped in a data-claim span, claims.mjs (1.4.0) reads the
    // sentence with a space after the span and no longer finds the qualifier's text.
    return { version: 1, sources: { root: "sources" }, claims: this.claims.map(({ _qualifiers, _derivedFrom, _uses, ...c }) => c.status === "Verified"
      ? { ...c, qualifiers: (_qualifiers || []).filter((q) => !/\d/.test(q) && _uses?.length && _uses.every((t) => plain(t).includes(plain(q)))) } : c) };
  }
}

/* ---------- HTML ---------- */
// Text with its numbers wrapped in data-claim spans when a ledger is given.
function inline(text, ctx, opts = {}) {
  text = String(text ?? "");
  if (!ctx.ledger) return esc(text);
  let out = "", at = 0;
  for (const sp of numberSpans(text)) {
    if (sp.start < at) continue;
    let claim = null, use = sp;
    for (const cand of [sp, sp.alt].filter(Boolean)) {
      const value = text.slice(cand.start, cand.end);
      claim = ctx.frozen ? ctx.ledger.claims.find((c) => plain(c.value).replace(/\s+/g, "").replace(/^\+/, "") === plain(value).replace(/\s+/g, "").replace(/^\+/, "")) || null
        : ctx.ledger.resolve(value, { prefer: opts.facts || [], hint: opts.hint || "", statement: text });
      if (claim) { use = cand; break; }
    }
    if (!claim) { ctx.unresolved.push({ value: text.slice(sp.start, sp.end), sid: opts.sid ?? null, context: text.slice(Math.max(0, sp.start - 30), sp.end + 20) }); continue; }
    // Qualifiers the truth file ties to the fact are recorded when the statement words them the same way.
    // Where the record is used, so that only qualifiers every use keeps beside the number are recorded.
    if (!ctx.frozen && claim._uses) claim._uses.push(text);
    out += esc(text.slice(at, use.start)) + `<span data-claim="${claim.id}">${esc(text.slice(use.start, use.end))}</span>`;
    at = use.end;
    ctx.tagged++;
  }
  return out + esc(text.slice(at));
}

function statementsHtml(statements, ctx) {
  const list = (statements || []).filter((s) => s && s.text);
  if (!list.length) return "";
  if (list.length === 1) return `<p data-sid="${esc(list[0].sid)}">${inline(list[0].text, ctx, list[0])}</p>`;
  return `<ul>${list.map((s) => `<li data-sid="${esc(s.sid)}">${inline(s.text, ctx, s)}</li>`).join("")}</ul>`;
}

function sectionBody(sec, ctx) {
  const parts = [];
  // Optional components beyond the base schema: stat cards and a flow, when the reference file carries them.
  if (Array.isArray(sec.stats) && sec.stats.length) {
    parts.push(`<div class="stats">${sec.stats.map((s) => `<div class="stat"${s.sid ? ` data-sid="${esc(s.sid)}"` : ""}><span class="stat-value">${inline(s.value, ctx, s)}</span><span class="stat-label">${inline(s.label, ctx, s)}</span></div>`).join("")}</div>`);
  }
  if (Array.isArray(sec.flow) && sec.flow.length) {
    parts.push(`<div class="flow${sec.flow_direction === "down" ? " down" : ""}">${sec.flow.map((n) => `<div class="node${n.role ? ` ${esc(n.role)}` : ""}"${n.sid ? ` data-sid="${esc(n.sid)}"` : ""}>${inline(n.text, ctx, n)}</div>`).join("")}</div>`);
  }
  if (sec.figure?.file) {
    const src = ctx.figure(sec.figure.file);
    const cap = sec.figure.caption;
    parts.push(`<figure class="fig"><img src="${esc(src)}" alt="${esc(cap?.text || sec.heading || "figure")}">${cap?.text ? `<figcaption data-sid="${esc(cap.sid)}">${inline(cap.text, ctx, cap)}</figcaption>` : ""}</figure>`);
  }
  if (sec.table?.columns) {
    const t = sec.table;
    const row = (cells, tag, label) => `<tr>${cells.map((c) => `<${tag}>${tag === "td" ? inline(c, ctx, { hint: `${label} ${c}`, facts: t.caption?.facts || [] }) : esc(c)}</${tag}>`).join("")}</tr>`;
    parts.push(`<table class="data"><thead>${row(t.columns, "th")}</thead><tbody>${(t.rows || []).map((r) => row(r, "td", String(r[0] ?? ""))).join("")}</tbody></table>`);
    if (t.caption?.text) parts.push(`<p class="note" data-sid="${esc(t.caption.sid)}">${inline(t.caption.text, ctx, t.caption)}</p>`);
  }
  parts.push(statementsHtml(sec.statements, ctx));
  return parts.filter(Boolean).join("\n          ");
}

function mastheadHtml(ref, ctx) {
  const zh = /^zh/i.test(ref.lang || "") && !/en/i.test(ref.lang || "");
  const authors = (ref.authors || []).map((a) => typeof a === "string" ? { name: a, affiliations: [] } : a);
  const marks = (ref.affiliations || []).length > 1 || authors.some((a) => (a.affiliations || []).length > 1);
  const names = authors.map((a) => `<strong>${esc(a.name)}</strong>${marks && (a.affiliations || []).length ? `<sup>${a.affiliations.join(",")}</sup>` : ""}`).join(" · ");
  const affs = (ref.affiliations || []).map((a, i) => `${marks ? `<sup>${i + 1}</sup>` : ""}${esc(a)}`).join(" · ");
  const mf = ref.main_finding;
  return `<header class="masthead">
    <div class="masthead-text">
      <h1>${esc(ref.title)}</h1>
      ${mf?.text ? `<p class="lead" data-sid="${esc(mf.sid)}"><strong>${zh ? "主要发现：" : "Main finding:"}</strong> ${inline(mf.text, ctx, mf)}</p>` : ""}
      ${names ? `<p class="byline authors">${names}</p>` : ""}
      ${affs ? `<p class="byline affiliations">${affs}</p>` : ""}
    </div>
    <div class="marks"></div>
  </header>`;
}

// The poster as one HTML string. `figure(file)` maps a case file to the path the poster uses.
export function posterHtml(template, ref, { board, columns, ctx }) {
  const sections = (ref.sections || []).map((s) => ({ ...s }));
  const panels = sections.map((sec, i) => `<section class="panel" data-section="${esc(sec.id || `s${i + 1}`)}"${sec.kind === "figure" && !sections.slice(0, i).some((x) => x.kind === "figure") ? ' data-role="results"' : ""}>
        <h2><span class="num">${String(i + 1).padStart(2, "0")}</span>${esc(sec.heading)}</h2>
        <div class="panel-body">
          ${sectionBody(sec, ctx)}
        </div>
      </section>`);
  if ((ref.references || []).length) {
    panels.push(`<section class="panel" data-section="references">
        <h2><span class="num">${String(panels.length + 1).padStart(2, "0")}</span>${/^zh/i.test(ref.lang || "") && !/en/i.test(ref.lang || "") ? "参考文献" : "References"}</h2>
        <div class="panel-body" data-noclaim>
          <ol class="refs">${ref.references.map((r) => `<li class="note">${esc(r)}</li>`).join("")}</ol>
        </div>
      </section>`);
  }
  const n = Math.max(1, Math.min(columns, panels.length));
  const bands = [];
  for (let i = 0; i < panels.length; i += n) bands.push(panels.slice(i, i + n));
  const grid = `<main class="grid" style="--rows:${bands.map(() => "1fr").join(" ")}">
${bands.map((b) => `    <div class="band" style="--cols:${b.map(() => "1fr").join(" ")}">
      ${b.join("\n      ")}
    </div>`).join("\n")}
  </main>`;
  const article = `<article class="poster">
  ${mastheadHtml(ref, ctx)}
  ${grid}
  <footer class="colophon" data-noclaim><span>Synthetic benchmark case ${esc(ref.case_id)}: an invented study. Reference poster built without an agent.</span><span></span></footer>
</article>`;
  if (!/<article class="poster">[\s\S]*<\/article>/.test(template)) throw new Error("the skill's template has no <article class=\"poster\">");
  let html = template.replace(/<article class="poster">[\s\S]*?<\/article>/, () => article);
  html = html.replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${esc(ref.title)}</title>`);
  html = html.replace(/(<body\b[^>]*\bdata-board=")[^"]*"/i, (_, a) => `${a}${board}"`);
  if (ref.lang) html = html.replace(/<html\b[^>]*>/i, (h) => /\blang=/.test(h) ? h.replace(/\blang="[^"]*"/, `lang="${esc(String(ref.lang).split(/[-_+,/ ]/)[0])}"`) : h.replace(/<html/i, `<html lang="${esc(String(ref.lang).split(/[-_+,/ ]/)[0])}"`));
  return html;
}

/* ---------- One poster ---------- */
// Build one reference poster. `ref` is the reference object; `caseDir` the folder its figure paths are relative
// to (and whose input/ holds the sources); `truth` the truth object when a ledger is wanted.
export function buildReference({ ref, caseDir, skillDir, outDir, board = "A0-portrait", columns = null, mutation = null, claims = false, truth = null }) {
  const b = parseBoard(board);
  if (!b) throw new Error(`unknown board "${board}"`);
  const templatePath = join(skillDir, "assets", "poster.html");
  if (!existsSync(templatePath)) throw new Error(`no template at ${templatePath}: --skill must be the skill folder (the one that holds SKILL.md)`);
  const template = readFileSync(templatePath, "utf8");
  mkdirSync(outDir, { recursive: true });
  const cols = columns || (b.mm[0] > b.mm[1] ? 3 : 2);

  const figures = [];
  const figure = (file) => {
    const name = basename(file), from = join(caseDir, file), to = join(outDir, "fig", name);
    if (!existsSync(from)) throw new Error(`figure ${file} of ${ref.case_id} is not in ${caseDir}`);
    mkdirSync(dirname(to), { recursive: true });
    copyFileSync(from, to);
    if (!figures.includes(`fig/${name}`)) figures.push(`fig/${name}`);
    return `fig/${name}`;
  };
  const noFigure = () => "";
  let ledger = null;
  const ctx = { ledger: null, unresolved: [], tagged: 0, frozen: false, figure };
  if (claims) {
    ledger = new Ledger(truth, caseDir);
    ctx.ledger = ledger;
    if (mutation) {
      // The ledger describes the source, so it is built from the unmutated reference; the mutated statement is
      // then tagged against that ledger only, and a number the source does not have stays untagged.
      posterHtml(template, ref, { board: b.skillName, columns: cols, ctx: { ...ctx, figure: noFigure, unresolved: [] } });
      ctx.frozen = true; ctx.tagged = 0;
    }
  }
  let used = ref, mutated = null;
  if (mutation) {
    used = structuredClone(ref);
    const all = [used.main_finding, ...(used.sections || []).flatMap((s) => [...(s.statements || []), s.figure?.caption, s.table?.caption, ...(s.stats || []), ...(s.flow || [])])].filter(Boolean);
    const target = all.find((s) => s.sid === mutation.sid);
    if (!target) throw new Error(`mutation ${mutation.id}: no statement ${mutation.sid} in reference ${ref.case_id}`);
    mutated = { id: mutation.id, sid: mutation.sid, before: target.text, after: mutation.text };
    target.text = mutation.text;
  }
  const html = posterHtml(template, used, { board: b.skillName, columns: cols, ctx });
  const posterPath = join(outDir, "poster.html");
  writeFileSync(posterPath, html);
  const summary = {
    case_id: ref.case_id, poster: posterPath, board: b.name, skill_board: b.skillName, columns: cols,
    panels: (ref.sections || []).length + ((ref.references || []).length ? 1 : 0), figures, mutation: mutated,
    statements: (html.match(/\sdata-sid="/g) || []).length, claims: null,
  };
  if (ledger) {
    copyTree(join(caseDir, "input"), join(outDir, "sources", "input"));
    writeFileSync(join(outDir, "claims.json"), JSON.stringify(ledger.toJson(), null, 2) + "\n");
    summary.claims = {
      file: join(outDir, "claims.json"), records: ledger.claims.length,
      verified: ledger.claims.filter((c) => c.status === "Verified").length,
      derived: ledger.claims.filter((c) => c.status === "Derived").length,
      tagged_numbers: ctx.tagged, unresolved_numbers: ctx.unresolved,
    };
  }
  return summary;
}

// Build from the package's own files.
export function buildCase({ caseId, packageRoot = PACKAGE_ROOT, skillDir, outDir, board, columns, mutationId = null, claims = false }) {
  const refPath = join(packageRoot, "reference", `${caseId}.json`);
  if (!existsSync(refPath)) throw new Error(`no reference/${caseId}.json`);
  const ref = readJson(refPath);
  const caseDir = join(packageRoot, "cases", caseId);
  let mutation = null;
  if (mutationId) {
    const mp = join(packageRoot, "mutations", `${caseId}.jsonl`);
    if (!existsSync(mp)) throw new Error(`no mutations/${caseId}.jsonl`);
    mutation = readFileSync(mp, "utf8").split(/\r?\n/).filter((l) => l.trim()).map((l) => JSON.parse(l)).find((m) => m.id === mutationId);
    if (!mutation) throw new Error(`no mutation ${mutationId} in mutations/${caseId}.jsonl`);
  }
  const truthPath = join(packageRoot, "truth", `${caseId}.json`);
  const truth = claims && existsSync(truthPath) ? readJson(truthPath) : null;
  if (claims && !truth) throw new Error(`--claims needs truth/${caseId}.json`);
  return buildReference({ ref, caseDir, skillDir, outDir: join(outDir, mutationId || caseId), board, columns, mutation, claims, truth });
}

export function listCases(packageRoot = PACKAGE_ROOT) {
  const dir = join(packageRoot, "reference");
  return existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)).sort() : [];
}

/* ---------- Command line ---------- */
function cli(argv) {
  const opt = {}, flags = new Set();
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) { console.error(USAGE); process.exit(2); }
    const k = a.slice(2);
    if (["case", "skill", "out", "board", "columns", "mutation", "package"].includes(k)) opt[k] = argv[++i]; else flags.add(k);
  }
  if (flags.has("help")) { console.log(USAGE); process.exit(0); }
  if (!opt.skill || !opt.out || (!opt.case && !flags.has("all") && !opt.mutation)) { console.error(USAGE); process.exit(2); }
  const columns = opt.columns ? parseInt(opt.columns, 10) : null;
  if (opt.columns && !(columns >= 1 && columns <= 6)) { console.error("--columns takes 1 to 6"); process.exit(2); }
  // A mutation id starts with its case id: "ml-01.m03".
  const packageRoot = opt.package ? resolve(opt.package) : PACKAGE_ROOT; // --package: another copy of the benchmark folder
  const cases = flags.has("all") ? listCases(packageRoot) : [opt.case || String(opt.mutation).split(".")[0]];
  if (flags.has("all") && opt.mutation) { console.error("--mutation goes with one case, not with --all"); process.exit(2); }
  const results = []; let bad = 0;
  for (const caseId of cases) {
    try {
      results.push(buildCase({ caseId, packageRoot, skillDir: resolve(opt.skill), outDir: resolve(opt.out), board: opt.board || "A0-portrait", columns, mutationId: opt.mutation || null, claims: flags.has("claims") }));
    } catch (e) { bad++; results.push({ case_id: caseId, error: e.message }); }
  }
  if (flags.has("json")) console.log(JSON.stringify(results, null, 2));
  else for (const r of results) {
    if (r.error) { console.log(`${r.case_id}: ERROR ${r.error}`); continue; }
    console.log(`${r.case_id}: ${r.poster} (${r.skill_board}, ${r.columns} columns, ${r.panels} panels, ${r.figures.length} figures, ${r.statements} statements${r.mutation ? `, mutation ${r.mutation.id}` : ""})`);
    if (r.claims) {
      console.log(`  claims.json: ${r.claims.verified} verified, ${r.claims.derived} derived; ${r.claims.tagged_numbers} numbers tagged, ${r.claims.unresolved_numbers.length} with no place found in the source`);
      for (const u of r.claims.unresolved_numbers.slice(0, 8)) console.log(`    no source for "${u.value}"${u.sid ? ` (${u.sid})` : ""}: …${u.context}…`);
    }
  }
  if (!results.length) { console.error("no reference files found"); process.exit(2); }
  process.exit(bad ? 1 : 0);
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) cli(process.argv.slice(2));
