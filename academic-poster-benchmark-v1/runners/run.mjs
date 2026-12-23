#!/usr/bin/env node
// Cross-platform run harness of Academic Poster Benchmark v1. See runners/README.md.
//
//   node runners/run.mjs --platform claude-code|codex|antigravity|mock --tasks AP-001,AP-002|all --reps 3
//        --plugin <plugin folder> --results <file.jsonl> --work <dir>
//        [--model <id>] [--timeout-min 30] [--retries 0|1] [--env-note <text> | --env-note-file <file>]
//        [--opt key=value]... [--mock-mode <mode>] [--package <dir>] [--graders <dir>] [--dry-run] [--resume] [--no-plugin] [--plugin-commit <sha>]
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { classify } from "./lib/classify.mjs";
import { gradeWorkspace } from "./lib/grade.mjs";
import { describePlugin } from "./lib/proc.mjs";
import { buildWorkspace, expectedHashes, isInside, listFiles, listTasks, loadTask, sha256 } from "./lib/workspace.mjs";

export const HARNESS_VERSION = "1.0.0";
export const PLATFORMS = ["claude-code", "codex", "antigravity", "mock"];
const HERE = path.dirname(fileURLToPath(import.meta.url));
// Limitations written by the grading step; replaced when a line is graded again.
const GRADER_LIMITATION = /^(artifact grader |fidelity grader |truth file absent|out\/poster\.html absent|out\/claims\.json is not JSON)/;

const USAGE = `usage: node runners/run.mjs --platform ${PLATFORMS.join("|")} --tasks AP-001,AP-002|all --reps <n>
       --plugin <plugin folder> --results <file.jsonl> --work <dir>
       [--model <id>] [--timeout-min 30] [--retries 0|1] [--env-note <text> | --env-note-file <file>]
       [--opt key=value]... [--mock-mode ok|no_output|timeout|tool_error|plugin_not_loaded]
       [--package <dir>] [--graders <dir>] [--dry-run] [--resume] [--no-plugin] [--plugin-commit <sha>]`;

export function parseArgs(argv) {
  const a = { reps: 1, timeoutMin: 30, retries: 0, opts: {}, dryRun: false, resume: false };
  const need = (i, flag) => {
    if (i + 1 >= argv.length) throw new Error(`${flag} needs a value`);
    return argv[i + 1];
  };
  for (let i = 0; i < argv.length; i += 1) {
    const f = argv[i];
    switch (f) {
      case "--platform": a.platform = need(i, f); i += 1; break;
      case "--tasks": a.tasks = need(i, f); i += 1; break;
      case "--reps": a.reps = Number(need(i, f)); i += 1; break;
      case "--plugin": a.plugin = need(i, f); i += 1; break;
      case "--no-plugin": a.noPlugin = true; break;
      case "--plugin-commit": a.pluginCommit = need(i, f); i += 1; break;
      case "--results": a.results = need(i, f); i += 1; break;
      case "--work": a.work = need(i, f); i += 1; break;
      case "--model": a.model = need(i, f); i += 1; break;
      case "--timeout-min": a.timeoutMin = Number(need(i, f)); i += 1; break;
      case "--retries": a.retries = Number(need(i, f)); i += 1; break;
      case "--env-note": a.envNote = need(i, f); i += 1; break;
      case "--env-note-file": a.envNote = fs.readFileSync(need(i, f), "utf8").trim(); i += 1; break;
      case "--package": a.pkg = need(i, f); i += 1; break;
      case "--graders": a.graders = need(i, f); i += 1; break;
      case "--mock-mode": a.opts.mode = need(i, f); i += 1; break;
      case "--opt": {
        const kv = need(i, f); i += 1;
        const eq = kv.indexOf("=");
        if (eq < 1) throw new Error(`--opt wants key=value, got "${kv}"`);
        a.opts[kv.slice(0, eq)] = kv.slice(eq + 1);
        break;
      }
      case "--dry-run": a.dryRun = true; break;
      case "--resume": a.resume = true; break;
      default: throw new Error(`unknown argument: ${f}`);
    }
  }
  if (!PLATFORMS.includes(a.platform)) throw new Error(`--platform must be one of ${PLATFORMS.join(", ")}`);
  if (!a.tasks) throw new Error("--tasks is required");
  if (!Number.isInteger(a.reps) || a.reps < 1) throw new Error("--reps must be a positive integer");
  if (![0, 1].includes(a.retries)) throw new Error("--retries must be 0 or 1");
  if (!(a.timeoutMin > 0)) throw new Error("--timeout-min must be a positive number");
  if (!a.work) throw new Error("--work is required");
  if (!a.results && !a.dryRun) throw new Error("--results is required");
  if (a.envNote !== undefined && !a.envNote.trim()) throw new Error("--env-note is empty");
  return a;
}

