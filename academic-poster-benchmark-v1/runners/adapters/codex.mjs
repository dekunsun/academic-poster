// OpenAI Codex CLI adapter.
//
// UNVERIFIED: the Codex CLI was not installed on the machine this adapter was written on. Nothing in this
// file has been executed against a real `codex` binary. It follows the official documentation as read on
// 2026-12-23 (URLs in runners/README.md). Every result line it produces carries a limitation saying so,
// until someone runs it, compares the transcript with parseTranscript() and removes the marker.
//
// Documented and used here:
//   codex exec --json            JSON Lines events on stdout: thread.started, turn.started, turn.completed
//                                (usage: input_tokens, cached_input_tokens, output_tokens,
//                                reasoning_output_tokens), turn.failed, item.started/item.completed, error
//   --cd <dir>                   workspace root
//   --skip-git-repo-check        the workspace is not a Git repository
//   --sandbox workspace-write    read-only is the default and could not write out/
//   --ephemeral                  no session rollout files
//   --model <id>, --output-last-message <file>
//   skills are discovered in <cwd>/.agents/skills, $HOME/.agents/skills, /etc/codex/skills
//
// UNVERIFIED assumptions, marked again where they are used:
//   U1  a skill copied to <workspace>/.agents/skills/<name>/ is discovered when the workspace is not a Git
//       repository (the documentation lists $CWD/.agents/skills under repository scope);
//   U2  the event stream carries no list of loaded skills or plugins, so plugin_loaded stays null;
//   U3  no documented event says "skill invoked"; skill_invoked is true only when a command or message in the
//       transcript names the skill's folder or its SKILL.md, otherwise null (never false);
//   U4  the exact field names of item events (item.type "command_execution", item.command, item.exit_code,
//       item.aggregated_output) beyond those shown in the documentation's sample;
//   U5  whether a browser can render the PDF inside the workspace-write sandbox;
//   U6  the output format of `codex --version`.
import fs from "node:fs";
import path from "node:path";
import { describePlugin, readJsonl, runToFile, tryVersion } from "../lib/proc.mjs";

export const id = "codex";
const BIN = "codex";
const UNVERIFIED = "UNVERIFIED adapter: written from the Codex documentation (read 2026-12-23), never run against a real codex binary";

export async function probe() {
  const v = tryVersion(BIN); // U6
  if (!v) return { available: false, client_version: null, detail: "`codex --version` did not run: the Codex CLI is not installed or not on PATH" };
  return { available: true, client_version: v.replace(/^codex(-cli)?\s+/i, ""), detail: v };
}

/** Copies the plugin's skills to <workspace>/.agents/skills (documented repository-scope location; U1). */
export function installSkillsIntoWorkspace(workspace, pluginDir) {
  const plugin = describePlugin(pluginDir);
  const installed = [];
  for (const s of plugin.skills) {
    const to = path.join(workspace, ".agents", "skills", s);
    fs.cpSync(path.join(pluginDir, "skills", s), to, { recursive: true });
    installed.push(`.agents/skills/${s}`);
  }
  return installed;
}

