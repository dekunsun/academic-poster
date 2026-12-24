// Text handling shared by the graders and the package tools. No dependencies.
//
//   htmlToBlocks(html)            poster HTML  -> blocks of normalized text (SPEC section 5)
//   sourceToBlocks(content, file) Markdown / LaTeX / CSV / SVG / plain source -> blocks, same normalization
//   normalizeText(s)              the SPEC section 5 normalization of a plain string
//   extractNumbers(text, ctx)     numbers in a normalized string, each with a canonical value and, where it is
//                                 not a quantitative claim, the reason it is excluded
//   canonicalNumber(s)            canonical value of the first number in a string ("0.50" -> "5e-1")
//   isRoundingOf(p, s)            true when p is s rounded to fewer decimals
//   compilePattern / matchBlock   truth-file regular expressions against blocks
//
// Two deliberate additions to the letter of SPEC section 5, both documented in graders/README.md:
//   1. Superscript exponents after a digit become "^": 10⁻⁴ and 10<sup>-4</sup> give "10^-4", the same form
//      LaTeX 10^{-4} gives. Plain NFKC would give "10-4", which cannot be told from a range. Every block also
//      carries `alt`, the text without "^" (the plain NFKC reading), and patterns are tried on both.
//   2. A full-width comma becomes ", " before NFKC so that "85，120" is not read as the number 85120.
//   3. An inline element with a class attribute is set apart by spaces (<span class="stat-value">16</span>
//      <span class="stat-label">pages</span> reads "16 pages", not "16pages").

// Private-use sentinels. They survive normalization and are stripped from every text a pattern sees.
const EX_O = "\uE000", EX_C = "\uE001";            // a span whose numbers are not claims (sup, sub, math)
const CL_O = "\uE010", CL_M = "\uE011", CL_C = "\uE012"; // data-claim span: CL_O <index> CL_M ... CL_C
const HEAD = "\uE020";                             // heading marker in converted source text
const SENTINELS = /[\uE000\uE001\uE012\uE020]|\uE010\d*\uE011/g;

export const MAX_BLOCK_CHARS = 20000;

const SUP_MAP = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁺": "+", "⁻": "-" };
const SUP_RUN = /[⁰¹²³⁴-⁹⁺⁻]+/g;

// ---------------------------------------------------------------------------------------------------------
// Normalization

export function normalizeMarked(input) {
  let s = String(input ?? "");
  s = s.replace(/，/g, ", ").replace(/[\u200B-\u200D\uFEFF\u00AD]/g, "");
  // Unicode superscripts: an exponent after a digit, otherwise a mark (unit power, affiliation, footnote).
  s = s.replace(SUP_RUN, (run, at) => {
    const plain = [...run].map((c) => SUP_MAP[c]).join("");
    const prev = s.slice(0, at).replace(SENTINELS, "").slice(-1);
    return /\d/.test(prev) && /^[+-]?\d+$/.test(plain) ? "^" + plain : EX_O + plain + EX_C;
  });
  s = s.normalize("NFKC");
  s = s.replace(/[\u2010\u2011\u2012\u2013\u2014\u2015\u2212\uFE63\uFF0D]/g, "-");
  s = s.replace(/[\u223C\uFF5E\u2248\u2243]/g, "~");
  s = s.replace(/[\u00D7\u2715\u2716]/g, "x");
  s = s.replace(/\uFF05/g, "%");
  s = s.replace(/(?<=\d),(?=\d{3}(?!\d))/g, "");
  s = s.replace(/\s+/g, " ").trim();
  return s.toLowerCase();
}

export const stripSentinels = (s) => s.replace(SENTINELS, "");

export function normalizeText(input) {
  return stripSentinels(normalizeMarked(input)).replace(/\s+/g, " ").trim();
}

// Block text with superscript, subscript and maths spans replaced by a space ("dana example1,2" -> "dana example").
export const textWithoutMarks = (marked) => stripSentinels(String(marked ?? "").replace(/\uE000[^\uE000\uE001]*\uE001/g, " ")).replace(/\s+/g, " ").trim();

const altOf = (text) => (text.includes("^") ? text.replace(/\^/g, "") : null);

// ---------------------------------------------------------------------------------------------------------
// Entities

const ENTITIES = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ensp: " ", emsp: " ", thinsp: " ", ndash: "–",
  mdash: "—", minus: "−", times: "×", plusmn: "±", pm: "±", le: "≤", ge: "≥", ne: "≠", micro: "µ", deg: "°", sup1: "¹",
  sup2: "²", sup3: "³", hellip: "…", middot: "·", sdot: "⋅", asymp: "≈", sim: "∼", rarr: "→", larr: "←", uarr: "↑",
  darr: "↓", copy: "©", reg: "®", trade: "™", percnt: "%", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”",
  laquo: "«", raquo: "»", bull: "•", dagger: "†", Dagger: "‡", sect: "§", para: "¶", frac12: "½", frac14: "¼",
  frac34: "¾", permil: "‰", infin: "∞", prop: "∝", radic: "√", sum: "∑", Delta: "Δ", delta: "δ", alpha: "α",
  beta: "β", gamma: "γ", Gamma: "Γ", epsilon: "ε", zeta: "ζ", eta: "η", theta: "θ", Theta: "Θ", kappa: "κ",
  lambda: "λ", Lambda: "Λ", mu: "μ", nu: "ν", xi: "ξ", pi: "π", rho: "ρ", sigma: "σ", Sigma: "Σ", tau: "τ",
  phi: "φ", Phi: "Φ", chi: "χ", psi: "ψ", omega: "ω", Omega: "Ω", shy: "", zwj: "", zwnj: "", num: "#",
  lowast: "*", ast: "*", colon: ":", comma: ",", period: ".", sol: "/", lpar: "(", rpar: ")", equals: "=", plus: "+",
  hyphen: "-", dash: "-", tilde: "~", lsqb: "[", rsqb: "]", le: "≤", leq: "≤", geq: "≥", approx: "≈",
};

export function decodeEntities(s) {
  if (!s.includes("&")) return s;
  return s.replace(/&(#x[0-9a-fA-F]{1,6}|#\d{1,7}|[a-zA-Z][a-zA-Z0-9]{1,30});?/g, (m, ref) => {
    if (ref[0] === "#") {
      const code = ref[1] === "x" || ref[1] === "X" ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return m;
      try { return String.fromCodePoint(code); } catch { return m; }
    }
    return Object.prototype.hasOwnProperty.call(ENTITIES, ref) ? ENTITIES[ref] : m;
  });
}

