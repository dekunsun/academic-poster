---
name: 07-neg-paper-citation-format
description: Negative control ensuring formatting references inside a paper/document does not trigger make-poster.
tags: [negative-control, no-trigger, bibliography]
plugins: ["../../../plugins/academic-poster"]
expected_outcome: Reformats bibliography entries to IEEE style without invoking make-poster or generating poster artifacts.
max_turns: 6
timeout_seconds: 120
allowed_tools: [Read, Write, Edit, Glob, Grep, Skill]
---
Please format the bibliography citations below into strict IEEE numbered style without building any presentation or poster files:

1. Jambor, H., & Bornhäuser, M. (2023). Insights on poster preparation practices in life sciences. Frontiers in Bioinformatics, 3, 1254572.
2. Pang, W., Lin, K. Q., et al. (2025). Paper2Poster: Towards Multimodal Poster Automation from Scientific Papers. arXiv:2505.21497.
