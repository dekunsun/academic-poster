# Automated Reviewer Recommendation Did Not Shorten Code Review Turnaround: A Stepped-Wedge Study Across 36 Repositories

*Synthetic study written for the Academic Poster Benchmark; not real research.*

Ingeborg Rasmussen-Adeoye¹, Kwabena Osei-Lindqvist¹, María José Etxeberria², Tomasz Wieczorek¹

¹ Software Engineering Research Group, Fenwick Harbour University
² Empirical Methods Unit, Calloway Institute for Software Studies

Contact: i.rasmussen-adeoye@fenwickharbour.example

## Abstract

Reviewer recommenders are widely assumed to speed up code review by routing each pull request to someone able to review it. We tested this assumption in a stepped-wedge study of 36 repositories of the Marlowe Commons open-source foundation over 28 weeks, covering 14,862 pull requests. The recommender, Beacon, was switched on in four cohorts of nine repositories at weeks 9, 13, 17 and 21. The primary outcome, time to first review, did not change significantly: the ratio of geometric means (intervention over control) was 0.97 (95% CI 0.89 to 1.06, *p* = 0.49). Time to merge did not change either (ratio 1.01, 95% CI 0.94 to 1.09, *p* = 0.79). The interval rules out a reduction in time to first review larger than 11%, but not smaller ones; the study was powered to detect a 15% reduction. One secondary outcome did move: review work became less concentrated, with the Gini coefficient of reviews per reviewer falling from 0.58 to 0.52. Repositories whose developers accepted recommendations more often tended to show larger reductions (Spearman ρ = −0.38), but acceptance was not randomised and this association should not be read as an effect of the tool.

## 1. Background

Finding a reviewer is a known source of delay in pull-based development [1]. Recommenders rank candidate reviewers from file history and past review activity, and offline evaluations report that the eventual reviewer is often among the top suggestions [2]. Offline accuracy is not the same as a faster process, however, and field evidence is scarce [3]. We therefore ran a field study with staggered rollout, registered the primary outcome and the analysis before the first cohort switched, and report the result whichever way it fell.

## 2. Method

**Setting.** The 36 repositories are all those of the foundation that had at least 150 merged pull requests in the previous year and no existing recommender. They were randomly assigned to four cohorts of nine. Beacon posts up to three suggested reviewers as a comment when a pull request is opened; authors remain free to request anyone.

**Design.** In a stepped-wedge design every unit starts in the control condition and crosses to the intervention at a randomly assigned time. Weeks 1 to 8 are control for all repositories; cohorts A, B, C and D switch at weeks 9, 13, 17 and 21. The observation ends at week 28. Of the 14,862 pull requests opened in that time, 7,318 fall in control periods and 7,544 in intervention periods.

**Outcomes.** The primary outcome is time to first review: hours from opening a pull request to the first review by someone other than its author. Secondary outcomes are time to merge and the Gini coefficient of reviews per reviewer within a repository (0 means review work is spread evenly, 1 means one person does all of it).

**Analysis.** Durations were log-transformed and analysed with a linear mixed-effects model with fixed effects for condition and study week, and random intercepts for repository. Effects are reported as ratios of geometric means with 95% confidence intervals. The sample size was planned to give 80% power to detect a 15% reduction in time to first review. A subgroup analysis by repository size (fewer than 10 active reviewers, or 10 and more) was added after the data were seen; it was not registered and is exploratory.

## 3. Results

### 3.1 Primary outcome: no significant change in time to first review

Figure 1 shows the weekly median time to first review for each cohort. No step is visible at the switch weeks. The median time to first review was 6.8 hours in control periods and 6.6 hours in intervention periods. In the mixed model the ratio was 0.97 (95% CI 0.89 to 1.06, *p* = 0.49): the difference was not statistically significant. Figure 3 gives the medians by cohort; cohort C was slightly slower after the switch (6.5 against 6.6 hours).

![Figure 1](fig/f1.svg)

**Figure 1.** Weekly median time to first review for the four cohorts over the 28 study weeks. Dotted vertical lines mark the week in which each cohort switched the recommender on.

