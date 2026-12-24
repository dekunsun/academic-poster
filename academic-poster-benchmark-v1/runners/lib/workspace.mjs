// Workspace building and hashing for benchmark runs (SPEC.md sections 7 and 9).
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const GRADER_ONLY_DIRS = ["truth", "reference", "mutations"];

export function sha256(data) {
  return createHash("sha256").update(data).digest("hex");
}

/** All regular files below dir, as POSIX paths relative to dir, sorted. Symbolic links are refused. */
export function listFiles(dir) {
  const out = [];
  const walk = (abs, rel) => {
    for (const ent of fs.readdirSync(abs, { withFileTypes: true })) {
      const a = path.join(abs, ent.name);
      const r = rel ? `${rel}/${ent.name}` : ent.name;
      if (ent.isSymbolicLink()) throw new Error(`symbolic link not allowed in benchmark input: ${a}`);
      if (ent.isDirectory()) walk(a, r);
      else if (ent.isFile()) out.push(r);
    }
  };
  if (fs.existsSync(dir)) walk(dir, "");
  return out.sort();
}

/**
 * source_hash: sha256 over the sorted list of "<sha256>  <relative path>" lines of the workspace's input/.
 * Reading of the spec used here (it does not pin these details): paths are relative to the workspace and so
 * start with "input/", use "/" separators; the lines themselves are sorted as strings (code-unit order);
 * every line ends with "\n"; the text is hashed as UTF-8.
 */
export function sourceHashLines(workspace) {
  const inputDir = path.join(workspace, "input");
  return listFiles(inputDir)
    .map((rel) => `${sha256(fs.readFileSync(path.join(inputDir, rel)))}  input/${rel}`)
    .sort();
}

export function computeSourceHash(workspace) {
  return sha256(sourceHashLines(workspace).map((l) => `${l}\n`).join(""));
}

/** prompt_hash: sha256 of the bytes of prompt.md. */
export function computePromptHash(promptFile) {
  return sha256(fs.readFileSync(promptFile));
}

export function loadTask(pkg, taskId) {
  const dir = path.join(pkg, "tasks", taskId);
  const file = path.join(dir, "task.json");
  if (!fs.existsSync(file)) throw new Error(`task not found: ${taskId} (${file})`);
  const task = JSON.parse(fs.readFileSync(file, "utf8"));
  const promptFile = path.join(dir, task.prompt || "prompt.md");
  if (!fs.existsSync(promptFile)) throw new Error(`prompt missing for ${taskId}: ${promptFile}`);
  const caseInput = path.join(pkg, "cases", task.case_id, "input");
  return { task, dir, promptFile, caseInput, overlayDir: path.join(dir, "input") };
}

export function listTasks(pkg) {
  const dir = path.join(pkg, "tasks");
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((n) => fs.existsSync(path.join(dir, n, "task.json"))).sort();
}

function copyTree(src, dst) {
  for (const rel of listFiles(src)) {
    const to = path.join(dst, ...rel.split("/"));
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(path.join(src, ...rel.split("/")), to);
  }
}

/**
 * Makes a fresh workspace: input/ (case input, then the task overlay on top), empty out/, logs/.
 * Only cases/<case_id>/input/ and tasks/<task_id>/input/ are read; nothing else of the package is copied.
 */
export function buildWorkspace({ pkg, taskId, workspace }) {
  const t = loadTask(pkg, taskId);
  if (fs.existsSync(workspace)) throw new Error(`workspace already exists: ${workspace}`);
  if (!fs.existsSync(t.caseInput)) throw new Error(`case input missing: ${t.caseInput}`);
  fs.mkdirSync(path.join(workspace, "input"), { recursive: true });
  fs.mkdirSync(path.join(workspace, "out"));
  fs.mkdirSync(path.join(workspace, "logs"));
  copyTree(t.caseInput, path.join(workspace, "input"));
  if (fs.existsSync(t.overlayDir)) copyTree(t.overlayDir, path.join(workspace, "input"));
  return {
    ...t,
    workspace,
    source_hash: computeSourceHash(workspace),
    prompt_hash: computePromptHash(t.promptFile),
    prompt: fs.readFileSync(t.promptFile, "utf8"),
  };
}

/**
 * Hashes of a task as the package currently defines it, computed without leaving a workspace behind
 * (used by --dry-run and by tools/import-results.mjs).
 */
export function expectedHashes(pkg, taskId, scratchDir) {
  const ws = fs.mkdtempSync(path.join(scratchDir, "hash-"));
  try {
    fs.rmSync(ws, { recursive: true });
    const b = buildWorkspace({ pkg, taskId, workspace: ws });
    return { case_id: b.task.case_id, source_hash: b.source_hash, prompt_hash: b.prompt_hash };
  } finally {
    fs.rmSync(ws, { recursive: true, force: true });
  }
}

/** True when child is the same as or inside parent (both resolved, symlinks followed where they exist). */
export function isInside(child, parent) {
  const real = (p) => {
    let cur = path.resolve(p);
    const tail = [];
    while (!fs.existsSync(cur)) {
      tail.unshift(path.basename(cur));
      const up = path.dirname(cur);
      if (up === cur) break;
      cur = up;
    }
    return path.join(fs.realpathSync(cur), ...tail);
  };
  const rel = path.relative(real(parent), real(child));
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}
