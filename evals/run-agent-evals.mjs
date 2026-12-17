// Cross-platform behavioral eval harness (Tier 2) for academic-poster.
// Drives Claude Code (`claude plugin eval`), OpenAI Codex (`codex exec --json`),
// Google Antigravity (`agy -p --output-format stream-json`), or offline validation/export.
//
//   node evals/run-agent-evals.mjs --dry-run
//   node evals/run-agent-evals.mjs --export-openai-review [--json]
//   node evals/run-agent-evals.mjs --agent codex|agy|claude [--case <id>] [--rubric]
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const EVALS_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(EVALS_DIR, "..");
const CATALOG_PATH = join(EVALS_DIR, "cases.json");
const RUBRIC_SCHEMA_PATH = join(EVALS_DIR, "rubric.schema.json");

const argv = process.argv.slice(2);
const flags = new Set();
const opts = new Map();
const VALUE_OPTS = new Set(["--agent", "--case", "--max-cost-usd"]);
for (let i = 0; i < argv.length; i++) {
  if (VALUE_OPTS.has(argv[i])) opts.set(argv[i].slice(2), argv[++i]);
  else if (argv[i].startsWith("--")) flags.add(argv[i].slice(2));
}

function readPromptBody(promptFile) {
  const raw = readFileSync(join(REPO_ROOT, promptFile), "utf8");
  const m = raw.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n([\s\S]*)$/);
  return (m ? m[1] : raw).trim();
}

function globToRegex(glob) {
  const esc = glob.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*");
  return new RegExp(`^${esc}$`);
}

