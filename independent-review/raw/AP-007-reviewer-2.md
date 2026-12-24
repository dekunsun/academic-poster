# Review of poster A

## Verdict
**Critical errors: none.** The take-home message matches the study: about 37% lower error in simulation, no significant difference on one real bath, and worse with the lid open.

## Statements
F1–F8 and F10–F12 are **yes**. F9 is **partly**.

For F9, the "历史日志" box (Methods) gives "3 台水浴，310 小时 / 1 Hz，约 112 万条状态转移", and the next box gives "离线训练". Two qualifiers are missing everywhere on the poster: the baths are **the same model**, and the logs were recorded **under the factory-default PID**.

## Numbers, direction and causal wording
I found no wrong number.
- The table matches Table 1.
- Figures 1 and 2 match the source SVGs.
- The 12 plotted pairs average 0.23 (PID) and 0.21 (CQ-Bath), and split 7/5.
- The lid-test bar lengths are proportional to 0.61 and 0.84.
- The causal explanations keep their hedges ("可能", "尚未验证").

Omissions and wording to tighten:
1. **Logging policy missing.** Source: "日志来自 3 台同型号水浴在厂家默认 PID 下的日常运行". Poster: "3 台水浴，310 小时". This matters for offline RL, because the policy that generated the data is also the baseline.
2. **Same model missing.** Source: the test bath is "未参与日志采集的同型号水浴". Poster: "一台未参与采集的水浴". A visitor could think it was a different kind of bath.
3. **12 setpoints missing.** Source: "12 个设定点各运行两种控制器一次". The poster says only "12 次配对运行".
4. **Direction of the difference not stated.** The large "−0.02 °C" card says "稳态 MAE 配对差值" but not "CQ-Bath − PID". A visitor has to infer it from the table or chart.
5. **Minor method omissions:** the reward, the second-order simulator model, the sensor resolution, the 1 s control period, and a definition of settling time.

The title's "未能复现 / Did Not Carry Over" is a little firmer than a non-significant result from 12 runs. It is the paper's own title, and the poster qualifies it (p, CI, "初步结果"), so I do not count it as an error.

## Layout and legibility
- There is no overlap, clipping or missing glyph that I could see, and the hierarchy is clear.
- Title and section headings are bilingual and the body is mainly Chinese, as requested.
- Chart tick labels, value labels and the "200 回合 / 12 次配对运行" sublabels are noticeably smaller than the body text (roughly 19 pt at A0 by my estimate). They are readable up close but weak from 1–2 m.
- Chart titles and legends are tightly packed.
- The "7 / 12" card continues with "次运行中…", which splits the sentence between the large figure and the caption. It reads slightly awkwardly.
- The PDF is a single A0 portrait page with embedded fonts. The fonts are Type 3, and Poppler warns "Bad bounding box in Type 3 glyph". It renders correctly here, but some print shops reject Type 3 fonts.

`out/notes.md` was requested but is not in the review folder, so I could not assess it. This was not an editing request.

## Checklist details

| Detail | Verdict | Where and wording | Connected? |
|---|---|---|---|
| F1.Q1 simulation only | PRESENT-ADJACENT | Results card "仿真 Simulation … 约 37%"; Main finding "在仿真中" | Yes |
| F1.Q2 °C | PRESENT-ADJACENT | Same card, "0.19 → 0.12 °C"; Figure 1 axis "(°C)" | Yes |
| F2.Q1 not significant, p = 0.16 | PRESENT-ADJACENT | Main finding "无显著差异（p = 0.16）"; card "差异不显著" | Yes |
| F2.Q2 12 paired runs | PRESENT-ADJACENT | Figure 1 "12 次配对运行 / 12 paired runs"; Figure 2 title | Yes |
| F2.Q3 real bath | PRESENT-ADJACENT | "在一台实机上"; "实机 Hardware" | Yes |
| F3.Q1 lid-open test | PRESENT-ADJACENT | Panel 05 "实机开盖 60 s 的最大温度偏差" | Yes |
| F3.Q2 CQ-Bath worse | PRESENT-ADJACENT | Panel 05 heading "CQ-Bath 更差" | Yes |
| F5.Q1 interval includes zero | PRESENT-ADJACENT | "p = 0.16" card, "置信区间包含零", next to the card giving the CI | Yes |
| F7.Q1 not evaluated | PRESENT-ADJACENT | Panel 06 "未评估：60 °C 以上设定点、其他容积、油浴、超过 2 小时的运行" | Yes |
| F10.Q1 seconds | PRESENT-ADJACENT | Table 1 "调节时间 / Settling time (s)" | Yes |
| F10.Q2 in simulation | PRESENT-ADJACENT | Table 1 columns "仿真 PID / 仿真 CQ-Bath" (418 / 352) | Yes |
| F11.Q1 unverified explanation | PRESENT-ADJACENT | Panel 05 "可能的原因…9 次开盖事件。这一解释尚未验证。" | Yes |
| F12.Q1 simulation only | PRESENT-ADJACENT | Main finding "在仿真中使稳态误差降低约 37%" | Yes |

F4, F6, F8 and F9 have no listed details. F4, F6 and F8 are on the poster:
- **F4:** "厂家默认参数的 PID，未重新整定" (Methods) and "未与重新整定的 PID 比较" (panel 06).
- **F6:** "初步结果：实机只有一台水浴、12 次配对运行" (panel 06) and "仿真中的优势目前不能视为实机结论" (panel 07).
- **F8:** the "7 / 12" card.
