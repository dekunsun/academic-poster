// Loads the package's graders dynamically and reduces their output to the few signals the failure
// classification needs. A grader file that is absent gives null metrics and a limitation, never an error.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { listFiles } from "./workspace.mjs";

const TEXT_EXT = new Set([".md", ".markdown", ".txt", ".tex", ".bib", ".csv", ".tsv", ".svg", ".json", ".yaml", ".yml", ".html", ".htm"]);

async function load(file) {
  if (!fs.existsSync(file)) return null;
  return import(pathToFileURL(file).href);
}

function pick(obj, paths) {
  for (const p of paths) {
    let cur = obj;
    for (const k of p.split(".")) cur = cur !== null && typeof cur === "object" ? cur[k] : undefined;
    if (cur !== undefined && cur !== null) return cur;
  }
  return null;
}
const asBool = (v) => (typeof v === "boolean" ? v : null);
const asCount = (v) => (typeof v === "number" ? v : Array.isArray(v) ? v.length : null);

const HTML_CHECK = /^html_/;
const BOARD_CHECK = /^pdf_mediabox$/;
const PDF_CHECK = /^(pdf_|text_pdf_)/;

/**
 * Signals read from the artifact grader's output; each true, false or null (not reported).
 * graders/artifact.mjs returns { checks: { <name>: { state: "PASS" | "FAIL" | "NOT_VERIFIED", detail } }, metrics }.
 * Mapping: a FAIL of any html_* check -> html_valid false; of pdf_mediabox -> board_ok false; of any other
 * pdf_* or text_pdf_* check -> pdf_valid false. A group is true when it has a PASS and no FAIL, null when
 * every check of the group is NOT_VERIFIED. output_valid is false on any FAIL, true when there is no FAIL and
 * both the HTML and the PDF group are true, null otherwise. Overflow comes from graders/geometry.mjs, which needs
 * a browser; without one it stays null.
 */
export function artifactSignals(out) {
  if (!out || typeof out !== "object") return null;
  const overflowRaw = pick(out, ["overflow", "metrics.overflow", "layout.overflow", "summary.overflow"]);
  const overflow = typeof overflowRaw === "boolean" ? overflowRaw
    : typeof overflowRaw === "number" ? overflowRaw > 0
    : Array.isArray(overflowRaw) ? overflowRaw.length > 0 : null;
  if (out.checks && typeof out.checks === "object" && Object.values(out.checks).every((c) => c && typeof c.state === "string")) {
    const entries = Object.entries(out.checks);
    const group = (test) => {
      const states = entries.filter(([k]) => test(k)).map(([, c]) => c.state);
      if (states.includes("FAIL")) return false;
      return states.includes("PASS") ? true : null;
    };
    const html = group((k) => HTML_CHECK.test(k));
    const board = group((k) => BOARD_CHECK.test(k));
    const pdf = group((k) => PDF_CHECK.test(k) && !BOARD_CHECK.test(k));
    const failed = entries.filter(([, c]) => c.state === "FAIL").map(([k]) => k);
    const overflowCheck = out.checks.overflow ? (out.checks.overflow.state === "FAIL" ? true : out.checks.overflow.state === "PASS" ? false : null) : null;
    return {
      output_valid: failed.length > 0 ? false : html === true && pdf === true ? true : null,
      html_valid: html, pdf_valid: pdf, board_ok: board, overflow: overflow ?? overflowCheck,
      failed_checks: failed,
      not_verified_checks: entries.filter(([, c]) => c.state === "NOT_VERIFIED").map(([k]) => k),
    };
  }
  return {
    output_valid: asBool(pick(out, ["output_valid", "valid", "ok", "pass"])),
    html_valid: asBool(pick(out, ["html_valid", "html.valid"])),
    pdf_valid: asBool(pick(out, ["pdf_valid", "pdf.valid"])),
    board_ok: asBool(pick(out, ["board_ok", "board.ok"])),
    overflow,
    failed_checks: [],
    not_verified_checks: [],
  };
}