/** Parses `codex exec --json` events. Exported for tests; field names beyond the documented sample are U4. */
export function parseTranscript(events, { workspace, pluginDir }) {
  const plugin = describePlugin(pluginDir);
  const items = events.filter((e) => e.type === "item.completed" && e.item).map((e) => e.item);
  const commands = items.filter((i) => typeof i.command === "string");
  const text = (i) => [i.command, i.text, i.aggregated_output].filter((s) => typeof s === "string").join("\n");
  const skillMarkers = plugin.skills.flatMap((s) => [`skills/${s}/`, `skills/${s}/SKILL.md`]);
  const skillEvidence = items.filter((i) => skillMarkers.some((m) => text(i).includes(m))).length;
  const inputRefs = commands.filter((c) => /(^|[\s"'=(./])input\//.test(c.command)).length;
  const failed = commands.filter((c) => (typeof c.exit_code === "number" && c.exit_code !== 0) || c.status === "failed");
  const usage = { input_tokens: 0, output_tokens: 0, cached: 0, reasoning: 0, seen: false };
  for (const e of events) {
    if (e.type === "turn.completed" && e.usage) {
      usage.seen = true;
      usage.input_tokens += e.usage.input_tokens || 0;
      usage.output_tokens += e.usage.output_tokens || 0;
      usage.cached += e.usage.cached_input_tokens || 0;
      usage.reasoning += e.usage.reasoning_output_tokens || 0;
    }
  }
  const sawAny = events.length > 0;
  return {
    token_usage: usage.seen ? {
      input_tokens: usage.input_tokens, output_tokens: usage.output_tokens, cache_read_input_tokens: usage.cached,
      cache_creation_input_tokens: null, reasoning_tokens: usage.reasoning, total_tokens: usage.input_tokens + usage.output_tokens,
    } : null,
    checks: {
      plugin_loaded: null, // U2
      skill_invoked: skillEvidence > 0 ? true : null, // U3
      input_read: sawAny && commands.length > 0 ? inputRefs > 0 : null,
      tool_errors: sawAny ? failed.length > 0 : null,
      human_intervention: null, // codex exec has no prompt surface; no documented event reports a denied approval
    },
    evidence: {
      thread_id: (events.find((e) => e.type === "thread.started") || {}).thread_id || null,
      items: items.length,
      commands: commands.length,
      commands_naming_input: inputRefs,
      items_naming_skill_folder: skillEvidence,
      failed_commands: failed.length,
      turn_failed: events.some((e) => e.type === "turn.failed"),
      error_events: events.filter((e) => e.type === "error").length,
    },
  };
}

export async function run({ workspace, prompt, pluginDir, model, timeoutMs, logPath, options = {} }) {
  const p = await probe();
  const transcript = logPath || path.join(workspace, "logs", "transcript.jsonl");
  fs.mkdirSync(path.dirname(transcript), { recursive: true });
  const install = options.install || "workspace-skills"; // or "preinstalled": the person installed the plugin
  const installed = install === "workspace-skills" && pluginDir ? installSkillsIntoWorkspace(workspace, pluginDir) : [];
  const args = [
    "exec", "--json", "--cd", workspace, "--skip-git-repo-check", "--ephemeral",
    "--sandbox", options.sandbox || "workspace-write",
    "--output-last-message", path.join(path.dirname(transcript), "last-message.txt"),
  ];
  if (model) args.push("--model", model);
  args.push(prompt);
  const r = await runToFile({ bin: BIN, args, cwd: workspace, stdoutPath: transcript, stderrPath: transcript.replace(/\.jsonl$/, "") + ".stderr.txt", timeoutMs });
  if (r.spawn_error) throw new Error(`could not start ${BIN}: ${r.spawn_error}`);
  const { events, bad } = readJsonl(transcript);
  const parsed = parseTranscript(events, { workspace, pluginDir });
  const limitations = [
    UNVERIFIED,
    "plugin_loaded is null: codex exec --json documents no event that lists loaded skills or plugins",
    "skill_invoked is a heuristic (a transcript item names the skill folder); null when no such item was seen",
    "cost_usd is null: the Codex event stream reports tokens, not cost",
    install === "workspace-skills"
      ? "the skill was copied to <workspace>/.agents/skills (skill-level install); the plugin package and its manifest were not exercised"
      : "the plugin is expected to be installed by the person beforehand; the harness did not verify the installed version",
  ];
  if (bad) limitations.push(`${bad} transcript line(s) were not JSON`);
  return {
    exit: r.exit,
    timed_out: r.timed_out,
    refused: null,
    duration_ms: r.duration_ms,
    model: model || null, // the configured default model is not reported in the documented events
    client_version: p.client_version,
    token_usage: parsed.token_usage,
    cost_usd: null,
    human_interventions: null,
    checks: parsed.checks,
    evidence: { ...parsed.evidence, install_method: install, skills_installed: installed, sandbox: options.sandbox || "workspace-write", signal: r.signal, command: `${BIN} ${args.slice(0, -1).join(" ")} <prompt>` },
    transcript_path: transcript,
    limitations,
  };
}
