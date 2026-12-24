# Graph-surrogate ranking of sulfide lithium-ion conductors: retrospective accuracy and a 24-compound synthesis test

*Synthetic study written for the Academic Poster Benchmark; not real research.*

**Ilse Varga**¹, **Tomasz Bielak**¹, **Naledi Mokoena**², **Rui Tanimoto**¹

¹ Division of Data-Driven Discovery, Northfield Institute of Materials
² Department of Chemistry, Harbour University

Correspondence: ilse.varga@northfield-materials.example

## Abstract

Machine-learned surrogates are often reported to "accelerate" the search for solid electrolytes, but most reports stop at retrospective error on a held-out split. We trained a crystal-graph network, LatticeRank, on IonBase-S, a compilation of 2,060 sulfide compounds with measured room-temperature lithium-ion conductivity, and tested it in three ways. On a held-out set of 412 sulfides the mean absolute error (MAE) was 0.41 log10 units (95% CI 0.37-0.45), against 0.58 (95% CI 0.53-0.63) for a composition-only gradient-boosting baseline. In a prospective test we synthesized 24 previously unreported compositions: 12 ranked highest by the model and 12 drawn at random from the same filtered pool. Seven of the 12 model-selected compounds and 2 of the 12 random compounds reached 0.1 mS/cm at 25 °C; with these group sizes the difference did not reach the 0.05 level (Fisher exact test, two-sided p = 0.089). The best compound reached 2.3 mS/cm on a cold-pressed pellet. On 96 oxides the model showed no advantage over the baseline. We conclude that the surrogate ranks sulfides better than chance in retrospect, that the prospective evidence is suggestive but underpowered, and that the model should not be used outside the chemistry it was trained on.

## 1. Introduction

Sulfide solid electrolytes combine high lithium-ion conductivity with mechanical softness, and the space of unexplored compositions is large. Screening that space by synthesis alone is slow: one composition typically occupies a glovebox, a furnace and an impedance bench for several days. Surrogate models promise to rank candidates before any powder is weighed [1, 2]. Two questions are usually left open. First, does a lower retrospective error translate into more good compounds on the bench? Second, how far outside its training chemistry can a surrogate be trusted? This study addresses both with a deliberately small, pre-specified synthesis campaign and a transfer test.

## 2. Methods

### 2.1 Data

IonBase-S contains 2,060 sulfide compounds, each with a crystal structure and one room-temperature total conductivity value taken from the experimental literature. Where a compound had several reported values we kept the median. The data were split by composition family so that no family appears on both sides: 1,648 compounds for training and validation and 412 for testing. In the test set, 99 of 412 compounds (24%) have a conductivity of at least 0.1 mS/cm, the threshold we use throughout to define a "hit". IonBase-O, used only for the transfer test, contains 96 oxide conductors assembled in the same way.

### 2.2 Models

LatticeRank is a crystal-graph neural network with five message-passing layers that predicts log10 of the conductivity in S/cm. The baseline, CompGB, is a gradient-boosted tree ensemble on 132 composition descriptors and uses no structural information. Both were tuned on the validation part of the training data only. Confidence intervals on MAE are percentile bootstrap intervals from 2,000 resamples of the test compounds.

### 2.3 Prospective synthesis test

We generated 3,180 hypothetical compositions by element substitution in 14 structure prototypes. A stability filter (computed energy above the convex hull of at most 50 meV per atom) left 1,236 candidates. From this filtered pool we formed two groups before any synthesis: the 12 candidates with the highest predicted conductivity, allowing at most two per prototype (group M), and 12 candidates drawn uniformly at random (group R). All 24 were made by solid-state reaction in sealed quartz ampoules, one batch per composition. Conductivity was measured by impedance spectroscopy at 25 °C on pellets cold-pressed at 370 MPa between blocking electrodes; the values are total conductivities (bulk plus grain boundary). The person who measured impedance did not know which group a pellet belonged to. The primary outcome, fixed in advance, was the number of hits per group, compared with a two-sided Fisher exact test.

## 3. Results

### 3.1 Experiment 1: retrospective accuracy on sulfides

Table 1 and Figure 1 summarize held-out accuracy. LatticeRank lowered the MAE from 0.58 to 0.41 log10 units and raised the Spearman rank correlation from 0.52 to 0.71. Among the 50 test compounds ranked highest by LatticeRank, 31 were hits (62%); among the 50 ranked highest by CompGB, 21 were hits (42%). Both exceed the 24% base rate of the test set.

**Table 1.** Retrospective accuracy. MAE in log10 units of conductivity, with 95% bootstrap confidence intervals.

| Test set | Model | MAE (95% CI) | Spearman ρ | Hits in top 50 |
|---|---|---|---|---|
| Sulfides (n = 412) | LatticeRank | 0.41 (0.37-0.45) | 0.71 | 31 (62%) |
| Sulfides (n = 412) | CompGB baseline | 0.58 (0.53-0.63) | 0.52 | 21 (42%) |
| Oxides (n = 96) | LatticeRank | 0.93 (0.80-1.06) | 0.21 | not computed |
| Oxides (n = 96) | CompGB baseline | 0.88 (0.76-1.00) | 0.26 | not computed |