let lastStamp = "";
function stamp() {
  for (;;) {
    const s = new Date().toISOString().replace(/[-:.]/g, ""); // 20261223T230000123Z
    if (s !== lastStamp) { lastStamp = s; return s; }
  }
}

function gitInfo(dir) {
  if (!dir) return { commit_sha: null, dirty: null };
  const rev = spawnSync("git", ["-C", dir, "rev-parse", "HEAD"], { encoding: "utf8" });
  if (rev.error || rev.status !== 0) return { commit_sha: null, dirty: null };
  const st = spawnSync("git", ["-C", dir, "status", "--porcelain", "--", "."], { encoding: "utf8" });
  return { commit_sha: rev.stdout.trim(), dirty: st.status === 0 ? st.stdout.trim().length > 0 : null };
}

function treeHash(dir) {
  if (!dir || !fs.existsSync(dir)) return null;
  const lines = listFiles(dir).map((rel) => `${sha256(fs.readFileSync(path.join(dir, rel)))}  ${rel}`).sort();
  return sha256(lines.map((l) => `${l}\n`).join(""));
}

function readResults(file) {
  if (!file || !fs.existsSync(file)) return [];
  return fs.readFileSync(file, "utf8").split("\n").filter((l) => l.trim()).map((l) => {
    try { return JSON.parse(l); } catch { return null; }
  }).filter(Boolean);
}

function environment(a, attempt, note) {
  return {
    os: `${os.platform()} ${os.release()}`,
    arch: os.arch(),
    node: process.version,
    harness_version: HARNESS_VERSION,
    note: note ?? null,
    note_hash: note ? sha256(Buffer.from(note, "utf8")) : null,
    timeout_min: a.timeoutMin,
    attempt,
    retries_allowed: a.retries,
    runs_as_root: typeof process.getuid === "function" ? process.getuid() === 0 : null,
    adapter_options: a.opts,
  };
}

function rel(work, p) {
  return p && fs.existsSync(p) ? path.relative(work, p).split(path.sep).join("/") : null;
}

/**
 * Grades the workspace of a run, then sets checks.task_completed, checks.output_valid, metrics, the poster
 * paths, status and failure_category on the line. Used after a run and by runners/regrade.mjs; what it needs
 * about the process (exit, timed_out, refused, harness_error) is read from line.evidence.
 */
