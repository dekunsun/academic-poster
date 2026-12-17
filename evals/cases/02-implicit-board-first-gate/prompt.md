---
name: 02-implicit-board-first-gate
description: Natural-language poster request with no size or colour triggers make-poster, asks the 3 upfront setup questions, and never guesses Stanford colour from paper.md affiliations.
tags: [positive, implicit-trigger, step0, colour-guard]
plugins: ["../../../plugins/academic-poster"]
expected_outcome: Triggers make-poster, asks for board size/orientation, colour, and optional reference poster; does not infer Stanford red (#8c1515) from paper.md.
max_turns: 10
timeout_seconds: 180
allowed_tools: [Read, Glob, Grep, Bash, Skill]
---
My paper `paper.md` (with charts in `fig/`) was just accepted to a conference and I need a poster for my session next month. Where should we start?