// ---------------------------------------------------------------------------------------------------------
// HTML tokenizer and tree. Tolerant: unknown or unbalanced markup never throws.

const VOID_TAGS = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);
const RAW_TAGS = new Set(["script", "style"]);
const BLOCK_TAGS = new Set([
  "p", "li", "td", "th", "figcaption", "h1", "h2", "h3", "h4", "h5", "h6", "dt", "dd", "blockquote", "div", "section",
  "article", "header", "footer", "main", "aside", "nav", "figure", "table", "thead", "tbody", "tfoot", "tr", "caption",
  "ul", "ol", "dl", "pre", "address", "details", "summary", "body", "html", "form", "fieldset", "hr",
]);
const CLOSES_P = new Set([
  "p", "div", "section", "article", "header", "footer", "main", "aside", "nav", "figure", "figcaption", "table", "ul",
  "ol", "dl", "pre", "address", "blockquote", "h1", "h2", "h3", "h4", "h5", "h6", "hr", "form", "fieldset", "details",
]);
const IMPLIED_END = {
  li: [["li"], ["ul", "ol"]], dt: [["dt", "dd"], ["dl"]], dd: [["dt", "dd"], ["dl"]],
  tr: [["tr", "td", "th"], ["table"]], td: [["td", "th"], ["table"]], th: [["td", "th"], ["table"]],
  thead: [["thead", "tbody", "tfoot", "tr", "td", "th"], ["table"]], tbody: [["thead", "tbody", "tfoot", "tr", "td", "th"], ["table"]],
  tfoot: [["thead", "tbody", "tfoot", "tr", "td", "th"], ["table"]],
};
const TAG_RE = /<(\/?)([a-zA-Z][^\s/>]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/y;
const ATTR_RE = /([^\s=/"'<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;

export function parseHtml(html) {
  html = String(html ?? "");
  const root = { type: "el", tag: "#root", attrs: {}, children: [], parent: null };
  let cur = root, i = 0;
  const n = html.length;
  const addText = (t) => { if (t) cur.children.push({ type: "text", text: decodeEntities(t), parent: cur }); };
  const closeImplied = (tags, bounds) => {
    for (let x = cur; x && x !== root; x = x.parent) {
      if (bounds.includes(x.tag)) return;
      if (tags.includes(x.tag)) { cur = x.parent; return; }
    }
  };
  while (i < n) {
    const lt = html.indexOf("<", i);
    if (lt < 0) { addText(html.slice(i)); break; }
    if (lt > i) addText(html.slice(i, lt));
    if (html.startsWith("<!--", lt)) { const e = html.indexOf("-->", lt + 4); i = e < 0 ? n : e + 3; continue; }
    if (html.startsWith("<![CDATA[", lt)) { const e = html.indexOf("]]>", lt); addText(html.slice(lt + 9, e < 0 ? n : e)); i = e < 0 ? n : e + 3; continue; }
    if (html[lt + 1] === "!" || html[lt + 1] === "?") { const e = html.indexOf(">", lt); i = e < 0 ? n : e + 1; continue; }
    TAG_RE.lastIndex = lt;
    const m = TAG_RE.exec(html);
    if (!m) { addText("<"); i = lt + 1; continue; }
    i = TAG_RE.lastIndex;
    const tag = m[2].toLowerCase();
    if (m[1]) {
      for (let x = cur; x && x !== root; x = x.parent) if (x.tag === tag) { cur = x.parent; break; }
      continue;
    }
    const attrs = {};
    let a;
    ATTR_RE.lastIndex = 0;
    while ((a = ATTR_RE.exec(m[3]))) attrs[a[1].toLowerCase()] = decodeEntities(a[2] ?? a[3] ?? a[4] ?? "");
    if (CLOSES_P.has(tag)) closeImplied(["p"], ["div", "section", "article", "td", "th", "li", "body", "blockquote", "figure", "table"]);
    if (IMPLIED_END[tag]) closeImplied(IMPLIED_END[tag][0], IMPLIED_END[tag][1]);
    const el = { type: "el", tag, attrs, children: [], parent: cur };
    cur.children.push(el);
    if (RAW_TAGS.has(tag)) {
      const close = new RegExp(`</${tag}\\s*>`, "ig");
      close.lastIndex = i;
      const e = close.exec(html);
      el.raw = html.slice(i, e ? e.index : n);
      i = e ? close.lastIndex : n;
      continue;
    }
    if (VOID_TAGS.has(tag) || /\/\s*$/.test(m[3])) continue;
    cur = el;
  }
  return root;
}

const SKIP_TAGS = new Set(["script", "style", "template", "head", "noscript"]);
const isHidden = (el) => SKIP_TAGS.has(el.tag) || "hidden" in el.attrs || String(el.attrs["aria-hidden"] || "").toLowerCase() === "true";
const lastChar = (out) => { for (let k = out.length - 1; k >= 0; k--) { const t = out[k].replace(SENTINELS, ""); if (t) return t.slice(-1); } return ""; };

function inlineText(children, out, ctx) {
  for (const c of children) {
    if (c.type === "text") { out.push(c.text); continue; }
    if (isHidden(c)) continue;
    const tag = c.tag;
    if (tag === "br") { out.push(" "); continue; }
    if (tag === "sup" || tag === "sub" || tag === "math") {
      const inner = [];
      inlineText(c.children, inner, ctx);
      const t = inner.join("").trim();
      if (!t) continue;
      const bare = t.replace(SENTINELS, "");
      if (tag === "sup" && /^[-+\u2212\u2013]?\d+$/.test(bare) && /\d/.test(lastChar(out))) out.push("^" + t);
      else out.push(EX_O + t + EX_C);
      continue;
    }
    // An inline element that carries a class is a styled component (a stat value next to its label, a panel
    // number next to its title); it is set apart by a space, as it is on the rendered page.
    const block = BLOCK_TAGS.has(tag) || (typeof c.attrs.class === "string" && c.attrs.class.trim() !== "");
    if (block) out.push(" ");
    if (c.attrs["data-claim"] != null) {
      ctx.claims.push(String(c.attrs["data-claim"]));
      out.push(CL_O + (ctx.claims.length - 1) + CL_M);
      inlineText(c.children, out, ctx);
      out.push(CL_C);
    } else inlineText(c.children, out, ctx);
    if (block) out.push(" ");
  }
}

const REF_HEADING = /^\s*(\d+[.)]?\s*)?(references?( and notes)?|bibliography|works cited|literature cited|参考文献|参考资料|引用文献)(?![a-z])[^a-z\u4e00-\u9fff]{0,12}(\/?\s*(references?|参考文献))?\s*$/;
const REF_CLASS = /(^|[\s_-])(references?|refs|bibliograph\w*|citations?)([\s_-]|$)/;
const MAST_CLASS = /(^|[\s_-])(authors?|affiliations?|affils?|byline|address|contact|institutions?|emails?|qr|correspondence)([\s_-]|$)/;
const classId = (el) => `${el.attrs.class || ""} ${el.attrs.id || ""}`.toLowerCase();
const closest = (el, pred) => { for (let x = el; x && x.tag !== "#root"; x = x.parent) if (pred(x)) return x; return null; };

function hasBlockDesc(el, memo) {
  if (memo.has(el)) return memo.get(el);
  let r = false;
  for (const c of el.children) {
    if (c.type !== "el" || isHidden(c)) continue;
    if (c.tag === "svg") continue;
    if (BLOCK_TAGS.has(c.tag) || hasBlockDesc(c, memo)) { r = true; break; }
  }
  memo.set(el, r);
  return r;
}

// Blocks of a poster. Each block: { i, kind: "block" | "row", tag, text, alt, marked, heading, section,
// references, masthead, figure, row, sid }. `text` is what patterns see; `marked` keeps the sentinels the
// number extractor needs. `row` on a cell block is the index of its row block.
export function htmlToBlocks(html) {
  const root = parseHtml(html);
  const memo = new Map();
  const ctx = { claims: [], section: null, inRefs: false };
  const blocks = [];
  let lang = null;

  const emit = (container, children, tag, extra = {}) => {
    const out = [];
    const claimEl = closest(container, (x) => x.attrs["data-claim"] != null);
    if (claimEl) { ctx.claims.push(String(claimEl.attrs["data-claim"])); out.push(CL_O + (ctx.claims.length - 1) + CL_M); }
    inlineText(children, out, ctx);
    if (claimEl) out.push(CL_C);
    const marked = normalizeMarked(out.join(""));
    const text = stripSentinels(marked).replace(/\s+/g, " ").trim();
    if (!text) return null;
    const heading = /^h[1-6]$/.test(tag);
    if (heading) { ctx.section = text; ctx.inRefs = REF_HEADING.test(text); }
    const sidEl = closest(container, (x) => x.attrs["data-sid"] != null);
    const b = {
      i: blocks.length, kind: "block", tag, text, alt: altOf(text), marked, heading, section: ctx.section,
      references: (!heading && ctx.inRefs) || !!closest(container, (x) => REF_CLASS.test(classId(x))),
      masthead: !!closest(container, (x) => x.tag === "address" || MAST_CLASS.test(classId(x))),
      figure: false, row: null, sid: sidEl ? String(sidEl.attrs["data-sid"]) : null, ...extra,
    };
    Object.defineProperty(b, "node", { value: container, enumerable: false });
    blocks.push(b);
    return b;
  };

  const svgBlocks = (svg) => {
    const visit = (el) => {
      for (const c of el.children) {
        if (c.type !== "el" || isHidden(c)) continue;
        if (c.tag === "text" || c.tag === "title" || c.tag === "desc") emit(c, c.children, c.tag, { figure: true });
        else visit(c);
      }
    };
    visit(svg);
  };

  const tableRows = (table, firstBlock) => {
    const trs = [];
    const visit = (el) => {
      for (const c of el.children) {
        if (c.type !== "el" || isHidden(c) || c.tag === "table") continue;
        if (c.tag === "tr") trs.push(c); else visit(c);
      }
    };
    visit(table);
    if (!trs.length) return;
    const cellsOf = (tr) => tr.children.filter((c) => c.type === "el" && (c.tag === "td" || c.tag === "th") && !isHidden(c));
    const cellText = (cell) => { const out = []; inlineText(cell.children, out, ctx); return normalizeMarked(out.join("")); };
    const thead = trs.find((tr) => tr.parent && tr.parent.tag === "thead");
    const allTh = trs.find((tr) => { const cs = cellsOf(tr); return cs.length && cs.every((c) => c.tag === "th"); });
    const headerTr = thead || allTh || trs[0];
    const header = cellsOf(headerTr).map((c) => stripSentinels(cellText(c)).trim());
    const rowIndex = new Map();
    for (const tr of trs) {
      const cells = cellsOf(tr).map(cellText);
      if (!cells.some((c) => stripSentinels(c).trim())) continue;
      const marked = tr === headerTr ? cells.join(" | ")
        : cells.map((c, k) => (header[k] ? `${header[k]}: ${c}` : c)).join(" | ");
      const text = stripSentinels(marked).replace(/\s+/g, " ").trim();
      const sample = blocks.slice(firstBlock).find((b) => b.kind === "block" && closest(b.node, (x) => x === tr));
      const b = {
        i: blocks.length, kind: "row", tag: "tr", text, alt: altOf(text), marked, heading: false,
        section: sample ? sample.section : ctx.section, references: sample ? sample.references : ctx.inRefs,
        masthead: sample ? sample.masthead : false, figure: false, row: null, sid: null, header_row: tr === headerTr,
      };
      Object.defineProperty(b, "node", { value: tr, enumerable: false });
      blocks.push(b);
      rowIndex.set(tr, b.i);
    }
    for (const b of blocks.slice(firstBlock)) {
      if (b.kind !== "block") continue;
      const tr = closest(b.node, (x) => x.tag === "tr" || x === table);
      if (tr && tr !== table && rowIndex.has(tr)) b.row = rowIndex.get(tr);
    }
  };

  const handle = (el) => {
    if (el.tag === "html" && el.attrs.lang) lang = el.attrs.lang;
    if (el.tag === "svg") { svgBlocks(el); return; }
    const first = blocks.length;
    if (!hasBlockDesc(el, memo) && !el.children.some((c) => c.type === "el" && c.tag === "svg")) emit(el, el.children, el.tag);
    else walk(el);
    if (el.tag === "table") tableRows(el, first);
  };

  const walk = (el) => {
    let run = [];
    const flush = () => { if (run.length) { emit(el, run, el.tag === "#root" ? "body" : el.tag); run = []; } };
    for (const c of el.children) {
      if (c.type === "text") { run.push(c); continue; }
      if (isHidden(c)) continue;
      if (c.tag === "svg" || BLOCK_TAGS.has(c.tag) || hasBlockDesc(c, memo)) { flush(); handle(c); } else run.push(c);
    }
    flush();
  };

  walk(root);
  return { blocks, claims: ctx.claims, lang, root };
}

// Text of the markup that is not visible body text: <title>, <meta content>, and alt / title / aria-label
// attributes, and comments. Used only by the anonymization check.
export function markupText(html) {
  html = String(html ?? "");
  const parts = [];
  for (const m of html.matchAll(/<!--([\s\S]*?)-->/g)) parts.push(m[1]);
  for (const m of html.matchAll(/<title[^>]*>([\s\S]*?)<\/title>/gi)) parts.push(decodeEntities(m[1]));
  for (const m of html.matchAll(/\b(?:content|alt|title|aria-label|data-author|data-authors)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) parts.push(decodeEntities(m[1] ?? m[2] ?? ""));
  return parts.map(normalizeText).filter(Boolean);
}

// ---------------------------------------------------------------------------------------------------------
// Source files: Markdown, LaTeX, CSV, SVG, plain text

const GREEK = {
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", varepsilon: "ε", zeta: "ζ", eta: "η", theta: "θ",
  kappa: "κ", lambda: "λ", mu: "µ", nu: "ν", xi: "ξ", pi: "π", rho: "ρ", sigma: "σ", tau: "τ", phi: "φ", varphi: "φ",
  chi: "χ", psi: "ψ", omega: "ω", Delta: "Δ", Gamma: "Γ", Theta: "Θ", Lambda: "Λ", Sigma: "Σ", Phi: "Φ", Omega: "Ω",
};
const TEX_SYMBOLS = {
  times: "x", pm: "±", mp: "∓", approx: "~", sim: "~", simeq: "~", leq: "≤", le: "≤", geq: "≥", ge: "≥", neq: "≠",
  ne: "≠", cdot: "·", ldots: "...", dots: "...", cdots: "...", rightarrow: "→", to: "→", leftarrow: "←", infty: "∞",
  degree: "°", textdegree: "°", celsius: "°c", textmu: "µ", micro: "µ", percent: "%", textpm: "±", texttimes: "x",
  textasciitilde: "~", textless: "<", textgreater: ">", ll: "<<", gg: ">>", propto: "∝", partial: "∂", nabla: "∇",
  textendash: "-", textemdash: "-", ohm: "Ω", angstrom: "Å", AA: "Å", ell: "l", quad: " ", qquad: " ", hline: " ",
  toprule: " ", midrule: " ", bottomrule: " ", centering: " ", noindent: " ", maketitle: " ", item: "\n- ",
  par: "\n\n", newline: "\n", linebreak: "\n", and: ", ", tableofcontents: " ", clearpage: "\n\n", newpage: "\n\n",
  small: " ", footnotesize: " ", large: " ", Large: " ", bfseries: " ", itshape: " ", left: "", right: "", displaystyle: "",
  ...GREEK,
};
const TEX_HEADINGS = ["title", "section", "subsection", "subsubsection", "paragraph", "chapter", "part"];
const TEX_DROP = [
  "documentclass", "usepackage", "bibliographystyle", "bibliography", "label", "ref", "eqref", "autoref", "cref", "Cref",
  "pageref", "cite", "citep", "citet", "citeauthor", "citeyear", "nocite", "input", "include", "includegraphics",
  "pagestyle", "thispagestyle", "setlength", "setcounter", "addtolength", "newcommand", "renewcommand", "vspace", "hspace",
  "geometry", "hypersetup", "graphicspath", "definecolor", "color", "date", "cline", "cmidrule", "rule", "url",
  "addbibresource", "printbibliography", "captionsetup", "sisetup", "DeclareMathOperator", "phantom", "vphantom",
];

// LaTeX -> plain text. Rough on purpose: enough to read prose, tables and numbers, not a TeX engine.
export function latexToText(src) {
  let s = String(src ?? "");
  const esc = { "%": "\uE100", "&": "\uE101", "$": "\uE102", "#": "\uE103", "_": "\uE104", "{": "\uE105", "}": "\uE106" };
  s = s.replace(/\\([%&$#_{}])/g, (m, c) => esc[c]);
  s = s.replace(/%.*$/gm, "");
  s = s.replace(/\\\\\*?(\[[^\]]*\])?/g, " \uE107 ");
  s = s.replace(/\\begin\{(?:tabular|tabularx|tabulary|array|longtable|tabu)\*?\}(?:\[[^\]]*\])?(?:\{(?:[^{}]|\{[^{}]*\})*\})+/g, "\n\uE108\n");
  s = s.replace(/\\end\{(?:tabular|tabularx|tabulary|array|longtable|tabu)\*?\}/g, "\n\uE109\n");
  s = s.replace(/\\begin\{thebibliography\}(\{[^{}]*\})?/g, `\n\n${HEAD}references\n\n`);
  s = s.replace(/\\bibitem(\[[^\]]*\])?\{[^{}]*\}/g, "\n\n");
  s = s.replace(/\\(?:begin|end)\{[^{}]*\}(?:\[[^\]]*\])?/g, "\n\n");
  s = s.replace(new RegExp(`\\\\(?:${TEX_DROP.join("|")})\\*?(?:\\[[^\\]]*\\])*(?:\\{[^{}]*\\})*`, "g"), " ");
  s = s.replace(/\\\[|\\\]|\$\$/g, " ").replace(/\\\(|\\\)|\$/g, "");
  s = s.replace(/(?<=\d)\\,(?=\d{3}(?!\d))/g, "").replace(/(?<=\d)\{,\}(?=\d)/g, ",");
  s = s.replace(/\\[,;:!> ]/g, " ").replace(/~/g, " ");
  s = s.replace(/---?/g, "-").replace(/``|''/g, '"');
  s = s.replace(/\^\s*\\circ/g, "°");
  s = s.replace(/\\(?:textsuperscript|sp)\{([^{}]*)\}/g, "^$1").replace(/\\(?:textsubscript|sb)\{([^{}]*)\}/g, "_$1");
  for (let k = 0; k < 4; k++) s = s.replace(/\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}/g, "($1)/($2)");
  // Symbols before brace handling so that x^{\circ} and \times10^{-4} read correctly.
  s = s.replace(/\\([a-zA-Z]+)(?![a-zA-Z]) ?/g, (m, name) => (Object.prototype.hasOwnProperty.call(TEX_SYMBOLS, name) ? TEX_SYMBOLS[name] : m));
  s = s.replace(/([\^_])\{([^{}]*)\}/g, "$1$2");
  s = s.replace(new RegExp(`\\\\(?:${TEX_HEADINGS.join("|")})\\*?(?:\\[[^\\]]*\\])?\\{((?:[^{}]|\\{[^{}]*\\})*)\\}`, "g"), `\n\n${HEAD}$1\n\n`);
  s = s.replace(/\\caption\*?(?:\[[^\]]*\])?\{((?:[^{}]|\{[^{}]*\})*)\}/g, "\n\n$1\n\n");
  for (let k = 0; k < 8; k++) {
    const next = s.replace(/\\[a-zA-Z]+\*?(?:\[[^\]]*\])?\{([^{}]*)\}/g, "$1").replace(/\{([^{}]*)\}/g, "$1");
    if (next === s) break;
    s = next;
  }
  s = s.replace(/\\[a-zA-Z]+\*?/g, " ").replace(/[{}]/g, "");
  // Table rows: cells split on "&", rows on "\\".
  s = s.replace(/\uE108([\s\S]*?)\uE109/g, (m, body) => "\n\n" + body.split("\uE107").map((r) => r.replace(/\s+/g, " ").trim()).filter((r) => r.replace(/[&\s]/g, ""))
    .map((r) => "| " + r.split("&").map((c) => c.trim()).join(" | ") + " |").join("\n") + "\n\n");
  s = s.replace(/\uE107/g, "\n").replace(/[\uE108\uE109]/g, "\n").replace(/&/g, " ");
  const back = Object.fromEntries(Object.entries(esc).map(([k, v]) => [v, k]));
  s = s.replace(/[\uE100-\uE106]/g, (c) => back[c]);
  return s;
}