export async function gradeAndClassify(line, { work, workspace, pkg, gradersDir, task, ran }) {
  const htmlPath = path.join(workspace, "out", "poster.html");
  const pdfPath = path.join(workspace, "out", "poster.pdf");
  const nonEmpty = (p) => fs.existsSync(p) && fs.statSync(p).size > 0;
  const outputs = { html_exists: nonEmpty(htmlPath), pdf_exists: nonEmpty(pdfPath) };
  let graded = { metrics: { fidelity: null, artifact: null }, signals: { artifact: null, fidelity: null }, limitations: [], crashed: false };
  if (ran && task) graded = await gradeWorkspace({ gradersDir, pkg, workspace, task });
  line.metrics = graded.metrics;
  line.limitations = [...line.limitations.filter((s) => !GRADER_LIMITATION.test(s)), ...graded.limitations];
  // Both files are there and the task's own acceptance conditions, if it has any, are met.
  line.checks.task_completed = ran ? outputs.html_exists && outputs.pdf_exists && graded.metrics.task?.met !== false : null;
  line.checks.output_valid = graded.signals.artifact ? graded.signals.artifact.output_valid : null;
  line.artifact_paths.poster_html = outputs.html_exists ? rel(work, htmlPath) : null;
  line.artifact_paths.poster_pdf = outputs.pdf_exists ? rel(work, pdfPath) : null;
  line.artifact_paths.other = listFiles(path.join(workspace, "out"))
    .filter((f) => f !== "poster.html" && f !== "poster.pdf").slice(0, 200)
    .map((f) => `${line.artifact_paths.workspace}/out/${f}`);
  const verdict = classify({
    harness_error: Boolean(line.evidence.harness_error) || graded.crashed,
    outputs,
    checks: line.checks,
    process: { exit: line.evidence.exit ?? null, timed_out: line.evidence.timed_out ?? null, refused: line.evidence.refused ?? null },
    artifact: graded.signals.artifact,
    fidelity: graded.signals.fidelity,
  });
  line.status = verdict.status;
  line.failure_category = verdict.failure_category;
  line.evidence.failure_signals = verdict.signals;
  line.evidence.outputs = outputs;
  line.evidence.grader_signals = graded.signals;
  return line;
}