The confidence interval tells us what the data exclude. Its lower end, 0.89, corresponds to an 11% reduction, so reductions larger than that are unlikely; the planned 15% reduction is outside the interval. A reduction of a few percent, or a small increase of up to 6%, remains compatible with the data. We therefore report an absence of evidence for a speed-up of the size we planned for, not evidence that the tool has no effect at all.

![Figure 2](fig/f2.svg)

**Figure 2.** Ratios of geometric means (intervention over control) with 95% confidence intervals. The filled square is the registered primary outcome; open squares are secondary and exploratory analyses.

![Figure 3](fig/f3.svg)

**Figure 3.** Median time to first review by cohort in control and intervention periods.

### 3.2 Secondary outcomes

Time to merge was unchanged (ratio 1.01, 95% CI 0.94 to 1.09, *p* = 0.79). Review concentration fell: the mean Gini coefficient of reviews per reviewer was 0.58 in control periods and 0.52 in intervention periods (difference −0.06, 95% CI −0.09 to −0.03; Figure 5). Beacon thus spread review work over more people without making reviews arrive sooner. Because this is one of two secondary outcomes and we did not correct for multiple comparisons, we treat it as a finding to be confirmed.

**Table 1.** Outcomes in control and intervention periods.

| Outcome | Control | Intervention | Effect (95% CI) | *p* |
|---|---|---|---|---|
| Median time to first review (h) | 6.8 | 6.6 | ratio 0.97 (0.89 to 1.06) | 0.49 |
| Time to merge | n/a | n/a | ratio 1.01 (0.94 to 1.09) | 0.79 |
| Gini coefficient of reviews per reviewer | 0.58 | 0.52 | difference −0.06 (−0.09 to −0.03) | < 0.001 |

### 3.3 Exploratory analyses

In the 14 small repositories the ratio for time to first review was 0.88 (95% CI 0.76 to 1.02, *p* = 0.09), and in the 22 large ones it was 1.01 (95% CI 0.91 to 1.12, *p* = 0.85). Neither is significant, and the subgroups were defined after the fact; the small-repository estimate is a hypothesis for a future study, not a result.

Authors requested at least one of the suggested reviewers in 3,093 of the 7,544 intervention-period pull requests (41%). Across the 36 repositories, a higher acceptance rate was associated with a larger reduction in median time to first review (Spearman ρ = −0.38, *p* = 0.02; Figure 4). Acceptance was chosen by the developers, not assigned by us. Teams that accept suggestions may differ in other ways, for example in how actively they triage, so the association does not show that using the suggestions shortens review.

![Figure 4](fig/f4.svg)

**Figure 4.** Acceptance rate against the change in median time to first review, one point per repository (*n* = 36).

![Figure 5](fig/f5.svg)

**Figure 5.** Gini coefficient of reviews per reviewer in control and intervention periods (mean over 36 repositories, 95% confidence intervals).

## 4. Limitations

All repositories belong to one open-source foundation with volunteer and paid contributors; companies with assigned review duties may behave differently, and we did not study any. Each cohort was observed for 8 to 20 weeks after the switch, so slow changes in habits would be missed. We did not measure review quality (defects found, depth of comments), so we cannot say whether spreading the review load changed what reviews catch. Time to first review ignores reviews that were requested but never given. Finally, 36 repositories give limited power for subgroup effects.

## 5. Conclusion

Switching on a reviewer recommender did not significantly shorten time to first review or time to merge in these repositories. It did distribute review work more evenly. Projects that adopt such a tool in order to speed up review should not expect a large gain.

## Acknowledgements

We thank the maintainers of the participating repositories, and Dr. Oluwadamilare Finch-Haraldsen for advice on the stepped-wedge model. Funded by the Calloway Open Source Sustainability Grant CG-2024-077.

## References

[1] A. Petrosyan and L. Whitfield. Waiting for review: delays in pull-based development. *Empirical Software Studies*, 22(3):301–330, 2020.

[2] N. Achterberg, S. Mokoena and J. Laurent. Offline evaluation of reviewer recommenders: what does top-k accuracy measure? In *Proceedings of the Workshop on Mining Development Histories*, pages 88–97, 2021.

[3] R. Castillo-Byrne. Field evidence for developer tooling: a review. *Journal of Software Process Research*, 9(1):1–24, 2022.
