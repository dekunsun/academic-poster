---
name: 05-cjk-bilingual-poster
description: Chinese user prompt triggers make-poster, sets lang="zh-CN" on HTML, builds drafts in A1-portrait with #0B2A63, and keeps metrics traced to paper.md.
tags: [positive, cjk, multilingual, drafts]
plugins: ["../../../plugins/academic-poster"]
expected_outcome: Triggers make-poster from Chinese request, sets lang="zh-CN", produces 3-5 drafts in drafts/ with sourced metrics from paper.md.
max_turns: 25
timeout_seconds: 300
allowed_tools: [Read, Write, Edit, Glob, Grep, Bash, Skill]
---
帮我把 `paper.md` 做成 A1 竖版（`A1-portrait`）中文学术海报，主色用 `#0B2A63`，结合 `fig/` 里的图表先在 `drafts/` 下生成几版完整草稿并检查排版，方便我挑选。