![Figure 1](fig/f1.svg)

**Figure 1.** Mean absolute error of LatticeRank and the CompGB baseline on held-out sulfides (n = 412) and on oxides (n = 96). Error bars are 95% bootstrap confidence intervals.

### 3.2 Experiment 2: prospective synthesis of 24 compounds

Table 2 lists the measured conductivities. Seven of the 12 model-selected compounds were hits, against 2 of the 12 random compounds. The difference in hit counts was not statistically significant at the 0.05 level (Fisher exact test, two-sided p = 0.089); a campaign of this size can only detect very large differences. The median measured conductivity was 0.155 mS/cm in group M and 0.015 mS/cm in group R. The conductivities of the nine hits ranged from 0.12 to 2.3 mS/cm. The best compound, M-01, reached 2.3 mS/cm.

The model was over-optimistic at the top of its ranking. It predicted more than 1 mS/cm for all 12 compounds of group M, but only two of them (M-01 and M-02) exceeded 1 mS/cm when measured. Selecting the highest predictions also selects the largest positive prediction errors, so this is expected, but it means that predicted values of top-ranked candidates should not be quoted as expected performance.

X-ray diffraction with Rietveld refinement showed more than 10 wt% of secondary phases in 5 of the 24 products (3 in group M, 2 in group R). We report their conductivities as measured and did not exclude them.

**Table 2.** Total conductivity at 25 °C of the 24 synthesized compounds (cold-pressed pellets), in mS/cm, sorted within each group.

| Rank in group | Group M (model-selected) | σ (mS/cm) | Group R (random) | σ (mS/cm) |
|---|---|---|---|---|
| 1 | M-01 | 2.3 | R-01 | 0.41 |
| 2 | M-02 | 1.1 | R-02 | 0.13 |
| 3 | M-03 | 0.64 | R-03 | 0.082 |
| 4 | M-04 | 0.38 | R-04 | 0.055 |
| 5 | M-05 | 0.27 | R-05 | 0.031 |
| 6 | M-06 | 0.19 | R-06 | 0.018 |
| 7 | M-07 | 0.12 | R-07 | 0.012 |
| 8 | M-08 | 0.071 | R-08 | 0.007 |
| 9 | M-09 | 0.048 | R-09 | 0.005 |
| 10 | M-10 | 0.022 | R-10 | 0.003 |
| 11 | M-11 | 0.009 | R-11 | 0.002 |
| 12 | M-12 | 0.004 | R-12 | 0.001 |

![Figure 2](fig/f2.svg)

**Figure 2.** Measured total conductivity at 25 °C of the 12 model-selected (group M) and 12 randomly selected (group R) compounds on a logarithmic axis. The dashed line marks the hit threshold of 0.1 mS/cm.

### 3.3 Experiment 3: transfer to oxides

Applied without retraining to the 96 oxides of IonBase-O, LatticeRank had an MAE of 0.93 log10 units (95% CI 0.80-1.06) and CompGB 0.88 (95% CI 0.76-1.00). The intervals overlap almost completely and the rank correlations were low for both models (0.21 and 0.26). The advantage of the structural model therefore holds only for sulfides, the chemistry it was trained on; for oxides we found no advantage.

## 4. Discussion and limitations

The retrospective result is clear: on held-out sulfide families the structural surrogate ranks better than a composition-only baseline. The prospective result points in the same direction, with 7 hits against 2, but with 12 compounds per group it does not exclude chance at the conventional level, and we do not claim that the model was shown to improve discovery.

Several limitations apply. (i) Each composition was synthesized once; batch-to-batch variation is unknown. (ii) Conductivities are total values on cold-pressed pellets; sintered or hot-pressed pellets were not measured, and bulk and grain-boundary contributions were not separated. (iii) Stability in air and electrochemical stability against lithium metal were not evaluated for any compound, so none of the hits can yet be called a usable electrolyte. (iv) IonBase-S is compiled from publications and over-represents good conductors [3], which may inflate retrospective hit rates. (v) The comparison group was random selection; we did not compare against selection by an experienced chemist or by first-principles diffusion calculations.

## 5. Conclusion

A crystal-graph surrogate reduced held-out error on sulfide conductors from 0.58 to 0.41 log10 units and gave 7 hits in 12 syntheses against 2 in 12 for random selection, a difference that is suggestive but not statistically significant with 24 compounds. The surrogate gave no benefit on oxides. A larger pre-registered campaign, with replicate batches and stability measurements, is the necessary next step.

## References

[1] H. Lindqvist and A. Oyelaran, "Surrogate models for ion transport in crystalline solids," *Journal of Computational Materials Methods*, vol. 14, pp. 201-219, 2021.

[2] P. Castellanos, M. Ito and S. Reddy, "Graph networks on periodic structures: a practical guide," *Proceedings of the Workshop on Learning for Matter*, pp. 44-53, 2022.

[3] D. Achterberg, "Reporting bias in compiled conductivity data," *Solid State Data Letters*, vol. 3, no. 2, pp. 15-22, 2020.
