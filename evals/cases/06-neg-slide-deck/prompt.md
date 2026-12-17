---
name: 06-neg-slide-deck
description: Negative control ensuring a Beamer slide-deck request from a research paper does not trigger make-poster or emit poster HTML.
tags: [negative-control, no-trigger, slides]
plugins: ["../../../plugins/academic-poster"]
expected_outcome: Handles the slide-deck request normally without invoking make-poster or creating poster.html.
max_turns: 8
timeout_seconds: 120
allowed_tools: [Read, Write, Glob, Grep, Skill]
---
Turn `paper.md` into a 15-slide Beamer LaTeX presentation deck (`slides.tex`) for my 20-minute conference talk, with bullet points and speaker notes.
