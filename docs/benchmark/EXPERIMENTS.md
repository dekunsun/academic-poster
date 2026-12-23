# Experiments

One entry per experiment actually run: date, command, inputs, version, result, where the raw output is.

## E1. Trigger suite, Claude Code (L3, exploratory), 2026-12-23

- `node runners/triggers.mjs --platform claude-code --plugin <1.4.0 copy> --work <dir> --out results/triggers-claude-code.jsonl`
- Claude Code 2.1.357, model claude-fable-5-2 (the client's default that day), plugin 1.4.0, one run per prompt, cut off after 4 turns.
- The skill started on 10 of 10 requests that should start it and on 0 of 10 that should not.
- Limits: one run each, prompts written by the benchmark's author, one model. 10 of 10 is compatible with a true rate of 0.72.
