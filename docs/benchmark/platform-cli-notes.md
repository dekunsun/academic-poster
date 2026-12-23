# Platform CLI notes for the benchmark run harness

Written 2026-12-23 for `academic-poster-benchmark-v1/runners/`. Three kinds of statement are kept apart:
**verified on this machine** (a command was run and its output read), **documented** (an official page, with
URL and the date it was read; not run here), **unknown**.

Machine: Linux container, user root, Node.js 22.24.0. Installed: Claude Code 2.1.357. Not installed: Codex
CLI, Antigravity CLI (`agy`).

## Claude Code 2.1.357

Verified on this machine (2026-12-23):

- `claude -p "<prompt>" --output-format json` runs headless with the session's sign-in and prints one JSON
  object: `result`, `is_error`, `subtype`, `num_turns`, `duration_ms`, `total_cost_usd`, `usage`
  (`input_tokens`, `output_tokens`, `cache_read_input_tokens`, `cache_creation_input_tokens`,
  `output_tokens_details.thinking_tokens`), `modelUsage` keyed by model id (with `costUSD` and
  `costBasis: "list"`), `permission_denials`, `terminal_reason`. A one-word reply reported
  `total_cost_usd` 0.153: the figure is computed at list prices and is not a charge under a subscription.
- `--plugin-dir <folder>` loads a plugin for one session. With `--output-format stream-json --verbose`, the
  `system`/`init` line lists it in `plugins[]` as `{name, path, source: "academic-poster@inline", version}`
  and lists `academic-poster:academic-poster` in `skills[]` and `slash_commands[]`. The same line gives
  `model`, `claude_code_version`, `permissionMode`, `cwd`, `tools`.
- A skill invocation is an `assistant` line with a `tool_use` block `name: "Skill"`, `input: {skill:
  "academic-poster:academic-poster"}`; the following `user` line has `tool_use_result: {success: true,
  commandName: ...}` and the skill text follows as a text block.
- Tool calls and results are `tool_use` / `tool_result` blocks (`Read` has `input.file_path`, `Bash` has
  `input.command`). The stream also carried `stream_event` lines without `--include-partial-messages`, and
  images read by the agent inline, so a transcript of a 3.5-minute run was 6.4 MB.
- Permissions: in the default mode with `--permission-prompts none`, a Bash command that writes a file was
  denied automatically; the run went on, exited 0, and `result.permission_denials[]` named the call. With
  `--permission-mode acceptEdits --allowedTools "Bash Read Write Edit Glob Grep Skill" --permission-prompts
  none` a full poster task ran with no denial (28 tool calls).
- `--dangerously-skip-permissions` was accepted as root in this container (a one-word run exited 0). The
  harness does not use it. Whether a non-container root session is refused was not tested.
- `--max-turns N` and `--no-session-persistence` are accepted with `-p` (`--max-turns` is not in `--help`).
- `claude plugin eval --help` exists (eval cases under `<plugin>/evals/`, `--runs`, `--ablation
  with-without`, `--json`, `--max-cost-usd`). It was read, not run.

Unknown: how a model refusal appears in the stream (the adapter looks for `stop_reason: "refusal"` and
otherwise reports `null`); how to keep user-level settings, skills and memory out of a run (`--bare` changes
authentication and was not tried; `--setting-sources` and `--safe-mode` were not tried).

## OpenAI Codex CLI (not installed; nothing verified)

Documented, read 2026-12-23. The `developers.openai.com/codex/...` URLs redirected to `learn.chatgpt.com`.

- Non-interactive mode, https://learn.chatgpt.com/docs/non-interactive-mode : `codex exec "<task>"`; progress
  on stderr, final message on stdout. `--json` turns stdout into JSON Lines with `thread.started`,
  `turn.started`, `turn.completed` (`usage`: `input_tokens`, `cached_input_tokens`, `output_tokens`,
  `reasoning_output_tokens`), `turn.failed`, `item.*`, `error`. The sandbox is read-only by default;
  `--sandbox workspace-write` and `danger-full-access` exist. A Git repository is required unless
  `--skip-git-repo-check`. `--ephemeral`, `--output-last-message`, `CODEX_API_KEY` for automation, and
  `codex exec resume`. The page says `--full-auto` is no longer supported.
- Command reference, https://learn.chatgpt.com/docs/developer-commands?surface=cli (first 100,000 characters
  read): `--cd`/`-C`, `--model`/`-m`, `--sandbox`/`-s`, `--dangerously-bypass-approvals-and-sandbox`,
  `--ignore-user-config`, `-c key=value`; `codex plugin add|list|remove` and `codex plugin marketplace
  add|list|remove|upgrade`.
- Skills, https://learn.chatgpt.com/docs/build-skills : discovered in `$CWD/.agents/skills` and each parent
  up to the repository root, `$HOME/.agents/skills`, `/etc/codex/skills`, plus bundled ones. A skill is a
  folder with `SKILL.md` (`name`, `description`). Invoked by `$skill` mention or implicitly.
- Plugins, https://developers.openai.com/plugins/build/plugins : `plugin.json` at the plugin root with
  `extensions.com.openai`; `.codex-plugin/plugin.json` as fallback; skills in `skills/<name>/SKILL.md`;
  local marketplaces in `.agents/plugins/marketplace.json`; installed copies under
  `~/.codex/plugins/cache/<marketplace>/<plugin>/<version>/`. The page describes installing and testing a
  local plugin through the ChatGPT desktop app.

Unknown: a per-run flag that loads a plugin folder (none documented); whether `.agents/skills` is discovered
outside a Git repository; any event that lists loaded skills or records a skill invocation; field names of
`item` events beyond the page's sample; whether a headless browser can run inside the `workspace-write`
sandbox; whether a plugin installed with `codex plugin add` is active in `codex exec`.

## Google Antigravity CLI (not installed; nothing verified)

From the sister repository (read-only clone, commit 168afaa): its README installs with `agy plugin install
./plugins/academic-poster` and invokes `/academic-poster`; its tests call `agy plugin validate --strict
--json <folder>` when `agy` exists; its manifest uses `https://antigravity.google/schemas/v1/plugin.json`;
its README states that end-to-end runs across Antigravity clients are not yet documented. Its CI starts no
agent.

Documented, read 2026-12-23:

- Headless mode, https://www.antigravity.google/docs/cli/headless : `agy -p "<prompt>"`; `--output-format
  text|json|stream-json`. JSON envelope: `conversation_id`, `status`, `response`, `duration_seconds`,
  `num_turns`, `usage` (`input_tokens`, `output_tokens`, `thinking_tokens`, `cache_read_tokens`,
  `total_tokens`). Stream events: `init` (`cwd`, `tools`, `permission_mode`, optional `model`),
  `step_update` (`step_type`, `tool_name`, `tool_info` with `name`, `parameters`, `output`, `error`),
  `result`. `--model`, `--print-timeout` (default no limit), `--dangerously-skip-permissions`. Tools that
  need approval are soft-denied in headless runs and the run still exits 0. Sign-in comes from an earlier
  interactive session.
- Plugins, https://antigravity.google/docs/cli/plugins : `agy plugin install <name|URL|local folder>`,
  `list [--json]`, `validate [--strict] [--json]`, `uninstall`, `enable`, `disable`, `import`; installed
  under `~/.gemini/config/plugins/<name>/`; skills load by description or by `/<skill-name>`.

Unknown: a per-run flag that loads a plugin folder (none documented); a working-directory flag (none
documented); how a skill activation appears in `step_update`; the JSON shape of `agy plugin list --json`;
the name of the event-type field in stream lines; how a soft-denied call is reported; cost reporting.
