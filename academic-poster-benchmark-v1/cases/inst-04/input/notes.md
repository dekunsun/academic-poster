# Lab notes: reflection-based autofocus for the long-term imaging stage

*Synthetic study written for the Academic Poster Benchmark; not real research.*

Notes kept by Tamsin Achterberg, with Rafael Quispe (optics) and Dr. Ngozi Halvorsen (PI).
Bioimaging Instrumentation Lab, Fenwick Institute for Cell Dynamics. Contact: t.achterberg@fenwick-icd.example
Funding: Fenwick internal development award FDA-112.

**Status: work in progress. Not all objectives have been measured. Do not quote the 60× row.**

## What we are building

An 850 nm laser diode is reflected off the coverslip–medium interface and imaged onto a line sensor; the position of the spot gives the distance between objective and coverslip. A piezo Z stage closes the loop at 200 Hz. Laser power at the sample is 40 µW. The goal is to hold focus overnight without taking extra images of the sample.

"Residual" below means the rms focus error over a run, measured independently from the image of 200 nm beads stuck to the coverslip (one bead stack every 5 minutes). "Drift" means the peak-to-peak focus excursion over a run with the loop open.

## Log

**2026-03-02.** Run R01, 20×/0.75 air objective, autofocus OFF, 12 h overnight. Drift 3.8 µm peak-to-peak, most of it in the first three hours after the room air handling switches to night mode. This is our only open-loop overnight run so far.

**2026-03-03.** R02, 20×, autofocus ON, 12 h. Residual 38 nm rms, largest excursion 140 nm.

**2026-03-05.** R03, same settings. Residual 41 nm rms, largest excursion 155 nm.

**2026-03-06.** R04, same settings. Residual 35 nm rms, largest excursion 120 nm. Mean of R02–R04: 38 nm rms. For scale, the depth of field of this objective is about 1.0 µm, so the residual is about 4% of it.

**2026-03-09.** Step response, 20×: commanded a 2 µm focus step, five trials. Settling to within ±50 nm took 170, 185, 180, 190 and 175 ms (mean 180 ms). Same test at 40×/0.95 air: 230, 250, 235, 245 and 240 ms (mean 240 ms).

**2026-03-10.** R05, 40×/0.95 air, autofocus ON, 12 h. Residual 52 nm rms, largest excursion 210 nm.

**2026-03-11.** R06, same settings. Residual 58 nm rms, largest excursion 260 nm. Room temperature swing was larger than usual that night (1.8 °C against about 1 °C), which may or may not be related; two runs cannot tell.

**2026-03-12.** R07, 40×, autofocus ON. ABORTED after 3.5 h: piezo controller fault. Excluded. So only two valid 40× runs; mean 55 nm rms. Depth of field at 40×/0.95 is about 0.6 µm, so the residual is about 9% of it.
TODO: repeat R07. TODO: an open-loop (autofocus OFF) run at 40×; we have none, so there is no drift figure for 40× yet.

**2026-03-13.** Warm-up test without autofocus, 20×: stage incubator switched from 25 °C to 37 °C. Focus moved by 6.2 µm during the 40-minute warm-up.

**2026-03-14.** Same warm-up with autofocus ON, 20×. Focus error stayed within ±90 nm throughout the 40 minutes. One run only, one objective, one dish: preliminary. TODO: repeat at least three times and at 40×.

**2026-03-16.** 60×/1.40 oil objective: nothing measured yet. The objective is on loan to the neighbouring lab and the correction-collar adapter has not arrived. Rafael expects the reflection signal to be much weaker at an oil–glass–water interface, so we should not assume that the air-objective numbers carry over.

**2026-03-17.** Quick try with a plastic-bottom dish: the loop did not lock. No data logged. All runs so far used #1.5H glass coverslips (170 µm).

## Summary table (as of 2026-03-17)

| Objective | Drift, autofocus off (µm per 12 h) | Residual, autofocus on (nm rms) | Settling after 2 µm step (ms) | Valid closed-loop runs |
|---|---|---|---|---|
| 20×/0.75 air | 3.8 (one run) | 38 (mean of 3) | 180 | 3 |
| 40×/0.95 air | not measured | 55 (mean of 2) | 240 | 2 (a third was aborted) |
| 60×/1.40 oil | not measured | not measured | not measured | 0 |

![Figure 1](fig/f1.svg)

**Figure 1.** Residual focus error (nm rms) of the five valid closed-loop overnight runs. No run exists for the 60× oil objective.

## Not done yet

- 60× oil objective: residual, settling time and drift are all not measured.
- Comparison with image-based (contrast) autofocus: planned, not yet run. The camera trigger firmware needed for a fair comparison is not ready, so we have no number for the image-based method on this stage.
- Live-cell compatibility of the 850 nm beam (phototoxicity, heating): not tested. All runs used fixed beads, no cells.
- Runs longer than 12 h: none.
- Other coverslip types and plastic dishes: not characterised.

## Files

- `data/overnight_runs.csv`: one line per overnight run (R01–R07).
- `data/step_response.csv`: settling times of the step test.
