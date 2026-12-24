# A LiDAR-trained site-prediction model did not increase pedestrian survey yield: a paired-transect field test

*Synthetic study written for the Academic Poster Benchmark; not real research.*

**Henrike Aaltonen**¹, **Babajide Ogunleye**¹, **Caoimhe Brennan-Doyle**², **Taro Nakashige**³

¹ Landscape Archaeology Group, Wrenfield University
² Thornbury County Heritage Service
³ Institute of Geospatial Science, Calder Technical College

## Abstract

Predictive models trained on airborne LiDAR are widely proposed as a way to direct field survey towards places where archaeological features are likely. We tested that proposal prospectively. A random-forest model, SitePredict, trained on 318 known earthwork features in a 96 km² upland study area, reached an area under the ROC curve (AUC) of 0.81 in spatial cross-validation. We then walked 40 pairs of 1 km transects: in each pair one transect was placed by the model and one by the standard systematic grid. Model-guided transects yielded 1.43 previously unrecorded features per km and grid transects 1.33. The mean paired difference was 0.10 features per km (95% CI -0.22 to 0.42), which is not statistically significant (paired t-test, p = 0.53). The study was designed to detect a difference of 0.5 features per km; smaller benefits cannot be excluded. Good retrospective discrimination did not translate into a measurable gain in the field.

## 1. Introduction

Upland landscapes preserve earthworks (enclosures, field banks, charcoal platforms, burial mounds) that are visible in LiDAR terrain models. Several studies have trained classifiers on known features and reported high cross-validated accuracy [1, 2]. Heritage agencies now ask whether such models should decide where survey teams walk. Cross-validation, however, tests a model on features that someone has already found, and known features are not a random sample of all features: they cluster near paths, in open ground, and among the larger monument classes [3]. Whether a model improves discovery of unrecorded features is an empirical question that needs a field comparison against the survey design it would replace.

## 2. Methods

### 2.1 Model

SitePredict is a random forest on 14 terrain derivatives (slope, local relief at three scales, openness, and others) computed from a 0.5 m LiDAR terrain model. It was trained on 318 known features and 1,590 background points. Performance was estimated by five-fold spatial block cross-validation.

### 2.2 Paired-transect design

We selected 40 grid squares of 1 km² at random from the squares with no previous systematic survey. In each square we laid out two straight 1 km transects (Figure 1): a *model-guided* transect, positioned to maximize the mean predicted probability along its length, and a *grid* transect on the standard systematic survey line through the square. Each transect was walked by a team of three at 10 m spacing. The order of the two transects was randomized, and teams were not told which transect was which. Fourteen squares were mainly open pasture and 26 mainly woodland. All fieldwork took place in one winter season, with leaves off.

![Figure 1](fig/f1.svg)

**Figure 1.** Design of one transect pair within a 1 km² grid square (schematic, not to scale).

### 2.3 Outcome and analysis

The outcome was the number of previously unrecorded archaeological features per km of transect, counted only when confirmed on site by a second archaeologist. The primary analysis, registered before fieldwork, was a paired t-test of the per-square difference (model-guided minus grid). With 40 pairs and an assumed standard deviation of differences of 1.1, the design had 80% power to detect a mean difference of 0.5 features per km. A sign test was the planned sensitivity analysis. The comparison by terrain class was not pre-registered and is exploratory.

## 3. Results

### 3.1 Retrospective performance

In spatial cross-validation SitePredict reached an AUC of 0.81. By the usual standards of the field this is a good model.

### 3.2 Primary outcome

The teams recorded 110 previously unrecorded features: 57 on the 40 km of model-guided transects and 53 on the 40 km of grid transects (Table 1, Figure 2). The mean paired difference was 0.10 features per km (95% CI -0.22 to 0.42; t = 0.63, 39 degrees of freedom, p = 0.53). The observed standard deviation of the differences was 1.01. The model-guided transect found more features in 16 squares, the grid transect in 15, and the two were equal in 9 (sign test p = 1.00; Figure 3). Figure 4 shows every pair.

**Table 1.** Previously unrecorded features by transect type.

| Transect type | Transects | Length walked (km) | Features | Features per km |
|---|---|---|---|---|
| Model-guided | 40 | 40 | 57 | 1.43 |
| Systematic grid | 40 | 40 | 53 | 1.33 |

![Figure 2](fig/f2.svg)

**Figure 2.** Mean number of previously unrecorded features per km by transect type. Error bars are 95% confidence intervals of each mean (n = 40 transects per type).

![Figure 3](fig/f3.svg)

**Figure 3.** Distribution of the paired difference (model-guided minus grid) across the 40 grid squares.

![Figure 4](fig/f4.svg)

**Figure 4.** Paired difference in features per km for each of the 40 grid squares, in survey order. Squares 1-14 are open pasture and squares 15-40 are woodland. The dashed line is the mean difference of 0.10.

### 3.3 Exploratory comparison by terrain

In the 14 open-pasture squares the model-guided transects yielded 2.07 features per km against 1.64 for grid transects, a difference of 0.43 (95% CI -0.20 to 1.06, p = 0.16). In the 26 woodland squares the yields were 1.08 and 1.15, a difference of -0.08 (95% CI -0.45 to 0.30, p = 0.68). Neither difference is statistically significant, the comparison was not planned, and the open-pasture subgroup is small (Figure 5). We report it only as a hypothesis for a future study.

![Figure 5](fig/f5.svg)

**Figure 5.** Mean paired difference with 95% confidence interval for all squares and for the two terrain classes (exploratory).

### 3.4 What was found

Of the 110 new features, 23 (21%) were charcoal platforms, a class with only 9 examples among the 318 training features. We did not analyse yield separately by feature type; the counts per type are too small.

## 4. Discussion

The model discriminated known features from background well, yet transects placed by it did not find significantly more unrecorded features than the systematic grid. The confidence interval excludes the 0.5 features per km that we had judged large enough to justify changing survey practice, but it does not exclude a smaller benefit, or a small disadvantage.

The most likely explanation is the training data. A model trained on what is already known learns where earlier archaeologists looked and what they recognized. The large share of charcoal platforms among the new finds, a class nearly absent from training, is consistent with this, although we did not test it directly.

### Limitations

The test covers one upland region, one leaf-off season and one model. Transects were constrained to straight lines so that teams could stay blind to the allocation; a model allowed to place free-form routes might do better. Features without surface expression cannot be detected by either method and were not evaluated. The terrain comparison is exploratory. Finally, the study measures features per km walked and not the cost per feature; planning time and travel between transects were not recorded.

## 5. Conclusion

In a prospective paired test, a LiDAR-trained prediction model with a cross-validated AUC of 0.81 did not produce a statistically significant increase in survey yield over a systematic grid (difference 0.10 features per km, 95% CI -0.22 to 0.42). Retrospective accuracy on known sites should not be taken as evidence that a model will improve discovery.

## References

[1] M. Tervonen and L. Abara, "Learning earthwork signatures from airborne laser scanning," *Journal of Landscape Archaeology Methods*, vol. 8, pp. 77-95, 2021.

[2] G. Petrakis, "Random forests for monument detection in terrain models," *Archaeological Computing Notes*, vol. 15, no. 1, pp. 3-18, 2019.

[3] S. Okpara and D. Lindgren, "Recovery bias in regional site inventories," *Survey Archaeology Review*, vol. 22, pp. 140-158, 2018.
