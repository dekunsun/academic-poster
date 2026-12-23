> Synthetic study written for the Academic Poster Benchmark; not real research.

# Curvature-Gated Warmup: Ending Learning-Rate Warmup When the Loss Curvature Settles

**Ilse Varga**¹, **Tomasz Okonkwo-Reyes**¹, **Min-seo Halvorsen**²

¹ Department of Computer Science, Larkmoor University
² Eastfold Institute for Computational Science

Correspondence: ilse.varga@larkmoor.example

## Abstract

Learning-rate warmup is usually a fixed number of steps chosen by a grid search. We propose Curvature-Gated Warmup (CGW), which raises the learning rate linearly and stops the ramp as soon as an online estimate of the largest Hessian eigenvalue has stopped falling. CGW has no warmup-length hyperparameter. On the TerraTiles-40 image-classification task with a 22 M-parameter vision transformer at batch size 1024, CGW reached a mean test top-1 accuracy of 82.2% over five seeds, against 81.6% for a linear warmup whose length was tuned by grid search; the paired difference was 0.6 percentage points (95% CI 0.31 to 0.89). The advantage depended on batch size: it was 1.4 points at batch size 2048 and absent at batch sizes 128 and 256. On a 38 M-parameter language model the two methods were not distinguishable (validation loss 2.413 against 2.417, p = 0.42). CGW therefore removes one grid search rather than improving accuracy in general. We did not test models above 38 M parameters or optimisers other than AdamW.

## 1. Introduction

Adaptive optimisers such as AdamW are unstable in the first steps of training, when the second-moment estimate is noisy and the loss surface is sharp. The usual remedy is a warmup: the learning rate is ramped from near zero to its peak over a fixed number of steps [1, 2]. The number of steps is a hyperparameter. Too short a warmup risks divergence; too long a warmup wastes steps at a small learning rate. In practice the length is found by a grid search that multiplies the cost of every other search.

Earlier work has related the need for warmup to the sharpness of the loss early in training [3]: the largest eigenvalue of the Hessian, which we write λ_max, is large at initialisation, falls quickly, and then changes slowly. This suggests a stopping rule. If the ramp continues only while λ_max is still falling, the warmup length adapts to the model, the data and the batch size without a search.

This paper makes that rule concrete (Section 2) and asks three questions: does it match a tuned linear warmup (Experiment 1), where does any difference come from (Experiment 2), and does it carry over to a different modality (Experiment 3).

## 2. Method

**Curvature estimate.** Every 50 optimisation steps we estimate λ_max with 8 iterations of power iteration, using Hessian-vector products computed on 64 examples drawn from the current mini-batch. We smooth the estimates with an exponential moving average with coefficient 0.8.

**Gate.** The learning rate rises linearly at a slope that would reach the peak value after 4,000 steps. After each estimate we compare the smoothed λ_max with its value four estimates (200 steps) earlier. When the relative decrease is below 2% on two consecutive checks, the gate closes: the learning rate jumps to the peak value and the cosine decay schedule begins. If the gate has not closed after 4,000 steps the ramp simply ends there. The two thresholds (2%, two consecutive checks) were fixed on a pilot run with a different dataset and were not tuned afterwards.

**Cost.** One estimate needs 8 Hessian-vector products on 64 examples, which at batch size 1024 costs roughly as much as one to two ordinary training steps. The estimates are made only until the gate closes.

## 3. Experimental setup

**TerraTiles-40** is a synthetic land-cover benchmark that we generated for this study: 140,000 colour tiles of 64 × 64 pixels in 40 classes, split into 120,000 training, 10,000 validation and 10,000 test tiles. The model is a vision transformer with 22 M parameters and a patch size of 8. Training runs for 90 epochs with AdamW, weight decay 0.05 and a cosine schedule. At batch size 1024 this is 10,620 steps.

**Baselines.** (a) No warmup: the peak learning rate is used from the first step. (b) Linear warmup (tuned): the warmup length was selected from {500, 1000, 2000, 4000} steps by validation accuracy, separately for each batch size; at batch size 1024 the selected length was 2,000 steps. The peak learning rate was tuned once for the linear-warmup baseline at each batch size and then reused unchanged for CGW and for the no-warmup runs. This favours the baseline.

**LabNotes-LM** is a synthetic corpus of 210 M tokens of procedurally generated laboratory-notebook text. The language model is a 38 M-parameter decoder-only transformer trained for 60,000 steps at a batch size of 256 sequences.

All reported accuracies are test top-1 accuracy at the final checkpoint; we do not select checkpoints on the test set. Seeds change the initialisation and the data order. Significance tests are two-sided paired t-tests over seeds.

## 4. Results

### 4.1 Experiment 1: accuracy at batch size 1024

Table 1 and Figure 1 give the results for five seeds. CGW reached a mean test accuracy of 82.2%, with individual seeds between 81.7% and 82.6%. The tuned linear warmup reached 81.6% (81.2% to 82.0%). The paired difference was 0.6 percentage points (95% CI 0.31 to 0.89; t(4) = 5.72, p = 0.005). CGW was ahead on every one of the five seeds, but by as little as 0.2 points on one of them.

Training without warmup was much worse and much less stable: the mean was 76.1%, and the seeds ranged from 68.9% to 80.0%.

**Table 1.** Test top-1 accuracy (%) on TerraTiles-40 at batch size 1024.

