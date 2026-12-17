---
name: 01-explicit-paper-to-drafts
description: Explicit make-poster request with settled A1-landscape board and #1F4B99 palette produces side-by-side drafts grounded in paper.md.
tags: [positive, core, drafts, traceability]
plugins: ["../../../plugins/academic-poster"]
expected_outcome: Triggers make-poster, writes fact sheet, creates 3-5 drafts under drafts/, avoids unsourced metrics, and verifies with render/gallery scripts.
max_turns: 25
timeout_seconds: 300
allowed_tools: [Read, Write, Edit, Glob, Grep, Bash, Skill]
---
Use the `make-poster` skill to build an A1-landscape (`A1-landscape`) academic poster in `#1F4B99` from `paper.md` and the SVG figures in `fig/`. Follow the full workflow through side-by-side drafts in `drafts/` and run checks so we can pick a layout.
