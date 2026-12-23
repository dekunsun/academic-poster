> Synthetic study written for the Academic Poster Benchmark; not real research.

# A glycine electrolyte additive does not measurably extend the cycle life of aqueous Zn||MnO₂ coin cells: a pre-specified null result

Ingrid Halvorsen-Mbatha¹, Dae-jung Noh¹, Catalina Ferreyra², Wilhelm Ostrander¹*

¹ Electrochemical Energy Storage Laboratory, Greyfriars Institute of Technology
² Department of Materials Chemistry, Port Selwyn University

\* Corresponding author: w.ostrander@greyfriars-it.example

## Abstract

Amino-acid additives have been reported to suppress zinc dendrites in symmetric Zn||Zn cells, and it is often assumed that the benefit carries over to full cells. We tested this for 50 mM glycine in a 2 M ZnSO₄ + 0.1 M MnSO₄ electrolyte using Zn||MnO₂ coin cells, with the analysis plan fixed before cycling. The primary endpoint was the number of cycles to 80% capacity retention at 1C and 25 °C (n = 12 cells per group). Cells with glycine lasted 428.7 cycles on average against 409.5 for the control: a difference of 19.2 cycles (95% CI −17.8 to 56.2) that was not statistically significant (Welch's t-test, p = 0.29). Coulombic efficiency did not differ either (p = 0.40). In an exploratory analysis, charge-transfer resistance after 50 cycles was lower with glycine (38.6 Ω against 52.4 Ω), but this did not translate into longer cycle life. The confidence interval excludes the 15% improvement the study was designed to detect; it does not exclude a smaller benefit.

## 1. Background

Aqueous zinc batteries are attractive for stationary storage because the electrolyte is non-flammable and the materials are abundant [1]. Their cycle life is limited at both electrodes: by dendrites and corrosion at the zinc anode and by manganese dissolution at the cathode. Small zwitterionic molecules are reported to adsorb on zinc and even out deposition; one widely cited report found that the lifetime of symmetric Zn||Zn cells roughly doubled with an amino-acid additive [2].

In a full cell with a large zinc excess the anode may not be the limiting electrode at all [3]. We therefore asked a narrow question: under one common set of full-cell test conditions, does 50 mM glycine extend cycle life by an amount worth having? We fixed the smallest improvement of interest at 15% before the experiment.

## 2. Methods

**Cells.** CR2032 coin cells: zinc foil anode (100 μm), glass-fibre separator, cathode of α-MnO₂ (70 wt%), carbon black (20 wt%) and binder (10 wt%) on stainless-steel mesh with a MnO₂ loading of 2.0 mg cm⁻², and 120 μL of electrolyte. Control electrolyte: 2 M ZnSO₄ + 0.1 M MnSO₄ in water. Test electrolyte: the same with 50 mM glycine.

**Design.** Twenty-four cells were assigned to the two groups at random (12 per group) and to cycler channels at random. Before cycling, one cell in each group failed the open-circuit-voltage check and was replaced, as allowed by the plan; no cell was excluded after cycling started.

**Protocol.** Three formation cycles at 0.2C, then galvanostatic cycling at 1C between 1.0 and 1.8 V at 25 °C (1C = 308 mA per g MnO₂). Retention is relative to the discharge capacity of cycle 4. End of life is the first cycle below 80% retention. Impedance spectra were recorded at cycle 50 in the discharged state. A separate subset of 4 cells per group was used for a rate test at 0.5C, 1C, 2C and 5C.

**Analysis.** Primary endpoint: cycles to 80% retention, compared with a two-sided Welch's t-test at α = 0.05. With the expected standard deviation of about 45 cycles, 12 cells per group give at least 80% power to detect a difference of 15%. Secondary endpoint: mean coulombic efficiency over cycles 10–300. The impedance comparison was not in the plan and is reported as exploratory, without correction for multiple comparisons.

## 3. Results

### 3.1 Primary endpoint: cycle life

Figure 1 shows the mean capacity retention of both groups, and Table 1 the cycle life of every cell. The two curves stay close over 500 cycles (Table 2).

![Figure 1](fig/f1-retention-wide.svg)

**Figure 1.** Mean capacity retention against cycle number for control cells and cells with 50 mM glycine (n = 12 per group). The dotted line is the 80% end-of-life criterion.

**Table 1.** Cycles to 80% capacity retention for each cell.

| Group | Cells (cycles) | Mean | SD | Median | Range |
|---|---|---|---|---|---|
| Control | 412, 388, 455, 371, 430, 398, 476, 352, 441, 405, 419, 367 | 409.5 | 37.2 | 408.5 | 352–476 |
| + 50 mM glycine | 438, 401, 492, 365, 447, 420, 511, 349, 468, 396, 455, 402 | 428.7 | 49.1 | 429 | 349–511 |

**Table 2.** Mean capacity retention (%) at selected cycles.

| Cycle | 100 | 200 | 300 | 400 | 500 |
|---|---|---|---|---|---|
| Control | 95.9 | 91.6 | 86.9 | 80.9 | 72.8 |
| + 50 mM glycine | 96.2 | 92.1 | 87.6 | 82.0 | 74.6 |

Glycine cells reached end of life after 428.7 ± 49.1 cycles (mean ± SD) and control cells after 409.5 ± 37.2 cycles. The difference of 19.2 cycles, 4.7% of the control mean, was not statistically significant (Welch's t = 1.08, p = 0.29), and its 95% confidence interval runs from −17.8 to 56.2 cycles (Figure 2). The upper limit corresponds to an improvement of 13.7%, below the 15% (61 cycles) we had set as the smallest effect of interest. The cell-to-cell spread within each group is several times larger than the difference between the group means.

![Figure 2](fig/f2-cycle-life.svg)

**Figure 2.** Cycles to 80% retention for each cell; horizontal bars are group means.

### 3.2 Secondary endpoint: coulombic efficiency

Mean coulombic efficiency over cycles 10–300 was 99.60 ± 0.05% for the control and 99.62 ± 0.05% with glycine (p = 0.40; Figure 3).

![Figure 3](fig/f3-coulombic-efficiency.svg)

**Figure 3.** Mean coulombic efficiency over cycles 10–300 (n = 12 per group; error bars are SD).

### 3.3 Exploratory: impedance after 50 cycles

The charge-transfer resistance obtained by fitting the impedance spectra at cycle 50 was 38.6 ± 2.5 Ω with glycine and 52.4 ± 3.2 Ω for the control (Figure 4), a clear difference (p < 0.001, uncorrected). This comparison was not pre-specified. Glycine may change the interface, but in these cells cycle life was not longer. We did not open the cells, so we have no images of the zinc surface and cannot say what the lower resistance reflects.

![Figure 4](fig/f4-rct.svg)

**Figure 4.** Charge-transfer resistance after 50 cycles (n = 12 per group; error bars are SD).

### 3.4 Rate test on a subset

Table 3 and Figure 5 give discharge capacities at four rates for 4 cells per group. At 5C the glycine cells delivered 151 mAh g⁻¹ against 142 mAh g⁻¹ for the control. With four cells per group this subset was not powered for a comparison and no test was applied.

**Table 3.** Mean discharge capacity (mAh per g MnO₂) at cycle 20, n = 4 cells per group.

| C-rate | 0.5C | 1C | 2C | 5C |
|---|---|---|---|---|
| Control | 268 | 241 | 203 | 142 |
| + 50 mM glycine | 265 | 243 | 209 | 151 |

![Figure 5](fig/f5-rate.svg)

**Figure 5.** Discharge capacity against C-rate for the rate-test subset.

## 4. Discussion

Under the conditions tested, 50 mM glycine did not produce a cycle-life benefit that we could distinguish from cell-to-cell variation. The result is informative in one direction: an improvement of 15% or more is unlikely given the confidence interval. It is not evidence that glycine has no effect, since benefits of up to about 14% remain compatible with the data, as does a small harm.

A plausible reading is that, with zinc in large excess and a flooded cell, the anode does not limit the life of these cells [3]. We did not test this explanation.

## 5. Limitations

- One additive concentration (50 mM), one temperature (25 °C), one rate for cycling (1C) and one cathode batch.
- Coin cells with excess zinc and excess electrolyte. Cells with a thin zinc anode or lean electrolyte, where the anode limits life, were not tested and may behave differently.
- No post-mortem analysis; the mechanism behind the lower charge-transfer resistance is unknown.

## 6. Conclusion

In Zn||MnO₂ coin cells cycled at 1C, 50 mM glycine changed cycle life by 19.2 cycles (95% CI −17.8 to 56.2; p = 0.29), which is not a significant improvement. Additive benefits reported for symmetric cells should be checked in full cells before they are taken as improvements in battery life.

## Acknowledgements

We thank Zsofia Aranyosi for training in cell assembly. Supported by the Aqueous Battery Initiative, project ABI-3306.

## References

[1] H. Okafor-Lindahl and P. Serrano, "Aqueous zinc batteries for stationary storage: status and open problems," *Reviews in Electrochemical Storage* 7, 1–29 (2022).

[2] Y. Tanabe, R. Whitcombe and L. Adeyemi, "Amino-acid additives for dendrite-free zinc deposition," *Journal of Interfacial Electrochemistry* 18, 3345–3356 (2021).

[3] M. Drozdov and E. Castellanos, "What limits full-cell life in zinc–manganese dioxide batteries? The role of the zinc excess," *Electrochemical Engineering Notes* 11, 88–97 (2023).
