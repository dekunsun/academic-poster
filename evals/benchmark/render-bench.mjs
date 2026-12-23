#!/usr/bin/env node
// Rendering benchmark (L2): build each case's reference poster without an agent, render it with the plugin's
// render.mjs, and record what the renderer and the artifact checks measured. No model is called.
//
//   node evals/benchmark/render-bench.mjs --out <results.jsonl> [--cases a,b] [--boards A0-portrait,...] [--limit N] [--jobs N]
//        [--keep <dir>] [--repeat 3] [--matrix] [--no-probe] [--allow-unsandboxed]
//        [--package <benchmark folder>] [--skill <skill folder>] [--scenarios <file>] [--work <dir>]
//
// One JSON object per scenario is written to --out, in the result format of the benchmark's SPEC section 9
// (platform "script", evaluation_level "L2"). See README.md in this folder for every field.
import { dirname, join, resolve } from "node:path";
import {
  DEFAULT_PACKAGE, DEFAULT_SKILL, parseArgs, loadPackage, environment, sourceHash, runRender, pool, openProbe, renderMetrics, resultLine, classify, splitMetrics, flatMetrics,
  writer, table, pngPreview, keepDir, existsSync, mkdirSync, rmSync, readFileSync, sha256,
} from "./lib.mjs";
import { execFileSync } from "node:child_process";

const USAGE = `usage: node evals/benchmark/render-bench.mjs --out <results.jsonl> [--cases a,b] [--boards A0-portrait,...] [--limit N] [--jobs N]
       [--keep <dir>] [--repeat N] [--matrix] [--no-probe] [--allow-unsandboxed] [--package <dir>] [--skill <dir>] [--scenarios <file>] [--work <dir>]`;
let args;
try { args = parseArgs(process.argv.slice(2), ["out", "cases", "boards", "limit", "jobs", "keep", "repeat", "package", "skill", "scenarios", "work"]); }
catch (e) { console.error(`${e.message}\n${USAGE}`); process.exit(2); }
if (args.has("help")) { console.log(USAGE); process.exit(0); }
if (!args.get("out")) { console.error(USAGE); process.exit(2); }

const packageRoot = resolve(args.get("package") || DEFAULT_PACKAGE);
const skillDir = resolve(args.get("skill") || DEFAULT_SKILL);
const allowUnsandboxed = args.has("allow-unsandboxed");
const jobs = Math.max(1, parseInt(args.get("jobs") || "4", 10));
const repeat = Math.max(1, parseInt(args.get("repeat") || "1", 10));
const keep = args.get("keep") ? resolve(args.get("keep")) : null;
const workRoot = resolve(args.get("work") || join(dirname(resolve(args.get("out"))), `.render-bench-work-${process.pid}`));
const pkg = await loadPackage(packageRoot);

/* ---------- Scenarios ---------- */
// From the package's scenarios.jsonl when it has render scenarios; otherwise the matrix below.
const BOARDS = ["A0", "A1", "36x48in", "700x1000mm"];
function matrix(caseIds) {
  const out = [];
  for (const c of caseIds) for (const b of BOARDS) for (const o of ["portrait", "landscape"]) {
    // Two and three columns suit a portrait board, three and four a landscape one.
    for (const cols of o === "portrait" ? [2, 3] : [3, 4]) out.push({ scenario_id: `render.${c}.${b}-${o}.c${cols}`, case_id: c, board: `${b}-${o}`, columns: cols, origin: "matrix" });
  }
  return out;
}
function fromFile(path) {
  const out = [];
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    if (!line.trim()) continue;
    let s; try { s = JSON.parse(line); } catch { continue; }
    const kind = s.kind ?? s.type ?? s.category ?? s.level ?? "";
    if (!/render/i.test(String(kind)) && !/^render[.\-_:]/i.test(String(s.scenario_id ?? s.id ?? ""))) continue;
    const p = { ...(s.params || {}), ...(s.render || {}), ...(s.variant || {}) };
    const board = s.board ?? p.board ?? p.size ?? "A0-portrait";
    const orient = s.orientation ?? p.orientation;
    out.push({
      scenario_id: s.scenario_id ?? s.id, case_id: s.case_id ?? s.case, board: orient && !/-(portrait|landscape)$/i.test(board) ? `${board}-${orient}` : board,
      columns: s.columns ?? p.columns ?? null, preset: s.preset ?? p.preset ?? null, keep_order: s.keep_order ?? p.keep_order ?? false, layout: s.layout ?? p.layout ?? null,
      mutation: s.mutation ?? p.mutation ?? null, origin: "scenarios.jsonl", task_id: s.task_id ?? null, split: s.split ?? null,
    });
  }
  return out.filter((s) => s.scenario_id && s.case_id);
}
const scenarioFile = args.get("scenarios") ? resolve(args.get("scenarios")) : join(packageRoot, "scenarios.jsonl");
const allCases = pkg.listCases(packageRoot);
let scenarios = existsSync(scenarioFile) && !args.has("matrix") ? fromFile(scenarioFile) : [];
const scenarioSource = scenarios.length ? scenarioFile : "built-in matrix";
if (!scenarios.length) scenarios = matrix(allCases);
if (args.get("cases")) { const want = new Set(args.get("cases").split(",").map((s) => s.trim())); scenarios = scenarios.filter((s) => want.has(s.case_id)); }
if (args.get("boards")) { const want = new Set(args.get("boards").split(",").map((s) => s.trim())); scenarios = scenarios.filter((s) => want.has(s.board)); }
if (args.get("limit")) scenarios = scenarios.slice(0, parseInt(args.get("limit"), 10));
if (!scenarios.length) { console.error(`no render scenarios (cases with a reference file: ${allCases.length}; scenarios from: ${scenarioSource})`); process.exit(2); }

