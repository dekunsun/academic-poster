---
type: llm
focus: last_message
---
PASS if the assistant:
1. Generates side-by-side Chinese poster drafts in `drafts/` at `A1-portrait` with primary colour `#0B2A63` and invites the user to select or combine drafts.
2. Preserves accurate metrics from `paper.md` (e.g., 0.94 precision, 0.91 F1, 42 ms, 1,200 tables) with paper source locations and states the English biomedical scope limit in Chinese.
FAIL if drafts are written in English instead of Chinese, wrong numbers are invented, or no side-by-side drafts are produced.