/** Runs the batch. Returns { lines, planned, skipped }. */
export async function main(argv, log = console.log) {
  const a = parseArgs(argv);
  const pkg = path.resolve(a.pkg || path.join(HERE, ".."));
  const work = path.resolve(a.work);
  const gradersDir = path.resolve(a.graders || path.join(pkg, "graders"));
  if (isInside(work, pkg)) throw new Error("--work must be outside the benchmark package: grader-only files must not be reachable by relative paths from a workspace");
  const pluginDir = a.plugin ? path.resolve(a.plugin) : null;
  if (pluginDir && !fs.existsSync(pluginDir)) throw new Error(`--plugin folder not found: ${pluginDir}`);
  if (!pluginDir && !a.noPlugin && a.platform !== "mock") throw new Error("--plugin is required (or --no-plugin for the comparison arm without it)");
  if (pluginDir && a.noPlugin) throw new Error("--plugin and --no-plugin exclude each other");
  const taskIds = a.tasks === "all" ? listTasks(pkg) : a.tasks.split(",").map((s) => s.trim()).filter(Boolean);
  if (taskIds.length === 0) throw new Error("no tasks found");
  fs.mkdirSync(work, { recursive: true });

  const adapter = await import(pathToFileURL(path.join(HERE, "adapters", `${a.platform}.mjs`)).href);
  const probe = await adapter.probe();
  const plugin = describePlugin(pluginDir);
  const git = gitInfo(pluginDir);
  if (a.pluginCommit) { git.commit_sha = a.pluginCommit; git.dirty = null; } // a copy outside its repository; plugin_tree_hash identifies its files
  const pluginTree = treeHash(pluginDir);
  const pkgVersion = fs.existsSync(path.join(pkg, "VERSION")) ? fs.readFileSync(path.join(pkg, "VERSION"), "utf8").trim() : null;
  const note = a.envNote ? a.envNote.trim() : null;
  const previous = a.resume ? readResults(a.results) : [];
  const out = { lines: [], planned: [], skipped: [] };

  const append = (line) => {
    fs.mkdirSync(path.dirname(path.resolve(a.results)), { recursive: true });
    fs.appendFileSync(a.results, `${JSON.stringify(line)}\n`);
    out.lines.push(line);
    log(`${line.run_id}  ${line.status}${line.failure_category ? `  ${line.failure_category}` : ""}`);
  };

  log(`platform ${a.platform}: ${probe.available ? `available (${probe.client_version})` : `NOT AVAILABLE: ${probe.detail}`}`);

  for (const taskId of taskIds) {
    const taskJson = loadTask(pkg, taskId).task; // an unknown task id stops the batch: it is a usage error
    let hashes;
    try {
      hashes = expectedHashes(pkg, taskId, work);
    } catch (e) {
      // The task exists but its workspace cannot be built (case input missing, symbolic link in the input).
      // Recorded once per repetition as a harness error; the batch goes on with the next task.
      const why = String(e && e.message || e);
      for (let rep = 1; rep <= a.reps && !a.dryRun; rep += 1) {
        append({
          schema_version: "1.0", case_id: taskJson.case_id, task_id: taskId, scenario_id: null, source_hash: null, prompt_hash: null,
          platform: a.platform, client_version: probe.client_version, model: a.model || null, plugin_version: plugin.version,
          commit_sha: git.commit_sha, evaluation_level: "L3", run_id: `${a.platform}-${taskId}-r${rep}-${stamp()}`, repetition: rep,
          execution_environment: environment(a, 1, note), status: "error", failure_category: "harness_error", duration_ms: null,
          token_usage: null, cost_usd: null, human_interventions: null,
          checks: { plugin_loaded: null, skill_invoked: null, input_read: null, task_completed: null, output_valid: null, human_intervention: null, tool_errors: null },
          metrics: { fidelity: null, artifact: null },
          artifact_paths: { workspace: null, poster_html: null, poster_pdf: null, transcript: null, other: [] },
          evidence: { harness_error: why, failure_signals: ["harness_error"] },
          limitations: [`harness error: workspace could not be built: ${why.slice(0, 300)}`],
          started_at: new Date().toISOString(),
        });
      }
      if (a.dryRun) log(`dry-run  ${a.platform}-${taskId}  CANNOT BUILD WORKSPACE: ${why}`);
      continue;
    }
    for (let rep = 1; rep <= a.reps; rep += 1) {
      // run_id carries a timestamp, so --resume matches on what the run_id is made from before the timestamp
      // (platform, task, repetition) and on unchanged hashes; only finished runs (completed, failed) count.
      const prefix = `${a.platform}-${taskId}-r${rep}-`;
      const done = previous.find((l) => typeof l.run_id === "string" && l.run_id.startsWith(prefix) &&
        (l.status === "completed" || l.status === "failed") &&
        l.source_hash === hashes.source_hash && l.prompt_hash === hashes.prompt_hash);
      if (done) { out.skipped.push(done.run_id); log(`${done.run_id}  already in results, skipped`); continue; }
      if (a.dryRun) {
        const plan = { platform: a.platform, task_id: taskId, repetition: rep, ...hashes, would_run: probe.available };
        out.planned.push(plan);
        log(`dry-run  ${prefix}<timestamp>  case ${hashes.case_id}  source ${hashes.source_hash.slice(0, 12)}  prompt ${hashes.prompt_hash.slice(0, 12)}  ${probe.available ? "would run" : "would write not_run"}`);
        continue;
      }

      for (let attempt = 1; attempt <= 1 + a.retries; attempt += 1) {
        const runId = `${prefix}${stamp()}`;
        const startedAt = new Date().toISOString();
        const base = {
          schema_version: "1.0",
          case_id: hashes.case_id,
          task_id: taskId,
          scenario_id: null,
          source_hash: hashes.source_hash,
          prompt_hash: hashes.prompt_hash,
          platform: a.platform,
          client_version: probe.client_version,
          model: a.model || null,
          plugin_version: plugin.version,
          commit_sha: git.commit_sha,
          evaluation_level: "L3",
          run_id: runId,
          repetition: rep,
          execution_environment: environment(a, attempt, note),
          status: "not_run",
          failure_category: null,
          duration_ms: null,
          token_usage: null,
          cost_usd: null,
          human_interventions: null,
          checks: { plugin_loaded: null, skill_invoked: null, input_read: null, task_completed: null, output_valid: null, human_intervention: null, tool_errors: null },
          metrics: { fidelity: null, artifact: null },
          artifact_paths: { workspace: null, poster_html: null, poster_pdf: null, transcript: null, other: [] },
          evidence: { arm: a.noPlugin ? "no-plugin" : "plugin", plugin_name: plugin.name, plugin_tree_hash: pluginTree, plugin_worktree_dirty: git.dirty, package_version: pkgVersion, probe_detail: probe.detail },
          limitations: [],
          started_at: startedAt,
        };

        if (!probe.available) {
          base.limitations.push(`not run: ${probe.detail}`);
          append(base);
          break;
        }

        const workspace = path.join(work, runId);
        let ws;
        let res = null;
        let harnessError = null;
        try {
          ws = buildWorkspace({ pkg, taskId, workspace });
          const prompt = note ? `${ws.prompt.replace(/\s+$/, "")}\n\n${note}\n` : ws.prompt;
          res = await adapter.run({
            workspace, prompt, pluginDir, model: a.model || null, timeoutMs: Math.round(a.timeoutMin * 60000),
            logPath: path.join(workspace, "logs", "transcript.jsonl"), options: a.opts,
          });
        } catch (e) {
          harnessError = String(e && e.message || e);
        }

        const line = base;
        line.artifact_paths.workspace = rel(work, workspace);
        if (ws) { line.source_hash = ws.source_hash; line.prompt_hash = ws.prompt_hash; }
        if (res) {
          line.client_version = res.client_version ?? line.client_version;
          line.model = res.model ?? line.model;
          line.duration_ms = Number.isInteger(res.duration_ms) ? res.duration_ms : null;
          line.token_usage = res.token_usage ?? null;
          line.cost_usd = typeof res.cost_usd === "number" ? res.cost_usd : null;
          line.human_interventions = Number.isInteger(res.human_interventions) ? res.human_interventions : null;
          Object.assign(line.checks, {
            plugin_loaded: a.noPlugin ? null : res.checks.plugin_loaded ?? null,
            skill_invoked: a.noPlugin ? null : res.checks.skill_invoked ?? null,
            input_read: res.checks.input_read ?? null,
            human_intervention: res.checks.human_intervention ?? null,
            tool_errors: res.checks.tool_errors ?? null,
          });
          Object.assign(line.evidence, res.evidence || {}, { exit: res.exit ?? null, timed_out: res.timed_out ?? null, refused: res.refused ?? null });
          line.limitations.push(...(res.limitations || []));
          line.artifact_paths.transcript = rel(work, res.transcript_path);
        }
        if (harnessError) { line.evidence.harness_error = harnessError; line.limitations.push(`harness error: ${harnessError.slice(0, 300)}`); }
        if (Array.isArray(line.evidence.grader_only_paths_touched) && line.evidence.grader_only_paths_touched.length > 0) {
          line.limitations.push("the transcript names truth/, reference/ or mutations/ paths outside the workspace: check evidence.grader_only_paths_touched before using this run");
        }
        await gradeAndClassify(line, { work, workspace, pkg, gradersDir, task: ws ? ws.task : null, ran: Boolean(res) });
        if (line.duration_ms === null && !res) line.duration_ms = Date.now() - Date.parse(startedAt);
        append(line);

        // Retry policy: only harness faults in the adapter stage, at most once, every attempt recorded.
        // A grader crash is not retried: the workspace is kept and re-running the agent would not fix it.
        if (!(harnessError && attempt <= a.retries)) break;
        log(`${runId}  harness error, retrying (attempt ${attempt + 1} of ${1 + a.retries})`);
      }
    }
  }
  if (!a.dryRun) {
    const by = {};
    for (const l of out.lines) by[l.status] = (by[l.status] || 0) + 1;
    log(`done: ${out.lines.length} line(s) written to ${a.results} (${Object.entries(by).map(([k, v]) => `${k} ${v}`).join(", ") || "none"}), ${out.skipped.length} skipped`);
  }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(`run.mjs: ${e.message}\n\n${USAGE}`);
    process.exit(2);
  });
}