/**
 * Signals read from the fidelity grader's output; counts or null (not reported).
 * graders/fidelity.mjs reports `critical_errors` (critical forbidden statements, fabricated values for things
 * the source says were not measured, lost critical qualifiers of critical facts). It has no "minor" count, so
 * minor_errors is derived here: forbidden statements + fabrications + lost qualifiers that are not in the
 * critical list. Unsupported numbers and missing required facts are not counted as errors here: they stay in
 * the metrics (numerical_fidelity, required_fact_recall) for the analysis to judge.
 */
export function fidelitySignals(out) {
  if (!out || typeof out !== "object") return null;
  const critical = asCount(pick(out, ["critical_errors"]));
  let minor = asCount(pick(out, ["minor_errors"]));
  if (minor === null && critical !== null && typeof out.forbidden_count === "number") {
    const all = out.forbidden_count + (out.fabrication_count || 0) + (Array.isArray(out.qualifier_losses) ? out.qualifier_losses.length : 0);
    minor = Math.max(0, all - critical);
  }
  return {
    critical_errors: critical,
    minor_errors: minor,
    anonymization_leaks: asCount(pick(out, ["anonymization.leak_count", "anonymization_leaks"])),
  };
}

/** present / absent: patterns over the whole text. headings_in_order: headings found, each after the one before. */
export function checkExpectations(text, expect, html) {
  const all = text.htmlToBlocks(html).blocks.map((b) => b.text).join("\n"), norm = (t) => text.normalizeText(t);
  const failed = [];
  for (const p of expect.present || []) if (!new RegExp(p, "i").test(all)) failed.push(`not found: ${p}`);
  for (const p of expect.absent || []) if (new RegExp(p, "i").test(all)) failed.push(`still there: ${p}`);
  let at = -1;
  for (const h of expect.headings_in_order || []) {
    const i = all.indexOf(norm(h), at + 1);
    if (i < 0) failed.push(`heading missing or out of order: ${h}`); else at = i;
  }
  return { met: failed.length === 0, failed };
}

/**
 * Grades one workspace.
 * Returns { metrics: {fidelity, artifact}, signals: {fidelity, artifact}, limitations: [], crashed: boolean }.
 */
