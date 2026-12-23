import test from "node:test";
import assert from "node:assert/strict";
import { wilson, clusterMean, signTest, summarize, pair } from "../tools/stats.mjs";
const near = (a, b, e = 0.005) => assert.ok(Math.abs(a - b) < e, `${a} is not near ${b}`);
const line = (o) => ({ platform: "mock", model: "m", plugin_version: "1", evaluation_level: "L3", status: "completed", failure_category: null, case_id: "ml-01", task_id: "AP-001", duration_ms: 60000, checks: { output_valid: true }, metrics: { fidelity: { critical_error: false, required_fact_recall: 1 } }, evidence: {}, ...o });
test("wilson agrees with the protocol's table", () => { near(wilson(12, 12).low, 0.76); near(wilson(10, 12).low, 0.55); near(wilson(10, 12).high, 0.95); near(wilson(38, 42).low, 0.78); assert.equal(wilson(0, 0), null); });
test("sign test: ten of twelve is the smallest significant split", () => { assert.ok(signTest(10, 2) < 0.05); assert.ok(signTest(9, 3) > 0.05); assert.ok(signTest(6, 0) < 0.05); assert.ok(signTest(5, 0) > 0.05); });
test("bootstrap resamples clusters, not values", () => {
  const few = clusterMean([Array(100).fill(0), Array(100).fill(1)]);
  assert.equal(few.mean, 0.5); assert.equal(few.low, 0); assert.equal(few.high, 1);
  assert.deepEqual(clusterMean([[1, 2], [3]]), clusterMean([[1, 2], [3]]));
  assert.equal(clusterMean([[1, 2, 3]]).low, null); assert.equal(clusterMean([]), null);
});
test("repetitions do not add cases; errors, not_run and mismatches are left out and counted", () => {
  const [s] = summarize([line({}), line({}), line({ status: "failed", failure_category: "overflow" }), line({ status: "error" }), line({ status: "not_run" }), line({ limitations: ["hash_mismatch: source"] })]);
  assert.equal(s.counted, 3); assert.equal(s.base_cases, 1); assert.equal(s.completed_without_failure.majority.n, 1);
  assert.equal(s.completed_without_failure.all.k, 0); assert.deepEqual(s.left_out, { error: 1, not_run: 1, hash_mismatch: 1 });
});
test("unknown outcomes are not failures", () => { const [s] = summarize([line({ checks: { output_valid: null } })]); assert.equal(s.valid_poster.majority, null); assert.equal(s.valid_poster.unknown_runs, 1); });
test("a platform that did not run has no rates", () => { const [s] = summarize([line({ platform: "codex", status: "not_run" })]); assert.equal(s.counted, 0); assert.equal(s.valid_poster, undefined); });
test("paired comparison withholds p below twelve tasks", () => {
  const rows = [line({}), line({ platform: "codex", status: "failed", failure_category: "no_output" })];
  const r = pair(rows, "mock | m | 1 | L3", "codex | m | 1 | L3", (x) => x.status === "completed");
  assert.equal(r.onlyA, 1); assert.equal(r.p, null);
});
