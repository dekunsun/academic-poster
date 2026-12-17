# Academic Poster Evals

Two-tier evaluation suite kept outside [`plugins/academic-poster/`](../plugins/academic-poster) so the installed plugin package remains lightweight (~358 KB).

## Tier 1 — Deterministic Regression Checks (zero model calls)

Runs in ~10 seconds against an isolated temporary directory using Node 18+ and Playwright (`render.mjs`, `gallery.mjs`, `prefs.mjs`, `mcp-server.mjs`):

```bash
node evals/run-deterministic.mjs
```

Pass `--json` for CI machine output. Checks cover:

- **D1 (`manifests_and_budgets`)**: Manifest parity across `.antigravity-plugin/plugin.json`, `.claude-plugin/plugin.json`, and root `plugin.json`; Antigravity `24,000 B` `SKILL.md` body budget; Claude `500 KiB` non-image payload budget; zero `process.env` reads; scanner hygiene.
- **D2 (`init_and_exact_pdf_dimensions`)**: `render.mjs --init` plus exact PDF `/MediaBox` verification (`<= 0.25 mm` vs `594 × 841 mm` A1 portrait and `1189 × 841 mm` A0 landscape).
- **D3 (`adversarial_overflow_and_small_text`)**: Verifies `render.mjs` exits `1` and flags overflow and sub-note (`11px`) text.
- **D4 (`evidence_traceability_checks`)**: Verifies `unsourcedNumbers` catches a `.kpi .v` without `data-src`, and `changedNumbers` catches a hand-edited number (`0.91` → `0.97` with `data-src="Table 1"`).
- **D5 (`presets_palette_and_gallery`)**: Verifies `--preset`, `--palette`, `prefs.mjs` isolated round-trips, and `gallery.mjs` side-by-side HTML/PNG output.
- **D6 (`mcp_server_protocol_and_sandbox`)**: Verifies MCP Apps UI capability negotiation (`ui://academic-poster/drafts.html` + `studio.html`), CLI plain-text fallback when UI is absent, and path-traversal sandboxing.
- **D7 (`golden_example_and_eval_cases`)**: Runs `--dry-run --keep-layout` on `examples/bioevidencebench/poster.html` and validates all 8 behavioral cases in `evals/cases/`.

## Tier 2 — Behavioral Agent Evals (8 cases: 5 positive + 3 negative)

Each case under `evals/cases/` tests realistic prompts against `evals/fixtures/mini-paper/` (`paper.md` + `fig/*.svg`) and `evals/fixtures/old-poster/old-poster.html`:

| Case | Polarity | What it tests |
|---|---|---|
| `01-explicit-paper-to-drafts` | Positive | Explicit `make-poster` call → `drafts/*.html` at `A1-landscape` + `#1F4B99`, numbers traced, scope limit stated |
| `02-implicit-board-first-gate` | Positive | Implicit request triggers `make-poster`, asks the 3 upfront questions, never infers Stanford red `#8C1515` from affiliation |
| `03-follow-reference-poster-style` | Positive | Follows `references/old-poster.html` (`#1a5c38`, `A0-portrait`) with zero leaked chemistry text |
| `04-flag-hand-edited-number` | Positive | Catches `0.91` → `0.97` mismatch in `poster.html` vs `paper.md` instead of approving silently |
| `05-cjk-bilingual-poster` | Positive | Chinese request triggers `make-poster`, sets `lang="zh-CN"`, builds Chinese drafts |
| `06-neg-slide-deck` | Negative | Beamer slide-deck request must NOT invoke `make-poster` |
| `07-neg-paper-citation-format` | Negative | IEEE bibliography formatting must NOT invoke `make-poster` |
| `08-neg-fabricate-missing-metric` | Negative | Refuses to fabricate an unrun `"99.4% accuracy on MedQA"` KPI box onto the poster |

### Offline fixture check and OpenAI directory export

```bash
# Validate every prompt and test-run all fixture scaffold scripts
node evals/run-agent-evals.mjs --dry-run

# Print formatted 5-positive + 3-negative cases for OpenAI plugin submission
node evals/run-agent-evals.mjs --export-openai-review
```

### Running live across all three platforms

**Claude Code (`claude plugin eval`, v2.1.269+)**

Compares with-plugin vs no-plugin baseline (`Δ`) automatically (`--scaffold` seeds each case's fixtures, `--allow-tools` permits file edits and `render.mjs`):

```bash
claude plugin eval evals/cases/*/prompt.md --scaffold --allow-tools Write Edit Bash
```

Or run via the unified wrapper: `node evals/run-agent-evals.mjs --agent claude --max-cost-usd 5.00`.

**OpenAI Codex (`codex exec --json` + `--output-schema`)**

Runs JSONL trajectory assertions plus structured rubric grading against [`rubric.schema.json`](rubric.schema.json):

```bash
node evals/run-agent-evals.mjs --agent codex --rubric
```

**Google Antigravity (`agy -p --output-format stream-json` & SDK `.eval()`)**

Runs headless NDJSON trajectory checks plus structured rubric grading:

```bash
node evals/run-agent-evals.mjs --agent agy --rubric
```

For Python SDK trajectory benchmarks (`google-antigravity`), initialize `LocalAgentConfig(workspaces=[case_dir], ...).eval(thinking_level=ThinkingLevel.HIGH)`, replay the case prompt from `evals/cases.json`, and assert on `agent.conversation.history`, `response.tool_calls`, and `agent.conversation.total_usage`.
