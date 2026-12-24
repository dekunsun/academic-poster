# Adapters

One adapter per platform. `runners/run.mjs` builds the workspace, calls the adapter, grades what the adapter's
client left in `out/`, and writes the result line. An adapter only starts the client and reads its transcript.

## Interface

```js
export const id;                 // "claude-code" | "codex" | "antigravity" | "mock"

export async function probe();   // -> { available: boolean, client_version: string|null, detail: string }

export async function run({
  workspace,   // absolute path; has input/, out/ (empty) and logs/; the client runs with this as its folder
  prompt,      // the task's prompt.md text, plus the --env-note text when one was given
  pluginDir,   // absolute path of the plugin folder under test (may be null for mock)
  model,       // model id or null (client default)
  timeoutMs,   // wall-clock limit; the adapter must stop the client when it passes
  logPath,     // where the transcript goes: <workspace>/logs/transcript.jsonl
  options,     // --opt key=value pairs from the command line (strings)
});
// -> {
//   exit,                // process exit code, null when killed or not applicable
//   timed_out,           // boolean
//   refused,             // true on positive evidence of a model refusal, otherwise null
//   duration_ms, model, client_version,
//   token_usage,         // { input_tokens, output_tokens, cache_read_input_tokens, cache_creation_input_tokens,
//                        //   reasoning_tokens, total_tokens } or null
//   cost_usd,            // number or null
//   human_interventions, // count of approvals or answers the run asked a person for, or null
//   checks: { plugin_loaded, skill_invoked, input_read, tool_errors, human_intervention },  // true|false|null
//   evidence: { ... },   // what each check was read from
//   transcript_path,
//   limitations: [],     // sentences copied into the result line
// }
```

Rules:

- A check is `true` or `false` only when the transcript shows it. Otherwise it is `null`. No guessing.
- `run()` throws only for harness faults (the client could not be started). The runner records those as
  `status: "error"`, `failure_category: "harness_error"`.
- `probe()` never throws. When it returns `available: false`, the runner writes `status: "not_run"` lines and
  does not call `run()`.
- An adapter writes only inside the workspace. It does not install anything in the person's home folder.
- `timed_out` and `refused` are additions to the interface in the brief; the runner copies them into
  `evidence` and uses them for the `timeout` and `refused` categories.

## Status of each adapter

| Adapter | State | Basis |
|---|---|---|
| `claude-code.mjs` | Run on this package's author machine (Claude Code 2.1.357, Linux) | Flags and event fields checked with real runs |
| `codex.mjs` | **UNVERIFIED**: never run against a real `codex` binary | Official documentation, read 2026-12-23 |
| `antigravity.mjs` | **UNVERIFIED**: never run against a real `agy` binary | Official documentation, read 2026-12-23 |
| `mock.mjs` | Covered by `tests/harness.test.mjs` | No agent; canned output |

### claude-code

Command: `claude -p <prompt> --output-format stream-json --verbose --plugin-dir <plugin> --permission-mode
acceptEdits --allowedTools "Bash Read Write Edit Glob Grep Skill" --permission-prompts none
--no-session-persistence [--model <id>]`, started in the workspace, no stdin.

| Check | Read from |
|---|---|
| `plugin_loaded` | `system`/`init` event: `plugins[]` has an entry whose `path` is the `--plugin` folder (or whose `name` is the plugin's), and `skills[]` lists `<plugin>:<skill>` |
| `skill_invoked` | an `assistant` `tool_use` block named `Skill` whose `input.skill` is `<plugin>:<skill>` (or `<skill>`), with a `tool_result` that is not an error |
| `input_read` | a `Read` call on a file below `<workspace>/input/`, or a `Bash`/`Glob`/`Grep` call that names `input/` |
| `tool_errors` | `tool_result` blocks with `is_error: true`, permission denials excluded |
| `human_intervention` | `result.permission_denials[]` not empty, or an `AskUserQuestion` call |
| tokens, cost, model | `result.usage`, `result.total_cost_usd`, `init.model` |

Options: `--opt allowed_tools="..."`, `--opt permission_mode=...`, `--opt max_turns=N`.

### codex (UNVERIFIED)

Command: `codex exec --json --cd <workspace> --skip-git-repo-check --ephemeral --sandbox workspace-write
--output-last-message <workspace>/logs/last-message.txt [--model <id>] <prompt>`.

The documentation shows no per-run flag that loads a plugin from a folder. By default (`--opt
install=workspace-skills`) the adapter copies the plugin's `skills/<name>/` folders to
`<workspace>/.agents/skills/<name>/`, a documented discovery location. That exercises the skill, not the
plugin package. With `--opt install=preinstalled` nothing is copied and the person must have installed the
plugin.

Open points, each marked in the code: whether `.agents/skills` in a folder that is not a Git repository is
discovered (U1); no event lists loaded skills, so `plugin_loaded` is always `null` (U2); `skill_invoked` is a
heuristic on commands that name the skill folder, `true` or `null`, never `false` (U3); item field names
beyond the documented sample (U4); whether a browser can render inside the `workspace-write` sandbox (U5);
the output of `codex --version` (U6).

### antigravity (UNVERIFIED)

Command: `agy -p <prompt> --output-format stream-json --print-timeout <seconds>s [--model <slug>]
[--dangerously-skip-permissions]`, started in the workspace (no working-directory flag is documented).

The documentation shows no per-run flag that loads a plugin from a folder: the plugin has to be installed
first with `agy plugin install <folder>`, which the adapter never does itself because it changes the person's
configuration. `plugin_loaded` is read from `agy plugin list --json` before the run: it says "installed", not
"loaded in this session", and the installed copy may differ from `--plugin`. `--dangerously-skip-permissions`
is passed only with `--opt skip_permissions=true`; without it the documentation says tools that need approval
are soft-denied and the run still exits 0.

Open points, each marked in the code: U1-U7 in the header of `antigravity.mjs`.

### mock

`--mock-mode ok|no_output|timeout|tool_error|plugin_not_loaded` (or `--opt mode=...`). `ok`, `tool_error` and
`plugin_not_loaded` copy `tests/fixtures/mock-poster.html` (or `--opt fixture=<file>`) to `out/poster.html`
and write a one-page PDF of `--opt board_mm=WxH` (default `841x1189`). Nothing else is simulated.

## Adding an adapter

Copy `mock.mjs`, keep the interface, add the id to `PLATFORMS` in `runners/run.mjs` and to the `platform`
enum in `schemas/result.schema.json`, and add a parser test with a recorded transcript.
