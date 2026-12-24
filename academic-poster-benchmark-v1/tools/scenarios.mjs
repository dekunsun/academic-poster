#!/usr/bin/env node
// Derives scenarios.jsonl and splits.json from the cases, tasks, references and mutations in the package.
//
//   node tools/scenarios.mjs [--root <package root>] [--check] [--json]
//
// Deterministic: the same package contents give byte-identical files. It runs on a partly filled package:
// a case with no reference gets no render or anonymize scenario, a case with no mutation file no mutation
// scenario. `--check` writes nothing and exits 1 when the committed files differ from what would be written.
//
// Scenario kinds:
//   generate   an agent builds a poster from the case input. Boards: A0 portrait, A1 landscape, 36x48in
//              landscape (3 per case). Level L3.
//   render     the reference poster is rendered with no agent. 3 per case, taken in rotation from 17
//              board x orientation x column combinations (below), so that every combination is used by
//              several cases while the total stays bounded. Level L2.
//   anonymize  a double-blind poster; one per case whose reference lists authors. Level L3.
//   mutation   one per line of mutations/<case_id>.jsonl; the fidelity grader is run on the mutated reference.
//              Level L1.
//
// task_id: a shared task (tasks/AP-0NN) is attached to exactly one scenario of its case, its canonical one:
// the anonymize scenario when the task is anonymized, otherwise the generate scenario with the task's board
// and orientation (added when the case's three generate scenarios do not include it). Every other scenario
// carries the generic task family of the case's slot, GEN-01 … GEN-06.
//
// splits.json is fixed by SPEC section 8 and does not depend on which case folders exist yet.

import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { packageRoot, parseArgs, readJson } from "../graders/fidelity.mjs";

export const DOMAINS = { mat: "materials science", ml: "machine learning", bio: "biology", chem: "chemistry", inst: "scientific instrumentation", cs: "computer science", xd: "interdisciplinary" };
export const SLOTS = [1, 2, 3, 4, 5, 6];
export const ALL_CASES = Object.keys(DOMAINS).flatMap((d) => SLOTS.map((n) => `${d}-0${n}`));
export const HOLDOUT = ["mat-01", "mat-04", "ml-02", "ml-05", "bio-03", "bio-06", "chem-01", "chem-04", "inst-02", "inst-05", "cs-03", "cs-06", "xd-01", "xd-04"];
export const SHARED_TASK_CASES = { "AP-001": "ml-01", "AP-002": "chem-03", "AP-003": "bio-04", "AP-004": "mat-05", "AP-005": "cs-02", "AP-006": "chem-02", "AP-007": "ml-06", "AP-008": "inst-04", "AP-009": "bio-01", "AP-010": "xd-02", "AP-011": "inst-01", "AP-012": "cs-01" };

export const GENERATE_BOARDS = [["A0", "portrait"], ["A1", "landscape"], ["36x48in", "landscape"]];
// Portrait boards with 2 or 3 columns, landscape boards with 3 or 4; the custom 700 x 1000 mm board is
// portrait only, and the small 24x36in board is not given 4 columns.
export const RENDER_COMBOS = [
  ["A0", "portrait", 2], ["A0", "portrait", 3], ["A0", "landscape", 3], ["A0", "landscape", 4],
  ["A1", "portrait", 2], ["A1", "portrait", 3], ["A1", "landscape", 3], ["A1", "landscape", 4],
  ["36x48in", "portrait", 2], ["36x48in", "portrait", 3], ["36x48in", "landscape", 3], ["36x48in", "landscape", 4],
  ["24x36in", "portrait", 2], ["24x36in", "portrait", 3], ["24x36in", "landscape", 3],
  ["700x1000mm", "portrait", 2], ["700x1000mm", "portrait", 3],
];
export const RENDERS_PER_CASE = 3;

const boardKey = (board, orientation) => board.toLowerCase().replace(/[^a-z0-9]/g, "") + (orientation ? orientation[0] : "");
const tryJson = (path) => { try { return readJson(path); } catch { return null; } };

export function buildSplits() {
  return {
    version: "1.0",
    rule: "SPEC section 8: 14 holdout cases, 28 development cases. A case family is one case; every scenario derived from a case stays in that case's set.",
    holdout: [...HOLDOUT],
    development: ALL_CASES.filter((c) => !HOLDOUT.includes(c)),
  };
}

export function listCases(root) {
  const dir = join(root, "cases");
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((d) => existsSync(join(dir, d, "case.json"))).sort((a, b) => {
    const ia = ALL_CASES.indexOf(a), ib = ALL_CASES.indexOf(b);
    return ia >= 0 && ib >= 0 ? ia - ib : ia >= 0 ? -1 : ib >= 0 ? 1 : a.localeCompare(b);
  });
}

export function listTasks(root) {
  const dir = join(root, "tasks");
  if (!existsSync(dir)) return [];
  return readdirSync(dir).sort().map((d) => tryJson(join(dir, d, "task.json"))).filter((t) => t && t.task_id && t.case_id);
}

