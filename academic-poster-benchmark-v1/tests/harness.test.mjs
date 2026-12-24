// Contract tests of the run harness: node --test tests/harness.test.mjs
// They use the mock adapter, a small fixture package (tests/fixtures/pkg) and stub graders
// (tests/fixtures/graders), so they need no agent, no model, no network and none of the real cases.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { parseTranscript as parseClaude } from "../runners/adapters/claude-code.mjs";
import { parseTranscript as parseCodex } from "../runners/adapters/codex.mjs";
import { parseTranscript as parseAgy } from "../runners/adapters/antigravity.mjs";
import { MODES } from "../runners/adapters/mock.mjs";
import { classify, FAILURE_ORDER } from "../runners/lib/classify.mjs";
import { artifactSignals } from "../runners/lib/grade.mjs";
import { validate } from "../runners/lib/jsonschema.mjs";
import { computeSourceHash, listFiles, sha256 } from "../runners/lib/workspace.mjs";
import { main } from "../runners/run.mjs";
import { importResults } from "../tools/import-results.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "..");
const PKG = path.join(HERE, "fixtures", "pkg");
const GRADERS = path.join(HERE, "fixtures", "graders");
const SCHEMA = JSON.parse(fs.readFileSync(path.join(ROOT, "schemas", "result.schema.json"), "utf8"));
const quiet = () => {};

function scratch() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "apb-harness-test-"));
}
function readLines(file) {
  return fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
}
async function runMock(dir, extra = []) {
  const results = path.join(dir, "results.jsonl");
  const r = await main(["--platform", "mock", "--tasks", "AP-T01", "--reps", "1", "--package", PKG, "--graders", GRADERS,
    "--work", path.join(dir, "work"), "--results", results, "--opt", "board_mm=841x594", ...extra], quiet);
  return { ...r, results, work: path.join(dir, "work") };
}

test("mock adapter, every mode: status, failure category and schema", async () => {
  const expected = {
    ok: ["completed", null],
    no_output: ["failed", "skill_not_invoked"], // the mock writes nothing and never calls the skill; the earlier cause is reported
    timeout: ["failed", "timeout"], // nothing was written either, but the earlier cause is reported
    tool_error: ["failed", "tool_error"],
    plugin_not_loaded: ["failed", "plugin_not_loaded"],
  };
  assert.deepEqual(Object.keys(expected).sort(), [...MODES].sort());
  for (const mode of MODES) {
    const dir = scratch();
    const { lines } = await runMock(dir, ["--mock-mode", mode]);
    assert.equal(lines.length, 1, mode);
    const l = lines[0];
    assert.deepEqual(validate(l, SCHEMA), [], `${mode}: schema`);
    assert.deepEqual([l.status, l.failure_category], expected[mode], mode);
    assert.equal(l.platform, "mock");
    assert.equal(l.evaluation_level, "L3");
    assert.match(l.run_id, /^mock-AP-T01-r1-\d{8}T\d{9}Z$/);
    assert.deepEqual(readLines(path.join(dir, "results.jsonl")), [l], `${mode}: the line on disk is the line returned`);
    fs.rmSync(dir, { recursive: true });
  }
});

test("mock timeout reports timeout and keeps the no_output signal", async () => {
  const dir = scratch();
  const { lines } = await runMock(dir, ["--mock-mode", "timeout"]);
  assert.deepEqual(lines[0].evidence.failure_signals, ["timeout", "skill_not_invoked", "no_output"]);
  assert.equal(lines[0].checks.task_completed, false);
  fs.rmSync(dir, { recursive: true });
});

