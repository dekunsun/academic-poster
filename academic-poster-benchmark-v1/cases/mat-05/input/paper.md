# Substrate Bias Does Not Measurably Change the Hardness of HiPIMS-Deposited Ti₀.₅Al₀.₅N Coatings: A Null Result from 30 Depositions

*Synthetic study written for the Academic Poster Benchmark; not real research.*

**Ilse Vandermeulen**¹, **Kwabena Asamoah-Reid**¹, **Sorin Dragomir**², **Hye-rin Maeng**¹

¹ Surface Engineering Laboratory, Ashcombe School of Engineering
² Plasma Processing Group, Wrenfield Institute of Applied Physics

Correspondence: i.vandermeulen@ashcombe-eng.example

## Abstract

A negative substrate bias is widely used to harden sputtered nitride coatings by ion bombardment. We tested whether this holds for Ti₀.₅Al₀.₅N deposited by high-power impulse magnetron sputtering (HiPIMS), where the ion flux is already high without bias. Thirty coatings were deposited in randomised order at five bias levels from 0 to −160 V, six per level. Mean nanoindentation hardness lay between 30.8 and 31.8 GPa at all levels and did not differ significantly between them (one-way ANOVA, F(4, 25) = 0.27, p = 0.89). The fitted trend was 0.05 GPa per 100 V (95% CI −1.2 to 1.3). The bias did act on the films: compressive residual stress grew from −1.8 to −5.2 GPa and the deposition rate fell by 26%. Wear rate did not depend on bias either. Because pairwise confidence intervals are wide, a hardness difference of up to 3.4 GPa between individual levels cannot be excluded. The result applies to one composition, one substrate temperature (450 °C) and the bias range tested.

## 1. Background and hypothesis

In direct-current magnetron sputtering only a few per cent of the metal flux is ionised, and applying a negative bias to the substrate is the standard way to add energy to the growing film. The resulting densification, grain refinement and compressive stress are commonly associated with higher hardness [1, 2]. In HiPIMS a large fraction of the sputtered metal arrives as ions even at a grounded substrate [3]. It is therefore not obvious that additional bias brings a further gain in hardness, while its costs remain.

Before the experiment we fixed the hypothesis and the analysis: *hardness increases with bias magnitude between 0 and −160 V*, tested by one-way ANOVA across levels and by a linear trend, with 3 GPa taken as the smallest difference of practical interest for cutting-tool coatings.

## 2. Methods

Coatings were deposited from a Ti₀.₅Al₀.₅ target in an Ar/N₂ atmosphere (0.5 Pa, N₂ fraction 25%) with 100 µs pulses at 500 Hz and a peak power density of 0.9 kW cm⁻². Substrates were polished cemented-carbide inserts for mechanical tests and 100 mm silicon wafers for stress measurement, both held at 450 °C. A pulsed bias synchronised with the HiPIMS pulse was set to 0 (grounded), −40, −80, −120 or −160 V. Six depositions were made at each level, 30 in total, in an order randomised by a script. Deposition time was adjusted so that every coating was 3.0 ± 0.2 µm thick.

Hardness was measured with a Berkovich indenter at a maximum depth of 300 nm (10% of the thickness); the value for a coating is the mean of 25 indents. Residual stress was obtained from wafer curvature using the Stoney equation; negative values are compressive. Wear rate was measured in a ball-on-disc test against an alumina ball (5 N, 500 m sliding distance). One coating per bias level was examined by X-ray diffraction.

## 3. Results

### 3.1 Hardness

Figure 1 shows the hardness of every coating. The spread within a bias level (standard deviations 1.7 to 2.0 GPa) is larger than the differences between level means (Figure 2, Table 1). The ANOVA gives F(4, 25) = 0.27, p = 0.89. A linear fit across all 30 coatings has a slope of 0.05 GPa per 100 V of bias magnitude (95% CI −1.2 to 1.3; p = 0.93). Over the full 160 V range this interval corresponds to a change between −1.8 and +2.0 GPa, which excludes the 3 GPa we had set as practically relevant for a monotonic trend.

