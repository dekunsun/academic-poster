#!/usr/bin/env node
// Grades the kept workspaces of earlier runs again, without starting any agent.
//
//   node runners/regrade.mjs --results <file.jsonl> --work <dir> --out <new file.jsonl> [--package <dir>] [--graders <dir>]
//
// For every line of --results whose workspace is still in --work and that did run (status completed, failed,
// or error without an adapter fault), the graders are applied again and metrics, checks.task_completed,
// checks.output_valid, status and failure_category are recomputed. Everything observed during the run
// (transcript checks, tokens, duration, hashes) is kept as it was. Lines that cannot be graded again
// (not_run, adapter faults, workspace gone) are copied unchanged. The grading time and the previous verdict
// are recorded in evidence.regraded. --out must be a new file: the input is never changed.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { neededHuman } from "./adapters/claude-code.mjs";
import { gradeAndClassify } from "./run.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));

export async function regrade({ results, work, out, pkg = path.join(HERE, ".."), graders = null }) {
  if (fs.existsSync(out)) throw new Error(`--out exists already: ${out}`);
  const gradersDir = path.resolve(graders || path.join(pkg, "graders"));
  const lines = fs.readFileSync(results, "utf8").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l));
  const summary = { regraded: 0, unchanged: 0, verdict_changed: 0 };
  const written = [];
  for (const line of lines) {
    const wsRel = line.artifact_paths && line.artifact_paths.workspace;
    const workspace = wsRel ? path.join(work, wsRel) : null;
    const taskFile = line.task_id ? path.join(pkg, "tasks", line.task_id, "task.json") : null;
    const can = workspace && fs.existsSync(workspace) && taskFile && fs.existsSync(taskFile) &&
      line.status !== "not_run" && !line.evidence.harness_error;
    if (!can) { summary.unchanged += 1; written.push(line); continue; }
    const before = { status: line.status, failure_category: line.failure_category };
    // Lines written before the definition was corrected counted every refused command as a needed person.
    const e = line.evidence;
    if (line.platform === "claude-code" && Array.isArray(e.permission_denials)) line.checks.human_intervention = neededHuman({ questions: e.questions_asked || 0, denials: e.permission_denials.length, ok: e.result_subtype === "success" && e.result_is_error !== true });
    await gradeAndClassify(line, { work, workspace, pkg: path.resolve(pkg), gradersDir, task: JSON.parse(fs.readFileSync(taskFile, "utf8")), ran: true });
    line.evidence.regraded = { at: new Date().toISOString(), previous: before };
    summary.regraded += 1;
    if (before.status !== line.status || before.failure_category !== line.failure_category) summary.verdict_changed += 1;
    written.push(line);
  }
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  fs.writeFileSync(out, written.map((l) => `${JSON.stringify(l)}\n`).join(""));
  return { summary, lines: written };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  const opt = {};
  try {
    for (let i = 0; i < argv.length; i += 2) {
      const k = { "--results": "results", "--work": "work", "--out": "out", "--package": "pkg", "--graders": "graders" }[argv[i]];
      if (!k || argv[i + 1] === undefined) throw new Error(`unknown or incomplete argument: ${argv[i]}`);
      opt[k] = argv[i + 1];
    }
    if (!opt.results || !opt.work || !opt.out) throw new Error("--results, --work and --out are required");
    const r = await regrade(opt);
    console.log(`regraded ${r.summary.regraded}, verdict changed ${r.summary.verdict_changed}, copied unchanged ${r.summary.unchanged} -> ${opt.out}`);
    for (const l of r.lines) console.log(`${l.run_id}  ${l.status}${l.failure_category ? `  ${l.failure_category}` : ""}`);
  } catch (e) {
    console.error(`regrade.mjs: ${e.message}\nusage: node runners/regrade.mjs --results <file.jsonl> --work <dir> --out <new file.jsonl> [--package <dir>] [--graders <dir>]`);
    process.exit(2);
  }
}