test("ok run: checks, metrics, artifact paths", async () => {
  const dir = scratch();
  const { lines, work } = await runMock(dir);
  const l = lines[0];
  assert.deepEqual(l.checks, { plugin_loaded: true, skill_invoked: true, input_read: true, task_completed: true, output_valid: true, human_intervention: false, tool_errors: false });
  assert.equal(l.metrics.fidelity.critical_errors, 0);
  assert.equal(l.metrics.fidelity.required_recall, 1);
  assert.equal(l.metrics.artifact.checks.pdf_mediabox.state, "PASS");
  assert.equal(l.artifact_paths.poster_html, `${l.run_id}/out/poster.html`);
  assert.ok(fs.existsSync(path.join(work, l.artifact_paths.poster_pdf)));
  assert.ok(fs.existsSync(path.join(work, l.artifact_paths.transcript)));
  assert.equal(l.case_id, "tst-01");
  fs.rmSync(dir, { recursive: true });
});

test("grader output drives the category: wrong board, critical fidelity error", async () => {
  const dir = scratch();
  const a = await main(["--platform", "mock", "--tasks", "AP-T01", "--package", PKG, "--graders", GRADERS, "--work", path.join(dir, "w"), "--results", path.join(dir, "r.jsonl")], quiet);
  assert.equal(a.lines[0].failure_category, "wrong_board"); // the mock's default page is A0 portrait, the task wants A1 landscape
  const b = await runMock(dir, ["--opt", `fixture=${path.join(HERE, "fixtures", "mock-poster-wrong.html")}`]);
  assert.equal(b.lines[0].failure_category, "fidelity_critical");
  assert.equal(b.lines[0].status, "failed");
  fs.rmSync(dir, { recursive: true });
});

test("absent graders give null metrics and a limitation, not an error", async () => {
  const dir = scratch();
  const { lines } = await runMock(dir, ["--graders", path.join(dir, "no-such-graders")]);
  const l = lines[0];
  assert.deepEqual(l.metrics, { fidelity: null, artifact: null, geometry: null, task: null });
  assert.equal(l.checks.output_valid, null);
  assert.equal(l.status, "completed");
  assert.ok(l.limitations.some((s) => s.startsWith("fidelity grader absent")));
  assert.ok(l.limitations.some((s) => s.startsWith("artifact grader absent")));
  assert.deepEqual(validate(l, SCHEMA), []);
  fs.rmSync(dir, { recursive: true });
});

test("a grader that throws gives status error, harness_error, and no retry of the agent", async () => {
  const dir = scratch();
  const { lines } = await runMock(dir, ["--graders", path.join(HERE, "fixtures", "graders-throwing"), "--retries", "1"]);
  assert.equal(lines.length, 1);
  assert.deepEqual([lines[0].status, lines[0].failure_category], ["error", "harness_error"]);
  assert.ok(lines[0].limitations.some((s) => s.includes("fidelity grader threw")));
  fs.rmSync(dir, { recursive: true });
});

test("retry policy: an adapter fault is retried once at most and every attempt is recorded", async () => {
  for (const [retries, want] of [["0", 1], ["1", 2]]) {
    const dir = scratch();
    const { lines } = await runMock(dir, ["--mock-mode", "no-such-mode", "--retries", retries]);
    assert.equal(lines.length, want);
    lines.forEach((l, i) => {
      assert.deepEqual([l.status, l.failure_category], ["error", "harness_error"]);
      assert.equal(l.execution_environment.attempt, i + 1);
      assert.deepEqual(validate(l, SCHEMA), []);
    });
    assert.equal(new Set(lines.map((l) => l.run_id)).size, want);
    fs.rmSync(dir, { recursive: true });
  }
});

