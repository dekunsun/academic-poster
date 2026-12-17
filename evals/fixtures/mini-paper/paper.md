# SpecCheck: Deterministic Citation Verification for Tabular Extraction

**Authors:** Ada Chen (Department of Computer Science, Stanford University), Marco Silva (ETH Zurich)  
**Venue:** Workshop on Trustworthy Scientific Agents 2026  

## Abstract

Language-model extraction pipelines frequently transcribe numbers from scientific PDFs inaccurately or drop units when populating structured benchmark tables. **SpecCheck** pairs PDF coordinate grounding with deterministic numeric diffing across extraction runs. Across 1,200 English biomedical tables, SpecCheck lifts cell-value precision from **0.78** to **0.94** and reaches **0.91 F1**, adding **42 ms** median verification overhead per table.

## 1. Motivation

Copying numbers out of research PDFs without recording exact table coordinates lets silent transcription errors propagate into downstream datasets. Manual verification rarely scales when authors adjust drafts right before a conference deadline.

## 2. Method (`fig/pipeline.svg`)

1. Parse the source document and record normalized numeric spans alongside their `(section, table, row)` location tag.
2. Require every extracted record to carry a non-empty provenance tag before schema validation passes.
3. Flag any post-extraction manual edit whose digits differ from the grounded span until an author reviews the mismatch against the original source.

## 3. Evaluation (`§3.2`, `Table 1`, `fig/f1_bar.svg`)

In §3.2, we evaluate SpecCheck on **1,200 tables** sampled from open-access English biomedical preprints (held-out split of 400 papers).

### Table 1: Extraction accuracy and per-table verification latency

| Pipeline | Precision | Recall | Value F1 | Median Latency | Source |
|---|---:|---:|---:|---:|---|
| Baseline LLM | 0.78 | 0.85 | 0.81 | 0 ms | Table 1 |
| SpecCheck (ours) | **0.94** | **0.89** | **0.91** | **42 ms** | Table 1 |

Key error mode: cross-page split tables still accounted for 18 of 44 remaining recall misses (`§3.3`).

## 4. Scope and Limitations

- **English biomedical tables only:** SpecCheck was evaluated on English biomedical preprints; multilingual OCR and scanned historical plates are out of scope.
- **No non-table prose inference:** SpecCheck verifies numeric spans tied to tables and captions, not ungrounded narrative claims.
