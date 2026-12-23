> Synthetic study written for the Academic Poster Benchmark; not real research.

# Lab notes: PatchCast for building electricity load (work in progress)

Notes kept by Emeka Lindahl. Project with Saoirse Tran-Whitlock (supervisor) and Davit Okafor-Brandt (facilities data).
Energy Informatics Lab, Hallowmere University. Not for circulation outside the group yet.

Working title for the workshop poster: **"Does a patch transformer beat gradient-boosted trees for day-ahead load forecasting of campus buildings? Preliminary results"**

## Setup (agreed 3 March)

- Data: CampusLoad-14. Hourly electricity load (kWh per hour) of 14 campus buildings, 1 January 2022 to 31 December 2023, so 17,520 hourly readings per building. Outdoor temperature from the roof station. Davit confirmed the meters are revenue-grade; gaps under 3 h are linearly interpolated, and there are 41 such gaps in total.
- Task: forecast the next 24 hours, issued once a day at midnight.
- Models:
  - Seasonal naive: same hour one week earlier.
  - GBT: gradient-boosted trees with lag, calendar and temperature features. One model per building.
  - PatchCast: our patch-based transformer, 4.2 M parameters, input window 336 h, patch length 24 h. One model shared across all 14 buildings.
- Metric: MASE, scaled by the in-sample error of the seasonal naive forecast. Below 1 is better than seasonal naive on the training period. Lower is better.
- Evaluation plan: rolling-origin, 3 folds, each with a 13-week test window. Fold 1 test window: 3 April to 2 July 2023.

## 10 March

GBT baseline finished for fold 1. Hyperparameters from a small random search (40 trials) on the validation weeks, per building. Results in `data/mase_24h_fold1.csv`.

PatchCast training is unstable with learning rate 1e-3: loss spikes after epoch 6. Dropped to 3e-4, fine.

## 17 March

PatchCast fold 1 done, single training seed. Numbers are in the CSV. Summary for fold 1, 24 h horizon:

- Median MASE over the 14 buildings: PatchCast 0.895, GBT 0.925, seasonal naive 1.025.
- PatchCast has the lower MASE in 9 of 14 buildings. GBT is better in the other 5 (B04, B07, B09, B11, B14).
- Sign test on 9 of 14: p = 0.42. So not significant. Do NOT write "outperforms" on the poster.
- Range for PatchCast: 0.83 (B05) to 1.06 (B14). B14 is the only building where PatchCast is worse than the seasonal naive forecast (1.06 against 1.00).

Saoirse's comment: one fold, one seed. It is a preliminary result and has to be labelled as such.

## 19 March

Looked at B14. Davit says the east wing of B14 was closed for refurbishment from mid-May 2023, so the load level drops in the middle of the test window. GBT picks this up within a week through its lag features; PatchCast (shared model, long window) adapts slowly. Plausible explanation, but I have not tested it. TODO: rerun without B14 in the training set, and separately with a shorter window.

Made a scatter plot, `fig/f1.svg`: GBT MASE on x, PatchCast MASE on y, one point per building.

## 24 March

Training cost, fold 1: PatchCast 2.6 h on one GPU; all 14 GBT models together 11 min on CPU. Inference is negligible for both.

Tried PatchCast without the temperature input, fold 1: median MASE 0.93 (was 0.895). Only one run; the per-building numbers are not saved, so this is not in the CSV. Treat as an indication.

## 26 March: status before the poster deadline

Done:
- Fold 1, 24 h horizon, all three models, one seed for PatchCast.

Not done (see `data/run_status.csv`):
- Folds 2 and 3: not yet run. Fold 3 covers the winter break, which is where I expect all models to struggle. No holiday period is in fold 1.
- 168 h (one week ahead) horizon: not yet run for any model.
- PatchCast seeds 2 and 3: not yet run, so no seed variance for PatchCast.
- Probabilistic forecasts: PatchCast has a quantile head but CRPS and coverage have not been computed.
- Peak-hour error (the facilities team cares about the daily peak): not yet measured.

TODO before the workshop:
- [ ] folds 2 and 3 (about 5 GPU-hours)
- [ ] seeds 2 and 3 for fold 1
- [ ] B14 ablation
- [ ] ask Davit whether the 2024 data can be used as a held-out year

## What the poster can say (draft, to check with Saoirse)

1. On one 13-week fold, PatchCast had a lower median MASE than GBT (0.895 against 0.925) and was better in 9 of 14 buildings; the difference is not statistically significant (sign test, p = 0.42).
2. Both learned models beat the seasonal naive forecast on the median; PatchCast was worse than seasonal naive in one building.
3. PatchCast costs 2.6 GPU-hours to train against 11 CPU-minutes for GBT.
4. Everything else is pending: other folds, longer horizon, seed variance, probabilistic scores, peak error.

Funding line for the poster: Hallowmere Sustainable Campus Fund, project SCF-2023-07.