test("workspace isolation: only input/, out/, logs/; nothing from truth/, reference/ or mutations/", async () => {
  const dir = scratch();
  const r = await main(["--platform", "mock", "--tasks", "all", "--package", PKG, "--graders", GRADERS, "--work", path.join(dir, "work"), "--results", path.join(dir, "r.jsonl")], quiet);
  assert.equal(r.lines.length, 2);
  const graderOnly = ["truth", "reference", "mutations"].flatMap((d) => listFiles(path.join(PKG, d)).map((f) => sha256(fs.readFileSync(path.join(PKG, d, f)))));
  assert.ok(graderOnly.length >= 3);
  for (const l of r.lines) {
    const ws = path.join(dir, "work", l.artifact_paths.workspace);
    assert.deepEqual(fs.readdirSync(ws).sort(), ["input", "logs", "out"]);
    for (const f of listFiles(ws)) {
      assert.ok(!/(^|\/)(truth|reference|mutations)(\/|$)/.test(f), `grader-only path in workspace: ${f}`);
      assert.ok(!/truth/i.test(f), `the word "truth" in a workspace path: ${f}`);
      const content = fs.readFileSync(path.join(ws, f));
      assert.ok(!graderOnly.includes(sha256(content)), `grader-only file content in workspace: ${f}`);
      assert.ok(!fs.lstatSync(path.join(ws, f)).isSymbolicLink());
      if (f.startsWith("input/")) assert.ok(!content.includes("GRADER-ONLY"), f);
    }
    assert.ok(!fs.existsSync(path.join(ws, "input", "case.json")), "case.json is not part of the input");
  }
  const t1 = listFiles(path.join(dir, "work", r.lines[0].artifact_paths.workspace, "input"));
  const t2 = listFiles(path.join(dir, "work", r.lines[1].artifact_paths.workspace, "input"));
  assert.deepEqual(t1, ["abstract.md"]);
  assert.deepEqual(t2, ["abstract.md", "existing/poster.html"]); // case input plus the task overlay
  fs.rmSync(dir, { recursive: true });
});

test("the work folder may not be inside the package", async () => {
  await assert.rejects(main(["--platform", "mock", "--tasks", "AP-T01", "--package", PKG, "--work", path.join(PKG, "work"), "--results", path.join(os.tmpdir(), "x.jsonl")], quiet), /outside the benchmark package/);
});

test("hashes: stable across runs, as specified, and independent of the env note", async () => {
  const dir = scratch();
  const a = await runMock(dir);
  const b = await runMock(dir, ["--env-note", "Execution note for the test."]);
  assert.equal(a.lines[0].source_hash, b.lines[0].source_hash);
  assert.equal(a.lines[0].prompt_hash, b.lines[0].prompt_hash);
  const abstract = fs.readFileSync(path.join(PKG, "cases", "tst-01", "input", "abstract.md"));
  assert.equal(a.lines[0].source_hash, sha256(`${sha256(abstract)}  input/abstract.md\n`));
  assert.equal(a.lines[0].prompt_hash, sha256(fs.readFileSync(path.join(PKG, "tasks", "AP-T01", "prompt.md"))));
  assert.equal(computeSourceHash(path.join(a.work, a.lines[0].artifact_paths.workspace)), a.lines[0].source_hash);
  assert.equal(a.lines[0].execution_environment.note, null);
  assert.equal(b.lines[0].execution_environment.note, "Execution note for the test.");
  assert.equal(b.lines[0].execution_environment.note_hash, sha256("Execution note for the test."));
  fs.rmSync(dir, { recursive: true });
});

test("a missing client binary gives not_run lines with a limitation", async () => {
  const dir = scratch();
  for (const platform of ["codex", "antigravity"]) {
    const probe = (await import(`../runners/adapters/${platform}.mjs`)).probe;
    if ((await probe()).available) continue; // the client is installed here: this test does not start real runs
    const r = await main(["--platform", platform, "--tasks", "all", "--reps", "2", "--plugin", path.join(HERE, "fixtures"), "--package", PKG, "--work", path.join(dir, "w"), "--results", path.join(dir, `${platform}.jsonl`)], quiet);
    assert.equal(r.lines.length, 4);
    for (const l of r.lines) {
      assert.deepEqual([l.status, l.failure_category, l.platform], ["not_run", null, platform]);
      assert.ok(l.limitations[0].startsWith("not run: "));
      assert.match(l.source_hash, /^[0-9a-f]{64}$/);
      assert.equal(l.duration_ms, null);
      assert.deepEqual(validate(l, SCHEMA), []);
    }
  }
  fs.rmSync(dir, { recursive: true });
});

