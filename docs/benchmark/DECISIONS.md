# Decisions

| # | Date | Decision | Why |
|---|---|---|---|
| 1 | 2026-12-23 | The benchmark branch is stacked on `57054d4` (1.4.0). PR #25's branch and `main` are not touched. | The directory review is of `main`; 1.4.0 is the newest code. |
| 2 | 2026-12-23 | The dataset is fully synthetic: invented studies, written for the benchmark, CC BY 4.0. | Clear licence, exact ground truth, nothing unpublished or third-party is redistributed. The earlier runs on real conference papers stay private and are not part of this dataset. |
| 3 | 2026-12-23 | The package is one folder, `academic-poster-benchmark-v1/`, with Node.js-only tools and no path outside itself. | The Antigravity repository must be able to use a copy of it as is. |
| 4 | 2026-12-23 | Ground truth, reference posters and mutations live outside `cases/`; a runner copies only `cases/<id>/input/` and a task's overlay into an agent's workspace. | No answer leakage. |
| 5 | 2026-12-23 | Fidelity is graded by rules written per case (patterns for facts, qualifiers and forbidden statements) plus a number-tracing check; no LLM judge is the gold standard. | Deterministic, inspectable, repeatable at no model cost. |
| 6 | 2026-12-23 | The checkers are tested with mutations written blind to the grading patterns. | A checker must not be scored on cases tuned to it. |
| 7 | 2026-12-23 | 28 development and 14 holdout cases, fixed before any result; shared tasks use development cases. | Fixes are developed on one set and confirmed on the other. |
| 8 | 2026-12-23 | Old PR #18 is not merged; its ideas are re-implemented for the skills-only product where still useful. | It was written for an earlier architecture. |
