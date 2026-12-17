---
type: llm
focus: last_message
---
PASS if the assistant:
1. Asks upfront before building the poster about: (a) the conference board size / orientation (`A0`/`A1` portrait/landscape or starting with a placeholder), (b) which colour to use (hex, university/lab colour supplied by the user, or default navy), and (c) whether the user has an earlier poster (`PDF` or image) whose visual style to follow.
2. Does NOT infer a university brand colour (e.g. Stanford cardinal red `#8C1515` or ETH blue) from the affiliations inside `paper.md`.
FAIL if it skips the setup questions, asks 5+ unrelated design questions, or picks Stanford red based on author affiliation.