test("--resume skips finished runs, --dry-run writes nothing", async () => {
  const dir = scratch();
  const args = ["--platform", "mock", "--tasks", "all", "--reps", "2", "--package", PKG, "--graders", GRADERS, "--work", path.join(dir, "w"), "--results", path.join(dir, "r.jsonl"), "--opt", "board_mm=841x594"];
  const dry = await main([...args, "--dry-run"], quiet);
  assert.equal(dry.planned.length, 4);
  assert.ok(!fs.existsSync(path.join(dir, "r.jsonl")));
  const first = await main(["--platform", "mock", "--tasks", "AP-T01", "--reps", "1", ...args.slice(6)], quiet);
  assert.equal(first.lines.length, 1);
  const second = await main([...args, "--resume"], quiet);
  assert.deepEqual(second.skipped, [first.lines[0].run_id]);
  assert.equal(second.lines.length, 3);
  const third = await main([...args, "--resume"], quiet);
  assert.equal(third.lines.length, 0);
  assert.equal(third.skipped.length, 4);
  assert.equal(readLines(path.join(dir, "r.jsonl")).length, 4);
  // An error line does not count as finished: it is run again on resume.
  const e = path.join(dir, "e.jsonl");
  const eargs = ["--platform", "mock", "--tasks", "AP-T01", "--package", PKG, "--graders", GRADERS, "--work", path.join(dir, "w"), "--results", e];
  await main([...eargs, "--mock-mode", "no-such-mode"], quiet);
  const again = await main([...eargs, "--opt", "board_mm=841x594", "--resume"], quiet);
  assert.equal(again.lines.length, 1);
  assert.equal(again.lines[0].status, "completed");
  fs.rmSync(dir, { recursive: true });
});

test("command line: bad arguments exit with code 2", () => {
  const r = spawnSync(process.execPath, [path.join(ROOT, "runners", "run.mjs"), "--platform", "nope", "--tasks", "all", "--work", "x"], { encoding: "utf8" });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /--platform must be one of/);
});

test("classify: precedence follows the frozen protocol, earliest cause first", () => {
  const all = {
    outputs: { html_exists: false, pdf_exists: false },
    checks: { plugin_loaded: false, skill_invoked: false, input_read: false, tool_errors: true, human_intervention: true },
    process: { exit: 1, timed_out: true, refused: true },
    artifact: { html_valid: false, pdf_valid: false, board_ok: false, overflow: true },
    fidelity: { critical_errors: 2, minor_errors: 1, anonymization_leaks: 1 },
  };
  assert.equal(classify(all).failure_category, "refused");
  assert.deepEqual(classify({ ...all, harness_error: true }), { status: "error", failure_category: "harness_error", signals: ["harness_error"] });
  const withOutput = { ...all, outputs: { html_exists: true, pdf_exists: true } };
  assert.deepEqual(classify(withOutput).signals, FAILURE_ORDER.filter((k) => k !== "no_output"));
  // Unknown (null) never fails a run.
  const unknown = classify({
    outputs: { html_exists: true, pdf_exists: true },
    checks: { plugin_loaded: null, skill_invoked: null, input_read: null, tool_errors: null, human_intervention: null },
    process: { exit: 0, timed_out: false, refused: null }, artifact: null, fidelity: null,
  });
  assert.deepEqual(unknown, { status: "completed", failure_category: null, signals: [] });
  // A recovered tool error (exit 0) is not a failure; a missing PDF is invalid_pdf.
  const base = { outputs: { html_exists: true, pdf_exists: true }, checks: { tool_errors: true }, process: { exit: 0 }, artifact: null, fidelity: null };
  assert.equal(classify(base).status, "completed");
  assert.equal(classify({ ...base, outputs: { html_exists: true, pdf_exists: false } }).failure_category, "invalid_pdf");
});

