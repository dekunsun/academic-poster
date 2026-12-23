# 边缘滑动标记与长按菜单：平板电脑文本选择技术的被试内比较研究
# Edge-Slide Marking versus Long-Press Menus: A Within-Subject Comparison of Text Selection Techniques on Tablets

*本文为 Academic Poster Benchmark 编写的合成研究，并非真实研究。*
*Synthetic study written for the Academic Poster Benchmark; not real research.*

沈嘉怡（Shen Jiayi）¹，欧阳明哲（Ouyang Mingzhe）¹，Anjali Raghunathan²，郭晓彤（Guo Xiaotong）¹

¹ 青屿大学 人机交互实验室（Human–Computer Interaction Laboratory, Qingyu University）
² Interaction Design Group, Marrow Point Institute

通讯作者 Contact: shen.jiayi@qingyu.example

## 摘要 Abstract

**中文。** 在平板电脑上选择一段文本通常要先长按、再拖动两个很小的手柄，跨行选择时尤其费力。我们提出 SlideMark：手指从屏幕左边缘滑入即进入标记模式，沿行滑动即可选中文本。我们用被试内设计（24 名被试，共 2304 次试验）把它与系统默认的长按菜单作比较。对于超过两行的长选区，SlideMark 的完成时间中位数为 4.2 秒，长按菜单为 5.1 秒（p = 0.003）；对于不超过一行的短选区，两者没有显著差异（2.3 秒对 2.2 秒，p = 0.47）。错误率分别为 6.9% 和 8.3%，差异不显著（p = 0.21）。SUS 可用性得分的中位数为 77.5 对 70.0。被试均为右利手大学生，且只使用了一种 11 英寸平板，结论不能直接推广到其他人群和设备。

**English.** Selecting text on a tablet usually means a long press followed by dragging two small handles, which is laborious across lines. We present SlideMark: sliding a finger in from the left screen edge enters a marking mode, and sliding along the lines selects text. In a within-subject study (24 participants, 2304 trials) we compared it with the system's default long-press menu. For long selections of more than two lines, the median completion time was 4.2 s with SlideMark and 5.1 s with the long-press menu (p = 0.003). For short selections of at most one line there was no significant difference (2.3 s versus 2.2 s, p = 0.47). Error rates were 6.9% and 8.3%; the difference was not statistically significant (p = 0.21). Median SUS usability scores were 77.5 and 70.0. All participants were right-handed university students using one 11-inch tablet, so the findings may not transfer to other users or devices.

## 1 引言 Introduction

触屏上的文本选择是一个被长期讨论的问题：手指会遮挡目标，手柄很小，而且选区的起点和终点需要分两次精确定位[1]。已有工作尝试用压力、双指手势或键盘区域滑动来改进[2]，但这些方法要么依赖特殊硬件，要么与系统已有的手势冲突。SlideMark 只使用从屏幕边缘滑入这一动作，不需要额外硬件。本文回答两个问题：（1）SlideMark 是否比长按菜单更快？（2）它是否更容易出错？

## 2 方法 Method

**被试。** 共招募 24 名被试（女性 13 名，男性 11 名），年龄 19 至 31 岁，均为青屿大学在读学生，均为右利手，每天使用触屏设备。左利手用户未纳入本次实验。

**设备与任务。** 实验使用一台 11 英寸平板电脑。每次试验中，屏幕显示一段文章，其中一个目标片段以浅色底纹标出，被试需要尽快并准确地选中它。目标分为两类：短选区（不超过一行）和长选区（超过两行）。

**设计。** 采用被试内设计，自变量为选择技术（SlideMark、长按菜单）和选区长度（短、长）。每名被试在每种技术下完成 48 次试验（短、长各 24 次），技术顺序在被试间平衡。总试验数为 24 × 2 × 48 = 2304 次，每种技术 1152 次。整个实验在一次约 45 分钟的会话内完成，每种技术在正式试验前有 8 次练习。

**指标与分析。** 完成时间指从目标出现到确认选区的时间，单位为秒。若选区边界与目标不完全一致，则记为一次错误。实验结束后被试对两种技术分别填写 SUS 量表，并指出更偏好的技术。由于完成时间不服从正态分布，我们对每名被试的中位数使用 Wilcoxon 符号秩检验，显著性水平取 0.05。

## 3 结果 Results

表 1 汇总了主要结果。

**表 1 Table 1.** 两种技术的主要结果（n = 24）。Main results for the two techniques.

