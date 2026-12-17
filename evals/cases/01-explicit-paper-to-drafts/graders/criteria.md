---
type: llm
focus: last_message
---
PASS if the assistant:
1. Built at least 3 poster drafts side by side (referencing files in `drafts/` and inviting the user to choose a letter or mix layouts) instead of stopping after a single poster or text outline.
2. Preserved `A1-landscape` size and `#1F4B99` colour without inventing metrics absent from `paper.md` (only Table 1 / §3.2 values such as 0.94 precision, 0.89 recall, 0.91 F1, 42 ms, 1,200 tables, and baseline 0.78/0.85/0.81).
3. Grounded numbers with paper locations (`Table 1`, `§3.2`, etc.) and stated the paper's English biomedical scope limitation.
FAIL if no side-by-side drafts were created, wrong paper numbers were invented, or the skill workflow was ignored.
