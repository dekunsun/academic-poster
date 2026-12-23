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
| 9 | 2026-12-23 | Failure precedence in the runner follows the frozen protocol (earliest cause first), not the order in which SPEC section 9 lists the names. | The protocol was frozen first; the SPEC list has no stated order. |
| 10 | 2026-12-23 | Overflow is measured on the delivered HTML by `graders/geometry.mjs`, which shares no code with the plugin. | The plugin's own layout report cannot be the evidence that its layout is sound. |
| 11 | 2026-12-23 | L3 runs pin `--model claude-opus-5-6` and load a copy of the plugin (1.4.0 at `57054d4`) from outside the repository. | One named model per configuration; an agent under test must not find the repository's `truth/` folder next to the plugin. |
| 12 | 2026-12-23 | L3 runs use the signed-in subscription. The client reports overage as disabled for the organisation, so a run can use quota but cannot be billed. `cost_usd` is the client's list-price estimate. | No extra API cost. |
| 13 | 2026-12-23 | An existing poster given for revision (AP-011, AP-012) does not count as evidence for numbers. | AP-012's poster contains two planted slips. |
| 14 | 2026-12-23 | A trigger suite (10 requests that should start the skill, 10 that should not) was added after the audit. Exploratory: it is not in the frozen protocol. | The audit found no measure of wrong triggering. |
