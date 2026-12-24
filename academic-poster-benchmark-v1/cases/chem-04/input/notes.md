# Lab notes: ring-opening polymerisation of L-lactide with Zn-L7 in 2-MeTHF

*Synthetic study written for the Academic Poster Benchmark; not real research.*

Notebook of Soren Abernethy-Kato (PhD student), Polymer Synthesis Lab, Department of Chemistry, Thornbury University. Supervisor: Prof. Ngozi Valderrama. Project code GSP-22 (Green Solvents for Polyesters, seed grant TU-SEED-0914).

Goal: show that our zinc aminophenolate catalyst Zn-L7 gives controlled poly(L-lactide) in 2-methyltetrahydrofuran (2-MeTHF, bio-derived) instead of toluene. Poster for the departmental research day in three weeks, so I need to know what I can and cannot claim.

Standard conditions unless stated: [LA]0 = 1.0 M in 2-MeTHF, 60 °C, benzyl alcohol (BnOH) as initiator, [Zn]:[BnOH] = 1:1, nitrogen glovebox, quench with wet chloroform. Conversion by 1H NMR (methine region, monomer vs polymer). L-lactide: one lot, recrystallised once from dry toluene and sublimed.

## 2 March

Run K0, [LA]:[Zn]:[BnOH] = 200:1:1. Used the 2-MeTHF bottle from the shelf without checking it. Result after 90 min: only 38% conversion. GPC two days later: dispersity 1.48, broad low-mass shoulder. Karl Fischer on the solvent afterwards: 310 ppm water. So K0 is a wet-solvent run and is NOT part of the data set. Keep it as a warning: everything below is for solvent dried over molecular sieves to below 30 ppm water.

## 5 March

Dried 2-MeTHF over 3 Å sieves for 48 h; Karl Fischer 22 ppm.

Run K1, 100:1:1. Single aliquot at 60 min: 97% conversion. Did not take earlier time points, so no kinetics for this ratio.

## 9 March

Run K2, 200:1:1, with aliquots at six times (data/kinetics.csv):

| Time (min) | 10 | 20 | 30 | 45 | 60 | 90 |
|---|---|---|---|---|---|---|
| Conversion (%) | 25.1 | 47.3 | 59.8 | 75.9 | 83.6 | 93.9 |

Plot of ln(1/(1 − x)) against time is linear (R² = 0.999), slope k_obs = 0.031 min⁻¹, i.e. first order in monomer with a half-life of about 22 min. No visible induction period (intercept −0.005). This is ONE run. I have not repeated K2, so I cannot give an error on k_obs. Treat as preliminary.

## 11 March

Run K3, 400:1:1. End point only: 71% conversion at 90 min. Slower than K2, as expected for half the catalyst concentration, but with a single point I cannot say whether the rate is first order in zinc. TODO: full kinetics at 400:1 and at 100:1 to get the order in catalyst.

## 13 March

GPC back for K1 and K2 (THF eluent, refractive-index detector, polystyrene calibration; data/gpc.csv). Mn values below are relative to polystyrene and NOT corrected. For polylactide people usually multiply by a factor of about 0.58; I have not applied it and have not checked that it is valid on our column set.

| Sample | Ratio | Time (min) | Conv. (%) | Mn, GPC vs PS (g/mol) | Dispersity | Mn, theory (g/mol) |
|---|---|---|---|---|---|---|
| K1-60 | 100:1:1 | 60 | 97 | 23,900 | 1.12 | 14,100 |
| K2-30 | 200:1:1 | 30 | 59.8 | 28,700 | 1.14 | 17,300 |
| K2-60 | 200:1:1 | 60 | 83.6 | 40,100 | 1.21 | 24,200 |
| K2-90 | 200:1:1 | 90 | 93.9 | 45,200 | 1.15 | 27,200 |

Theory = ratio × 144.13 × conversion + 108.14 (BnOH end group).

Observations: dispersity between 1.12 and 1.21 for the four dry-solvent samples. Mn grows with conversion within K2 (28,700 → 40,100 → 45,200), which is what a controlled polymerisation should do, but three points from one run is thin. Uncorrected Mn is well above theory in every case, as expected for PS calibration. Do not quote 45,200 g/mol as the molar mass of the polymer without saying "vs polystyrene, uncorrected".

K3-90 was submitted to GPC on 12 March; the instrument was down for a pump seal. Not yet measured.

## 16 March

Group meeting. Prof. Valderrama's points:

- The comparison everyone will ask for is toluene under identical conditions. Not run yet. Without it I cannot say 2-MeTHF is "as good as" or "better than" toluene; I can only say the polymerisation works in 2-MeTHF.
- Also no comparison with tin(II) octoate, the usual catalyst. Planned for April, not run.
- Thermal properties: DSC (Tg, Tm) not yet measured. The DSC is booked for 24 March.
- End groups: MALDI-ToF not done. Until then the claim that every chain carries a BnO end group rests on the 1H NMR of K1 only (benzyl CH2 at 5.16 ppm visible; integration gives about one BnO per chain within NMR error, did not quantify properly).
- Residual zinc in the polymer: not measured. Needed before saying anything about "low-metal" material.

## 19 March

Checked reproducibility of the conversion measurement only: re-integrated the K2 spectra twice on different days; conversions agree within ±0.8 percentage points. This is the precision of the NMR integration, not of the chemistry.

Dr. Ilse Brennecke (GPC facility) says the instrument is back next week.

## Open items / TODO

- [ ] Repeat K2 twice more (n = 3) for an error bar on k_obs
- [ ] Toluene control, same conditions
- [ ] Kinetics at 100:1:1 and 400:1:1
- [ ] GPC of K3-90 (pending)
- [ ] DSC of K1-60 and K2-90 (booked 24 March)
- [ ] MALDI-ToF end groups
- [ ] ICP for residual Zn
- [ ] Decide about the 0.58 correction factor; ask Ilse about light-scattering detector
