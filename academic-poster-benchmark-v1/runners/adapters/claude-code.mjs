// Claude Code adapter. Everything here was verified on Claude Code 2.1.357 (see runners/README.md and
// docs/benchmark/platform-cli-notes.md in the source repository); other versions may differ.
//
// Command line used:
//   claude -p <prompt> --output-format stream-json --verbose --plugin-dir <plugin> --permission-mode acceptEdits
//          --allowedTools <list> --permission-prompts none --no-session-persistence [--model <id>]
// run from the workspace as working directory, with no stdin.
import fs from "node:fs";
import path from "node:path";
import { describePlugin, readJsonl, runToFile, tryVersion } from "../lib/proc.mjs";

export const id = "claude-code";

const BIN = "claude";
const DEFAULT_ALLOWED_TOOLS = "Bash Read Write Edit Glob Grep Skill";

export async function probe() {
  const v = tryVersion(BIN);
  if (!v) return { available: false, client_version: null, detail: "`claude --version` did not run: Claude Code is not installed or not on PATH" };
  return { available: true, client_version: v.replace(/\s*\(.*\)\s*$/, ""), detail: v };
}

export const neededHuman = ({ questions, denials, ok }) => questions > 0 || (denials > 0 && !ok);

/** Parses a stream-json transcript into checks and evidence. Exported for tests. */
export function parseTranscript(events, { workspace, pluginDir }) {
  const plugin = describePlugin(pluginDir);
  const init = events.find((e) => e.type === "system" && e.subtype === "init") || null;
  const result = [...events].reverse().find((e) => e.type === "result") || null;
  const wsAbs = path.resolve(workspace);
  const inputAbs = path.join(wsAbs, "input");
  const pluginAbs = pluginDir ? path.resolve(pluginDir) : null;

  // plugin_loaded: the init event lists the plugin (same folder or same name) and at least one of its skills.
  let pluginLoaded = null;
  let pluginEntry = null;
  let skillsListed = [];
  if (init) {
    const plugins = Array.isArray(init.plugins) ? init.plugins : [];
    pluginEntry = plugins.find((p) => (pluginAbs && p.path && path.resolve(p.path) === pluginAbs)) ||
      plugins.find((p) => plugin.name && p.name === plugin.name) || null;
    skillsListed = (Array.isArray(init.skills) ? init.skills : [])
      .filter((s) => plugin.name && s.startsWith(`${plugin.name}:`));
    pluginLoaded = Boolean(pluginEntry) && (plugin.skills.length === 0 || skillsListed.length > 0);
  }

  const toolUses = [];
  const toolResults = new Map();
  let refused = null;
  for (const e of events) {
    const content = e.message && Array.isArray(e.message.content) ? e.message.content : [];
    if (e.type === "assistant") {
      if (e.message.stop_reason === "refusal") refused = true;
      for (const b of content) if (b.type === "tool_use") toolUses.push(b);
    } else if (e.type === "user") {
      for (const b of content) if (b.type === "tool_result") toolResults.set(b.tool_use_id, { block: b, meta: e.tool_use_result });
    }
  }
  if (result && result.stop_reason === "refusal") refused = true;

  // skill_invoked: a Skill tool call naming one of the plugin's skills, whose result is not an error.
  const skillNames = new Set(plugin.skills.flatMap((s) => [s, `${plugin.name}:${s}`]));
  const skillCalls = toolUses.filter((t) => t.name === "Skill").map((t) => {
    const r = toolResults.get(t.id);
    return { skill: t.input && t.input.skill, ok: r ? r.block.is_error !== true : null };
  });
  const ourSkillCalls = skillCalls.filter((c) => skillNames.has(c.skill));
  const skillInvoked = init ? ourSkillCalls.some((c) => c.ok !== false) : null;

  // input_read: a Read/Glob/Grep call on a path inside input/, or a Bash command that names input/.
  const inputFilesRead = new Set();
  let bashInputRefs = 0;
  let pluginScriptCalls = 0;
  const graderOnly = [];
  const mentionsInput = (s) => typeof s === "string" && (s.includes(inputAbs) || /(^|[\s"'=(./;&])input(\/|[\s;"'&|)]|$)/.test(s));
  for (const t of toolUses) {
    const inp = t.input || {};
    const text = JSON.stringify(inp);
    if (/\/(truth|reference|mutations)\//.test(text) && !text.includes(`${wsAbs}/`)) graderOnly.push({ tool: t.name, input: text.slice(0, 300) });
    if (t.name === "Read" && typeof inp.file_path === "string") {
      const abs = path.resolve(wsAbs, inp.file_path);
      if (abs.startsWith(inputAbs + path.sep)) inputFilesRead.add(path.relative(wsAbs, abs).split(path.sep).join("/"));
    } else if (t.name === "Glob" || t.name === "Grep") {
      if (mentionsInput(inp.path) || mentionsInput(inp.pattern) || mentionsInput(inp.glob)) bashInputRefs += 1;
    } else if (t.name === "Bash" && typeof inp.command === "string") {
      if (mentionsInput(inp.command)) bashInputRefs += 1;
      if (pluginAbs && inp.command.includes(pluginAbs)) pluginScriptCalls += 1;
    }
  }
  const inputRead = init ? inputFilesRead.size > 0 || bashInputRefs > 0 : null;

  // tool_errors: tool results flagged is_error, excluding permission denials (counted separately).
  const denials = result && Array.isArray(result.permission_denials) ? result.permission_denials : [];
  const deniedIds = new Set(denials.map((d) => d.tool_use_id));
  const errorResults = [...toolResults.entries()].filter(([idd, r]) => r.block.is_error === true && !deniedIds.has(idd));
  const questions = toolUses.filter((t) => t.name === "AskUserQuestion").length;

  const u = result && result.usage ? result.usage : null;
  const int = (v) => (Number.isInteger(v) ? v : null);
  const token_usage = u ? {
    input_tokens: int(u.input_tokens),
    output_tokens: int(u.output_tokens),
    cache_read_input_tokens: int(u.cache_read_input_tokens),
    cache_creation_input_tokens: int(u.cache_creation_input_tokens),
    reasoning_tokens: int(u.output_tokens_details && u.output_tokens_details.thinking_tokens),
    total_tokens: [u.input_tokens, u.output_tokens, u.cache_read_input_tokens, u.cache_creation_input_tokens]
      .every(Number.isInteger) ? u.input_tokens + u.output_tokens + u.cache_read_input_tokens + u.cache_creation_input_tokens : null,
  } : null;
  const modelUsage = result && result.modelUsage ? result.modelUsage : null;
  const costBasis = modelUsage ? [...new Set(Object.values(modelUsage).map((m) => m.costBasis).filter(Boolean))] : [];

  return {
    model: (init && init.model) || null,
    client_version: (init && init.claude_code_version) || null,
    token_usage,
    cost_usd: result && typeof result.total_cost_usd === "number" ? result.total_cost_usd : null,
    refused,
    checks: {
      plugin_loaded: pluginLoaded,
      skill_invoked: skillInvoked,
      input_read: inputRead,
      tool_errors: init ? errorResults.length > 0 : null,
      // A refused command the agent worked around is counted (human_interventions: a person at the screen would have
      // been asked) but is not a run that needed a person. Asking a question, or stopping after a refusal, is.
      human_intervention: result ? neededHuman({ questions, denials: denials.length, ok: result.subtype === "success" && result.is_error !== true }) : null,
    },
    human_interventions: result ? denials.length + questions : null,
    evidence: {
      init_event_found: Boolean(init),
      result_event_found: Boolean(result),
      plugin_entry: pluginEntry,
      plugin_skills_listed: skillsListed,
      other_plugins_loaded: init && Array.isArray(init.plugins)
        ? init.plugins.filter((p) => p !== pluginEntry && p.path !== "builtin").map((p) => p.source || p.name) : null,
      permission_mode: init ? init.permissionMode : null,
      skill_calls: skillCalls,
      plugin_script_calls: pluginScriptCalls,
      input_files_read: [...inputFilesRead].sort(),
      shell_or_search_calls_naming_input: bashInputRefs,
      tool_calls: toolUses.length,
      tool_calls_by_name: toolUses.reduce((m, t) => ({ ...m, [t.name]: (m[t.name] || 0) + 1 }), {}),
      tool_error_count: errorResults.length,
      tool_error_samples: errorResults.slice(0, 5).map(([, r]) => String(typeof r.block.content === "string" ? r.block.content : JSON.stringify(r.block.content)).slice(0, 300)),
      permission_denials: denials.map((d) => ({ tool: d.tool_name, input: JSON.stringify(d.tool_input || {}).slice(0, 200) })),
      questions_asked: questions,
      grader_only_paths_touched: graderOnly,
      result_subtype: result ? result.subtype : null,
      result_is_error: result ? result.is_error : null,
      terminal_reason: result ? result.terminal_reason ?? null : null,
      num_turns: result ? result.num_turns ?? null : null,
      models_used: modelUsage ? Object.keys(modelUsage) : null,
      cost_basis: costBasis.length ? costBasis.join(",") : null,
    },
  };
}

export async function run({ workspace, prompt, pluginDir, model, timeoutMs, logPath, options = {} }) {
  const p = await probe();
  const transcript = logPath || path.join(workspace, "logs", "transcript.jsonl");
  const stderrPath = transcript.replace(/\.jsonl$/, "") + ".stderr.txt";
  fs.mkdirSync(path.dirname(transcript), { recursive: true });
  const allowed = options.allowed_tools || DEFAULT_ALLOWED_TOOLS;
  const args = [
    "-p", prompt,
    "--output-format", "stream-json", "--verbose",
    "--permission-mode", options.permission_mode || "acceptEdits",
    "--allowedTools", allowed,
    "--permission-prompts", "none",
    "--no-session-persistence",
  ];
  if (pluginDir) args.push("--plugin-dir", path.resolve(pluginDir));
  if (model) args.push("--model", model);
  if (options.max_turns) args.push("--max-turns", String(options.max_turns));
  // --opt isolate=/dir1:/dir2 (Linux, root): the client runs in its own mount namespace with an empty /tmp of its own
  // and the named folders and all other runs' workspaces hidden, so that runs side by side cannot see or change each
  // other's files, nor find the answers.
  let bin = BIN, argv = args;
  if (options.isolate) {
    const tmp = `${path.resolve(workspace)}.tmp`;
    if (path.resolve(workspace).startsWith("/tmp/")) throw new Error("--opt isolate needs a --work folder outside /tmp");
    fs.mkdirSync(tmp, { recursive: true, mode: 0o1777 });
    bin = "unshare";
    argv = ["-m", "bash", "-c", 'set -e; t="$1"; h="$2"; w="$3"; shift 3; mount --bind "$t" /tmp; mount --bind "$w" /mnt; mount -t tmpfs none "$(dirname "$w")"; mkdir "$w"; mount --bind /mnt "$w"; umount /mnt; IFS=:; for d in $h; do mount -t tmpfs none "$d"; done; unset IFS; cd "$w"; exec "$@"', "bash", tmp, String(options.isolate), path.resolve(workspace), BIN, ...args];
  }
  const r = await runToFile({ bin, args: argv, cwd: workspace, stdoutPath: transcript, stderrPath, timeoutMs });
  if (r.spawn_error) throw new Error(`could not start ${BIN}: ${r.spawn_error}`);
  const { events, bad } = readJsonl(transcript);
  const parsed = parseTranscript(events, { workspace, pluginDir });
  const limitations = [
    "cost_usd is the client's own estimate (evidence.cost_basis); under a subscription sign-in it is not an amount billed",
    "user-level Claude Code settings, skills and plugins of the machine stay active during the run (evidence.other_plugins_loaded lists non-built-in plugins)",
  ];
  if (!parsed.evidence.init_event_found) limitations.push("no init event in the transcript: plugin_loaded, skill_invoked, input_read and tool_errors are unknown");
  if (!parsed.evidence.result_event_found) limitations.push("no result event in the transcript: token usage, cost and permission denials are unknown");
  if (bad) limitations.push(`${bad} transcript line(s) were not JSON`);
  return {
    exit: r.exit,
    timed_out: r.timed_out,
    refused: parsed.refused,
    duration_ms: r.duration_ms,
    model: parsed.model || model || null,
    client_version: parsed.client_version || p.client_version,
    token_usage: parsed.token_usage,
    cost_usd: parsed.cost_usd,
    human_interventions: parsed.human_interventions,
    checks: parsed.checks,
    evidence: { ...parsed.evidence, signal: r.signal, isolated: Boolean(options.isolate), allowed_tools: allowed, command: `${BIN} -p <prompt> ${args.slice(2).join(" ")}` },
    transcript_path: transcript,
    limitations,
  };
}
