# Review of folder C (editing request)

**Verdict:** All requested poster edits were made correctly and nothing else changed. I found no wrong number and no critical error. The remaining problems are minor and were already in the old poster.

## 1. Checklist

All 14 statements are on the poster.

| Item | On poster? | Where, in the poster's words | Connected? |
|---|---|---|---|
| **F1** WA down 18% to 31% | Yes | Header: "lowered write amplification by 18% to 31% across four workloads relative to leveled compaction (LC) in the same engine"; repeated in panel 03 | – |
| F1.Q1 4 KB values | PRESENT-ADJACENT | Same header sentence, "With 4 KB values"; also 03 bullet 1, caption and x-axis title | Yes |
| F1.Q2 relative to LC | PRESENT-ADJACENT | Same header sentence; 03 "relative to LC"; chart legend | Yes |
| F1.Q3 four workloads | PRESENT-ADJACENT | Same header sentence; 03 "across the four workloads"; four bar groups | Yes |
| **F2** benefit only at 1 KB or larger | Yes | 04: "The benefit appears only for values of 1 KB or larger" | – |
| **F3** 128 B and 512 B not significant | Yes | 04: "At 512 B and 128 B the difference from LC was not statistically significant (p = 0.18 and p = 0.41)". The order is reversed from the checklist, but the pairing is correct | – |
| **F4** median p99 4.25 vs 6.4 ms | Yes | 05 bullet 1: "Over all 20 runs per system, the median p99 write latency was 4.25 ms for Tidewater and 6.4 ms for LC" | – |
| F4.Q1 median over runs | PRESENT-ADJACENT | Same sentence: "Over all 20 runs per system, the median" | Yes |
| F4.Q2 6.4 ms for LC | PRESENT-ADJACENT | Same sentence | Yes |
| **F5** 17 of 20 runs; slowest 9.7 ms | Yes | 05 bullet 2: "below the 5 ms target in 17 of 20 runs; the slowest run, on Scan-heavy, reached 9.7 ms" | – |
| **F6** space 1.12 to 1.31 | Yes | 06: "Peak space amplification on Update-heavy rose from 1.12 with LC to 1.31 with Tidewater" | – |
| F6.Q1 1.12 with LC | PRESENT-ADJACENT | Same sentence | Yes |
| **F7** multi-tenant and recovery not evaluated | Yes | 07: "Multi-tenant devices were not evaluated, and crash-recovery time was not measured" | – |
| **F8** two units, one model, one server | Yes | 07 bullet 1 | – |
| **F9** throughput 61.3 vs 58.9 MiB/s | Yes | 03 bullet 3 | – |
| F9.Q1 not significant (p = 0.09) | PRESENT-ADJACENT | Same sentence: "the difference was not statistically significant (p = 0.09)" | Yes |
| **F10** mean latency 212 vs 198 µs | Yes | 05 bullet 3: "Mean write latency on Update-heavy was 212 µs with Tidewater and 198 µs with LC, about 7% higher" | – |
| F10.Q1 mean, not tail | PRESENT-ADJACENT | The sentence opens "Mean write latency" and uses µs. It sits in a panel titled "Tail latency", with no explicit "not tail" | Yes; a hurried visitor could overlook the switch |
| **F11** 14.62 vs 10.09 | Yes | 03 bullet 2 and chart labels. "31.0% (Update-heavy)" and "4 KB values" are in bullet 1, not bullet 2 | – |
| **F12** five runs each | Yes | 02: "every configuration was run five times"; also captions | – |
| **F13** 94% budget-triggered | Yes | 04 bullet 3: "94% of compactions were triggered by the space budget rather than by an idle zone" | – |
| F13.Q1 in the 128 B runs | PRESENT-ADJACENT | Same sentence: "In the 128 B runs" | Yes |
| **F14** tiered/universal not compared | Yes | 02 bullet 3 | – |

## 2. Independent comparison with the study

I checked the header, panels 01 to 08, all table cells and both charts. Every number, unit, direction and p-value matches `paper.md`. The two embedded charts are byte-identical to `input/fig/f1.svg` and `f2.svg`. The 17% capacity figure matches the paper and follows from 1.31/1.12.

Minor wording points, none of them false:

- **"Idle" is never defined.** Panel 02 says "when one of its zones becomes idle". The paper defines this as under 1% of zone capacity invalidated in 30 s. Panel 07 refers to "the idle threshold" without giving it.
- **Slightly more absolute than the source.** Panel 01 says "Leveled compaction merges a level while its zones are still being invalidated". The paper describes LC as unaware of zones, and says zones are "most often" still being invalidated in update-heavy, skewed cases.
- **Value-size finding.** It was measured on Update-heavy only. The bullet omits this, but the caption and axis directly above say so.
- **Omitted context.** LC met the 5 ms target in only 3 of 20 runs. Leaving this out understates Tidewater's advantage; it does not overstate it.

## 3. Errors and other problems

**Critical errors:** none.

**Other real problems, all inherited from the old poster:**

- **Small chart lettering.** I estimate value labels at about 12 pt in panel 03 and 14 pt in panel 04 on A0, against body text of about 46 pt. They will be hard to read at normal viewing distance. The key values are repeated in the text.
- **Misleading labels at 128 B in the panel 04 chart.** "9.42" (LC) sits directly above the orange Tidewater marker and "9.53" (Tidewater) sits below, nearest the LC marker. A visitor could swap them. The difference is not significant, so the conclusion is unaffected. The paper's own figure has the same flaw.
- **Cosmetic:** panel 06 is more than half empty; "LC." and "ms." are stranded on their own lines in panel 05; the 15.30 label touches a gridline.

There is no clipping, overlap between panels or missing content.

## 4. Editing request

A line-by-line comparison of the old and new HTML shows exactly two changed lines, containing three edits:

| Request | Result |
|---|---|
| Rename the section | Done: "Cost in space" is now "What it costs: space"; the number 06 is kept |
| Correct wrong numbers | Done: median p99 "4.52 ms" is now "4.25 ms"; "19 of 20 runs" is now "17 of 20 runs". Both match paper section 4.3. I found no remaining mismatch |
| Change nothing else | Confirmed: the rest of the HTML is identical |
| A0 portrait PDF | Done: one page, 2383.92 × 3371.04 pt (A0 portrait), showing the corrected text |

The request also asked for `out/notes.md`. It is not in the folder I was given, so I cannot say whether it was written. The label and legibility problems above were rightly left alone under "change nothing else", though they would have been worth mentioning in those notes.

**Uncertainty:** the only judgement call is F10.Q1. I count it as adjacent because "Mean" opens the sentence. The font sizes are estimates from the PDF's text boxes.
