// Shared helpers for the rendering benchmark and the stress experiments (repository side; the portable
// benchmark package does not use this file). Plain Node.js; Playwright is only used by the optional DOM probe.
import { spawn, spawnSync, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, appendFileSync, copyFileSync, cpSync } from "node:fs";
import { createRequire } from "node:module";
import { arch, platform, release } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const HERE = dirname(fileURLToPath(import.meta.url));
export const REPO = resolve(HERE, "..", "..");
export const DEFAULT_SKILL = join(REPO, "plugins", "academic-poster", "skills", "academic-poster");
export const DEFAULT_PACKAGE = join(REPO, "academic-poster-benchmark-v1");

/* ---------- Arguments ---------- */
export function parseArgs(argv, valued) {
  const values = {}, flags = new Set();
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) throw new Error(`unexpected argument "${a}"`);
    const k = a.slice(2);
    if (valued.includes(k)) { if (argv[i + 1] === undefined) throw new Error(`--${k} needs a value`); values[k] = argv[++i]; } else flags.add(k);
  }
  return { values, flags, get: (k) => values[k], has: (k) => flags.has(k) };
}

/* ---------- Package tools, loaded from the package folder given on the command line ---------- */
export async function loadPackage(packageRoot) {
  // A folder that holds only case data (reference/, cases/, ...) uses the tools of the repository's package.
  const code = existsSync(join(packageRoot, "tools", "build-reference.mjs")) ? packageRoot : DEFAULT_PACKAGE;
  const build = await import(pathToFileURL(join(code, "tools", "build-reference.mjs")).href);
  const artifact = await import(pathToFileURL(join(code, "graders", "artifact.mjs")).href);
  return { ...build, ...artifact, root: packageRoot };
}

/* ---------- Environment ---------- */
const sh = (cmd, args, cwd) => { try { return execFileSync(cmd, args, { encoding: "utf8", cwd, stdio: ["ignore", "pipe", "pipe"] }).trim(); } catch (e) { return (String(e.stderr || "") + String(e.stdout || "")).trim() || null; } };
export function pluginVersion(skillDir) {
  for (const p of [join(skillDir, "..", "..", ".claude-plugin", "plugin.json"), join(skillDir, "..", "..", "plugin.json")]) {
    try { return JSON.parse(readFileSync(p, "utf8")).version ?? null; } catch {}
  }
  return null;
}
export function loadPlaywright() {
  for (const base of [join(REPO, "evals"), REPO, process.cwd()]) {
    for (const mod of ["playwright", "playwright-core"]) {
      try { const m = createRequire(join(base, "noop.js"))(mod); if (m?.chromium) return m; } catch {}
    }
  }
  return null;
}
export function environment({ skillDir, allowUnsandboxed }) {
  const commit = sh("git", ["rev-parse", "HEAD"], REPO);
  let poppler = null;
  try { const r = spawnSync("pdfinfo", ["-v"], { encoding: "utf8" }); poppler = `${r.stdout || ""}${r.stderr || ""}`.split("\n").find((l) => /pdfinfo version/i.test(l)) || null; } catch {}
  let playwright = null;
  for (const base of [join(REPO, "evals"), REPO]) { try { playwright = createRequire(join(base, "noop.js"))("playwright/package.json").version; break; } catch {} }
  return {
    commit_sha: /^[0-9a-f]{40}$/.test(commit || "") ? commit : null,
    plugin_version: pluginVersion(skillDir),
    execution_environment: {
      os: `${platform()} ${release()}`, arch: arch(), node: process.version, harness_version: "render-bench 1", note: "script run: reference poster built by build-reference.mjs and rendered by the plugin's render.mjs; no agent, no model", note_hash: null,
      playwright, poppler, browser_sandbox: allowUnsandboxed ? "off (--allow-unsandboxed)" : "on", skill_dir: relative(REPO, skillDir).split("\\").join("/") || ".",
    },
  };
}
export const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");
function files(dir, base = dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? files(join(dir, e.name), base) : [relative(base, join(dir, e.name)).split("\\").join("/")]).sort();
}
// SPEC section 9: sha256 over the sorted "<sha256>  <relative path>" lines of an input folder.
export function sourceHash(inputDir) {
  const list = files(inputDir);
  if (!list.length) return null;
  return sha256(list.map((f) => `${sha256(readFileSync(join(inputDir, f)))}  ${f}`).sort().join("\n") + "\n");
}

