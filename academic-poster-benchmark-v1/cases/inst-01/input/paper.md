# A chopper-stabilised preamplifier for thermopile readout: low-frequency noise, offset drift, and where chopping stops helping

*Synthetic study written for the Academic Poster Benchmark; not real research.*

**Ilse Varga**¹, **Daniyar Suleimenov**¹, **Marguerite Oyelaran**²

¹ Sensor Electronics Group, Westmere Institute of Technology
² Department of Physics, Calder Bay University

Correspondence: ilse.varga@westmere-institute.example

## Abstract

Thermopile detectors deliver microvolt-level signals at frequencies below a few hertz, where the flicker (1/f) noise and offset drift of the first amplifier stage usually set the detection limit. We built a chopper-stabilised preamplifier (gain 1000 V/V) and characterised five boards from one fabrication lot with a 50 Ω source. With the chopper running, the input-referred voltage noise density at 10 Hz was 2.04 nV/√Hz on average (range 1.8–2.4 nV/√Hz across the five boards), against 6.06 nV/√Hz for the same boards with the chopper disabled. The benefit is confined to low frequencies: above about 500 Hz the chopped amplifier is the noisier of the two, with 1.7 nV/√Hz against 1.5 nV/√Hz at 3 kHz. The median 0.1–10 Hz noise was 59 nV peak-to-peak with chopping and 262 nV peak-to-peak without. The median offset drift between 10 °C and 50 °C was 12 nV/°C, although one of the five boards drifted by 41 nV/°C. Compared with our earlier discrete JFET preamplifier (PA-2), the 10 Hz noise is lower by a factor of 1.7, at the price of a smaller bandwidth and a much larger input bias current. We did not characterise current noise or operation with high-impedance sources.

## 1. Introduction

A thermopile converts absorbed radiation into a voltage of a few microvolts or less, and the signal of interest usually lies between 0.1 Hz and 10 Hz. In that band a conventional amplifier is limited by flicker noise, whose power spectral density rises as 1/f, and by the slow change of its input offset with temperature. Chopper stabilisation moves the signal to a carrier frequency above the flicker corner before amplification and demodulates it afterwards, so that the amplifier's own low-frequency errors are converted into ripple at the chopping frequency and filtered out [1, 2]. The method has costs in bias current, bandwidth and broadband noise [3].

Our group has used a discrete JFET preamplifier, here called PA-2, for thermopile readout for several years. Its white noise is low, but its flicker corner sits near 100 Hz and its offset drifts noticeably with room temperature. This paper reports a replacement built around a chopped input stage and asks three questions. How much low-frequency noise does chopping remove, and up to which frequency? How large is the residual 0.1–10 Hz noise? How stable is the offset over the temperature range of an unconditioned laboratory?

## 2. Design

The input stage is a fully differential bipolar pair preceded by four MOS switches that reverse the signal polarity at 25 kHz. A synchronous demodulator follows the first gain stage (gain 100 V/V), and a second stage (gain 10 V/V) with a two-pole low-pass filter removes the chopping ripple. The overall gain is 1000 V/V (60 dB). The chopper clock can be stopped by a jumper, which leaves the switches in one fixed state; all "chopper disabled" measurements in this paper were made this way on the same boards, so the two conditions share every other component.

Five boards (B1–B5) were assembled from a single fabrication lot. The measured gain was within ±0.2% of the nominal 1000 V/V on all five boards (998.6 to 1001.9 V/V). The −3 dB bandwidth, set by the output filter, was 4.2 kHz. The residual ripple at the 25 kHz chopping frequency was 14 µV rms at the output, which corresponds to 14 nV rms referred to the input. The input bias current, caused by switch charge injection, was 85 pA.

## 3. Methods

**Noise spectra (Experiment 1).** Each board was placed in a mu-metal can with a 50 Ω metal-film resistor across its input and powered from batteries. The output was digitised at 20 kHz by a 24-bit converter, and spectra were averaged over 64 segments. All noise figures are referred to the input and include the thermal noise of the 50 Ω source (0.9 nV/√Hz at room temperature). We report the density at 10 Hz and at 3 kHz for each board, with the chopper running and disabled.

