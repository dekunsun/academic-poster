# Active temperature stabilisation does not measurably improve the coincidence time resolution of bias-compensated SiPM scintillator modules

*Synthetic study written for the Academic Poster Benchmark; not real research.*

**Oluwaseun Ibekwe**¹, **Greta Sandvik**¹, **Arjun Malhotra**², **Chiara Benedetti**¹

¹ Detector Laboratory, Morrow Hill Institute for Particle Physics
² Department of Physics, Sable Coast University

Correspondence: o.ibekwe@morrowhill-ipp.example

## Abstract

The gain and breakdown voltage of silicon photomultipliers (SiPMs) depend on temperature, and time-of-flight detectors are therefore often equipped with thermoelectric coolers. We asked whether such active stabilisation still improves timing once the bias voltage is already adjusted to follow the temperature. Sixteen scintillator modules were measured in a crossover design while the room temperature was cycled between 22 °C and 28 °C. With bias compensation alone, the mean coincidence time resolution (CTR) was 149.5 ps FWHM; with bias compensation plus Peltier stabilisation at 20 °C it was 148.0 ps FWHM. The paired difference of −1.5 ps (95% CI −4.5 to +1.5 ps) was not statistically significant (p = 0.30, n = 16). Stabilisation did do what it is designed to do: the peak-to-peak gain variation over 8 h fell from 1.4% to 0.5%. We conclude that, within a ±3 °C room-temperature swing and with bias compensation in place, active stabilisation brings no timing benefit that we could detect; an improvement larger than 4.5 ps is excluded. The result says nothing about uncompensated readout, larger temperature excursions, or irradiated sensors.

## 1. Introduction

A SiPM is operated a few volts above its breakdown voltage, and that breakdown voltage rises with temperature. At fixed bias a warmer sensor therefore has a lower overvoltage, a lower gain and a lower photon detection efficiency, and a leading-edge discriminator with a fixed threshold fires later [1]. Two remedies are in use. Bias compensation measures the sensor temperature and adjusts the bias so that the overvoltage stays constant [2]. Active stabilisation holds the sensor itself at a fixed temperature with a Peltier element, which also lowers the dark count rate. The second remedy costs power, about 1.8 W per module in our set-up, and complicates the mechanics. For a planned detector with many channels we wanted to know whether it buys any timing resolution beyond the first.

## 2. Set-up and method

Each module consists of a 3 × 3 × 5 mm³ lutetium-based scintillator crystal glued to a 3 × 3 mm² SiPM, mounted on a copper plate with a Peltier element and a temperature sensor (Figure 1). All modules were operated at an overvoltage of 5.0 V. A ²²Na source provided 511 keV photon pairs, and each module was measured in coincidence with a fixed reference detector whose contribution was subtracted in quadrature. Times were taken from a leading-edge discriminator at a fixed threshold, and the CTR is the full width at half maximum (FWHM) of the time-difference distribution for photopeak events.

![Figure 1](fig/f1.svg)

**Figure 1.** Schematic of the coincidence set-up. Each module under test is measured against the same reference detector.

The room temperature was cycled between 22 °C and 28 °C with a period of 8 h by the laboratory air handling. Two conditions (arms) were compared:

- **Compensated:** bias compensation only; the Peltier elements were switched off.
- **Stabilised:** bias compensation, and the Peltier loop holding each SiPM at 20.0 ± 0.1 °C.

All 16 modules were measured in both arms. Each arm was run three times, 8 h per run, in randomised order over six days, and the CTR of a module in an arm is the mean of its three runs. The primary analysis, fixed before data taking, is a paired t-test on the 16 per-module differences (stabilised minus compensated).

As a reference we also ran modules 1–4 once with neither compensation nor stabilisation ("uncompensated").

## 3. Results

### 3.1 Gain stability

Figure 2 shows the relative gain over one 8 h cycle. Uncompensated, the gain of modules 1–4 followed the room temperature with a peak-to-peak variation of 6.1%. Bias compensation reduced this to 1.4%, and adding stabilisation reduced it further to 0.5%. The stabilisation hardware therefore worked as intended. Cooling from about 25 °C (the mean room temperature) to 20 °C also lowered the dark count rate, from 95 kHz/mm² to 62 kHz/mm².