/* ---------- Running render.mjs ---------- */
// Runs the skill's render.mjs on a poster and returns its JSON report. `--draft` is always passed, so the
// PDF and preview keep their usual names when a check fails and the artifact checks can read them.
export function runRender({ skillDir, poster, args = [], allowUnsandboxed = false, timeoutMs = 240000 }) {
  return new Promise((done) => {
    const started = Date.now();
    const argv = [join(skillDir, "scripts", "render.mjs"), poster, "--draft", "--json", ...args, ...(allowUnsandboxed ? ["--allow-unsandboxed"] : [])];
    // render.mjs looks for Playwright from its working directory: evals/ holds it in this repository.
    const child = spawn(process.execPath, argv, { cwd: join(REPO, "evals"), stdio: ["ignore", "pipe", "pipe"] });
    let out = "", err = "", timedOut = false;
    const timer = setTimeout(() => { timedOut = true; child.kill("SIGKILL"); }, timeoutMs);
    child.stdout.on("data", (d) => { out += d; });
    child.stderr.on("data", (d) => { err += d; });
    child.on("close", (code) => {
      clearTimeout(timer);
      let report = null;
      try { report = JSON.parse(out); } catch {}
      done({ code, report, stderr: err.trim().slice(0, 2000), duration_ms: Date.now() - started, timedOut, command: `node render.mjs ${["poster.html", "--draft", "--json", ...args].join(" ")}` });
    });
  });
}

export async function pool(items, jobs, fn) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.max(1, Math.min(jobs, items.length)) }, async () => {
    while (next < items.length) { const i = next++; results[i] = await fn(items[i], i); }
  }));
  return results;
}