**Low-frequency noise (Experiment 2).** The output was band-pass filtered from 0.1 Hz to 10 Hz, and the peak-to-peak excursion was recorded over ten consecutive 10-second windows; we report the mean of the ten windows per board.

**Offset drift (Experiment 3).** With the chopper running, each board was placed in a temperature chamber and held at 10, 20, 30, 40 and 50 °C for 40 minutes per step. The input-referred offset was averaged over the final 10 minutes of each step. The drift is the least-squares slope of offset against temperature. Drift was not measured with the chopper disabled, and not outside 10–50 °C.

**Reference amplifier.** One PA-2 unit was measured with the same procedures. Because only a single unit was available, its figures carry no estimate of unit-to-unit spread.

## 4. Results

### 4.1 Experiment 1: noise density

Table 1 lists the results per board. At 10 Hz the chopped amplifier reached 1.8–2.4 nV/√Hz (mean 2.04 nV/√Hz), compared with 5.6–6.6 nV/√Hz (mean 6.06 nV/√Hz) with the chopper disabled, a reduction by a factor of 3.0. Figure 1 shows the spectra of board B5, whose 10 Hz values (2.0 and 6.0 nV/√Hz) are the medians of the five. Fitting the usual model e_n(f) = e_w·√(1 + f_c/f) to B5 gives a flicker corner f_c of about 150 Hz with the chopper disabled and about 4 Hz with it running.

The white-noise floor moves the other way. At 3 kHz the chopped amplifier measured 1.7 nV/√Hz on average and the unchopped one 1.5 nV/√Hz, that is, chopping raises the broadband noise by about 13%. The two fitted curves for B5 cross near 500 Hz. Below that frequency chopping lowers the noise; above it, chopping makes the amplifier slightly noisier.

**Table 1.** Input-referred noise and offset drift of the five boards (50 Ω source). "Off" = chopper disabled, "On" = chopper running at 25 kHz.

| Board | 10 Hz, Off (nV/√Hz) | 10 Hz, On (nV/√Hz) | 3 kHz, Off (nV/√Hz) | 3 kHz, On (nV/√Hz) | 0.1–10 Hz, Off (nV p-p) | 0.1–10 Hz, On (nV p-p) | Drift, On (nV/°C) |
|---|---|---|---|---|---|---|---|
| B1 | 5.6 | 1.8 | 1.5 | 1.7 | 245 | 54 | 9 |
| B2 | 6.3 | 2.1 | 1.5 | 1.7 | 280 | 61 | 12 |
| B3 | 5.8 | 1.9 | 1.4 | 1.6 | 255 | 57 | 11 |
| B4 | 6.6 | 2.4 | 1.6 | 1.8 | 295 | 74 | 41 |
| B5 | 6.0 | 2.0 | 1.5 | 1.7 | 262 | 59 | 14 |
| Mean | 6.06 | 2.04 | 1.50 | 1.70 | 267.4 | 61.0 | 17.4 |
| Median | 6.0 | 2.0 | 1.5 | 1.7 | 262 | 59 | 12 |

![Figure 1](fig/f1.svg)

**Figure 1.** Input-referred voltage noise density of board B5 from 1 Hz to 3 kHz with the chopper disabled and running. Points are measurements; lines are the fitted model. The curves cross near 500 Hz.

### 4.2 Experiment 2: 0.1–10 Hz noise

In the band that matters for thermopile readout, the median peak-to-peak noise was 59 nV with chopping (range 54–74 nV) and 262 nV without (range 245–295 nV), a ratio of 4.4 (Figure 3). Expressed in microvolts, the unchopped figure is 0.26 µV peak-to-peak.

![Figure 3](fig/f3.svg)

**Figure 3.** Peak-to-peak noise in the 0.1–10 Hz band for each board, chopper disabled and running. Each bar is the mean of ten 10-second windows.

