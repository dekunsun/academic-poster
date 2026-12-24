#!/usr/bin/env node
// Imports result lines produced elsewhere (another repository, another machine) into this package's results.
//
//   node tools/import-results.mjs <file.jsonl>... --into results/ [--package <dir>] [--name <file.jsonl>] [--dry-run]
//
// Every line is validated against schemas/result.schema.json and against this package:
//   - not JSON, or not valid against the schema        -> rejected
//   - case_id or task_id unknown to this package        -> rejected
//   - task_id bound to another case in this package     -> rejected
//   - run_id already present (in --into, or earlier in the same import) -> rejected as duplicate
//   - source_hash or prompt_hash differs from what this package's current files give
//                                                       -> kept, flagged: a "hash_mismatch: ..." entry is
//                                                          added to the line's `limitations`
// Accepted lines are appended to <into>/<name> (default imported.jsonl). The exit code is 0 when no line
// was rejected, 1 otherwise; accepted lines are written either way.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validate } from "../runners/lib/jsonschema.mjs";
import { expectedHashes } from "../runners/lib/workspace.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const USAGE = "usage: node tools/import-results.mjs <file.jsonl>... --into <results dir> [--package <dir>] [--name <file.jsonl>] [--dry-run]";

export function importResults({ files, into, pkg = path.join(HERE, ".."), name = "imported.jsonl", dryRun = false }) {
  const schema = JSON.parse(fs.readFileSync(path.join(HERE, "..", "schemas", "result.schema.json"), "utf8"));
  const seen = new Set();
  if (fs.existsSync(into)) {
    for (const f of fs.readdirSync(into).filter((n) => n.endsWith(".jsonl"))) {
      for (const l of fs.readFileSync(path.join(into, f), "utf8").split("\n")) {
        if (!l.trim()) continue;
        try { const o = JSON.parse(l); if (o && typeof o.run_id === "string") seen.add(o.run_id); } catch { /* not ours to judge */ }
      }
    }
  }
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "apb-import-"));
  const hashCache = new Map();
  const taskHashes = (taskId) => {
    if (!hashCache.has(taskId)) {
      let h = null;
      try { h = expectedHashes(pkg, taskId, scratch); } catch { h = null; }
      hashCache.set(taskId, h);
    }
    return hashCache.get(taskId);
  };
  const accepted = [];
  const rejected = [];
  const flagged = [];
  try {
    for (const file of files) {
      const lines = fs.readFileSync(file, "utf8").split("\n");
      lines.forEach((raw, i) => {
        if (!raw.trim()) return;
        const where = `${file}:${i + 1}`;
        let o;
        try { o = JSON.parse(raw); } catch { rejected.push({ where, reason: "not JSON" }); return; }
        const errors = validate(o, schema);
        if (errors.length) { rejected.push({ where, reason: `schema: ${errors.slice(0, 3).join("; ")}${errors.length > 3 ? ` (+${errors.length - 3} more)` : ""}` }); return; }
        if (!fs.existsSync(path.join(pkg, "cases", o.case_id))) { rejected.push({ where, reason: `case ${o.case_id} is not in this package` }); return; }
        if (o.task_id !== null) {
          const taskFile = path.join(pkg, "tasks", o.task_id, "task.json");
          if (!fs.existsSync(taskFile)) { rejected.push({ where, reason: `task ${o.task_id} is not in this package` }); return; }
          const task = JSON.parse(fs.readFileSync(taskFile, "utf8"));
          if (task.case_id !== o.case_id) { rejected.push({ where, reason: `task ${o.task_id} is bound to case ${task.case_id}, the line says ${o.case_id}` }); return; }
        }
        if (seen.has(o.run_id)) { rejected.push({ where, reason: `duplicate run_id ${o.run_id}` }); return; }
        seen.add(o.run_id);
        if (o.task_id !== null) {
          const h = taskHashes(o.task_id);
          const diffs = [];
          if (!h) diffs.push("this package's hashes could not be computed");
          else {
            if (o.source_hash !== h.source_hash) diffs.push(`source_hash is ${o.source_hash === null ? "null" : o.source_hash.slice(0, 12)}, this package gives ${h.source_hash.slice(0, 12)}`);
            if (o.prompt_hash !== h.prompt_hash) diffs.push(`prompt_hash is ${o.prompt_hash === null ? "null" : o.prompt_hash.slice(0, 12)}, this package gives ${h.prompt_hash.slice(0, 12)}`);
          }
          if (diffs.length) {
            o.limitations = [...o.limitations.filter((s) => !s.startsWith("hash_mismatch:")), `hash_mismatch: ${diffs.join("; ")}`];
            flagged.push({ where, run_id: o.run_id, reason: diffs.join("; ") });
          }
        }
        accepted.push(o);
      });
    }
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
  if (!dryRun && accepted.length) {
    fs.mkdirSync(into, { recursive: true });
    fs.appendFileSync(path.join(into, name), accepted.map((o) => `${JSON.stringify(o)}\n`).join(""));
  }
  const summary = {};
  for (const o of accepted) {
    const k = `${o.platform} | ${o.evaluation_level} | ${o.status}`;
    summary[k] = (summary[k] || 0) + 1;
  }
  return { accepted, rejected, flagged, summary, target: path.join(into, name) };
}

function cli(argv) {
  const files = [];
  const opt = { dryRun: false };
  for (let i = 0; i < argv.length; i += 1) {
    const f = argv[i];
    if (f === "--into") { opt.into = argv[i += 1]; }
    else if (f === "--package") { opt.pkg = argv[i += 1]; }
    else if (f === "--name") { opt.name = argv[i += 1]; }
    else if (f === "--dry-run") { opt.dryRun = true; }
    else if (f.startsWith("--")) throw new Error(`unknown argument: ${f}`);
    else files.push(f);
  }
  if (!files.length || !opt.into) throw new Error("give at least one .jsonl file and --into <dir>");
  if (opt.name && (path.basename(opt.name) !== opt.name || !opt.name.endsWith(".jsonl"))) throw new Error("--name must be a plain file name ending in .jsonl");
  for (const f of files) if (!fs.existsSync(f)) throw new Error(`file not found: ${f}`);
  const r = importResults({ files, ...opt });
  console.log(`accepted ${r.accepted.length}, flagged hash_mismatch ${r.flagged.length}, rejected ${r.rejected.length}${opt.dryRun ? " (dry run: nothing written)" : r.accepted.length ? ` -> ${r.target}` : ""}`);
  console.log("platform | level | status | lines");
  for (const [k, v] of Object.entries(r.summary).sort()) console.log(`${k} | ${v}`);
  for (const x of r.flagged) console.log(`FLAGGED  ${x.where}  ${x.run_id}  ${x.reason}`);
  for (const x of r.rejected) console.log(`REJECTED ${x.where}  ${x.reason}`);
  process.exit(r.rejected.length ? 1 : 0);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { cli(process.argv.slice(2)); } catch (e) { console.error(`import-results.mjs: ${e.message}\n${USAGE}`); process.exit(2); }
}