test("artifact grader output is reduced to signals", () => {
  const s = artifactSignals({ checks: {
    html_exists: { state: "PASS" }, html_parses: { state: "PASS" }, pdf_exists: { state: "PASS" },
    pdf_mediabox: { state: "FAIL" }, pdf_fonts_embedded: { state: "NOT_VERIFIED" },
  }, metrics: {} });
  assert.deepEqual([s.html_valid, s.pdf_valid, s.board_ok, s.overflow, s.output_valid], [true, true, false, null, false]);
  assert.deepEqual(s.failed_checks, ["pdf_mediabox"]);
  const nv = artifactSignals({ checks: { html_exists: { state: "PASS" }, pdf_exists: { state: "PASS" }, pdf_mediabox: { state: "NOT_VERIFIED" } }, metrics: {} });
  assert.deepEqual([nv.board_ok, nv.output_valid], [null, true]);
});

test("result schema rejects malformed lines", async () => {
  const dir = scratch();
  const good = (await runMock(dir)).lines[0];
  assert.deepEqual(validate(good, SCHEMA), []);
  const bad = [
    { ...good, extra: 1 },
    { ...good, status: "passed" },
    { ...good, failure_category: "bad_layout" },
    { ...good, platform: "cursor" },
    { ...good, source_hash: "abc" },
    { ...good, checks: { ...good.checks, plugin_loaded: "yes" } },
    { ...good, started_at: "yesterday" },
    { ...good, repetition: 0 },
    { ...good, schema_version: "2.0" },
    (() => { const { model, ...rest } = good; return rest; })(),
  ];
  for (const b of bad) assert.ok(validate(b, SCHEMA).length > 0, JSON.stringify(b).slice(0, 80));
  fs.rmSync(dir, { recursive: true });
});

test("import: accepts good lines, flags hash mismatches, rejects bad lines and duplicates", async () => {
  const dir = scratch();
  const good = (await runMock(dir)).lines[0];
  const other = { ...good, run_id: `${good.run_id}-b` };
  const stale = { ...good, run_id: `${good.run_id}-c`, source_hash: "0".repeat(64) };
  const src = path.join(dir, "incoming.jsonl");
  fs.writeFileSync(src, [
    JSON.stringify(good),
    JSON.stringify(other),
    JSON.stringify(stale),
    "{not json",
    JSON.stringify({ ...good, run_id: `${good.run_id}-d`, status: "passed" }),
    JSON.stringify({ ...good, run_id: `${good.run_id}-e`, case_id: "zzz-99" }),
    JSON.stringify({ ...good, run_id: `${good.run_id}-f`, task_id: "AP-999" }),
    JSON.stringify(good),
  ].join("\n") + "\n");
  const into = path.join(dir, "results");
  const r = importResults({ files: [src], into, pkg: PKG });
  assert.equal(r.accepted.length, 3);
  assert.equal(r.flagged.length, 1);
  assert.equal(r.flagged[0].run_id, stale.run_id);
  assert.deepEqual(r.rejected.map((x) => x.reason.split(/[: ]/)[0]), ["not", "schema", "case", "task", "duplicate"]);
  const written = readLines(path.join(into, "imported.jsonl"));
  assert.equal(written.length, 3);
  assert.ok(written[2].limitations.some((s) => s.startsWith("hash_mismatch: source_hash")));
  assert.ok(!written[0].limitations.some((s) => s.startsWith("hash_mismatch")));
  for (const l of written) assert.deepEqual(validate(l, SCHEMA), []);
  assert.deepEqual(r.summary, { "mock | L3 | completed": 3 });
  // A second import of the same file adds nothing: every run_id is already there.
  const again = importResults({ files: [src], into, pkg: PKG });
  assert.equal(again.accepted.length, 0);
  assert.equal(readLines(path.join(into, "imported.jsonl")).length, 3);
  // The command line exits 1 when a line was rejected, and prints the summary.
  const cli = spawnSync(process.execPath, [path.join(ROOT, "tools", "import-results.mjs"), src, "--into", path.join(dir, "r2"), "--package", PKG], { encoding: "utf8" });
  assert.equal(cli.status, 1);
  assert.match(cli.stdout, /accepted 3, flagged hash_mismatch 1, rejected 5/);
  assert.match(cli.stdout, /mock \| L3 \| completed \| 3/);
  fs.rmSync(dir, { recursive: true });
});

