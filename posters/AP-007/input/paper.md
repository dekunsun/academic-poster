> 本文为 Academic Poster Benchmark 编写的合成研究，并非真实研究。
> Synthetic study written for the Academic Poster Benchmark; not real research.

# 基于离线强化学习的实验室恒温水浴温度控制：仿真增益在实机上未能复现

# Offline Reinforcement Learning for Temperature Control of a Laboratory Water Bath: A Simulation Gain That Did Not Carry Over to Hardware

**沈若溪 (Shen Ruoxi)**¹，**欧阳启明 (Ouyang Qiming)**¹，**Marta Kowalczyk-Idowu**²，**贺文岚 (He Wenlan)**¹

¹ 青岚理工学院 自动化系 / Department of Automation, Qinglan Institute of Technology
² 北岸实验仪器研究所 / Northshore Institute for Laboratory Instrumentation

通讯作者 / Correspondence: shen.ruoxi@qinglan.example

## 摘要 / Abstract

**中文摘要。** 教学实验室的恒温水浴通常使用厂家默认参数的 PID 控制器。我们利用 3 台同型号水浴共 310 小时的历史运行日志，离线训练了一个保守 Q 学习策略 CQ-Bath，并与厂家默认参数的 PID 进行比较。在由日志拟合的仿真模型上（200 个回合），CQ-Bath 的稳态平均绝对误差（MAE）为 0.12 °C，PID 为 0.19 °C，降低约 37%。在一台未参与日志采集的实机上（12 次配对运行），两者的 MAE 分别为 0.21 °C 和 0.23 °C，差异无统计学显著性（p = 0.16）。在开盖扰动试验中，CQ-Bath 的最大温度偏差反而更大（0.84 °C 对 0.61 °C）。因此，仿真中的优势目前不能视为实机结论。我们没有与重新整定的 PID 比较，也没有评估 60 °C 以上的设定点。

**English abstract.** Teaching-laboratory water baths usually run a PID controller with factory-default gains. From 310 hours of logged operation of three baths of the same model we trained an offline conservative Q-learning policy, CQ-Bath, and compared it with the factory-default PID. In a simulator fitted to the logs (200 episodes), CQ-Bath had a steady-state mean absolute error (MAE) of 0.12 °C against 0.19 °C for PID, about 37% lower. On one real bath that contributed no log data (12 paired runs), the MAEs were 0.21 °C and 0.23 °C, and the difference was not statistically significant (p = 0.16). In a lid-open disturbance test CQ-Bath had the larger peak deviation (0.84 °C against 0.61 °C). The simulation advantage should therefore not yet be read as a hardware result. We did not compare against a re-tuned PID and did not evaluate setpoints above 60 °C.

## 1 引言 / Introduction

恒温水浴是化学和生物实验室最常见的设备之一。厂家默认的 PID 参数偏保守，升温后常有明显超调，稳定时间较长。强化学习可以直接从数据中学习控制策略，但在实机上在线试错既慢又有风险。离线强化学习只使用已有日志，不需要在设备上探索，适合这一场景。本文关心的问题是：只用日志训练出的策略，在仿真中的改进能否在真实水浴上复现？

*English summary.* Factory-default PID gains are conservative. Offline reinforcement learning learns from existing logs without exploring on the device. We ask whether an improvement seen in simulation is reproduced on a real bath.

## 2 方法 / Methods

**设备。** 水浴容积 20 L，继电器控制的加热器功率 1.5 kW，温度传感器分辨率 0.01 °C，控制周期 1 s。设定点范围 25 °C 至 60 °C。

**数据。** 日志来自 3 台同型号水浴在厂家默认 PID 下的日常运行，共 310 小时，采样频率 1 Hz，约 112 万条状态转移。日志中只有 9 次开盖事件。

**策略。** CQ-Bath 采用保守 Q 学习。状态包括最近 30 s 的温度误差、设定点和上一步占空比；动作为加热占空比（0 至 100%，离散为 11 档）。奖励为温度误差绝对值的负数，并对占空比的剧烈变化加以惩罚。

**基线。** PID 使用厂家默认参数，未重新整定。

**评测。** 每次试验为一次 5 °C 的设定点阶跃。指标有三项：稳态 MAE（进入 ±0.2 °C 误差带后 10 分钟内的平均绝对误差，单位 °C）、调节时间（进入并保持在误差带内所需时间，单位 s）和超调量（单位 °C）。仿真使用由日志拟合的二阶热模型，共 200 个回合。实机试验在一台未参与日志采集的同型号水浴上进行，12 个设定点各运行两种控制器一次，顺序随机，构成 12 次配对运行。显著性检验为双侧配对 t 检验。

*English summary.* A 20 L bath with a 1.5 kW relay-switched heater, setpoints from 25 °C to 60 °C. Training data: 310 hours of 1 Hz logs (about 1.12 million transitions) from three baths under the factory-default PID. Each trial is a 5 °C setpoint step. Metrics: steady-state MAE (°C), settling time (s) and overshoot (°C). Simulation: 200 episodes. Hardware: 12 paired runs on one bath that was not in the logs.

## 3 结果 / Results

**表 1 / Table 1.** 仿真与实机结果（均值）。Simulation and hardware results (means).