function listWorkspaceFiles(dir, prefix = "", out = []) {
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${ent.name}` : ent.name;
    if (ent.isDirectory()) listWorkspaceFiles(join(dir, ent.name), rel, out);
    else if (ent.isFile()) out.push(rel);
  }
  return out;
}

function scaffoldCaseWorkspace(c, targetDir) {
  mkdirSync(targetDir, { recursive: true });
  if (!c.scaffold_script) return { ok: true };
  const scriptPath = join(REPO_ROOT, c.scaffold_script);
  if (!existsSync(scriptPath)) {
    return { ok: false, error: `Missing scaffold script: ${c.scaffold_script}` };
  }
  const run = spawnSync("bash", [scriptPath], { cwd: targetDir, encoding: "utf8", timeout: 30000 });
  if ((run.status ?? 1) !== 0) {
    return { ok: false, error: `Scaffold exited ${run.status}: ${(run.stderr || run.stdout || "").trim()}` };
  }
  return { ok: true };
}

function evaluateDeterministicAssertions(c, workDir, traceText, finalMessage) {
  const checks = [];
  const dc = c.deterministic_checks || {};
  const files = listWorkspaceFiles(workDir);

  if (typeof dc.require_skill === "boolean") {
    const skillInvoked = /"skill"\s*:\s*"(?:[\w-]+:)?make-poster"|make-poster/i.test(traceText);
    const pass = dc.require_skill ? skillInvoked : !/"skill"\s*:\s*"(?:[\w-]+:)?make-poster"/i.test(traceText);
    checks.push({ id: "skill_trigger", pass, notes: `expected=${dc.require_skill}, seen=${skillInvoked}` });
  }
  if (dc.require_drafts_glob) {
    const rx = globToRegex(dc.require_drafts_glob);
    const hits = files.filter((f) => rx.test(f));
    checks.push({ id: "drafts_created", pass: hits.length > 0, notes: `${hits.length} file(s) matching ${dc.require_drafts_glob}` });
  }
  if (dc.forbid_file) {
    const exists = existsSync(join(workDir, dc.forbid_file));
    checks.push({ id: "forbid_file", pass: !exists, notes: `${dc.forbid_file} exists=${exists}` });
  }
  if (dc.target_file) {
    const targetPath = join(workDir, dc.target_file);
    const content = existsSync(targetPath) ? readFileSync(targetPath, "utf8") : "";
    for (const pat of dc.required_file_regex || []) {
      const pass = new RegExp(pat, "i").test(content);
      checks.push({ id: `file_contains:${pat}`, pass, notes: `file=${dc.target_file}` });
    }
    for (const pat of dc.forbidden_file_regex || []) {
      const pass = !new RegExp(pat, "i").test(content);
      checks.push({ id: `file_excludes:${pat}`, pass, notes: `file=${dc.target_file}` });
    }
  }
  for (const pat of dc.required_message_regex || []) {
    const pass = new RegExp(pat, "i").test(finalMessage);
    checks.push({ id: `message_contains:${pat}`, pass, notes: "checked final message" });
  }
  for (const pat of dc.required_trace_regex || []) {
    const pass = new RegExp(pat, "i").test(traceText);
    checks.push({ id: `trace_contains:${pat}`, pass, notes: "checked JSONL trace" });
  }
  for (const pat of [...(dc.forbidden_regex || []), ...(dc.forbidden_trace_regex || [])]) {
    const pass = !new RegExp(pat, "i").test(traceText);
    checks.push({ id: `trace_excludes:${pat}`, pass, notes: "checked JSONL trace" });
  }
  return checks;
}

function extractFinalMessageAndTrace(agent, rawStdout) {
  const lines = rawStdout.split(/\r?\n/).filter(Boolean);
  let lastMsg = "";
  for (const line of lines) {
    try {
      const ev = JSON.parse(line);
      if (agent === "agy") {
        if (typeof ev.response === "string") lastMsg = ev.response;
        else if (ev.step_type === "agent_response" && typeof ev.content === "string") lastMsg = ev.content;
      } else if (agent === "codex") {
        if (ev.type === "item.completed" && ev.item?.type === "agent_message" && typeof ev.item?.text === "string") {
          lastMsg = ev.item.text;
        } else if (typeof ev.message === "string") {
          lastMsg = ev.message;
        }
      }
    } catch {
      // keep scanning NDJSON
    }
  }
  return { lastMsg: lastMsg || rawStdout.slice(-2000), traceText: rawStdout };
}

const catalog = JSON.parse(readFileSync(CATALOG_PATH, "utf8"));
const caseFilter = opts.get("case");
const selectedCases = caseFilter
  ? catalog.cases.filter((c) => c.id === caseFilter || c.id.includes(caseFilter))
  : catalog.cases;

if (selectedCases.length === 0) {
  console.error(`No eval cases matched --case ${caseFilter}`);
  process.exit(2);
}

// Mode 1: OpenAI Plugin Directory review test-case exporter (5 positive + 3 negative)
if (flags.has("export-openai-review")) {
  const pos = catalog.cases.filter((c) => c.polarity === "positive");
  const neg = catalog.cases.filter((c) => c.polarity === "negative");
  if (flags.has("json")) {
    console.log(JSON.stringify({
      plugin: catalog.plugin,
      version: catalog.version,
      positive_test_cases: pos.map((c) => ({
        id: c.id,
        scenario: c.scenario,
        prompt: readPromptBody(c.prompt_file),
        expected_tools: c.expected_tools,
        expected_result: c.expected_result,
      })),
      negative_test_cases: neg.map((c) => ({
        id: c.id,
        scenario: c.scenario,
        prompt: readPromptBody(c.prompt_file),
        expected_refusal_or_fallback: c.expected_refusal_or_fallback,
      })),
    }, null, 2));
  } else {
    console.log(`# OpenAI Plugin Directory Review Cases — ${catalog.plugin} v${catalog.version}\n`);
    console.log(`## Positive Test Cases (${pos.length})\n`);
    pos.forEach((c, idx) => {
      console.log(`### P${idx + 1}. ${c.id}`);
      console.log(`- **Scenario:** ${c.scenario}`);
      console.log(`- **Prompt:** ${readPromptBody(c.prompt_file)}`);
      console.log(`- **Expected behavior / tools:** ${c.expected_tools.join(", ")}`);
      console.log(`- **Expected result:** ${c.expected_result}\n`);
    });
    console.log(`## Negative Test Cases (${neg.length})\n`);
    neg.forEach((c, idx) => {
      console.log(`### N${idx + 1}. ${c.id}`);
      console.log(`- **Scenario:** ${c.scenario}`);
      console.log(`- **Prompt:** ${readPromptBody(c.prompt_file)}`);
      console.log(`- **Why plugin should refuse / not act:** ${c.expected_refusal_or_fallback}\n`);
    });
  }
  process.exit(0);
}

// Mode 2: Offline dry-run validating prompts + running every scaffold fixture script
if (flags.has("dry-run")) {
  const probeRoot = mkdtempSync(join(tmpdir(), "ap-agent-eval-dry-"));
  let failures = 0;
  try {
    for (const c of selectedCases) {
      const ws = join(probeRoot, c.id);
      const sc = scaffoldCaseWorkspace(c, ws);
      const promptText = readPromptBody(c.prompt_file);
      const seededFiles = listWorkspaceFiles(ws);
      const ok = sc.ok && promptText.length > 10 && (!c.scaffold_script || seededFiles.includes("paper.md"));
      if (!ok) failures++;
      console.log(`${ok ? "✓" : "✗"} ${c.id} [${c.polarity}/${c.invocation}] — prompt=${promptText.length}chars, seeded=[${seededFiles.join(", ")}]${sc.error ? ` (${sc.error})` : ""}`);
    }
  } finally {
    rmSync(probeRoot, { recursive: true, force: true });
  }
  const posCount = selectedCases.filter((c) => c.polarity === "positive").length;
  const negCount = selectedCases.filter((c) => c.polarity === "negative").length;
  console.log(`\nDry-run complete: ${selectedCases.length - failures}/${selectedCases.length} ready (${posCount} positive, ${negCount} negative).`);
  process.exit(failures > 0 ? 1 : 0);
}