test("claude-code transcript parser: plugin, skill, input, errors, denials, usage", () => {
  const ws = "/w/run1";
  const plug = path.join(HERE, "fixtures", "plugin");
  const ev = [
    { type: "system", subtype: "init", model: "model-x", claude_code_version: "9.9.9", permissionMode: "acceptEdits",
      plugins: [{ name: "academic-poster", path: plug, source: "academic-poster@inline", version: "0.0.1" }, { name: "b", path: "builtin" }],
      skills: ["academic-poster:academic-poster", "other"] },
    { type: "assistant", message: { content: [
      { type: "tool_use", id: "t1", name: "Skill", input: { skill: "academic-poster:academic-poster" } },
      { type: "tool_use", id: "t2", name: "Read", input: { file_path: "/w/run1/input/abstract.md" } },
      { type: "tool_use", id: "t3", name: "Bash", input: { command: "ls input/ && cat nope" } },
      { type: "tool_use", id: "t4", name: "Bash", input: { command: "rm -rf /" } },
    ] } },
    { type: "user", message: { content: [
      { type: "tool_result", tool_use_id: "t1", content: "Launching skill" },
      { type: "tool_result", tool_use_id: "t2", content: "text" },
      { type: "tool_result", tool_use_id: "t3", content: "cat: nope: No such file", is_error: true },
      { type: "tool_result", tool_use_id: "t4", content: "denied", is_error: true },
    ] } },
    { type: "result", subtype: "success", is_error: false, total_cost_usd: 0.5, num_turns: 3,
      usage: { input_tokens: 10, output_tokens: 20, cache_read_input_tokens: 30, cache_creation_input_tokens: 40 },
      permission_denials: [{ tool_name: "Bash", tool_use_id: "t4", tool_input: { command: "rm -rf /" } }],
      modelUsage: { "model-x": { costBasis: "list" } } },
  ];
  const p = parseClaude(ev, { workspace: ws, pluginDir: plug });
  assert.deepEqual(p.checks, { plugin_loaded: true, skill_invoked: true, input_read: true, tool_errors: true, human_intervention: false });
  assert.equal(p.human_interventions, 1); // counted, but the agent went on and finished
  ev.at(-1).subtype = "error_during_execution";
  assert.equal(parseClaude(ev, { workspace: ws, pluginDir: plug }).checks.human_intervention, true);
  assert.equal(p.evidence.tool_error_count, 1);
  assert.deepEqual(p.evidence.input_files_read, ["input/abstract.md"]);
  assert.deepEqual(p.token_usage, { input_tokens: 10, output_tokens: 20, cache_read_input_tokens: 30, cache_creation_input_tokens: 40, reasoning_tokens: null, total_tokens: 100 });
  assert.equal(p.cost_usd, 0.5);
  assert.equal(p.model, "model-x");
  // Plugin absent from the init event, no Skill call, nothing read.
  const q = parseClaude([{ type: "system", subtype: "init", plugins: [], skills: [] }, { type: "result", permission_denials: [] }], { workspace: ws, pluginDir: plug });
  assert.deepEqual(q.checks, { plugin_loaded: false, skill_invoked: false, input_read: false, tool_errors: false, human_intervention: false });
  // No init event at all: unknown, not false.
  const z = parseClaude([], { workspace: ws, pluginDir: plug });
  assert.deepEqual(z.checks, { plugin_loaded: null, skill_invoked: null, input_read: null, tool_errors: null, human_intervention: null });
});

