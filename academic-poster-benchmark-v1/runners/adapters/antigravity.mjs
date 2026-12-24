// Google Antigravity CLI (`agy`) adapter.
//
// UNVERIFIED: `agy` was not installed on the machine this adapter was written on. Nothing in this file has
// been executed against a real `agy` binary. It follows the official documentation as read on 2026-12-23
// (URLs in runners/README.md). Every result line it produces carries a limitation saying so.
//
// Documented and used here:
//   agy -p <prompt>                         headless run, uses the cached sign-in of an earlier interactive session
//   --output-format stream-json             NDJSON events: init (cwd, tools, permission_mode, optional model),
//                                           step_update (step_type, tool_name, tool_info {name, parameters,
//                                           output, error}), result (status, usage {input_tokens,
//                                           output_tokens, thinking_tokens, cache_read_tokens, total_tokens},
//                                           duration_seconds, num_turns)
//   --model <slug>, --print-timeout <dur>   (default 0s = no limit)
//   --dangerously-skip-permissions          approves all tool calls; off unless options.skip_permissions=true
//   agy plugin install <dir>, agy plugin list --json
//   Headless runs soft-deny tools that need approval: the run continues and exits 0 with a notice on stderr.
//
// UNVERIFIED assumptions, marked again where they are used:
//   U1  there is no documented per-run flag that loads a plugin from a folder, so the plugin must already be
//       installed (`agy plugin install <dir>`, which changes the person's ~/.gemini/config/plugins); the
//       harness never runs that command itself;
//   U2  the JSON shape of `agy plugin list --json` (searched as text for the plugin's name);
//   U3  no documented event says "skill invoked"; skill_invoked is true only when a tool call's parameters or
//       name mention the skill, otherwise null (never false);
//   U4  the name of the event-type field ("type" or "event") in stream-json lines; both are read;
//   U5  no working-directory flag is documented; the process is started with the workspace as its cwd;
//   U6  how soft-denied tool calls appear in step_update events; stderr is searched for "denied";
//   U7  the output format of `agy --version`.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { describePlugin, readJsonl, runToFile, tryVersion } from "../lib/proc.mjs";

export const id = "antigravity";
const BIN = "agy";
const UNVERIFIED = "UNVERIFIED adapter: written from the Antigravity CLI documentation (read 2026-12-23), never run against a real agy binary";

export async function probe() {
  const v = tryVersion(BIN); // U7
  if (!v) return { available: false, client_version: null, detail: "`agy --version` did not run: the Antigravity CLI is not installed or not on PATH" };
  return { available: true, client_version: v, detail: v };
}

/** Is a plugin of this name installed? true / false / null (could not tell). U2 */
export function pluginInstalled(name) {
  if (!name) return null;
  const r = spawnSync(BIN, ["plugin", "list", "--json"], { encoding: "utf8", timeout: 30000 });
  if (r.error || r.status !== 0) return null;
  return r.stdout.includes(`"${name}"`);
}

const kind = (e) => e.type || e.event || null; // U4