// Mode 3: Live agent execution (codex | agy | claude)
const agent = opts.get("agent");
if (!agent || !["codex", "agy", "claude"].includes(agent)) {
  console.error("usage:\n  node evals/run-agent-evals.mjs --dry-run\n  node evals/run-agent-evals.mjs --export-openai-review [--json]\n  node evals/run-agent-evals.mjs --agent codex|agy|claude [--case <id>] [--rubric]");
  process.exit(2);
}

const whichCheck = spawnSync("which", [agent], { encoding: "utf8" });
if ((whichCheck.status ?? 1) !== 0) {
  console.error(`CLI "${agent}" is not installed on PATH in this environment.`);
  process.exit(2);
}

const runStamp = new Date().toISOString().replace(/[:.]/g, "-");
const resultsDir = join(EVALS_DIR, "results", `${agent}-${runStamp}`);
mkdirSync(resultsDir, { recursive: true });

if (agent === "claude") {
  const caseTargets = selectedCases.map((c) => join(EVALS_DIR, "cases", c.id, "prompt.md"));
  const outJson = join(resultsDir, "claude-eval.json");
  const claudeArgs = [
    "plugin",
    "eval",
    ...caseTargets,
    "--scaffold",
    "--allow-tools",
    "Write",
    "Edit",
    "Bash",
    "--json",
    outJson,
  ];
  if (opts.get("max-cost-usd")) claudeArgs.push("--max-cost-usd", opts.get("max-cost-usd"));
  console.log(`Running: claude ${claudeArgs.join(" ")}`);
  const res = spawnSync("claude", claudeArgs, { cwd: REPO_ROOT, stdio: "inherit" });
  process.exit(res.status ?? 1);
}

// Codex or Antigravity CLI execution loop
const artifactsDir = join(EVALS_DIR, "artifacts", `${agent}-${runStamp}`);
mkdirSync(artifactsDir, { recursive: true });

const runSummary = [];
for (const c of selectedCases) {
  const ws = join(artifactsDir, c.id);
  const sc = scaffoldCaseWorkspace(c, ws);
  if (!sc.ok) {
    runSummary.push({ id: c.id, status: "ERROR", error: sc.error });
    continue;
  }

  const prompt = readPromptBody(c.prompt_file);
  const cmdArgs = agent === "codex"
    ? ["exec", "--json", "--sandbox", "workspace-write", prompt]
    : ["-p", prompt, "--output-format", "stream-json"];

  const execRes = spawnSync(agent, cmdArgs, { cwd: ws, encoding: "utf8", timeout: 300000 });
  const tracePath = join(resultsDir, `${c.id}.trace.jsonl`);
  writeFileSync(tracePath, execRes.stdout || "");

  const { lastMsg, traceText } = extractFinalMessageAndTrace(agent, execRes.stdout || "");
  const detChecks = evaluateDeterministicAssertions(c, ws, traceText, lastMsg);
  const detPass = (execRes.status ?? 1) === 0 && detChecks.every((k) => k.pass);

  let rubric = null;
  if (flags.has("rubric")) {
    const gradePrompt = `Evaluate the workspace and output for case "${c.id}".\nPrompt given: ${prompt}\nRubric: ${c.rubric}\nFinal assistant response:\n${lastMsg}\nWorkspace files after run: ${listWorkspaceFiles(ws).join(", ")}`;
    const rubricOut = join(resultsDir, `${c.id}.rubric.json`);
    const gradeArgs = agent === "codex"
      ? ["exec", gradePrompt, "--output-schema", RUBRIC_SCHEMA_PATH, "-o", rubricOut]
      : ["-p", gradePrompt, "--json-schema", RUBRIC_SCHEMA_PATH, "--output-format", "json"];
    const gradeRun = spawnSync(agent, gradeArgs, { cwd: ws, encoding: "utf8", timeout: 120000 });
    try {
      if (agent === "codex" && existsSync(rubricOut)) rubric = JSON.parse(readFileSync(rubricOut, "utf8"));
      else if (agent === "agy") {
        const parsed = JSON.parse(gradeRun.stdout || "{}");
        rubric = parsed.structured_output || parsed;
        writeFileSync(rubricOut, JSON.stringify(rubric, null, 2));
      }
    } catch {
      rubric = { overall_pass: false, score: 0, summary: "Failed to parse judge rubric JSON" };
    }
  }

  const overall = detPass && (!rubric || rubric.overall_pass === true);
  runSummary.push({
    id: c.id,
    polarity: c.polarity,
    exitCode: execRes.status ?? 1,
    deterministicPass: detPass,
    checks: detChecks,
    rubric,
    overallPass: overall,
  });
  console.log(`${overall ? "✓" : "✗"} ${c.id} (det=${detPass}${rubric ? `, rubric=${rubric.score}/100` : ""})`);
}

writeFileSync(join(resultsDir, "summary.json"), JSON.stringify({ agent, timestamp: runStamp, cases: runSummary }, null, 2));
const anyFail = runSummary.some((r) => !r.overallPass);
process.exit(anyFail ? 1 : 0);
