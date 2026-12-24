# 面向民国铅印地方志的微调文字识别：212 页留出测试上的字符错误率评估

# Fine-tuned OCR for Republican-era letterpress local gazetteers: character error rate on 212 held-out pages

*本文为 Academic Poster Benchmark 编写的合成研究，并非真实研究。*
*Synthetic study written for the Academic Poster Benchmark; not real research.*

**沈若溪 (Shen Ruoxi)**¹，**欧阳靖 (Ouyang Jing)**¹，**塔娜·乌兰 (Tana Ulan)**²，**Mirela Kovanic**³

¹ 云岫大学数字人文研究中心 (Centre for Digital Humanities, Yunxiu University)
² 澄澜古籍保护研究所 (Chenglan Institute for Rare Book Conservation)
³ Department of Information Studies, Eastmere University

## 摘要 / Abstract

**摘要。** 民国时期铅印地方志竖排、无标点、异体字多，通用文字识别引擎在这类文献上错误较多。我们用 1,480 页双人录入的转写文本微调了一个识别模型（FangzhiOCR），并在来自 6 卷地方志的 212 页留出页面上评估。页面级字符错误率（CER）的中位数为 0.46%，低于 0.5%，但 212 页中有 7 页超过 2%；通用引擎 GenOCR 在同一批页面上的中位数为 2.9%。各卷的中位数在 0.31% 至 0.88% 之间，未参与训练的两部方志（第 5、6 卷）最高。异体字的错误率为 6.4%，远高于整体水平。手写批注、表格与地图页面未评估。

**Abstract.** Republican-era letterpress gazetteers are set vertically, without punctuation and with many variant characters, and general-purpose OCR engines make many errors on them. We fine-tuned a recognition model (FangzhiOCR) on 1,480 double-keyed pages and evaluated it on 212 held-out pages from 6 volumes. The median page-level character error rate (CER) was 0.46%, below 0.5%, although 7 of 212 pages exceeded 2%; the general-purpose engine GenOCR had a median of 2.9% on the same pages. Per-volume medians ranged from 0.31% to 0.88% and were highest for the two gazetteers that contributed no training pages. The error rate on variant characters was 6.4%. Handwritten marginalia, tables and maps were not evaluated.

## 1 引言 / Introduction

地方志是研究区域社会史、物产与灾害记录的基本史料。把馆藏扫描件转换为可检索全文，是数字人文项目的第一步，也是最费人工的一步 [1]。通用引擎主要用现代横排印刷体训练，面对竖排、旧字形和油墨洇透的版面时，错误集中出现在异体字和栏序判断上 [2]。本文回答三个问题：微调能把错误率降到多低；这一水平在没有参与训练的方志上是否保持；剩余错误集中在哪里。

## 2 数据与方法 / Data and Methods

**训练数据。** 取自 4 部方志的 1,480 页，由两名录入员独立转写，不一致处由第三人裁定。裁定前两份转写的字符不一致率为 0.12%，这大致是本数据集上错误率测量的下限。

**测试数据。** 212 页留出页面，共 131,864 个字符，分属 6 卷：第 1 至 4 卷与训练数据出自相同的 4 部方志（页面不重叠），第 5、6 卷出自另外两部未参与训练的方志。测试集只包含竖排正文页面；含表格或地图的页面在抽样前已排除，页面上的手写批注不计入参考文本。

**模型与基线。** FangzhiOCR 在一个公开的行识别模型上微调，版面分析沿用原模型。基线 GenOCR 是未经微调的通用引擎，使用其默认的繁体中文竖排设置。

**指标。** 每页的 CER 为识别结果与参考文本之间的编辑距离除以参考文本字符数，计算前统一全角与半角标点。我们报告页面级 CER 的中位数，并同时报告均值和超过 2% 的页数，因为少数版面失败的页面会显著拉高均值。

## 3 结果 / Results

**整体。** FangzhiOCR 页面级 CER 的中位数为 0.46%，均值为 0.71%。212 页中有 114 页（53.8%）的 CER 低于 0.5%，有 7 页超过 2%，最差的一页为 11.8%（图 2）。GenOCR 在同一批页面上的中位数为 2.9%。

