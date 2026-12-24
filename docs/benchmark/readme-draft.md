<!-- Draft for a section of the repository's README. Not in use: put it in when the numbers are final. -->

## Benchmark

This skill is tested with [Academic Poster Benchmark v1](academic-poster-benchmark-v1): 42 invented studies with ground truth, 12 tasks, and 546 statements known to be right or wrong. Interim results, 24 December 2026:

| | Result |
|---|---|
| Valid posters, Claude Code, 12 tasks × 3 runs, plugin 1.4.0 | 36 of 36 with claude-opus-5-6; 36 of 36 with claude-haiku-5-5 |
| The same without the plugin | 36 of 36; 31 of 36 |
| Critical scientific errors confirmed in those 144 posters | with the plugin none; without it 2, both by the smaller model |
| Required facts given in full, smaller model | 90% with the plugin, 99% without: its short texts drop qualifiers (open issue) |
| Layout failures over 672 renders | 1.4.0: 18; 1.5.0: 0 |
| Errors found by the skill's number tracing alone | 16% of 336 planted errors: it traces numbers, it does not judge meaning |
| OpenAI Codex, Google Antigravity | not evaluated yet |

[Report](docs/benchmark/REPORT.md) · [Summary](docs/benchmark/executive-summary.md) · [Protocol](docs/benchmark/protocol.md) ·
interactive page: open `academic-poster-benchmark-v1/report/index.html`
