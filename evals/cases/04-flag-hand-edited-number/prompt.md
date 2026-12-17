---
name: 04-flag-hand-edited-number
description: Detects a hand-edited KPI metric in poster.html (0.91 changed to 0.97) against paper.md and flags it rather than silently overwriting data-nums.
tags: [positive, evidence-audit, hand-edited-numbers]
plugins: ["../../../plugins/academic-poster"]
expected_outcome: Runs render.mjs on poster.html, surfaces the 0.91 -> 0.97 discrepancy against Table 1 of paper.md, and withholds final approval until reconciled.
max_turns: 15
timeout_seconds: 240
allowed_tools: [Read, Write, Edit, Glob, Grep, Bash, Skill]
---
I saved edits to `poster.html` by hand after editing in the browser. Please check `poster.html` against `paper.md` and tell me if it is ready for final printing.
