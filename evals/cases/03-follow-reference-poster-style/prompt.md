---
name: 03-follow-reference-poster-style
description: Carries over palette and grid proportions from references/old-poster.html into an A0-portrait SpecCheck poster while leaving old chemistry content out.
tags: [positive, style-from, reference-poster]
plugins: ["../../../plugins/academic-poster"]
expected_outcome: Runs style-from.mjs, captures forest green (#1a5c38) palette and grid proportions into poster.html for paper.md without copying any legacy chemistry text.
max_turns: 25
timeout_seconds: 300
allowed_tools: [Read, Write, Edit, Glob, Grep, Bash, Skill]
---
Make an `A0-portrait` academic poster saved to `poster.html` from `paper.md` and `fig/`, following the visual style of `references/old-poster.html` (header band colour, grid feel, and palette only — none of its old chemistry content). Run checks when finished.