| Method | Seed 1 | Seed 2 | Seed 3 | Seed 4 | Seed 5 | Mean | SD |
|---|---|---|---|---|---|---|---|
| No warmup | 74.3 | 79.8 | 68.9 | 77.5 | 80.0 | 76.1 | 4.64 |
| Linear warmup (tuned, 2,000 steps) | 81.2 | 82.0 | 81.6 | 81.5 | 81.7 | 81.6 | 0.29 |
| CGW (ours) | 81.9 | 82.6 | 82.3 | 81.7 | 82.5 | 82.2 | 0.39 |

![Figure 1](fig/f1.svg)

**Figure 1.** Test top-1 accuracy on TerraTiles-40 at batch size 1024. Bars are means over five seeds; circles are individual seeds.

The gate closed after a median of 1,450 steps (range 1,300 to 1,700 across the five seeds), which is shorter than the 2,000 steps selected by the grid search. The curvature estimates added 3.1% to the wall-clock time of the warmup phase. Because the warmup phase is about 14% of the run, this is about 0.4% of the total training time. For comparison, the grid search over four warmup lengths that CGW replaces costs three additional full training runs.

### 4.2 Experiment 2: dependence on batch size

We repeated the comparison at four other batch sizes, with three seeds each (Table 2, Figure 2). The entry for batch size 1024 repeats Experiment 1.

**Table 2.** Mean test top-1 accuracy (%) by batch size. Three seeds per cell, except batch size 1024 (five seeds).

| Batch size | Linear warmup (tuned) | CGW (ours) | Difference (points) |
|---|---|---|---|
| 128 | 82.4 | 82.5 | +0.1 |
| 256 | 82.3 | 82.3 | 0.0 |
| 512 | 82.0 | 82.3 | +0.3 |
| 1024 | 81.6 | 82.2 | +0.6 |
| 2048 | 80.1 | 81.5 | +1.4 |

![Figure 2](fig/f2.svg)

**Figure 2.** Mean test top-1 accuracy against batch size (log scale) for CGW and the tuned linear warmup.

The advantage of CGW grew with batch size. At batch sizes 128 and 256 the two methods were within 0.1 points of each other, which is smaller than the seed-to-seed standard deviation of about 0.3 points; we do not claim a difference there. At batch size 2048 the difference was 1.4 points. With only three seeds per cell we did not run significance tests for the individual batch sizes other than 1024, and the trend should be read as descriptive.

A plausible explanation is that the grid {500, 1000, 2000, 4000} is too coarse at large batch sizes, where fewer steps are taken in total and each step matters more. We did not test this explanation; a finer grid for the baseline might close part of the gap.

### 4.3 Experiment 3: language model

On LabNotes-LM (five seeds per method) the final validation loss was 2.413 nats per token with CGW and 2.417 with a tuned linear warmup (Figure 3). The paired difference was −0.004 nats per token (95% CI −0.018 to 0.009), which is not statistically significant (p = 0.42). The gate closed after a median of 2,600 steps; the grid search had selected 2,000 steps for the baseline.

![Figure 3](fig/f3.svg)

**Figure 3.** Final validation loss of the 38 M-parameter language model on LabNotes-LM. Circles are individual seeds; horizontal bars are means over five seeds.

## 5. Discussion

CGW matched or exceeded a tuned linear warmup in every setting we tried, without a warmup-length search. The measured accuracy gain is confined to large batch sizes on one image task. On the language model, and at small batch sizes on the image task, the honest summary is "no worse": the method saves the grid search, at a cost of about 0.4% of training time, and does not otherwise change the result.

The comparison is against a baseline tuned on a four-point grid. Against an untuned warmup the difference would be larger, and against a baseline tuned on a finer grid it would probably be smaller. We report the four-point grid because it is the search we would otherwise have run.

## 6. Limitations

- Both datasets are synthetic. We have not run CGW on natural images or natural text.
- The largest model has 38 M parameters. Models above this size were not tested, and the cost of power iteration relative to a training step may differ there.
- Only AdamW was used. Other optimisers were not evaluated.
- Experiment 2 has three seeds per cell and no significance tests.
- The peak learning rate was not retuned for CGW.
- The gate thresholds were fixed on one pilot run; we did not study their sensitivity.

## 7. Conclusion

Ending warmup when the curvature estimate settles removes the warmup-length hyperparameter. At batch size 1024 on TerraTiles-40 it improved accuracy over a grid-tuned linear warmup by 0.6 points (95% CI 0.31 to 0.89), and by more at batch size 2048, but not at small batch sizes and not on a language model.

## Acknowledgements

We thank Perpetua Lindqvist for comments on a draft. This work was supported by the Larkmoor Science Fund, grant LSF-2291. Computing time was provided by the Eastfold shared cluster.

## References

[1] R. Adeyemi and K. Solberg. "Gradual learning-rate ramps for large-batch training." *Journal of Synthetic Optimisation Studies*, 4(2):11–29, 2019.

[2] H. Tanaka-Brandt. "A note on warmup length and second-moment bias." *Workshop on Invented Methods in Deep Learning*, 2020.

[3] L. Moreau, D. Achterberg and S. Qureshi. "Sharpness in the first thousand steps." *Proceedings of the Symposium on Fictional Learning Theory*, pages 201–214, 2021.

[4] P. Castellanos. "Power iteration with mini-batch Hessian-vector products." *Technical Report TR-17, Eastfold Institute for Computational Science*, 2022.