test("codex and antigravity parsers follow the documented event shapes (adapters are UNVERIFIED against real clients)", () => {
  const plug = path.join(HERE, "fixtures", "plugin");
  const c = parseCodex([
    { type: "thread.started", thread_id: "th_1" },
    { type: "item.completed", item: { id: "i1", type: "command_execution", command: "cat .agents/skills/academic-poster/SKILL.md", status: "completed" } },
    { type: "item.completed", item: { id: "i2", type: "command_execution", command: "cat input/abstract.md", status: "completed" } },
    { type: "turn.completed", usage: { input_tokens: 5, cached_input_tokens: 2, output_tokens: 7, reasoning_output_tokens: 1 } },
  ], { workspace: "/w", pluginDir: plug });
  assert.deepEqual(c.checks, { plugin_loaded: null, skill_invoked: true, input_read: true, tool_errors: false, human_intervention: null });
  assert.equal(c.token_usage.total_tokens, 12);
  assert.equal(parseCodex([], { workspace: "/w", pluginDir: plug }).checks.skill_invoked, null);
  const a = parseAgy([
    { type: "init", cwd: "/w", permission_mode: "auto", model: "m" },
    { type: "step_update", state: "DONE", step_type: "tool", tool_info: { name: "read_file", parameters: { path: "input/abstract.md" }, output: "x" } },
    { type: "step_update", state: "DONE", step_type: "tool", tool_info: { name: "run", parameters: { cmd: "x" }, error: { type: "E", message: "m" } } },
    { type: "result", status: "SUCCESS", usage: { input_tokens: 1, output_tokens: 2, thinking_tokens: 3, cache_read_tokens: 4, total_tokens: 10 } },
  ], { workspace: "/w", pluginDir: plug });
  assert.deepEqual(a.checks, { plugin_loaded: null, skill_invoked: null, input_read: true, tool_errors: true, human_intervention: null });
  assert.equal(a.token_usage.total_tokens, 10);
});

test("regrade: grades kept workspaces again without running anything, keeps what the run observed", async () => {
  const { regrade } = await import("../runners/regrade.mjs");
  const dir = scratch();
  const first = await runMock(dir, ["--graders", path.join(HERE, "fixtures", "graders-throwing")]);
  assert.equal(first.lines[0].status, "error");
  await main(["--platform", "codex", "--tasks", "AP-T01", "--plugin", path.join(HERE, "fixtures", "plugin"), "--package", PKG, "--work", first.work, "--results", first.results], quiet);
  const out = path.join(dir, "regraded.jsonl");
  const r = await regrade({ results: first.results, work: first.work, out, pkg: PKG, graders: GRADERS });
  const lines = readLines(out);
  assert.equal(lines[0].run_id, first.lines[0].run_id);
  assert.deepEqual([lines[0].status, lines[0].failure_category], ["completed", null]);
  assert.equal(lines[0].metrics.fidelity.critical_errors, 0);
  assert.deepEqual(lines[0].evidence.regraded.previous, { status: "error", failure_category: "harness_error" });
  assert.ok(!lines[0].limitations.some((s) => s.includes("grader threw")));
  assert.equal(lines[0].duration_ms, first.lines[0].duration_ms);
  for (const l of lines) assert.deepEqual(validate(l, SCHEMA), []);
  if (lines.length === 2) assert.equal(lines[1].status, "not_run"); // copied unchanged (when codex is not installed)
  assert.equal(r.summary.regraded, 1);
  await assert.rejects(regrade({ results: first.results, work: first.work, out, pkg: PKG, graders: GRADERS }), /exists already/);
  fs.rmSync(dir, { recursive: true });
});

test("a task whose case input is missing gives an error line and the batch goes on; an unknown task stops it", async () => {
  const dir = scratch();
  const broken = path.join(HERE, "fixtures", "pkg-broken");
  const r = await main(["--platform", "mock", "--tasks", "AP-T09", "--reps", "2", "--package", broken, "--work", path.join(dir, "w"), "--results", path.join(dir, "r.jsonl")], quiet);
  assert.equal(r.lines.length, 2);
  for (const l of r.lines) {
    assert.deepEqual([l.status, l.failure_category, l.source_hash, l.case_id], ["error", "harness_error", null, "tst-09"]);
    assert.deepEqual(validate(l, SCHEMA), []);
  }
  await assert.rejects(main(["--platform", "mock", "--tasks", "AP-T77", "--package", PKG, "--work", path.join(dir, "w"), "--results", path.join(dir, "r.jsonl")], quiet), /task not found/);
  fs.rmSync(dir, { recursive: true });
});