![Figure 2](fig/f2.svg)

**Figure 2.** Relative gain change over one 8 h room-temperature cycle (22–28 °C) for the three conditions. The uncompensated curve is from modules 1–4 only.

### 3.2 Timing: the primary comparison

The mean CTR was 149.5 ps FWHM (standard deviation across modules 6.2 ps) in the compensated arm and 148.0 ps FWHM (6.7 ps) in the stabilised arm; 148.0 ps FWHM corresponds to a Gaussian sigma of 63 ps. The mean paired difference was −1.5 ps, with a standard deviation of 5.6 ps and a standard error of 1.4 ps. The 95% confidence interval, −4.5 to +1.5 ps, includes zero, and the difference was not statistically significant (t = −1.08, 15 degrees of freedom, p = 0.30). Nine of the 16 modules had a lower CTR with stabilisation and seven had a higher one (Figure 3).

![Figure 3](fig/f3.svg)

**Figure 3.** CTR of each of the 16 modules in the two arms. The mean paired difference is −1.5 ps (95% CI −4.5 to +1.5 ps).

The confidence interval lets us exclude an improvement larger than 4.5 ps, about 3% of the CTR. A smaller benefit cannot be ruled out.

### 3.3 Uncompensated reference

For modules 1–4, the uncompensated CTR was 162.5 ps FWHM, against 148.5 ps for the same four modules with bias compensation and 148.0 ps with stabilisation as well. Nearly all of the timing gained relative to an uncompensated detector thus comes from bias compensation. This reference rests on four modules and a single run, and we did not test it for significance.

### 3.4 Module-to-module variation

The spread between modules (137 to 160 ps in the stabilised arm) is much larger than the difference between arms. Across the 16 modules the CTR was correlated with the light yield, which ranged from 4300 to 5270 photoelectrons at 511 keV (r = −0.62; Figure 4). Light yield was not varied experimentally, so this is an association only; crystal surface finish and glue-joint quality change both quantities and were not controlled.

![Figure 4](fig/f4.svg)

**Figure 4.** CTR in the stabilised arm against light yield for the 16 modules (r = −0.62).

### 3.5 Overvoltage scan

To check that the null result is not specific to the 5.0 V working point, modules 1–4 were scanned from 2 V to 6 V in both arms (Figure 5). The CTR improved from about 197 ps at 2 V to about 148 ps at 5 V and did not improve further at 6 V. At every overvoltage the two arms differed by 2 ps or less. The scan used four modules and one run per point and was not tested for significance.

![Figure 5](fig/f5.svg)

**Figure 5.** Mean CTR of modules 1–4 against overvoltage in the two arms.

## 4. Limitations

The room temperature moved by only ±3 °C around 25 °C; in a hall without air conditioning the swing can be several times larger, and we did not evaluate that. All SiPMs were new. Irradiated sensors have dark count rates orders of magnitude higher, and cooling may then matter for timing; we did not evaluate irradiated sensors. Runs lasted 8 h, so slow effects over weeks are not covered. With 16 modules the study can exclude a benefit above 4.5 ps but could not detect one of 1–2 ps. All modules used one SiPM type and one crystal size.

## 5. Conclusion

For new SiPMs read out with bias compensation, in a room that varies by ±3 °C, Peltier stabilisation reduced the gain variation but produced no significant change in coincidence time resolution (−1.5 ps, 95% CI −4.5 to +1.5 ps, p = 0.30). On this evidence the 1.8 W per module would be better spent elsewhere, unless the dark count rate itself is the concern.

## Acknowledgements

We thank Mirjana Kolar for machining the copper plates. Supported by the Detector Development Fund, grant DDF-23-0915.

## References

[1] F. Rousseau and N. Takeda, "Temperature dependence of timing in analogue silicon photomultipliers," *Journal of Detector Physics*, vol. 29, pp. 410–421, 2017.

[2] A. Lindgren, "Closed-loop bias compensation for photosensor arrays," *Readout Electronics Notes*, vol. 6, pp. 12–19, 2019.

[3] G. Sandvik and O. Ibekwe, "A sixteen-channel coincidence test bench," Morrow Hill Institute for Particle Physics, Internal Note DL-2023-04, 2023.