export async function gradeWorkspace({ gradersDir, pkg, workspace, task }) {
  const limitations = [];
  const metrics = { fidelity: null, artifact: null, geometry: null, task: null };
  let crashed = false;
  const outDir = path.join(workspace, "out");
  const htmlPath = path.join(outDir, "poster.html");
  const wants = Array.isArray(task.graders) ? task.graders : ["artifact", "fidelity"];

  if (wants.includes("artifact")) {
    try {
      const mod = await load(path.join(gradersDir, "artifact.mjs"));
      if (!mod || typeof mod.gradeArtifact !== "function") limitations.push("artifact grader absent (graders/artifact.mjs): metrics.artifact is null");
      else {
        const board = task.board ? `${task.board}${task.orientation ? `-${task.orientation}` : ""}` : null;
        metrics.artifact = await mod.gradeArtifact({ outDir, board });
      }
    } catch (e) {
      crashed = true;
      limitations.push(`artifact grader threw: ${String(e && e.message || e).slice(0, 300)}`);
    }
  }

  // Overflow needs a browser. Without one it stays null and says so: unmeasured is not the same as sound.
  if (wants.includes("artifact") && fs.existsSync(htmlPath)) {
    try {
      const mod = await load(path.join(gradersDir, "geometry.mjs"));
      const art = await load(path.join(gradersDir, "artifact.mjs"));
      const size = task.board && typeof art?.parseBoard === "function" ? art.parseBoard(`${task.board}${task.orientation ? `-${task.orientation}` : ""}`) : null;
      if (typeof mod?.measureGeometry === "function" && size) metrics.geometry = await mod.measureGeometry({ poster: htmlPath, widthMm: size.mm[0], heightMm: size.mm[1] });
      if (metrics.geometry === null) limitations.push("geometry not measured (no browser, or no board size): overflow is unknown");
    } catch (e) {
      limitations.push(`geometry grader threw: ${String(e && e.message || e).slice(0, 300)}; overflow is unknown`);
    }
  }

  if (wants.includes("fidelity")) {
    const truthFile = path.join(pkg, "truth", `${task.case_id}.json`);
    try {
      const mod = await load(path.join(gradersDir, "fidelity.mjs"));
      if (!mod || typeof mod.gradeFidelity !== "function") limitations.push("fidelity grader absent (graders/fidelity.mjs): metrics.fidelity is null");
      else if (!fs.existsSync(truthFile)) limitations.push(`truth file absent for ${task.case_id}: metrics.fidelity is null`);
      else if (!fs.existsSync(htmlPath)) limitations.push("out/poster.html absent: fidelity not graded");
      else {
        const truth = JSON.parse(fs.readFileSync(truthFile, "utf8"));
        // Source texts are read from the workspace's own input/ (what the agent saw), as [{ file, text }].
        const inputDir = path.join(workspace, "input");
        const sourceTexts = listFiles(inputDir)
          // An existing poster handed over for revision is not evidence: its numbers do not vouch for themselves.
          .filter((f) => TEXT_EXT.has(path.extname(f).toLowerCase()) && !f.replace(/\\/g, "/").startsWith("existing/"))
          .map((f) => ({ file: `input/${f}`, text: fs.readFileSync(path.join(inputDir, f), "utf8") }));
        const args = { posterHtml: fs.readFileSync(htmlPath, "utf8"), truth, sourceTexts, anonymized: task.anonymized === true };
        // A claims ledger the agent left in out/ feeds only the separate citation_coverage metric.
        let ledger = null;
        const ledgerFile = path.join(outDir, "claims.json");
        if (fs.existsSync(ledgerFile)) {
          try { ledger = JSON.parse(fs.readFileSync(ledgerFile, "utf8")); } catch { limitations.push("out/claims.json is not JSON: citation_coverage not measured"); }
        }
        try {
          metrics.fidelity = await mod.gradeFidelity({ ...args, claimsLedger: ledger });
        } catch (e) {
          if (!ledger) throw e;
          limitations.push(`fidelity grader threw with out/claims.json (${String(e && e.message || e).slice(0, 120)}); graded without it, citation_coverage not measured`);
          metrics.fidelity = await mod.gradeFidelity(args);
        }
      }
    } catch (e) {
      crashed = true;
      limitations.push(`fidelity grader threw: ${String(e && e.message || e).slice(0, 300)}`);
    }
  }

  // A task's own acceptance conditions (task.json "expect"), read from the poster's normalized text.
  if (task.expect && fs.existsSync(htmlPath)) {
    try {
      const mod = await load(path.join(gradersDir, "lib", "text.mjs"));
      if (mod) metrics.task = checkExpectations(mod, task.expect, fs.readFileSync(htmlPath, "utf8"));
      else limitations.push("graders/lib/text.mjs absent: the task's expectations were not checked");
    } catch (e) { limitations.push(`expectation check threw: ${String(e && e.message || e).slice(0, 200)}`); }
  }

  // Graders may return anything JSON-serializable; the result schema wants an object or null.
  for (const k of ["fidelity", "artifact", "geometry", "task"]) {
    if (metrics[k] !== null && (typeof metrics[k] !== "object" || Array.isArray(metrics[k]))) metrics[k] = { value: metrics[k] };
    if (metrics[k] !== null) metrics[k] = JSON.parse(JSON.stringify(metrics[k]));
  }
  const artifact = artifactSignals(metrics.artifact);
  if (metrics.geometry && artifact) {
    artifact.overflow = metrics.geometry.overflow;
    if (metrics.geometry.overflow && artifact.output_valid) artifact.output_valid = false; // RQ1: a hard check failed
  }
  return {
    metrics,
    signals: { artifact, fidelity: fidelitySignals(metrics.fidelity) },
    limitations,
    crashed,
  };
}