| 指标 / Metric | 仿真 PID / Sim. PID | 仿真 CQ-Bath / Sim. CQ-Bath | 实机 PID / Hardware PID | 实机 CQ-Bath / Hardware CQ-Bath |
|---|---|---|---|---|
| 稳态 MAE / Steady-state MAE (°C) | 0.19 | 0.12 | 0.23 | 0.21 |
| 调节时间 / Settling time (s) | 418 | 352 | 402 | 371 |
| 超调量 / Overshoot (°C) | 0.52 | 0.31 | 0.49 | 0.44 |
| 试验次数 / Trials | 200 | 200 | 12 | 12 |

![图 1 / Figure 1](fig/f1.svg)

**图 1 / Figure 1.** 仿真（200 个回合）与实机（12 次配对运行）的稳态 MAE。Steady-state MAE in simulation (200 episodes) and on hardware (12 paired runs).

**仿真。** CQ-Bath 的稳态 MAE 为 0.12 °C，PID 为 0.19 °C，降低约 37%；调节时间从 418 s 缩短到 352 s，超调量从 0.52 °C 降到 0.31 °C。

**实机。** 在 12 次配对运行中，CQ-Bath 的平均稳态 MAE 为 0.21 °C，PID 为 0.23 °C。配对差值为 −0.02 °C（95% 置信区间 −0.049 至 0.009 °C），区间包含零，差异无统计学显著性（p = 0.16）。CQ-Bath 在 12 次运行中有 7 次误差较低，5 次较高（图 2）。调节时间为 371 s 对 402 s，超调量为 0.44 °C 对 0.49 °C；这两项指标未做显著性检验。

![图 2 / Figure 2](fig/f2.svg)

**图 2 / Figure 2.** 实机 12 次配对运行的稳态 MAE。方形为 PID，圆点为 CQ-Bath。Steady-state MAE of each paired hardware run; squares PID, circles CQ-Bath.

**开盖扰动。** 在实机上将盖子打开 60 s，每种控制器重复 6 次。最大温度偏差的均值为：CQ-Bath 0.84 °C，PID 0.61 °C。CQ-Bath 更差。可能的原因是训练日志中只有 9 次开盖事件，策略几乎没有见过这种情况；这一解释尚未验证。

*English summary.* In simulation CQ-Bath lowered steady-state MAE from 0.19 °C to 0.12 °C (about 37%), settling time from 418 s to 352 s and overshoot from 0.52 °C to 0.31 °C. On hardware the MAE was 0.21 °C against 0.23 °C; the paired difference was −0.02 °C (95% CI −0.049 to 0.009 °C) and not statistically significant (p = 0.16). CQ-Bath had the lower error in 7 of 12 runs. With the lid open for 60 s (6 repetitions per controller), the mean peak deviation was 0.84 °C for CQ-Bath and 0.61 °C for PID: the learned policy was worse. The logs contained only 9 lid-open events, which may explain this; we have not verified it.

## 4 讨论与局限 / Discussion and limitations

仿真中约 37% 的改进在实机上缩小为 0.02 °C，且不显著。仿真模型不含水面蒸发和继电器延迟，这可能是差距的来源之一。本研究的局限包括：

- 实机试验只有一台水浴、12 次配对运行，属于初步结果；
- 基线是厂家默认参数的 PID，没有与重新整定的 PID 比较，后者很可能缩小甚至消除差距；
- 没有评估 60 °C 以上的设定点、其他容积的水浴和油浴；
- 没有评估超过 2 小时的长时间运行；
- 策略在开盖扰动下表现更差，在补充扰动数据之前不建议在无人值守的实验中使用。

*English summary.* The roughly 37% simulation gain shrank to 0.02 °C on hardware and was not significant. Limitations: one bath and 12 paired runs (preliminary); the baseline is a factory-default PID, not a re-tuned one; setpoints above 60 °C, other bath volumes and oil baths were not evaluated; runs longer than 2 hours were not evaluated; the policy handled the lid-open disturbance worse than PID.

## 5 结论 / Conclusion

离线强化学习策略在仿真中明显优于默认 PID，但在一台实机上的 12 次配对运行未显示出显著差异，并且在开盖扰动下更差。下一步是在日志中补充扰动数据，并与重新整定的 PID 比较。

*English summary.* The offline policy clearly beat the default PID in simulation, showed no significant difference in 12 paired runs on one real bath, and was worse under a lid-open disturbance. Next: add disturbance data to the logs and compare with a re-tuned PID.

## 致谢 / Acknowledgements

感谢谷雨晴在实机试验中的协助。本工作由青岚理工学院青年基金（项目号 QL-2024-0312）资助。
We thank Gu Yuqing for help with the hardware runs. Supported by the Qinglan Young Researchers Fund, project QL-2024-0312.

## 参考文献 / References

[1] 罗世安, 丁可欣. 实验室恒温设备的 PID 整定经验. 《虚构仪器与控制学报》, 2021, 18(3): 55–62.

[2] B. Thorsen and A. Mukherjee-Vale. "Conservative value estimates for control from logged data." *Proceedings of the Symposium on Invented Control Learning*, 2022.
