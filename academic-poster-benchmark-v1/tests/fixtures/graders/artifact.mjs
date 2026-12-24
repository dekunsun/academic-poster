// Stub grader for the harness contract tests only. It is not the benchmark's artifact grader, but it returns
// the same shape: { checks: { <name>: { state: "PASS" | "FAIL" | "NOT_VERIFIED", detail } }, metrics }.
import fs from "node:fs";
import path from "node:path";

export function gradeArtifact({ outDir, board = null }) {
  const html = path.join(outDir, "poster.html");
  const pdf = path.join(outDir, "poster.pdf");
  const checks = {};
  const set = (k, ok, detail) => { checks[k] = { state: ok === null ? "NOT_VERIFIED" : ok ? "PASS" : "FAIL", detail }; };
  const hasHtml = fs.existsSync(html);
  set("html_exists", hasHtml, "stub");
  set("html_parses", hasHtml ? /<html[\s>]/i.test(fs.readFileSync(html, "utf8")) : null, "stub");
  const hasPdf = fs.existsSync(pdf);
  set("pdf_exists", hasPdf, "stub");
  set("pdf_header", hasPdf ? fs.readFileSync(pdf).subarray(0, 5).toString("latin1") === "%PDF-" : null, "stub");
  let boardOk = null;
  if (hasPdf && board) {
    const m = /MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(fs.readFileSync(pdf, "latin1"));
    const want = { "A0-portrait": [841, 1189], "A1-landscape": [841, 594] }[board];
    if (m && want) boardOk = Math.abs((m[1] / 72) * 25.4 - want[0]) <= 1 && Math.abs((m[2] / 72) * 25.4 - want[1]) <= 1;
  }
  set("pdf_mediabox", boardOk, "stub");
  return { checks, metrics: { stub: true } };
}
