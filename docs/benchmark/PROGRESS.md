# Progress

Working notes, newest first. Enough to pick the work up after a break.

## 2026-12-24

- **State:** benchmark package v1 complete and in use; Claude Code evaluated (144 runs); Codex and Antigravity not evaluated. Interim report written.
- Branches: `claude/benchmark-v1` (this work, stacked on `57054d4`, plugin 1.4.0 unchanged) and `claude/fixes-1.5` (plugin 1.5.0, stacked on the benchmark branch). `main`, PR #25 and its branch are untouched.
- Done: audit of old PRs; protocol 1.0 with dated amendments to 1.8; 42 cases; 546 known statements; graders; runner and three adapters (Claude Code verified, the others written from documentation);
  L1 checker tests; L2 1,596 + 204 renders; L3 144 runs, their audit and blind decisions; results page; developer-experience study; reports; CI.
- Reviews: an engineering reproduction from a clean clone found nine problems; eight were handled, the ninth (repeated renders of 1.4.0 vary) is the layout fault fixed in 1.5.0. A methodological review found eleven defects; all were handled (protocol 1.8), the most serious being that "no critical error" rested on a looser test than the frozen definition.
- Found in the plugin and fixed in 1.5.0: evidence check blind to numbers beside CJK text, to upper ends of ranges, to LaTeX numbers and joined units; collapsed figures; layout not repeatable.

## 2026-12-23

- Baseline: `57054d4` (plugin 1.4.0, head of PR #25). `main` is `58c2e87` (1.3.0, the version under directory review).