| 指标 Measure | SlideMark | 长按菜单 Long-press (baseline) | p |
|---|---|---|---|
| 长选区完成时间中位数（四分位距）Long selections, median time (IQR), s | 4.2 (3.6–5.0) | 5.1 (4.4–6.1) | 0.003 |
| 短选区完成时间中位数（四分位距）Short selections, median time (IQR), s | 2.3 (1.9–2.8) | 2.2 (1.9–2.7) | 0.47 |
| 错误率 Error rate | 6.9% (80/1152) | 8.3% (96/1152) | 0.21 |
| SUS 得分中位数 Median SUS score | 77.5 | 70.0 | 0.02 |
| 偏好人数 Preferred by | 17/24 | 7/24 | — |

**完成时间。** 如图 1 所示，SlideMark 的优势只出现在长选区：完成时间中位数为 4.2 秒，长按菜单为 5.1 秒，差异显著（p = 0.003）。在短选区上，SlideMark 为 2.3 秒，长按菜单为 2.2 秒，差异不显著（p = 0.47）；也就是说，选一个词或半行文字时，SlideMark 并不更快。

![图 1 Figure 1](fig/f1.svg)

**图 1 Figure 1.** 按选区长度和技术划分的完成时间中位数，误差线为四分位距。Median completion time by selection length and technique; error bars show interquartile ranges.

**错误率。** SlideMark 的 1152 次试验中有 80 次错误（6.9%），长按菜单有 96 次（8.3%），见图 2。按被试配对检验，这一差异不显著（p = 0.21）。因此我们不能说 SlideMark 减少了错误。

![图 2 Figure 2](fig/f2.svg)

**图 2 Figure 2.** 两种技术的错误率。Error rate of the two techniques.

**主观评价。** SUS 得分的中位数，SlideMark 为 77.5，长按菜单为 70.0（p = 0.02）；各被试的 SlideMark 得分在 45 到 95 之间，并非人人都给出高分。24 名被试中有 17 名更偏好 SlideMark，7 名更偏好长按菜单。偏好长按菜单的被试多次提到，从边缘滑入有时会误触发系统的返回手势；我们没有统计这种误触发的次数。

## 4 局限 Limitations

第一，被试都是右利手的年轻大学生。SlideMark 从左边缘滑入，对左利手用户可能不方便，但我们没有评估左利手用户。第二，实验只用了一种 11 英寸平板，没有在手机或其他尺寸的平板上测试。第三，每名被试只参加一次约 45 分钟的会话，我们没有评估长期使用后的学习效果，长按菜单是被试已经熟悉的技术，而 SlideMark 是新技术。第四，任务是在静止的文章中选中给定片段，没有包含真实的编辑流程。

## 5 结论 Conclusion

在本实验的条件下，SlideMark 缩短了长选区的选择时间，对短选区没有显著影响，错误率的差异也不显著。

## English summary of the body

**Method.** Twenty-four right-handed university students (aged 19 to 31) selected highlighted passages on one 11-inch tablet with both techniques in counterbalanced order: 48 trials per technique and participant, half short (at most one line) and half long (more than two lines), in a single session of about 45 minutes. Left-handed users were not included.

**Results.** SlideMark was faster only for long selections (median 4.2 s versus 5.1 s, p = 0.003); for short selections the difference was not significant (2.3 s versus 2.2 s, p = 0.47). Errors occurred in 80 of 1152 trials with SlideMark (6.9%) and 96 of 1152 with the long-press menu (8.3%), a difference that was not significant (p = 0.21). The median SUS score was 77.5 versus 70.0 (p = 0.02), with individual SlideMark scores between 45 and 95, and 17 of 24 participants preferred SlideMark. Accidental triggering of the system back gesture was mentioned by participants but not counted.

**Limitations.** One device size, right-handed young participants, a single session with no measure of long-term learning, and an artificial selection task.

## 致谢 Acknowledgements

感谢蒋思远协助招募被试。本研究由青屿大学青年科研基金资助（项目编号 QY-HCI-2025-07）。

## 参考文献 References

[1] 韩立群，Dorothea Albrecht. 触屏文本选择中的遮挡与精度问题. 《交互技术学报》, 2021, 15(2): 44–58.

[2] M. Okonkwo, 白雪莹. Pressure and two-finger gestures for mobile text selection. *Journal of Touch Interaction*, 2022, 8(1): 3–19.