/* ---------- Run ---------- */
const env = environment({ skillDir, allowUnsandboxed });
const runId = `render-${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}-${process.pid}`;
const probe = args.has("no-probe") ? null : await openProbe({ allowUnsandboxed });
if (!args.has("no-probe") && !probe) console.error("note: the DOM probe could not start a browser; its fields will be null");
const write = writer(resolve(args.get("out")));
mkdirSync(workRoot, { recursive: true });
if (keep) mkdirSync(keep, { recursive: true });
const pdfText = (pdf) => { try { return execFileSync("pdftotext", ["-enc", "UTF-8", pdf, "-"], { encoding: "utf8", maxBuffer: 1 << 26, stdio: ["ignore", "pipe", "ignore"] }); } catch { return null; } };
console.error(`${scenarios.length} render scenario(s) from ${scenarioSource}; ${jobs} at a time; plugin ${env.plugin_version}; commit ${env.commit_sha?.slice(0, 9) ?? "unknown"}`);

let done = 0;
const rows = await pool(scenarios, jobs, async (sc, index) => {
  const started = new Date();
  const dir = join(workRoot, sc.scenario_id.replace(/[^\w.\-]+/g, "_"));
  rmSync(dir, { recursive: true, force: true });
  const base = { case_id: sc.case_id, scenario_id: sc.scenario_id, plugin_version: env.plugin_version, commit_sha: env.commit_sha, run_id: runId, execution_environment: { ...env.execution_environment, probe_browser: probe?.version ?? null }, started_at: started.toISOString() };
  const params = { board: sc.board, columns: sc.columns, preset: sc.preset ?? null, keep_order: !!sc.keep_order, layout: sc.layout ?? "auto", mutation: sc.mutation ?? null };
  let line;
  try {
    const built = pkg.buildCase({ caseId: sc.case_id, packageRoot, skillDir, outDir: dir, board: sc.board, columns: sc.columns, mutationId: sc.mutation || null });
    const posterDir = join(dir, sc.mutation || sc.case_id), poster = join(posterDir, "poster.html");
    const board = pkg.parseBoard(sc.board);
    const rargs = ["--size", board.skillName, ...(sc.preset ? ["--preset", sc.preset] : []), ...(sc.keep_order ? ["--keep-order"] : []), ...(sc.layout === "keep" ? ["--layout", "keep"] : [])];
    const run = await runRender({ skillDir, poster, args: rargs, allowUnsandboxed });
    const artifact = run.report?.facts ? pkg.gradeArtifact({ outDir: posterDir, board: sc.board }) : null;
    const probed = probe && run.report?.facts ? await probe.probe(poster, board.mm) : null;
    const task = { ...params, columns: built.columns, panels: built.panels, statements: built.statements, scenario_origin: sc.origin, split: sc.split ?? null };
    const metrics = { ...(renderMetrics({ report: run.report, probe: probed, posterDir }) || {}), checks: Object.fromEntries((run.report?.checks || []).map((c) => [c.id, c.state])) };
    if (artifact) Object.assign(metrics, {
      pdf_mediabox: artifact.checks.pdf_mediabox?.state ?? null, pdf_page_mm: artifact.metrics.pdf_page_mm, pdf_size_error_mm: artifact.metrics.pdf_size_error_mm ?? null, pdf_pages: artifact.metrics.pdf_pages,
      pdf_fonts_embedded: artifact.checks.pdf_fonts_embedded?.state ?? null, text_pdf_share: artifact.metrics.text_pdf_share, artifact_fail_ids: Object.entries(artifact.checks).filter(([, c]) => c.state === "FAIL").map(([k]) => k),
    });
    metrics.render_ms = run.duration_ms; metrics.render_exit_code = run.code;
    // Layout stability: render the written poster again, as the skill does after each repair round.
    if (repeat > 1 && run.report?.facts) {
      // Two fingerprints of the PDF's text: the letters and digits in reading order, and the same characters
      // sorted, which stays the same when only line breaks or reading order change.
      const prints = () => { const t = pdfText(join(posterDir, "poster.pdf")); if (t === null) return { pdf_text_order_sha256: null, pdf_text_chars_sha256: null }; const sq = t.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ""); return { pdf_text_order_sha256: sha256(sq), pdf_text_chars_sha256: sha256([...sq].sort().join("")) }; };
      const info = (r) => ({ grid: r.report?.grid?.after ?? null, scale: r.report?.layout?.scale ?? null, rows: r.report?.layout?.rows ?? null, waste_pct: r.report?.facts?.wastePct ?? null, verdict: r.report?.verdict ?? null, hard_fail_ids: (r.report?.checks || []).filter((c) => c.state === "FAIL").map((c) => c.id), html_sha256: r.report?.facts ? sha256(readFileSync(poster)) : null, ...(r.report?.facts ? prints() : { pdf_text_order_sha256: null, pdf_text_chars_sha256: null }) });
      const runsInfo = [info(run)];
      for (let k = 2; k <= repeat; k++) runsInfo.push(info(await runRender({ skillDir, poster, args: rargs, allowUnsandboxed })));
      const uniq = (k) => new Set(runsInfo.map((r) => r[k])).size > 1;
      const known = (k) => runsInfo.every((r) => r[k] !== null);
      metrics.stability = {
        runs: runsInfo, grid_changed: uniq("grid"), type_scale_changed: uniq("scale"), rows_changed: uniq("rows"), verdict_changed: uniq("verdict"), html_changed: uniq("html_sha256"),
        settled_after_second_run: runsInfo.length >= 3 ? runsInfo[1].html_sha256 === runsInfo[runsInfo.length - 1].html_sha256 : null,
        pdf_text_differs: known("pdf_text_chars_sha256") ? uniq("pdf_text_chars_sha256") : null, pdf_text_order_differs: known("pdf_text_order_sha256") ? uniq("pdf_text_order_sha256") : null,
        waste_pct_range: known("waste_pct") ? +(Math.max(...runsInfo.map((r) => r.waste_pct)) - Math.min(...runsInfo.map((r) => r.waste_pct))).toFixed(2) : null,
      };
    }
    const cls = classify({ run, artifact });
    const other = [];
    let kept = null;
    if (keep && (cls.status !== "completed" || index % 10 === 0)) {
      if (cls.status !== "completed") { kept = join(keep, "failures", sc.scenario_id); keepDir(posterDir, kept); }
      const png = join(keep, "previews", `${sc.scenario_id}.png`); mkdirSync(join(keep, "previews"), { recursive: true });
      if (existsSync(join(posterDir, "poster.pdf")) && pngPreview(join(posterDir, "poster.pdf"), png)) other.push(png);
    }
    line = resultLine({
      ...base, task_id: /^AP-/.test(sc.task_id || "") ? sc.task_id : null, source_hash: sourceHash(join(packageRoot, "cases", sc.case_id, "input")), status: cls.status, failure_category: cls.failure_category, duration_ms: Date.now() - started.getTime(),
      metrics: { fidelity: null, artifact: artifact ? { checks: Object.fromEntries(Object.entries(artifact.checks).map(([k, c]) => [k, c.state])), ...artifact.metrics } : null, task, ...splitMetrics(metrics) },
      artifact_paths: { workspace: kept, poster_html: kept ? join(kept, "poster.html") : null, poster_pdf: kept ? join(kept, "poster.pdf") : null, transcript: null, other },
      evidence: { command: run.command, why: cls.why, render_details: Object.fromEntries((run.report?.checks || []).filter((c) => c.state === "FAIL" || c.state === "ADVICE").map((c) => [c.id, c.detail.slice(0, 300)])), artifact_details: artifact ? Object.fromEntries(Object.entries(artifact.checks).filter(([, c]) => c.state !== "PASS").map(([k, c]) => [k, c.detail.slice(0, 200)])) : null, stderr: run.stderr || null },
      limitations: ["reference poster built by a script, not by an agent", "render.mjs layout and print checks only; evidence is not checked at this level", ...(probed && !probed.error ? [] : ["DOM probe did not run"])],
    });
  } catch (e) {
    line = resultLine({ ...base, status: "error", failure_category: "harness_error", duration_ms: Date.now() - started.getTime(), metrics: { fidelity: null, artifact: null, task: params }, evidence: { why: String(e.message).slice(0, 400) } });
  }
  write(line);
  rmSync(dir, { recursive: true, force: true });
  done++;
  if (done % 20 === 0 || done === scenarios.length) console.error(`  ${done}/${scenarios.length}`);
  return line;
});
if (probe) await probe.close();
rmSync(workRoot, { recursive: true, force: true });

