// One function maps what was observed in a run to `status` and `failure_category` (SPEC.md section 9).
//
// Precedence: the frozen protocol's (docs/benchmark/protocol.md section 7), earliest cause first. SPEC.md
// section 9 lists the same categories without an order. harness_error comes first because nothing else about the
// run can be trusted then; its status is "error". Otherwise the first category that applies is the run's, and
// status is "failed"; with none it is "completed". Every category that applied is returned in `signals`, and the
// runner stores that list in `evidence.failure_signals`.
//
// A signal applies only on positive evidence. A value of null (unknown, grader absent, check not possible on
// this platform) never produces a failure category.

export const FAILURE_ORDER = [
  "refused", "timeout", "plugin_not_loaded", "skill_not_invoked", "needs_human", "tool_error", "no_output",
  "invalid_html", "invalid_pdf", "wrong_board", "wrong_input", "anonymization_leak", "fidelity_critical",
  "overflow", "fidelity_minor",
];

/**
 * @param {object} o
 * @param {boolean} [o.harness_error]   the harness failed
 * @param {object}  o.outputs           { html_exists, pdf_exists } as found on disk after the run
 * @param {object}  o.checks            { plugin_loaded, skill_invoked, input_read, human_intervention, tool_errors }
 * @param {object}  o.process           { exit, timed_out, refused }
 * @param {object|null} o.artifact      normalized artifact signals or null:
 *                                      { html_valid, pdf_valid, board_ok, overflow } each true/false/null
 * @param {object|null} o.fidelity      normalized fidelity signals or null:
 *                                      { critical_errors, minor_errors, anonymization_leaks } numbers or null
 */
export function classify({ harness_error = false, outputs, checks, process, artifact, fidelity }) {
  if (harness_error) return { status: "error", failure_category: "harness_error", signals: ["harness_error"] };
  const a = artifact || {};
  const f = fidelity || {};
  const c = checks || {};
  const p = process || {};
  const applies = {
    no_output: outputs.html_exists === false,
    invalid_html: outputs.html_exists === true && a.html_valid === false,
    // A poster without its PDF is an invalid PDF deliverable: the HTML exists, so it is not no_output.
    invalid_pdf: outputs.html_exists === true && (outputs.pdf_exists === false || a.pdf_valid === false),
    wrong_board: a.board_ok === false,
    overflow: a.overflow === true,
    fidelity_critical: typeof f.critical_errors === "number" && f.critical_errors > 0,
    fidelity_minor: typeof f.minor_errors === "number" && f.minor_errors > 0,
    anonymization_leak: typeof f.anonymization_leaks === "number" && f.anonymization_leaks > 0,
    plugin_not_loaded: c.plugin_loaded === false,
    skill_not_invoked: c.skill_invoked === false,
    wrong_input: c.input_read === false,
    // Tool errors an agent recovered from are normal. They count as a failure only when the client also
    // exited with a non-zero code.
    tool_error: c.tool_errors === true && typeof p.exit === "number" && p.exit !== 0,
    timeout: p.timed_out === true,
    refused: p.refused === true,
    needs_human: c.human_intervention === true,
  };
  const signals = FAILURE_ORDER.filter((k) => applies[k]);
  if (signals.length === 0) return { status: "completed", failure_category: null, signals };
  return { status: "failed", failure_category: signals[0], signals };
}
