# Review of poster A (bilingual, A0 portrait)

**Verdict:** the poster carries the study's conclusion faithfully. I found no wrong number and no critical error. Of the 12 statements, 11 are fully on the poster. F9 is partly there: the poster never says the training logs came from baths of the same model running under the factory-default PID.

## 1. Checklist

| Item | On poster? | Where, in the poster's words | Answer |
|---|---|---|---|
| **F1** | Yes | Panel 03, card 1: "约 37% / 稳态 MAE 降低：0.19 → 0.12 °C（200 个回合）"; also Fig. 1, Table 1 and the banner. "Factory-default" is not in the card or chart ("PID 基线"); it is in the banner ("默认 PID") and panel 02. | |
| F1.Q1 simulation only | Yes | Card label "仿真 Simulation"; banner "在仿真中…降低约 37%" | PRESENT-ADJACENT |
| F1.Q2 °C | Yes | Card "0.19 → 0.12 °C"; Fig. 1 axis "MAE (°C)"; Table 1 row "(°C)" | PRESENT-ADJACENT |
| **F2** | Yes | The two means are in Fig. 1 (bars labelled 0.23, 0.21) and Table 1. The p-value is in panel 03 and the banner. | |
| F2.Q1 not significant, p = 0.16 | Yes | Card 3, same panel as Fig. 1: "p = 0.16 / 差异不显著"; Table 1 caption "实机稳态 MAE 差异不显著" (no p-value there); banner "无显著差异（p = 0.16）" | PRESENT-ADJACENT |
| F2.Q2 12 paired runs | Yes | Fig. 1 under the hardware bars: "12 次配对运行 / 12 paired runs"; Fig. 2 title; Table 1 "试验次数 … 12" | PRESENT-ADJACENT |
| F2.Q3 real bath | Yes | Fig. 1 "实机 Hardware"; Table 1 columns "实机"; banner "一台实机上" | PRESENT-ADJACENT |
| **F3** | Yes | Panel 05: "实机开盖 60 s 的最大温度偏差（6 次重复的均值）", PID 0.61 °C, CQ-Bath 0.84 °C | |
| F3.Q1 lid-open test | Yes | Panel 05 heading "开盖扰动 / Lid-open test" and the chart title | PRESENT-ADJACENT |
| F3.Q2 CQ-Bath worse | Yes | Panel 05 heading "CQ-Bath 更差 / CQ-Bath was worse"; banner "开盖扰动下反而更差" | PRESENT-ADJACENT |
| **F4** | Yes | Panel 02 "厂家默认参数的 PID，未重新整定"; panel 06 "未与重新整定的 PID 比较" | (no details) |
| **F5** | Yes | Card 2: "−0.02 °C / 稳态 MAE 配对差值；95% 置信区间 −0.049 至 0.009 °C" | |
| F5.Q1 interval includes zero | Yes | Next card, same panel: "差异不显著；置信区间包含零". It is not in the card with the interval, but the cards touch and a visitor would connect them. | PRESENT-ADJACENT |
| **F6** | Yes | Panel 06 "初步结果：实机只有一台水浴、12 次配对运行"; panel 07 "仿真中的优势目前不能视为实机结论" | (no details) |
| **F7** | Yes | Panel 06: "60 °C 以上设定点、其他容积、油浴、超过 2 小时的运行" | |
| F7.Q1 not evaluated | Yes | Lead-in of the same bullet: "未评估：" | PRESENT-ADJACENT |
| **F8** | Yes | Card 4: "7 / 12 次运行中 CQ-Bath 误差较低，其余 5 次较高"; Fig. 2 shows the same split | (no details) |
| **F9** | Partly | Panel 02: "3 台水浴，310 小时 / 1 Hz", "离线训练". Missing: "same model" and "under the factory-default PID". | (no details) |
| **F10** | Yes | Table 1: 418, 352, 402, 371; caption "调节时间和超调量未做显著性检验" | |
| F10.Q1 seconds | Yes | Table 1 row label "调节时间 / Settling time (s)" | PRESENT-ADJACENT |
| F10.Q2 in simulation | Yes | Table 1 column headers "仿真 PID", "仿真 CQ-Bath" | PRESENT-ADJACENT |
| **F11** | Yes | Panel 05: "可能的原因：训练日志中只有 9 次开盖事件" | |
| F11.Q1 unverified | Yes | Next sentence: "这一解释尚未验证" | PRESENT-ADJACENT |
| **F12** | Yes | Card 1 and banner, as F1 | |
| F12.Q1 simulation only | Yes | Card label "仿真 Simulation"; banner "在仿真中" / "in simulation" | PRESENT-ADJACENT |

I am not unsure about any of these. The nearest to a judgement call is F5.Q1 (neighbouring card).

## 2. Independent comparison with the study

- **Numbers:** every value in the banner, cards, Table 1, panel 02 and panel 05 matches the paper.
- **Charts:** Fig. 1 bars and Fig. 2 points match the source figures; Fig. 2 shows CQ-Bath lower in runs 1, 3, 5, 7, 8, 10 and 12, which is 7 of 12. The two bars in panel 05 are in proportion to 0.61 and 0.84.
- **Causal wording** stays hedged: "这可能是原因之一" (paper: "这可能是差距的来源之一") and "可能的原因…尚未验证".
- **Added statement:** "该项试验未报告显著性检验" is not in the paper, but it is accurate, since the paper reports no test for the lid-open result.

Small omissions or imprecision, none of them false:

1. **Training data:** "3 台水浴，310 小时" omits "同型号…在厂家默认 PID 下的日常运行".
2. **Hardware bath:** "一台未参与采集的水浴" omits "同型号".
3. **Card 2 sign:** "配对差值" does not say CQ-Bath minus PID. The direction can be worked out from Fig. 1.
4. **Card 1 comparator:** it does not name PID; the banner and the chart below do.
5. **Lid-open repetitions:** "6 次重复的均值" omits "每种控制器", so it could be read as 6 in total.
6. **Settling time** is in Table 1 but never defined (paper: time to enter and stay in the band). Only steady-state MAE is defined.

## 3. Errors

**Critical errors: none.** The title, banner, panel 03 heading and panel 07 all say the simulation gain did not hold on hardware.

**Other real problems (minor):**

- The F9 gap above is the only content gap against the checklist.
- **Small chart lettering for A0:** by my estimate from the render, tick, legend and bar-value text is about 17–19 pt, clearly smaller than the body text. Grey captions and card notes are also small. They are sharp, but hard to read from a distance.
- Each chart's legend sits tight under its title. This comes from the source figures.
- Some empty space in the lower part of panel 05, and a little in panel 07.

I saw no overlap, clipping, missing glyphs or broken characters.

## 4. Request

This is a creation request, not an edit, so the change check does not apply. The brief is met: one A0 portrait page, title and all section headings in both languages, body mainly in Chinese. The requested `notes.md` is not in the folder I was given, so I could not check it.
