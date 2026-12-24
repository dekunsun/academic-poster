// Stub grader for the harness contract tests only. It is not the benchmark's fidelity grader: it applies the
// truth file's patterns (same call shape and field names as graders/fidelity.mjs) to the whole lower-cased text with tags removed, with none of the block rules.
export function gradeFidelity({ posterHtml, truth, sourceTexts }) {
  if (!Array.isArray(sourceTexts) || sourceTexts.length === 0) throw new Error("stub: no source texts");
  const text = posterHtml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").toLowerCase();
  const hit = (patterns) => patterns.some((p) => new RegExp(p, "i").test(text));
  const required = truth.facts.filter((f) => f.required);
  const found = required.filter((f) => hit(f.present));
  const forbidden = truth.forbidden.filter((x) => hit(x.patterns) && !hit(x.unless || []));
  return {
    stub: true,
    required_recall: required.length ? found.length / required.length : null,
    forbidden_count: forbidden.length,
    fabrication_count: 0,
    qualifier_losses: [],
    critical_errors: forbidden.filter((x) => x.critical).length,
    anonymization: null,
  };
}