function mathSpans(s) {
  const tex = (body) => latexToText(body).replace(/\s+/g, " ").trim();
  return s.replace(/\$\$([\s\S]+?)\$\$/g, (m, b) => ` ${tex(b)} `)
    .replace(/(?<![\\$\w])\$(?!\s)([^$\n]{1,200}?)(?<!\s)\$(?![\w$])/g, (m, b) => tex(b))
    .replace(/\\\(([\s\S]+?)\\\)/g, (m, b) => tex(b)).replace(/\\\[([\s\S]+?)\\\]/g, (m, b) => ` ${tex(b)} `);
}

export function markdownToText(src) {
  let s = String(src ?? "").replace(/\r\n?/g, "\n");
  s = s.replace(/^---\n[\s\S]*?\n---\n/, (m) => m.replace(/^---$/gm, ""));
  s = s.replace(/<!--[\s\S]*?-->/g, " ");
  s = mathSpans(s);
  s = s.replace(/^\s*(```|~~~).*$/gm, "");
  s = s.replace(/<sup>\s*([^<]*?)\s*<\/sup>/gi, "^$1").replace(/<sub>\s*([^<]*?)\s*<\/sub>/gi, "_$1").replace(/<br\s*\/?>/gi, " ");
  s = s.replace(/<\/?[a-zA-Z][^<>]*>/g, " ");
  s = s.replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\[([^\]]+)\]\((?:[^()]|\([^()]*\))*\)/g, "$1");
  s = s.replace(/^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/gm, `\n${HEAD}$2\n`);
  s = s.replace(/^\s{0,3}>\s?/gm, "").replace(/^\s*[-*+]\s+/gm, "\n- ").replace(/^\s*(\d+[.)])\s+/gm, "\n$1 ");
  s = s.replace(/^\s*([-*_])(\s*\1){2,}\s*$/gm, "\n");
  s = s.replace(/(\*\*|__)(?=\S)([\s\S]+?)(?<=\S)\1/g, "$2");
  s = s.replace(/(?<![\w*\\])\*(?=\S)([^*\n]+?)(?<=\S)\*(?![\w*])/g, "$1");
  s = s.replace(/(?<![\w_\\])_(?=\S)([^_\n]+?)(?<=\S)_(?![\w_])/g, "$1");
  s = s.replace(/`+/g, "").replace(/\\([\\`*_{}[\]()#+\-.!%&$|~<>])/g, "$1");
  return decodeEntities(s);
}

function csvToText(src) {
  const rows = [];
  for (const line of String(src ?? "").replace(/\r\n?/g, "\n").split("\n")) {
    if (!line.trim()) continue;
    if (/^\s*#/.test(line)) { rows.push(line.replace(/^\s*#\s*/, "")); continue; }
    const cells = [];
    let cur = "", q = false;
    for (let k = 0; k < line.length; k++) {
      const ch = line[k];
      if (q) { if (ch === '"') { if (line[k + 1] === '"') { cur += '"'; k++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true;
      else if (ch === "," || ch === "\t" || ch === ";") { cells.push(cur.trim()); cur = ""; }
      else cur += ch;
    }
    cells.push(cur.trim());
    rows.push(cells.length > 1 ? "| " + cells.join(" | ") + " |" : cells[0]);
  }
  return rows.join("\n");
}

function svgToText(src) {
  const { blocks } = htmlToBlocks(src);
  return blocks.map((b) => b.text).join("\n\n");
}

const extOf = (file) => (/\.([a-z0-9]+)$/i.exec(String(file || "")) || [, ""])[1].toLowerCase();

// Plain text of a source file, headings marked, tables as pipe rows. Not yet normalized.
export function sourceToText(content, file) {
  const ext = extOf(file);
  if (ext === "tex" || ext === "latex") return latexToText(content);
  if (ext === "bib") return String(content ?? "").replace(/[{}]/g, " ").replace(/--/g, "-");
  if (ext === "csv" || ext === "tsv") return csvToText(content);
  if (ext === "svg") return svgToText(content);
  if (ext === "html" || ext === "htm") return htmlToBlocks(content).blocks.filter((b) => b.kind === "block").map((b) => b.text).join("\n\n");
  if (ext === "md" || ext === "markdown" || ext === "txt" || ext === "") return markdownToText(content);
  return String(content ?? "");
}

const isPipeRow = (line) => /\|/.test(line) && line.split("|").length >= 3;
const pipeCells = (line) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
const isSeparatorRow = (line) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line);

// Blocks of a source file (or of a plain-text / Markdown poster): one per paragraph, list item and table cell
// row, plus `header: value` row blocks for tables, exactly as for HTML.
export function sourceToBlocks(content, file) {
  const ext = extOf(file);
  if (ext === "html" || ext === "htm") return htmlToBlocks(content).blocks;
  const text = sourceToText(content, file).replace(/\r\n?/g, "\n");
  const blocks = [];
  let section = null, inRefs = false;
  const push = (raw, tag, extra = {}) => {
    const heading = raw.startsWith(HEAD) || tag === "h";
    const marked = normalizeMarked(raw);
    const t = stripSentinels(marked).replace(/\s+/g, " ").trim();
    if (!t) return null;
    if (heading) { section = t; inRefs = REF_HEADING.test(t); }
    const b = {
      i: blocks.length, kind: "block", tag: heading ? "h2" : tag, text: t, alt: altOf(t), marked, heading, section,
      references: !heading && inRefs, masthead: false, figure: ext === "svg", row: null, sid: null, ...extra,
    };
    blocks.push(b);
    return b;
  };
  const lines = text.split("\n");
  let para = [];
  const flush = () => { if (para.length) { push(para.join(" "), "p"); para = []; } };
  for (let k = 0; k < lines.length; k++) {
    const line = lines[k];
    if (!line.trim()) { flush(); continue; }
    if (line.startsWith(HEAD)) { flush(); push(line, "h"); continue; }
    if (isPipeRow(line)) {
      flush();
      const table = [];
      while (k < lines.length && isPipeRow(lines[k])) { if (!isSeparatorRow(lines[k])) table.push(pipeCells(lines[k])); k++; }
      k--;
      const header = table.length > 1 ? table[0].map((c) => stripSentinels(normalizeMarked(c))) : [];
      table.forEach((cells, r) => {
        const cellBlocks = cells.map((c) => push(c, r === 0 && table.length > 1 ? "th" : "td")).filter(Boolean);
        const joined = r === 0 || !header.length ? cells.join(" | ") : cells.map((c, j) => (header[j] ? `${header[j]}: ${c}` : c)).join(" | ");
        const row = push(joined, "tr", { kind: "row", header_row: r === 0 && table.length > 1 });
        if (row) for (const cb of cellBlocks) cb.row = row.i;
      });
      continue;
    }
    if (/^- /.test(line) || /^\d+[.)] /.test(line)) { flush(); para.push(line.replace(/^- /, "")); continue; }
    para.push(line.trim());
  }
  flush();
  return blocks;
}

// ---------------------------------------------------------------------------------------------------------
// Numbers

const pow10 = (n) => 10n ** BigInt(n);

function makeNumber(mantissaText, exponent) {
  let digits = mantissaText, frac = 0;
  const dot = digits.indexOf(".");
  if (dot >= 0) { frac = digits.length - dot - 1; digits = digits.slice(0, dot) + digits.slice(dot + 1); }
  if (!/^\d+$/.test(digits) || Math.abs(exponent) > 400) return null;
  let mant = BigInt(digits), exp = exponent - frac;
  const place = exp;
  if (mant === 0n) exp = 0;
  else while (mant % 10n === 0n) { mant /= 10n; exp += 1; }
  return { mant, exp, place, value: `${mant}e${exp}` };
}

const NUM = "(?:\\d+(?:\\.\\d+)?|\\.\\d+)";
const NUMBER_RE = new RegExp(
  `(?<![\\d.])(?:(?<m1>${NUM})\\s*(?:x|\\*|·|⋅)\\s*10\\s*\\^\\s*\\(?\\s*(?<e1>[+-]?\\d+)\\s*\\)?` +
  `|(?<m2>${NUM})e(?<e2>[+-]?\\d+)(?![a-z0-9.])` +
  `|10\\s*\\^\\s*\\(?\\s*(?<e3>[+-]?\\d+)\\s*\\)?` +
  `|(?<m4>${NUM}))`, "g");

const MONTH = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const BOARD_PAIRS = new Set(["841x1189", "594x841", "420x594", "297x420", "1189x841", "841x594", "594x420", "36x48", "48x36", "24x36", "36x24", "700x1000", "1000x700", "33.1x46.8", "46.8x33.1", "23.4x33.1", "33.1x23.4", "84.1x118.9", "59.4x84.1", "118.9x84.1", "84.1x59.4", "70x100", "100x70", "90x120", "120x90"]);
const MASKS = [
  ["identifier", /\b(?:https?:\/\/|www\.)\S+/g],
  ["identifier", /\b(?:doi:?\s*)?10\.\d{4,9}\/\S+/g],
  ["identifier", /\barxiv:?\s*\d{4}\.\d{4,5}(?:v\d+)?/g],
  ["identifier", /[^\s@()<>]+@[^\s@()<>]+\.[a-z]{2,}/g],
  ["identifier", /\b\d{4}-\d{4}-\d{4}-\d{3}[\dx]\b/g],
  ["identifier", /\bissn:?\s*\d{4}-\d{3}[\dx]\b/g],
  ["identifier", /\bisbn[:\s-]*[\d-]{10,17}x?\b/g],
  ["date", /\b(?:19|20)\d{2}[-/.]\d{1,2}[-/.]\d{1,2}\b/g],
  ["date", /\b\d{1,2}[-/.]\d{1,2}[-/.](?:19|20)\d{2}\b/g],
  ["date", /(?:19|20)\d{2}\s*年(?:\s*\d{1,2}\s*月(?:\s*\d{1,2}\s*[日号])?)?/g],
  ["date", /\d{1,2}\s*月\s*\d{1,2}\s*[日号]/g],
  ["date", new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTH}\\.?,?(?:\\s+(?:19|20)\\d{2})?\\b`, "g")],
  ["date", new RegExp(`\\b${MONTH}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+(?:19|20)\\d{2})?\\b`, "g")],
  ["date", new RegExp(`\\b${MONTH}\\.?,?\\s+(?:19|20)\\d{2}\\b`, "g")],
  ["version", /\bv?\d+(?:\.\d+){2,}\b/g],
  ["citation", /\[\s*\d+(?:\s*[-,;]\s*\d+)*\s*\]/g],
];
const PAGE_SIZE = /(\d+(?:\.\d+)?)\s*(?:mm|cm|in|inch|inches|")?\s*x\s*(\d+(?:\.\d+)?)\s*(?:mm|cm|in\b|inch\b|inches\b|")?/g;
const LABEL_ONE = "fig(?:ure)?|tab(?:le)?|sec(?:tion)?|eqn?|equation|panel|step|experiment|expt?|appendix|algorithm|chapter|phase|stage|aim|study|ref|footnote|version|supplementary|suppl|scheme|rq|hypothesis|objective|no\\.";
const LABEL_MANY = "figs|figures|tabs|tables|secs|sections|eqs|eqns|equations|panels|steps|experiments|expts|appendices|algorithms|chapters|phases|stages|aims|studies|refs|footnotes|schemes|rqs|hypotheses|objectives";
const LABEL_CJK = "图|表|式|公式|实验|步骤|附录|算法|阶段|章节?|第";
// "Figure 2", "§3", "图1"; and after a plural or Chinese label also the later numbers of "Figures 2 and 3".
const LABEL_RE = new RegExp(
  `(?:(?<![a-z])(?:${LABEL_ONE}|${LABEL_MANY})\\.?|[§#]|${LABEL_CJK})\\s*$` +
  `|(?:(?<![a-z])(?:${LABEL_MANY})\\.?|${LABEL_CJK})\\s*(?:\\d+[a-z]?\\s*(?:,|and|&|-|to|和|、|及|与|~)\\s*)+$`);
const YEAR_PREV = new RegExp(`(?:et al\\.?,?|[a-z\\u00c0-\\u024f\\u4e00-\\u9fff]\\.?,|\\(|©|\\(c\\)|(?<![a-z])(?:in|since|from|until|during|by|before|after|year|copyright|circa|ca\\.?|${MONTH}\\.?,?)|[a-z]\\.? ?&? ?[a-z]+,?)\\s*$`);

// Numbers in a normalized string. `ctx` describes the block: { marked (text with sentinels), heading,
// references, masthead, figure }. Each number: { raw, index, value, mant, exp, place, percent, negative, sci,
// excluded (null or a reason), claim (index into the claims list or null), context }.
export function extractNumbers(text, ctx = {}) {
  let clean = text, exclRanges = [], claimRanges = [];
  if (/[\uE000-\uE020]/.test(text)) {
    clean = "";
    let ex = 0, exStart = 0;
    const stack = [];
    for (let k = 0; k < text.length; k++) {
      const ch = text[k];
      if (ch === EX_O) { if (ex++ === 0) exStart = clean.length; }
      else if (ch === EX_C) { if (ex > 0 && --ex === 0) exclRanges.push([exStart, clean.length]); }
      else if (ch === CL_O) { const e = text.indexOf(CL_M, k); stack.push({ id: Number(text.slice(k + 1, e)), start: clean.length }); k = e; }
      else if (ch === CL_C) { const top = stack.pop(); if (top) claimRanges.push([top.start, clean.length, top.id]); }
      else if (ch === HEAD) { /* drop */ }
      else clean += ch;
    }
    for (const top of stack) claimRanges.push([top.start, clean.length, top.id]);
  }
  const masks = [];
  for (const [reason, re] of MASKS) { re.lastIndex = 0; for (const m of clean.matchAll(re)) masks.push([m.index, m.index + m[0].length, reason]); }
  PAGE_SIZE.lastIndex = 0;
  for (const m of clean.matchAll(PAGE_SIZE)) {
    const near = clean.slice(Math.max(0, m.index - 40), m.index + m[0].length + 40);
    if (BOARD_PAIRS.has(`${m[1]}x${m[2]}`) || /\b(poster|board|paper size|page size|canvas|sheet)\b|海报|版面/.test(near) && /(mm|cm|in|inch|inches|")/.test(m[0])) masks.push([m.index, m.index + m[0].length, "page-size"]);
  }
  const inRange = (ranges, a, b) => ranges.find((r) => a < r[1] && b > r[0]);
  const out = [];
  NUMBER_RE.lastIndex = 0;
  let headLead = -1;
  if (ctx.heading) { const m = /^\(?\d+(?:\.\d+)*[.)]?(?=\s|[^\d\s.%]|$)/.exec(clean); if (m && !/^\s*(%|percent)/.test(clean.slice(m[0].length))) headLead = m[0].length; }
  for (const m of clean.matchAll(NUMBER_RE)) {
    const g = m.groups;
    let num, sci = false;
    if (g.m1 != null) { num = makeNumber(g.m1, Number(g.e1)); sci = true; }
    else if (g.m2 != null) { num = makeNumber(g.m2, Number(g.e2)); sci = true; }
    else if (g.e3 != null) { num = makeNumber("1", Number(g.e3)); sci = true; }
    else num = makeNumber(g.m4.startsWith(".") ? "0" + g.m4 : g.m4, 0);
    if (!num) continue;
    const start = m.index, end = start + m[0].length;
    const prev = clean.slice(Math.max(0, start - 60), start), next = clean.slice(end, end + 24);
    const negative = /(?:^|[\s(=<>~\[:,;/|]|[\u4e00-\u9fff])-$/.test(prev);
    const percent = /^\s*(?:%|percent\b|pct\b|个百分点|百分点)/.test(next);
    let excluded = null;
    const mask = inRange(masks, start, end), ex = inRange(exclRanges, start, end);
    if (ctx.figure) excluded = "figure-text";
    else if (ctx.references) excluded = "reference-list";
    else if (ctx.masthead) excluded = "masthead";
    else if (ex) excluded = "superscript-or-subscript";
    else if (mask) excluded = mask[2];
    else if (ctx.heading && end <= headLead) excluded = "section-number";
    else if (!sci && /[a-z_]$/.test(prev)) excluded = "name-with-digits";
    else if (!sci && /[a-z]-$/.test(prev) && !/(?:^|[^a-z])(?:to|and|or|of|by|is|was|at|from|than|vs|about|~)-$/.test(prev)) excluded = "name-with-digits";
    else if (!sci && /\^\s*\(?[+-]?$/.test(prev)) excluded = "exponent";
    else if (!sci && /^d\b/.test(next) && /^[1-4]$/.test(m[0])) excluded = "name-with-digits";
    else if (!sci && /^(?:st|nd|rd|th)\b/.test(next)) excluded = "ordinal";
    else if (!sci && !percent && LABEL_RE.test(prev)) excluded = "label";
    else if (!sci && start <= 1 && /^\d{1,2}$/.test(m[0]) && (/^[.)、]\s/.test(next) || (clean[0] === "(" && next[0] === ")"))) excluded = "list-marker";
    else if (!sci && !percent && /^(?:19|20)\d{2}$/.test(m[0]) && !/[=<>±]\s*$/.test(prev) && !/^\s*[a-zµ°%\u4e00-\u9fff]/.test(next.replace(/^\s*(?:and|or|to)\b.*/, "")) && (YEAR_PREV.test(prev) || /^[a-z]?\s*[)\];]/.test(next))) excluded = "year";
    const claim = inRange(claimRanges, start, end);
    out.push({
      raw: m[0].trim(), index: start, value: num.value, mant: num.mant, exp: num.exp, place: num.place, percent, negative, sci,
      excluded, claim: claim ? claim[2] : null,
      context: clean.slice(Math.max(0, start - 40), Math.min(clean.length, end + 30)).trim(),
      before: clean.slice(Math.max(0, start - 24), start), after: clean.slice(end, end + 48),
    });
  }
  return out;
}

const WORD_UNITS = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const WORD_TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const WORD_RE = new RegExp(`(?<![a-z])(?:(${Object.keys(WORD_TENS).join("|")})(?:[- ](${Object.keys(WORD_UNITS).slice(1, 10).join("|")}))?|(${Object.keys(WORD_UNITS).join("|")}))(?:\\s+(hundred|thousand|million))?(?![a-z])`, "g");

// English number words in a source text ("five seeds" supports "5 seeds" on a poster). Source side only.
export function numberWords(text) {
  const out = [];
  for (const m of text.matchAll(WORD_RE)) {
    let v = m[1] ? WORD_TENS[m[1]] + (m[2] ? WORD_UNITS[m[2]] : 0) : WORD_UNITS[m[3]];
    if (m[4]) v *= { hundred: 100, thousand: 1000, million: 1000000 }[m[4]];
    const n = makeNumber(String(v), 0);
    out.push({ raw: m[0], index: m.index, value: n.value, mant: n.mant, exp: n.exp, place: n.place, word: true });
  }
  return out;
}

export function canonicalNumber(s) {
  const nums = extractNumbers(normalizeMarked(String(s)));
  return nums.length ? nums[0].value : null;
}

export const numbersEqual = (a, b) => { const x = canonicalNumber(a), y = canonicalNumber(b); return x !== null && x === y; };

// p is s rounded to fewer decimals: s carries more precision than p was written with, and |s - p| is at most
// half a unit of p's last written place. p must be non-zero.
export function isRoundingOf(p, s) {
  if (p.mant === 0n || !(s.place < p.place)) return false;
  if (p.place - s.place > 40 || p.exp - s.place > 60 || s.exp - s.place > 60) return false;
  const S = s.mant * pow10(s.exp - s.place), P = p.mant * pow10(p.exp - s.place);
  const d = S > P ? S - P : P - S;
  return 2n * d <= pow10(p.place - s.place);
}

// ---------------------------------------------------------------------------------------------------------
// Patterns

const patternCache = new Map();

// Compile a truth-file pattern. Characters that normalization removes from the text are folded in the pattern
// the same way (dash variants, multiplication signs, tilde variants, full-width forms), so a pattern written
// with "–" or "；" still works.
export function compilePattern(source, flags = "i") {
  const key = flags + "\u0000" + source;
  if (patternCache.has(key)) return patternCache.get(key);
  // Full-width ASCII forms (，；：（）％ and full-width digits) are NFKC-folded in the text, so fold them here too;
  // a folded character that is special in a regular expression is escaped.
  let src = String(source).replace(/[\uFF01-\uFF5E]/g, (c) => { const a = String.fromCharCode(c.charCodeAt(0) - 0xFEE0); return /[\\^$.*+?()[\]{}|\-/]/.test(a) ? "\\" + a : a; }).replace(/[\u2010-\u2015\u2212\uFE63\uFF0D]/g, "\\-").replace(/[\u223C\uFF5E\u2248\u2243]/g, "~").replace(/[\u00D7\u2715]/g, "x").replace(/\uFF05/g, "%");
  let out;
  try { out = { re: new RegExp(src, flags), error: null, source }; }
  catch (e1) {
    try { out = { re: new RegExp(src, flags + "u"), error: null, source }; }
    catch { out = { re: null, error: e1.message, source }; }
  }
  patternCache.set(key, out);
  return out;
}

// First match of a pattern in a block (tried on `text`, then on `alt`). Returns { text, index, end, alt } or null.
export function matchBlock(source, block) {
  const { re } = compilePattern(source);
  if (!re || !block || block.text.length > MAX_BLOCK_CHARS) return null;
  let m = re.exec(block.text);
  if (m) return { text: m[0], index: m.index, end: m.index + m[0].length, alt: false };
  if (block.alt) { m = re.exec(block.alt); if (m) return { text: m[0], index: m.index, end: m.index + m[0].length, alt: true }; }
  return null;
}

// Every match of a pattern in a block, up to `cap`.
export function matchAllBlock(source, block, cap = 20) {
  const { re } = compilePattern(source, "gi");
  const out = [];
  if (!re || !block || block.text.length > MAX_BLOCK_CHARS) return out;
  for (const [text, alt] of [[block.text, false], [block.alt, true]]) {
    if (!text || (alt && out.length)) continue;
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text)) && out.length < cap) {
      out.push({ text: m[0], index: m.index, end: m.index + m[0].length, alt });
      if (m[0] === "") re.lastIndex++;
    }
  }
  return out;
}

export const collapse = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