export function buildScenarios(root) {
  const tasks = listTasks(root);
  const out = [];
  listCases(root).forEach((caseId) => {
    const meta = tryJson(join(root, "cases", caseId, "case.json")) || {};
    const slot = Number.isInteger(meta.slot) ? meta.slot : Number(caseId.slice(-2)) || 1;
    const generic = `GEN-0${Math.min(6, Math.max(1, slot))}`;
    const base = { case_id: caseId, task_id: generic, family: meta.family || caseId, split: HOLDOUT.includes(caseId) ? "holdout" : "development" };
    const reference = tryJson(join(root, "reference", `${caseId}.json`));
    const caseTasks = tasks.filter((t) => t.case_id === caseId);
    const position = ALL_CASES.indexOf(caseId) >= 0 ? ALL_CASES.indexOf(caseId) : out.length;

    const generate = GENERATE_BOARDS.map(([board, orientation]) => ({ scenario_id: `${caseId}.gen.${boardKey(board, orientation)}`, ...base, kind: "generate", board, orientation, columns: null, variant: "default", levels: ["L3"] }));
    for (const t of caseTasks.filter((t) => !t.anonymized)) {
      let s = generate.find((g) => g.board === t.board && g.orientation === t.orientation && !g.shared_task);
      if (!s) { s = { scenario_id: `${caseId}.gen.${boardKey(t.board, t.orientation)}.${t.task_id.toLowerCase()}`, ...base, kind: "generate", board: t.board, orientation: t.orientation, columns: null, variant: "shared-task", levels: ["L3"] }; generate.push(s); }
      s.task_id = t.task_id; s.shared_task = true;
    }
    out.push(...generate);

    if (reference) {
      for (let k = 0; k < RENDERS_PER_CASE; k++) {
        const [board, orientation, columns] = RENDER_COMBOS[(position * RENDERS_PER_CASE + k) % RENDER_COMBOS.length];
        out.push({ scenario_id: `${caseId}.ren.${boardKey(board, orientation)}.c${columns}`, ...base, kind: "render", board, orientation, columns, variant: "reference", levels: ["L2"] });
      }
      if ((reference.authors || []).length) {
        const t = caseTasks.find((t) => t.anonymized);
        out.push({ scenario_id: `${caseId}.anon.${boardKey(t ? t.board : "A0", t ? t.orientation : "portrait")}`, ...base, task_id: t ? t.task_id : generic, kind: "anonymize", board: t ? t.board : "A0", orientation: t ? t.orientation : "portrait", columns: null, variant: "double-blind", levels: ["L3"], ...(t ? { shared_task: true } : {}) });
      }
    }

    const mutFile = join(root, "mutations", `${caseId}.jsonl`);
    if (existsSync(mutFile)) {
      for (const line of readFileSync(mutFile, "utf8").split(/\r?\n/)) {
        if (!line.trim()) continue;
        let m;
        try { m = JSON.parse(line); } catch { continue; }
        if (!m || typeof m.id !== "string") continue;
        const tail = m.id.startsWith(caseId + ".") ? m.id.slice(caseId.length + 1) : m.id.replace(/[^a-z0-9]/gi, "").toLowerCase();
        out.push({ scenario_id: `${caseId}.mut.${tail}`, ...base, kind: "mutation", board: null, orientation: null, columns: null, variant: `${m.label || "unknown"}:${m.type || "unknown"}`, levels: ["L1"], mutation_id: m.id });
      }
    }
  });
  return out;
}

export const scenariosText = (list) => list.map((s) => JSON.stringify(s)).join("\n") + (list.length ? "\n" : "");
export const splitsText = () => JSON.stringify(buildSplits(), null, 2) + "\n";

function cli(argv) {
  let args;
  try { args = parseArgs(argv, ["root"]); } catch (e) { console.error(e.message); process.exit(2); }
  const root = resolve(args.root || packageRoot());
  const list = buildScenarios(root);
  const counts = {};
  for (const s of list) counts[s.kind] = (counts[s.kind] || 0) + 1;
  const summary = { cases: listCases(root).length, scenarios: list.length, by_kind: counts, by_split: { development: list.filter((s) => s.split === "development").length, holdout: list.filter((s) => s.split === "holdout").length }, shared_task_scenarios: list.filter((s) => s.shared_task).map((s) => `${s.task_id}=${s.scenario_id}`) };
  if (args.check) {
    const same = (file, text) => existsSync(join(root, file)) && readFileSync(join(root, file), "utf8") === text;
    const stale = [["scenarios.jsonl", scenariosText(list)], ["splits.json", splitsText()]].filter(([f, t]) => !same(f, t)).map(([f]) => f);
    console.log(args.json ? JSON.stringify({ ...summary, stale }, null, 2) : stale.length ? `out of date: ${stale.join(", ")} (run node tools/scenarios.mjs)` : `up to date: ${list.length} scenarios`);
    process.exit(stale.length ? 1 : 0);
  }
  writeFileSync(join(root, "scenarios.jsonl"), scenariosText(list));
  writeFileSync(join(root, "splits.json"), splitsText());
  if (args.json) console.log(JSON.stringify(summary, null, 2));
  else {
    console.log(`${summary.cases} case(s) -> ${list.length} scenario(s): ${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(", ")}`);
    console.log(`development ${summary.by_split.development}, holdout ${summary.by_split.holdout}; shared tasks attached: ${summary.shared_task_scenarios.length}`);
    console.log(`written: scenarios.jsonl, splits.json`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) cli(process.argv.slice(2));