/* ---------- An independent look at the rendered page ---------- */
// Opens the poster.html that render.mjs wrote, in a page of the board's size with no network, and measures
// things render.mjs does not report: text lines that leave their panel, tables wider than their panel, wrapped
// table cells, the header's share of the page, the size of each figure as drawn. It does not use the poster
// script's own checks.
export async function openProbe({ allowUnsandboxed = false } = {}) {
  const pw = loadPlaywright();
  if (!pw) return null;
  let browser;
  try { browser = await pw.chromium.launch({ chromiumSandbox: true }); }
  catch (e) { if (!allowUnsandboxed) return null; try { browser = await pw.chromium.launch(); } catch { return null; } }
  const probe = async (htmlPath, boardMm) => {
    const px = boardMm.map((v) => Math.round((v / 25.4) * 96));
    const page = await browser.newPage({ viewport: { width: px[0], height: px[1] } });
    try {
      await page.route("**/*", (route) => /^(file|data|blob|about):/i.test(route.request().url()) ? route.continue() : route.abort());
      await page.goto(pathToFileURL(htmlPath).href, { waitUntil: "load" });
      await page.evaluate(async () => { await document.fonts?.ready; });
      await page.waitForTimeout(100);
      return await page.evaluate(PROBE);
    } catch (e) { return { error: String(e.message).split("\n")[0] }; }
    finally { await page.close(); }
  };
  return { probe, close: () => browser.close(), version: browser.version() };
}
const PROBE = () => {
  const poster = document.querySelector(".poster");
  if (!poster) return { error: "no .poster element" };
  const pr = poster.getBoundingClientRect();
  const zoom = pr.width / poster.offsetWidth || 1;
  const range = document.createRange();
  const lineRects = (el) => {
    const out = [], w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) {
      if (!w.currentNode.nodeValue.trim()) continue;
      const pe = w.currentNode.parentElement;
      if (pe && (pe.closest("sup, sub, math, [hidden], .toolbar, .grip") || getComputedStyle(pe).visibility === "hidden" || getComputedStyle(pe).display === "none")) continue;
      range.selectNodeContents(w.currentNode);
      for (const r of range.getClientRects()) if (r.width > 0.5 && r.height > 0.5) out.push(r);
    }
    return out;
  };
  const lines = (rects) => { const tops = []; for (const r of rects) { const mid = (r.top + r.bottom) / 2; if (!tops.some((t) => Math.abs(t - mid) < r.height * 0.6)) tops.push(mid); } return tops.length; };
  const pct = (v, of) => +(100 * v / of).toFixed(2);
  const pt = (px) => +(px * 0.75).toFixed(1);
  const tol = 2 * zoom;
  // Text lines that end outside their panel, or outside the page.
  let clipped = 0, outside = 0; const clippedIn = [];
  for (const host of poster.querySelectorAll(".panel, .masthead")) {
    const box = host.getBoundingClientRect(); let n = 0;
    for (const r of lineRects(host)) {
      if (r.bottom > box.bottom + tol || r.right > box.right + tol || r.left < box.left - tol || r.top < box.top - tol) n++;
      if (r.bottom > pr.bottom + tol || r.right > pr.right + tol || r.left < pr.left - tol || r.top < pr.top - tol) outside++;
    }
    if (n) { clipped += n; clippedIn.push({ where: host.classList.contains("masthead") ? "masthead" : (host.querySelector(":scope > h2")?.textContent || "").replace(/^\s*\d+\s*/, "").trim(), rects: n }); }
  }
  // Panels that overlap each other.
  const boxes = [...poster.querySelectorAll(".panel")].map((p) => p.getBoundingClientRect());
  let panelOverlaps = 0;
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const w = Math.min(boxes[i].right, boxes[j].right) - Math.max(boxes[i].left, boxes[j].left), h = Math.min(boxes[i].bottom, boxes[j].bottom) - Math.max(boxes[i].top, boxes[j].top);
    if (w > tol && h > tol) panelOverlaps++;
  }
  // Type.
  let minPx = Infinity;
  for (const el of poster.querySelectorAll("*")) {
    if (el.closest("sup, sub, math, svg, .toolbar, .grip")) continue;
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim())) continue;
    minPx = Math.min(minPx, parseFloat(getComputedStyle(el).fontSize));
  }
  // Header.
  const mast = poster.querySelector(".masthead"), h1 = poster.querySelector(".masthead h1");
  const mr = mast ? mast.getBoundingClientRect() : null;
  const header = mast ? {
    height_pct: pct(mr.height, pr.height), title_lines: h1 ? lines(lineRects(h1)) : 0, title_pt: h1 ? pt(parseFloat(getComputedStyle(h1).fontSize)) : null,
    byline_lines: [...mast.querySelectorAll(".byline")].reduce((t, b) => t + lines(lineRects(b)), 0),
    lead_lines: mast.querySelector(".lead") ? lines(lineRects(mast.querySelector(".lead"))) : 0,
    overflows: mast.scrollHeight > mast.clientHeight + 2 || mast.scrollWidth > mast.clientWidth + 2,
  } : null;
  // Tables.
  const tables = [...poster.querySelectorAll("table")].map((t) => {
    const host = t.closest(".panel-body") || t.parentElement, hb = host.getBoundingClientRect(), tr = t.getBoundingClientRect();
    const cs = getComputedStyle(host), innerRight = hb.right - (parseFloat(cs.paddingRight) || 0) * zoom, innerBottom = hb.bottom;
    const cells = [...t.querySelectorAll("td, th")];
    let wrapped = 0, maxLines = 0, cellOverflow = 0;
    for (const c of cells) {
      const n = lines(lineRects(c)); if (n > 1) wrapped++; maxLines = Math.max(maxLines, n);
      const cr = c.getBoundingClientRect();
      if (lineRects(c).some((r) => r.right > cr.right + tol || r.left < cr.left - tol)) cellOverflow++;
    }
    return {
      columns: t.rows[0] ? t.rows[0].cells.length : 0, rows: t.rows.length, cells: cells.length, wrapped_cells: wrapped, max_lines_in_cell: maxLines, cells_text_overflow: cellOverflow,
      // Past the panel body's own edge (text would be cut or land on the next panel), and past its content box
      // only (the table runs into the panel's right padding; nothing is cut, the margin is uneven).
      overflows_width: tr.right > hb.right + tol, into_padding_px: Math.max(0, Math.round((tr.right - innerRight) / zoom)), overflows_content_box: tr.right > innerRight + tol,
      overflows_height: tr.bottom > innerBottom + tol,
      width_pct_of_page: pct(tr.width, pr.width), height_pct_of_page: pct(tr.height, pr.height), width_pct_of_panel: pct(tr.width, hb.width),
      font_pt: pt(parseFloat(getComputedStyle(t).fontSize)),
    };
  });
  // Figures as drawn.
  const figures = [...poster.querySelectorAll(".fig img")].map((img) => {
    const r = img.getBoundingClientRect(), nw = img.naturalWidth, nh = img.naturalHeight;
    const k = nw && nh ? Math.min(r.width / nw, r.height / nh) : 0;
    const panel = img.closest(".panel"), pb = panel ? panel.getBoundingClientRect() : null;
    return {
      src: img.getAttribute("src"), natural: [nw, nh], box_px: [+(r.width / zoom).toFixed(1), +(r.height / zoom).toFixed(1)], drawn_px: [+(nw * k / zoom).toFixed(1), +(nh * k / zoom).toFixed(1)],
      drawn_width_pct_of_page: pct(nw * k, pr.width), drawn_height_pct_of_page: pct(nh * k, pr.height), drawn_area_pct_of_page: +(100 * nw * k * nh * k / (pr.width * pr.height)).toFixed(2),
      panel_width_pct_of_page: pb ? pct(pb.width, pr.width) : null, panel_height_pct_of_page: pb ? pct(pb.height, pr.height) : null,
      drawn_width_pct_of_panel: pb ? pct(nw * k, pb.width) : null, object_fit: getComputedStyle(img).objectFit, scale: +(k / zoom).toFixed(4),
    };
  });
  const panels = [...poster.querySelectorAll(".panel")].map((p) => { const b = p.getBoundingClientRect(); return { title: (p.querySelector(":scope > h2")?.textContent || "").replace(/^\s*\d+\s*/, "").trim(), width_pct: pct(b.width, pr.width), height_pct: pct(b.height, pr.height) }; });
  return { zoom: +zoom.toFixed(4), clipped_text_rects: clipped, clipped_in: clippedIn, text_rects_outside_page: outside, panel_overlaps: panelOverlaps, min_font_pt: isFinite(minPx) ? pt(minPx) : null, header, tables, figures, panels };
};