### 4.3 Experiment 3: offset drift with temperature

Figure 2 shows the offset of each board relative to its value at 30 °C. Four boards drifted by 9–14 nV/°C. Board B4 drifted by 41 nV/°C, about three times the others; we found a cold solder joint on one of its input switches after the measurements, but we have not reworked and re-measured the board, so we cannot say that the joint is the cause. The median drift of the five boards was 12 nV/°C (0.012 µV/°C); the mean, pulled up by B4, was 17.4 nV/°C. Over the full 40 °C span, the median board therefore moves by about 0.48 µV referred to the input.

![Figure 2](fig/f2.svg)

**Figure 2.** Input-referred offset relative to its value at 30 °C, chopper running, for boards B1–B5 at 10, 20, 30, 40 and 50 °C.

### 4.4 Comparison with the PA-2 preamplifier

Table 2 compares the median chopped board with the single PA-2 unit. At 10 Hz the PA-2 measured 3.4 nV/√Hz, so the new amplifier is quieter by a factor of 1.7 at that frequency, noticeably less than the factor of 3.0 obtained against the same board with its chopper disabled. The PA-2 remains better in three respects: its white noise at 3 kHz is lower (1.1 nV/√Hz), its bandwidth is 20 kHz against 4.2 kHz, and its input bias current is below 1 pA against 85 pA.

**Table 2.** Chopper-stabilised preamplifier (five boards; median unless stated otherwise) and the PA-2 reference (one unit).

| Quantity | This work, chopper running | PA-2 (one unit) |
|---|---|---|
| Noise density at 10 Hz (nV/√Hz) | 2.04 (mean) | 3.4 |
| Noise density at 3 kHz (nV/√Hz) | 1.7 | 1.1 |
| Noise, 0.1–10 Hz (nV p-p) | 59 | 95 |
| Offset drift, 10–50 °C (nV/°C) | 12 | 150 |
| −3 dB bandwidth (kHz) | 4.2 | 20 |
| Input bias current (pA) | 85 | < 1 |

## 5. Limitations

All measurements used a 50 Ω source. A thermopile with a resistance of several kilohms would add its own thermal noise, and the 85 pA bias current and its associated current noise would then matter; we did not measure current noise, and we did not test any source above 50 Ω. The five boards come from one fabrication lot, so the spread reported here probably understates lot-to-lot variation. The PA-2 comparison rests on a single unit. Drift was measured only between 10 °C and 50 °C and only with the chopper running. We did not connect a thermopile; the figures are amplifier properties, not system detection limits.

## 6. Conclusion

Chopping reduced the 10 Hz noise of this preamplifier by a factor of 3.0 relative to the same boards unchopped, and by a factor of 1.7 relative to our previous design, and brought the median 0.1–10 Hz noise to 59 nV peak-to-peak. The gain is specific to low frequencies: above about 500 Hz the chopped amplifier is slightly noisier, and its bandwidth is limited to 4.2 kHz. For signals below a few hertz from low-impedance sources the new stage is the better choice; for wide-band or high-impedance use, the PA-2 remains preferable until current noise has been measured.

## Acknowledgements

We thank Pavel Drozd for assembling the boards. This work was supported by the Regional Instrumentation Fund under grant RIF-2291.

## References

[1] H. Lindqvist and A. Moreau, "Offset and flicker-noise cancellation in precision amplifiers: a tutorial," *Journal of Analog Measurement*, vol. 12, pp. 101–124, 2011.

[2] R. Oyama, "Synchronous demodulation for microvolt signals," in *Proceedings of the Workshop on Low-Level Measurement*, pp. 33–40, 2015.

[3] C. Abara and J. Whitlock, "Charge injection and residual offset in chopped input stages," *Sensor Interface Letters*, vol. 4, no. 2, pp. 55–61, 2018.

[4] D. Suleimenov and I. Varga, "PA-2: a discrete JFET preamplifier for thermal detectors," Westmere Institute of Technology, Technical Note TN-17, 2019.