The largest difference between two levels is between −80 V and 0 V: 1.0 GPa (95% CI −1.3 to 3.4; p = 0.35, Welch's t-test, not corrected for multiple comparisons). The upper bound of this interval is above 3 GPa. We therefore cannot rule out that one specific bias level is harder than the grounded condition by a practically relevant amount; what we can say is that we did not detect it with six depositions per level.

![Figure 1](fig/f1.svg)

*Figure 1. Nanoindentation hardness of all 30 coatings, grouped by substrate bias. Each point is one deposition (mean of 25 indents); horizontal bars are level means.*

![Figure 2](fig/f2.svg)

*Figure 2. Mean hardness per bias level with 95% confidence intervals (n = 6 depositions per level).*

**Table 1.** Means per bias level (n = 6 depositions each); ± is the standard deviation between depositions.

| Bias (V) | Hardness (GPa) | Residual stress (GPa) | Deposition rate (nm min⁻¹) | Wear rate (10⁻⁶ mm³ N⁻¹ m⁻¹) |
|---|---|---|---|---|
| 0 | 30.8 ± 1.7 | −1.8 ± 0.2 | 41.2 | 3.25 |
| −40 | 31.1 ± 1.9 | −2.6 ± 0.2 | 39.0 | 3.13 |
| −80 | 31.8 ± 2.0 | −3.5 ± 0.2 | 36.1 | 3.20 |
| −120 | 31.1 ± 1.9 | −4.4 ± 0.2 | 33.4 | 3.20 |
| −160 | 30.9 ± 2.0 | −5.2 ± 0.3 | 30.3 | 3.22 |

### 3.2 Residual stress and deposition rate

The absence of a hardness effect is not because the bias failed to reach the film. Compressive residual stress increased steadily with bias, from −1.8 GPa at 0 V to −5.2 GPa at −160 V (Figure 3), a slope of −2.15 GPa per 100 V (p < 0.001). The deposition rate fell from 41.2 to 30.3 nm min⁻¹, a decrease of 26% (Figure 4). X-ray diffraction of one coating per level showed a single cubic phase in all five; no wurtzite AlN reflections were found.

![Figure 3](fig/f3.svg)

*Figure 3. Residual stress against substrate bias; negative values are compressive. Points are individual depositions, the line joins level means.*

![Figure 4](fig/f4.svg)

*Figure 4. Deposition rate against substrate bias (level means).*

### 3.3 Wear

Mean wear rates lay between 3.13 and 3.25 × 10⁻⁶ mm³ N⁻¹ m⁻¹ and did not differ between bias levels (ANOVA p = 0.99). Across the 30 individual coatings, however, wear rate correlated with hardness (Pearson r = −0.70; Figure 5): harder coatings wore less, at every bias level. This correlation reflects run-to-run variation that is unrelated to bias. We did not identify its source, and the correlation by itself does not show that hardness determines wear in these films; both could follow from a third factor such as nitrogen content or target condition.

![Figure 5](fig/f5.svg)

*Figure 5. Wear rate against hardness for all 30 coatings, marked by bias level (r = −0.70).*

## 4. Discussion

For this HiPIMS process, raising the bias magnitude from 0 to −160 V almost tripled the compressive stress and cost a quarter of the deposition rate without a detectable change in hardness or wear rate. If the aim is hardness, the data give no reason to apply a bias under these conditions, and the stress argues against it: two of the six coatings deposited at −160 V showed edge spallation during handling.

A null result of this kind is not proof of no effect. The trend analysis is fairly tight, but the pairwise comparisons are not, and run-to-run scatter of about 1.9 GPa limits what six depositions per level can resolve.

## 5. Limitations

- One target composition (Ti₀.₅Al₀.₅), one substrate temperature (450 °C) and one pulse configuration. The result should not be extended to other aluminium contents, to lower temperatures, or to direct-current sputtering, where the ion flux without bias is much lower.
- Bias range 0 to −160 V only.
- Six depositions per level; pairwise differences up to 3.4 GPa are compatible with the data.
- Adhesion was not measured; the spallation at −160 V is an observation, not a test.
- High-temperature oxidation and cutting performance were not evaluated.
- The source of the run-to-run variation was not identified.

## 6. Conclusion

In 30 HiPIMS depositions of Ti₀.₅Al₀.₅N at 450 °C, substrate bias between 0 and −160 V did not measurably change hardness (30.8 to 31.8 GPa; p = 0.89), although it raised compressive stress from −1.8 to −5.2 GPa and lowered the deposition rate by 26%.

## Acknowledgements

We thank Marguerite Oyelowo for the wafer-curvature measurements. Supported by the Ashcombe Manufacturing Research Fund, grant AMRF-C-1907.

## References

[1] D. Pellegrin and A. Stavros, "Ion-assisted growth of transition-metal nitride films," *Journal of Invented Surface Science* 22, 410–428 (2018).
[2] N. Okabe-Lindgren, "Stress and hardness in sputtered nitride coatings," *Annals of Synthetic Coating Technology* 6, 15–33 (2020).
[3] F. Whitlam and C. Ngata, "Ionised metal flux in high-power impulse magnetron sputtering," *Plasma Deposition Letters* 11, 88–97 (2019).