/* ---------- Figures on disk ---------- */
export function svgInfo(path) {
  try {
    const s = readFileSync(path, "utf8");
    const tag = (s.match(/<svg\b[^>]*>/i) || [""])[0];
    const vb = (tag.match(/viewBox\s*=\s*["']\s*([-\d.]+)[\s,]+([-\d.]+)[\s,]+([-\d.]+)[\s,]+([-\d.]+)/i) || []).slice(1).map(Number);
    const w = parseFloat((tag.match(/\bwidth\s*=\s*["']([\d.]+)/i) || [])[1]) || vb[2] || null, h = parseFloat((tag.match(/\bheight\s*=\s*["']([\d.]+)/i) || [])[1]) || vb[3] || null;
    const sizes = [...s.matchAll(/font-size\s*[=:]\s*["']?\s*([\d.]+)/gi)].map((m) => +m[1]).filter((v) => v > 0);
    return { width: w, height: h, user_width: vb[2] || w, min_font_px: sizes.length ? Math.min(...sizes) : null };
  } catch { return null; }
}

/* ---------- Metrics from a render report ---------- */
const r2 = (v) => (typeof v === "number" && isFinite(v) ? +v.toFixed(2) : null);
export function renderMetrics({ report, probe = null, posterDir }) {
  if (!report) return null;
  const f = report.facts, checks = report.checks || [];
  const ids = (state) => checks.filter((c) => c.state === state).map((c) => c.id);
  const m = {
    verdict: report.verdict ?? null, hard_fail_ids: ids("FAIL"), advice_ids: ids("ADVICE"), not_verified_ids: ids("NOT_VERIFIED").filter((id) => id !== "evidence"),
    browser_sandbox: report.browserSandbox ?? null,
    grid_before: report.grid?.before ?? null, grid: report.grid?.after ?? null, grid_changed_by_render: report.grid ? report.grid.before !== report.grid.after : null,
    type_scale: report.layout?.scale ?? null, rows: report.layout?.rows ?? null, cols: report.layout?.cols ?? null, layout_mode: report.layout?.mode ?? null, preset_chosen: report.layout?.chosen ?? null,
    panels_reordered: report.reordered ? true : false,
  };
  if (!f) return m;
  const holes = f.holes || [];
  Object.assign(m, {
    overflow_count: f.overflow.length, overflow_px_max: f.overflow.length ? Math.max(...f.overflow.map((o) => o.px)) : 0, overflow_panels: f.overflow.map((o) => o.panel),
    grid_overflow_px: f.gridOverflowPx, overlap_px: f.overlapPx ?? null,
    // render.mjs reports clipping, overflow and overlap as one gate; this is that gate's answer.
    clipped_or_overflowing: f.overflow.length > 0 || f.gridOverflowPx > 1,
    min_font_pt: f.minPt, body_font_pt: f.bodyPt, note_font_pt: f.notePt,
    words: f.words, area_m2: f.areaM2, words_per_m2: f.wordsPerM2,
    waste_pct: f.wastePct, side_empty_pct: f.sideEmptyPct ?? null, holes_pct: f.holesPct ?? null, hole_count: holes.length, largest_hole_pct: holes.length ? Math.max(...holes.map((h) => h.pct)) : 0,
    band_spread_pct: f.bandSpreadPct, figure_pct: f.figurePct ?? null, collapsed_figures: f.collapsed ?? null,
    images_not_loaded: f.images.filter((i) => !i.loaded).length, glyphs_missing: f.glyphs?.missing?.length ?? null,
    main_finding_words: f.mainFinding?.words ?? null, contrast_low: f.contrast?.lowCount ?? null,
  });
  const [W, H] = f.board.px;
  m.figures = (report.figures || []).map((x) => {
    const file = posterDir && !/^data:/.test(x.src) ? join(posterDir, x.src) : null;
    const svg = file && /\.svg$/i.test(x.src) ? svgInfo(file) : null;
    const pf = probe?.figures?.find((p) => p.src === x.src);
    const nat = pf?.natural?.[0] && pf?.natural?.[1] ? pf.natural[0] / pf.natural[1] : svg?.width && svg?.height ? svg.width / svg.height : null;
    const drawn = x.hPct > 0 ? (x.wPct * W) / (x.hPct * H) : null;
    const drawnWpx = (x.wPct / 100) * W;
    return {
      src: x.src, panel: x.panel, area_pct: x.areaPct, height_pct: x.hPct, width_pct: x.wPct, box_fill_pct: x.boxPct,
      aspect_natural: r2(nat), aspect_drawn: r2(drawn), aspect_drawn_over_natural: nat && drawn ? +(drawn / nat).toFixed(3) : null,
      effective_dpi: x.ppi ?? null, vector: /\.svg$/i.test(x.src),
      // Print size of the figure's smallest lettering: its font size in the SVG's own units, scaled as drawn.
      svg_min_font_px: svg?.min_font_px ?? null,
      lettering_pt_est: svg?.min_font_px && svg?.user_width ? +(svg.min_font_px * (drawnWpx / svg.user_width) * 0.75).toFixed(1) : null,
      panel_width_pct_of_page: pf?.panel_width_pct_of_page ?? null, drawn_width_pct_of_panel: pf?.drawn_width_pct_of_panel ?? null,
    };
  });
  m.figure_count = m.figures.length;
  m.min_figure_area_pct = m.figures.length ? Math.min(...m.figures.map((x) => x.area_pct)) : null;
  m.min_figure_height_pct = m.figures.length ? Math.min(...m.figures.map((x) => x.height_pct)) : null;
  m.min_lettering_pt_est = m.figures.some((x) => x.lettering_pt_est !== null) ? Math.min(...m.figures.filter((x) => x.lettering_pt_est !== null).map((x) => x.lettering_pt_est)) : null;
  if (probe && !probe.error) {
    Object.assign(m, {
      probe_clipped_text_rects: probe.clipped_text_rects, probe_clipped_in: probe.clipped_in, probe_text_outside_page: probe.text_rects_outside_page, probe_panel_overlaps: probe.panel_overlaps,
      probe_min_font_pt: probe.min_font_pt, header_height_pct: probe.header?.height_pct ?? null, title_lines: probe.header?.title_lines ?? null,
      table_count: probe.tables.length, table_overflow: probe.tables.some((t) => t.overflows_width || t.overflows_height || t.cells_text_overflow > 0),
      table_into_padding: probe.tables.some((t) => t.overflows_content_box), table_wrapped_cells: probe.tables.reduce((t, x) => t + x.wrapped_cells, 0), tables: probe.tables,
    });
  } else {
    Object.assign(m, { probe_clipped_text_rects: null, probe_text_outside_page: null, probe_panel_overlaps: null, probe_min_font_pt: null, header_height_pct: null, title_lines: null, table_count: null, table_overflow: null, table_into_padding: null, table_wrapped_cells: null, probe_error: probe?.error ?? "no probe" });
  }
  return m;
}

/* ---------- Result lines (SPEC section 9) ---------- */
const NO_AGENT_CHECKS = { plugin_loaded: null, skill_invoked: null, input_read: null, task_completed: null, output_valid: null, human_intervention: null, tool_errors: null };
export function resultLine(fields) {
  return {
    schema_version: "1.0", case_id: null, task_id: null, scenario_id: null, source_hash: null, prompt_hash: null, platform: "script", client_version: null, model: null,
    plugin_version: null, commit_sha: null, evaluation_level: "L2", run_id: null, repetition: 1, execution_environment: null, status: "not_run", failure_category: null,
    duration_ms: null, token_usage: null, cost_usd: null, human_interventions: null, checks: { ...NO_AGENT_CHECKS }, metrics: { fidelity: null, artifact: null }, artifact_paths: { workspace: null, poster_html: null, poster_pdf: null, transcript: null, other: [] },
    evidence: {}, limitations: [], started_at: null,
    ...fields,
  };
}
// The flat measurements of renderMetrics, split the way the result schema groups them: what render.mjs decided
// (render) and what was measured on the page (geometry).
const RENDER_KEYS = new Set(["verdict", "hard_fail_ids", "advice_ids", "not_verified_ids", "browser_sandbox", "grid_before", "grid", "grid_changed_by_render", "type_scale", "rows", "cols", "layout_mode", "preset_chosen", "panels_reordered", "render_ms", "render_exit_code", "stability", "checks"]);
export function splitMetrics(flat) {
  const render = {}, geometry = {};
  for (const [k, v] of Object.entries(flat || {})) (RENDER_KEYS.has(k) ? render : geometry)[k] = v;
  return { render, geometry };
}
// All groups of a result line's metrics as one object, for tables.
export const flatMetrics = (line) => ({ ...(line.metrics?.task || {}), ...(line.metrics?.render || {}), ...(line.metrics?.geometry || {}), artifact: line.metrics?.artifact ?? null });
// Status and failure category of one render, from render.mjs's report and the artifact checks.
export function classify({ run, artifact }) {
  if (!run.report || !run.report.facts) {
    return { status: "error", failure_category: run.timedOut ? "timeout" : "harness_error", why: run.timedOut ? "render.mjs timed out" : `render.mjs gave no measured report (exit ${run.code}): ${(run.report?.checks || []).find((c) => c.state === "NOT_VERIFIED")?.detail || run.stderr || "no output"}`.slice(0, 400) };
  }
  const failed = (run.report.checks || []).filter((c) => c.state === "FAIL").map((c) => c.id);
  const aFail = artifact ? Object.entries(artifact.checks).filter(([, c]) => c.state === "FAIL").map(([k]) => k) : [];
  let cat = null;
  if (failed.includes("overflow") || failed.includes("figure-size")) cat = "overflow";
  else if (failed.includes("print-size") || aFail.includes("pdf_mediabox") || aFail.includes("pdf_pages")) cat = "wrong_board";
  else if (aFail.some((k) => k.startsWith("pdf_") || k === "text_pdf_consistency")) cat = "invalid_pdf";
  else if (failed.length || aFail.length) cat = "invalid_html";
  return { status: cat ? "failed" : "completed", failure_category: cat, why: cat ? `failed: ${[...failed, ...aFail].join(", ")}` : null };
}

/* ---------- Output ---------- */
export function writer(path) {
  mkdirSync(dirname(resolve(path)), { recursive: true });
  writeFileSync(path, "");
  return (obj) => appendFileSync(path, JSON.stringify(obj) + "\n");
}
export function table(rows, columns) {
  const cells = [columns.map((c) => c.label ?? c.key), ...rows.map((r) => columns.map((c) => { const v = typeof c.key === "function" ? c.key(r) : r[c.key]; return v === null || v === undefined ? "-" : String(v); }))];
  const widths = columns.map((_, i) => Math.max(...cells.map((r) => r[i].length)));
  return cells.map((r, k) => r.map((v, i) => v.padEnd(widths[i])).join("  ").trimEnd() + (k === 0 ? "\n" + widths.map((w) => "-".repeat(w)).join("  ") : "")).join("\n");
}
export function pngPreview(pdf, outPng, size = 900) {
  try { execFileSync("pdftoppm", ["-png", "-singlefile", "-scale-to", String(size), pdf, outPng.replace(/\.png$/, "")], { stdio: "ignore" }); return existsSync(outPng); } catch { return false; }
}
export function keepDir(from, to) { mkdirSync(dirname(to), { recursive: true }); rmSync(to, { recursive: true, force: true }); cpSync(from, to, { recursive: true }); }
export { existsSync, mkdirSync, rmSync, readFileSync, writeFileSync, copyFileSync };

/* ---------- Synthetic content for the stress experiments ---------- */
// Deterministic filler with no digits, so that word counts are exact and nothing looks like a finding.
const EN = "the sample holder was aligned before each scan and the signal was averaged over repeated sweeps while drift in the reference arm was tracked with a separate detector so that slow changes could be removed from the record and every trace was stored with its settings for later review by a second reader who compared the notes with the raw files".split(" ");
const ZH = "样品架在每次扫描前重新对准信号经过多次扫描取平均参考臂的漂移由独立探测器跟踪以便从记录中去除缓慢变化每条曲线与其设置一同保存供第二位读者对照原始文件复核".split("");
export function words(n, seed = 0, lang = "en") {
  if (lang === "zh") { let s = ""; for (let i = 0; i < n * 2; i++) s += ZH[(i + seed * 7) % ZH.length]; return s; }
  const out = []; for (let i = 0; i < n; i++) out.push(EN[(i + seed * 11) % EN.length]);
  return out.join(" ");
}
// n words as sentences of about `per` words.
export function sentences(n, seed = 0, per = 14, lang = "en") {
  const out = [];
  for (let left = n, k = 0; left > 0; k++) { const take = Math.min(per, left); const w = words(take, seed + k, lang); out.push(lang === "zh" ? w + "。" : w.charAt(0).toUpperCase() + w.slice(1) + "."); left -= take; }
  return out;
}
// Statements for a section: `n` words split into items of about `per` words each.
export function statements(prefix, n, seed = 0, per = 14, lang = "en") {
  return sentences(n, seed, per, lang).map((text, i) => ({ sid: `${prefix}.${i + 1}`, text, facts: [] }));
}
// A chart-like SVG of a given aspect ratio, with 12 px lettering in its own units.
export function chartSvg(width, height, label = "Synthetic trace") {
  const pts = Array.from({ length: 24 }, (_, i) => `${(40 + (i * (width - 60)) / 23).toFixed(0)},${(height - 40 - ((Math.sin(i * 0.9) + 1) / 2) * (height - 70)).toFixed(0)}`).join(" ");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" fill="#fff"/><line x1="40" y1="${height - 30}" x2="${width - 15}" y2="${height - 30}" stroke="#222"/><line x1="40" y1="15" x2="40" y2="${height - 30}" stroke="#222"/><polyline points="${pts}" fill="none" stroke="#1d4d8f" stroke-width="3"/><text x="${width / 2}" y="${height - 8}" font-size="12" font-family="sans-serif" text-anchor="middle">${label} (arbitrary units)</text></svg>\n`;
}

/* ---------- The stress experiments' common run ---------- */
// scenarios: [{ id, board, columns, renderArgs?, ...params }]. make(sc) returns { ref, files } where files maps
// a path under the synthetic case folder ("input/fig/wide.svg") to its text. row(sc, metrics, probe) returns
// the experiment's own fields. One result line per scenario goes to <out>/<name>.jsonl.
export async function stress({ name, argv, scenarios, make, row, columns, note }) {
  const USAGE = `usage: node evals/benchmark/${name}.mjs --out <dir> [--jobs N] [--limit N] [--keep <dir>] [--allow-unsandboxed] [--skill <dir>] [--package <dir>]`;
  let args;
  try { args = parseArgs(argv, ["out", "jobs", "limit", "keep", "skill", "package"]); } catch (e) { console.error(`${e.message}\n${USAGE}`); process.exit(2); }
  if (args.has("help")) { console.log(USAGE); process.exit(0); }
  if (!args.get("out")) { console.error(USAGE); process.exit(2); }
  const outDir = resolve(args.get("out")), skillDir = resolve(args.get("skill") || DEFAULT_SKILL), allowUnsandboxed = args.has("allow-unsandboxed");
  const pkg = await loadPackage(resolve(args.get("package") || DEFAULT_PACKAGE));
  const keep = args.get("keep") ? resolve(args.get("keep")) : null;
  const env = environment({ skillDir, allowUnsandboxed });
  const probe = await openProbe({ allowUnsandboxed });
  if (!probe) console.error("note: the DOM probe could not start a browser; its fields will be null");
  const list = args.get("limit") ? scenarios.slice(0, parseInt(args.get("limit"), 10)) : scenarios;
  const outFile = join(outDir, `${name}.jsonl`), write = writer(outFile);
  const work = join(outDir, `.${name}-work-${process.pid}`);
  const runId = `${name}-${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}-${process.pid}`;
  console.error(`${name}: ${list.length} render(s); plugin ${env.plugin_version}; commit ${env.commit_sha?.slice(0, 9) ?? "unknown"}`);
  const rows = await pool(list, Math.max(1, parseInt(args.get("jobs") || "4", 10)), async (sc) => {
    const started = new Date(), dir = join(work, sc.id);
    const base = { case_id: null, scenario_id: `${name}.${sc.id}`, plugin_version: env.plugin_version, commit_sha: env.commit_sha, run_id: runId, execution_environment: { ...env.execution_environment, probe_browser: probe?.version ?? null }, started_at: started.toISOString() };
    const { renderArgs = [], id, ...params } = sc;
    let line;
    try {
      const { ref, files = {} } = make(sc);
      const caseDir = join(dir, "case");
      for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(caseDir, f)), { recursive: true }); writeFileSync(join(caseDir, f), text); }
      const posterDir = join(dir, "out");
      pkg.buildReference({ ref, caseDir, skillDir, outDir: posterDir, board: sc.board, columns: sc.columns });
      const board = pkg.parseBoard(sc.board), poster = join(posterDir, "poster.html");
      const run = await runRender({ skillDir, poster, args: ["--size", board.skillName, ...renderArgs], allowUnsandboxed });
      const probed = probe && run.report?.facts ? await probe.probe(poster, board.mm) : null;
      const metrics = renderMetrics({ report: run.report, probe: probed, posterDir }) || {};
      const cls = classify({ run, artifact: null });
      const detail = (cid) => (run.report?.checks || []).find((c) => c.id === cid);
      const own = run.report?.facts ? row(sc, metrics, probed, detail) : {};
      const paths = [];
      if (keep && existsSync(join(posterDir, "poster.pdf"))) { const png = join(keep, name, `${sc.id}.png`); mkdirSync(dirname(png), { recursive: true }); if (pngPreview(join(posterDir, "poster.pdf"), png, 700)) paths.push(png); }
      line = resultLine({ ...base, status: cls.status, failure_category: cls.failure_category, duration_ms: Date.now() - started.getTime(),
        metrics: { fidelity: null, artifact: null, task: { experiment: name, ...params, render_args: renderArgs }, geometry: own, render: { ...metrics, checks: Object.fromEntries((run.report?.checks || []).map((c) => [c.id, c.state])), render_ms: run.duration_ms } },
        artifact_paths: { workspace: null, poster_html: null, poster_pdf: null, transcript: null, other: paths },
        evidence: { command: run.command, why: cls.why, render_details: Object.fromEntries((run.report?.checks || []).filter((c) => c.state === "FAIL" || c.state === "ADVICE").map((c) => [c.id, c.detail.slice(0, 300)])), stderr: run.stderr || null },
        limitations: ["synthetic poster with filler text; one render per cell; not a benchmark case (case_id is null)", ...(note ? [note] : [])] });
    } catch (e) {
      line = resultLine({ ...base, status: "error", failure_category: "harness_error", duration_ms: Date.now() - started.getTime(), metrics: { fidelity: null, artifact: null, task: { experiment: name, ...params } }, evidence: { why: String(e.stack || e.message).slice(0, 600) } });
    }
    write(line);
    rmSync(dir, { recursive: true, force: true });
    return line;
  });
  if (probe) await probe.close();
  rmSync(work, { recursive: true, force: true });
  const errors = rows.filter((r) => r.status === "error");
  console.log(table(rows.filter((r) => r.status !== "error").map((r) => ({ ...r.metrics.task, ...r.metrics.geometry })), columns));
  console.log(`\n${rows.length} render(s), ${errors.length} harness error(s)${errors.length ? `: ${errors[0].evidence.why.split("\n")[0]}` : ""}. Results: ${outFile}`);
  process.exit(errors.length ? 1 : 0);
}

// A plain synthetic poster: text panels of given word counts, with optional figure or table sections.
export function basePoster({ title, lang = "en", authors = null, affiliations = null, lead = null, sections }) {
  return {
    case_id: "synthetic", lang, title,
    authors: authors || [{ name: "A. Example", affiliations: [1] }, { name: "B. Sample", affiliations: [1] }],
    affiliations: affiliations || ["Example Institute of Placeholder Studies"],
    main_finding: { sid: "S0", text: lead || (lang === "zh" ? "这是一张用于布局测试的合成海报，不含任何真实结果。" : "This is a synthetic poster for layout tests; it reports no real result."), facts: [] },
    sections, references: [],
  };
}
