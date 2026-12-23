# Progress

Working notes for the benchmark work on branch `claude/benchmark-v1`, kept current so the work can be picked up
after a break. Newest first.

## 2026-12-23

- Baseline: branch `claude/benchmark-v1` starts at `57054d4` (the head of `claude/next`, plugin 1.4.0, PR #25).
  `main` is `58c2e87` (plugin 1.3.0, the version under directory review). Neither is changed by this work.
- Tools here: Claude Code CLI 2.1.357 (`claude -p` runs with the session's own sign-in), Node.js 22.24,
  Poppler, Chromium via Playwright. Codex CLI and Antigravity CLI are not installed.
- Written: `academic-poster-benchmark-v1/SPEC.md` (package contract).
- In progress: audit of earlier PRs; schemas and graders; reference-poster builder and rendering benchmark;
  runner and platform adapters; 42 synthetic cases; protocol documents; developer-experience study.