**分卷。** 表 1 与图 1 给出各卷结果。FangzhiOCR 各卷的中位数在 0.31% 至 0.88% 之间。出自训练方志的第 1 至 4 卷为 0.31% 至 0.52%；未参与训练的第 5、6 卷分别为 0.61% 和 0.88%。超过 2% 的 7 页中有 4 页在第 6 卷，该卷铅字磨损、油墨洇透较重。

**表 1 / Table 1.** 各卷页面级 CER 中位数（%）。Per-volume median page-level CER (%).

| 卷 Volume | 是否参与训练 In training | 页数 Pages | FangzhiOCR | GenOCR | 超过 2% 的页数 Pages above 2% |
|---|---|---|---|---|---|
| 1 | 是 yes | 38 | 0.31 | 2.1 | 0 |
| 2 | 是 yes | 41 | 0.38 | 2.4 | 0 |
| 3 | 是 yes | 29 | 0.44 | 2.8 | 1 |
| 4 | 是 yes | 36 | 0.52 | 3.3 | 1 |
| 5 | 否 no | 33 | 0.61 | 3.6 | 1 |
| 6 | 否 no | 35 | 0.88 | 4.7 | 4 |
| 全部 All | | 212 | 0.46 | 2.9 | 7 |

![图 1 / Figure 1](fig/f1.svg)

**图 1 / Figure 1.** 各卷页面级 CER 中位数：FangzhiOCR 与通用引擎 GenOCR。Per-volume median page-level CER for FangzhiOCR and the general-purpose engine GenOCR.

![图 2 / Figure 2](fig/f2.svg)

**图 2 / Figure 2.** FangzhiOCR 在 212 页上的页面级 CER 分布。Distribution of page-level CER over the 212 test pages (FangzhiOCR).

**错误集中在哪里。** 超过 2% 的 7 页中，3 页是栏序判断错误（整栏文字顺序颠倒，包括最差的 11.8% 一页），4 页是铅字磨损或洇透。测试集中共有 1,150 个异体字字符，其中 74 个识别错误，错误率为 6.4%。

## 4 局限 / Limitations

第一，中位数低于 0.5% 不等于每一页都低于 0.5%：约 3% 的页面错误率超过 2%，需要人工复核。第二，未参与训练的方志只有两部，错误率较高，结论能否推广到其他印刷机构的版本尚不清楚。第三，手写批注、表格和地图页面未评估，横排版面也未评估。第四，异体字错误率仍然较高，而异体字往往正是人名、地名检索的关键。第五，本文只评估字符识别，未评估自动标点。

## 5 English summary

We fine-tuned an OCR model on 1,480 double-keyed pages from 4 gazetteers and tested it on 212 held-out pages (131,864 characters) from 6 volumes. The median page-level CER was 0.46% and the mean 0.71%; 114 of 212 pages (53.8%) were below 0.5% and 7 pages exceeded 2%, the worst reaching 11.8%. The general-purpose baseline GenOCR had a median of 2.9% on the same pages. Per-volume medians ranged from 0.31% to 0.88%: 0.31% to 0.52% for the four volumes from gazetteers seen in training and 0.61% and 0.88% for the two volumes from unseen gazetteers. Of the 7 pages above 2%, 3 were column-order failures and 4 had worn type or bleed-through. On 1,150 variant-character tokens the error rate was 6.4% (74 errors). The test set contains vertical body text only: handwritten marginalia, tables, maps and horizontal layouts were not evaluated, and automatic punctuation was not evaluated. A median below 0.5% therefore does not mean that every page can be used without proofreading.

## 参考文献 / References

[1] 梁书衡，白露：《方志全文化的流程与成本》，《数字文献学刊》第 6 卷第 2 期，2021 年，第 33-47 页。

[2] R. Havel and Q. Mei, "Reading order in vertically typeset historical prints," *Notes on Document Analysis*, vol. 11, pp. 60-72, 2020.