/** Parses `agy -p --output-format stream-json` events. Exported for tests. */
export function parseTranscript(events, { workspace, pluginDir }) {
  const plugin = describePlugin(pluginDir);
  const init = events.find((e) => kind(e) === "init") || null;
  const result = [...events].reverse().find((e) => kind(e) === "result") || null;
  const tools = events.filter((e) => kind(e) === "step_update" && e.tool_info && e.state !== "ACTIVE").map((e) => e.tool_info);
  const asText = (t) => `${t.name || ""} ${JSON.stringify(t.parameters ?? "")}`;
  const skillMarkers = plugin.skills.flatMap((s) => [`skills/${s}`, `"${s}"`, `/${s}`]);
  const skillEvidence = tools.filter((t) => skillMarkers.some((m) => asText(t).includes(m))).length;
  const inputRefs = tools.filter((t) => /(^|[\s"'=(./])input\//.test(asText(t))).length;
  const errors = tools.filter((t) => t.error);
  const u = result && result.usage ? result.usage : null;
  const int = (v) => (Number.isInteger(v) ? v : null);
  return {
    model: (init && init.model) || null,
    status: result ? result.status ?? null : null,
    token_usage: u ? {
      input_tokens: int(u.input_tokens), output_tokens: int(u.output_tokens), cache_read_input_tokens: int(u.cache_read_tokens),
      cache_creation_input_tokens: null, reasoning_tokens: int(u.thinking_tokens), total_tokens: int(u.total_tokens),
    } : null,
    checks: {
      plugin_loaded: null, // filled by run() from `agy plugin list --json` (install-level evidence only)
      skill_invoked: skillEvidence > 0 ? true : null, // U3
      input_read: init && tools.length > 0 ? inputRefs > 0 : null,
      tool_errors: init ? errors.length > 0 : null,
      human_intervention: null, // filled by run() from stderr (U6)
    },
    evidence: {
      init_event_found: Boolean(init),
      result_event_found: Boolean(result),
      permission_mode: init ? init.permission_mode ?? null : null,
      cwd_reported: init ? init.cwd ?? null : null,
      tool_calls: tools.length,
      tool_calls_naming_input: inputRefs,
      tool_calls_naming_skill: skillEvidence,
      tool_error_count: errors.length,
      result_status: result ? result.status ?? null : null,
      num_turns: result ? result.num_turns ?? null : null,
    },
  };
}

export async function run({ workspace, prompt, pluginDir, model, timeoutMs, logPath, options = {} }) {
  const p = await probe();
  const plugin = describePlugin(pluginDir);
  const transcript = logPath || path.join(workspace, "logs", "transcript.jsonl");
  const stderrPath = transcript.replace(/\.jsonl$/, "") + ".stderr.txt";
  fs.mkdirSync(path.dirname(transcript), { recursive: true });
  const installed = pluginInstalled(plugin.name); // U1, U2
  const args = ["-p", prompt, "--output-format", "stream-json"];
  if (timeoutMs > 0) args.push("--print-timeout", `${Math.ceil(timeoutMs / 1000)}s`);
  if (model) args.push("--model", model);
  if (options.skip_permissions === true || options.skip_permissions === "true") args.push("--dangerously-skip-permissions");
  // The harness timeout is a backstop one minute after the client's own --print-timeout.
  const r = await runToFile({ bin: BIN, args, cwd: workspace /* U5 */, stdoutPath: transcript, stderrPath, timeoutMs: timeoutMs > 0 ? timeoutMs + 60000 : 0 });
  if (r.spawn_error) throw new Error(`could not start ${BIN}: ${r.spawn_error}`);
  const { events, bad } = readJsonl(transcript);
  const parsed = parseTranscript(events, { workspace, pluginDir });
  const stderr = fs.existsSync(stderrPath) ? fs.readFileSync(stderrPath, "utf8") : "";
  const softDenied = /denied/i.test(stderr); // U6
  const limitations = [
    UNVERIFIED,
    "plugin_loaded reflects `agy plugin list --json` before the run (installed or not), not a per-session load event; the installed copy may differ from --plugin",
    "skill_invoked is a heuristic (a tool call names the skill); null when no such call was seen",
    "cost_usd is null: the documented result envelope reports tokens, not cost",
    "human_intervention is read from stderr text (soft-denied tool calls); the wording is not documented",
  ];
  if (bad) limitations.push(`${bad} transcript line(s) were not JSON`);
  return {
    exit: r.exit,
    // The client's own --print-timeout normally ends the run; how that is reported is not documented, so a
    // run that lasted at least the allowed time is taken as timed out.
    timed_out: r.timed_out || (timeoutMs > 0 && r.duration_ms >= timeoutMs),
    refused: null,
    duration_ms: r.duration_ms,
    model: parsed.model || model || null,
    client_version: p.client_version,
    token_usage: parsed.token_usage,
    cost_usd: null,
    human_interventions: null,
    checks: { ...parsed.checks, plugin_loaded: installed, human_intervention: stderr ? softDenied : null },
    evidence: {
      ...parsed.evidence, plugin_listed_as_installed: installed, soft_denied_notice_on_stderr: softDenied,
      skip_permissions: args.includes("--dangerously-skip-permissions"), signal: r.signal,
      command: `${BIN} -p <prompt> ${args.slice(2).join(" ")}`,
    },
    transcript_path: transcript,
    limitations,
  };
}