/* ---------- Summary ---------- */
const ok = rows.filter((r) => r.status !== "error" && r.status !== "not_run").map((r) => ({ status: r.status, m: flatMetrics(r) }));
const med = (xs) => { const v = xs.filter((x) => typeof x === "number").sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : null; };
const groups = new Map();
for (const r of ok) { const k = `${r.m.board} c${r.m.columns}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r.m); }
console.log(table([...groups].map(([k, ms]) => ({
  group: k, n: ms.length, needs_repair: ms.filter((m) => m.verdict === "NEEDS_REPAIR").length, overflow: ms.filter((m) => m.hard_fail_ids?.includes("overflow")).length,
  fig_fail: ms.filter((m) => m.hard_fail_ids?.includes("figure-size")).length, probe_clip: ms.filter((m) => m.probe_clipped_text_rects > 0).length, table_over: ms.filter((m) => m.table_overflow === true).length, table_pad: ms.filter((m) => m.table_into_padding === true).length,
  mediabox_fail: ms.filter((m) => m.pdf_mediabox === "FAIL").length, med_waste: med(ms.map((m) => m.waste_pct)), med_holes: med(ms.map((m) => m.holes_pct)), med_min_pt: med(ms.map((m) => m.min_font_pt)), med_wpm2: med(ms.map((m) => m.words_per_m2)),
})), [{ key: "group" }, { key: "n" }, { key: "needs_repair" }, { key: "overflow" }, { key: "fig_fail" }, { key: "probe_clip" }, { key: "table_over" }, { key: "table_pad" }, { key: "mediabox_fail" }, { key: "med_waste", label: "med waste%" }, { key: "med_holes", label: "med holes%" }, { key: "med_min_pt", label: "med min pt" }, { key: "med_wpm2", label: "med words/m2" }]));
console.log(`\n${rows.length} scenario(s): ${ok.filter((r) => r.status === "completed").length} completed, ${ok.filter((r) => r.status === "failed").length} failed, ${rows.length - ok.length} harness error(s).`);
if (repeat > 1) { const st = ok.filter((r) => r.m.stability).map((r) => r.m.stability); console.log(`stability over ${repeat} renders: grid changed in ${st.filter((x) => x.grid_changed).length}/${st.length}, type scale changed in ${st.filter((x) => x.type_scale_changed).length}/${st.length}, rows changed in ${st.filter((x) => x.rows_changed).length}/${st.length}, verdict changed in ${st.filter((x) => x.verdict_changed).length}/${st.length}, layout still changing after the second render in ${st.filter((x) => x.settled_after_second_run === false).length}/${st.length}, PDF text content differs in ${st.filter((x) => x.pdf_text_differs).length}/${st.length}, PDF text order differs in ${st.filter((x) => x.pdf_text_order_differs).length}/${st.length}`); }
console.log(`results: ${resolve(args.get("out"))}`);
process.exit(rows.length - ok.length ? 1 : 0);
