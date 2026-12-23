# Lab notes: TITRA-ARM, a benchtop robot arm for acid-base titration

*Synthetic study written for the Academic Poster Benchmark; not real research.*

Notebook of Odalys Ferreira-Lund, with Kwabena Asante-Mills (hardware) and Ingrid Solheim-Park (supervisor).
Automation Bench, Greyfield Institute of Analytical Science.

Status: research in progress. Nothing here has been checked by a second person yet.

## Aim

Replace the manual burette titration of our acetic acid teaching samples with a six-axis benchtop arm that (a) dispenses 0.1 M NaOH titrant with an air-displacement pipette tool and (b) reads the phenolphthalein endpoint with a camera above the beaker. Question for the group meeting poster: is the arm precise enough, and does its endpoint agree with a careful manual titration?

## 2026-03-02 (Mon): gravimetric dispense test

- Pipette tool on the arm, deionized water at 21 °C, density taken as 0.998 g/mL. Balance reads to 0.01 mg, draft shield closed.
- Three nominal volumes: 10, 50 and 200 µL, 10 dispenses each, fresh tip per volume. Raw data in `data/dispense.csv`.
- Results (mean, CV, bias against nominal):
  - 10 µL: mean 10.01 µL, CV 3.7%, bias +0.1%
  - 50 µL: mean 50.24 µL, CV 1.0%, bias +0.5%
  - 200 µL: mean 199.95 µL, CV 0.4%, bias -0.03%
- So the CV is between 0.4% and 3.7% depending on volume, and it is worst at 10 µL, which is the step size we planned to use near the endpoint. Mean bias is within ±0.5% at all three volumes.
- Plot of every dispense as percent deviation from nominal: `fig/f1.svg`.
- Water only. Viscous liquids (the 50% glycerol standard) and volatile solvents: not yet measured.
- TODO: repeat on a second day; one day and one tip box is not a precision study.

## 2026-03-05 (Thu): first endpoint comparison

- Protocol: 10.00 mL of sample by volumetric pipette, 2 drops of indicator, stir bar at 300 rpm. The arm adds titrant in 200 µL steps until the camera sees the first pink flash, then in 10 µL steps; endpoint = first frame where the hue threshold holds for 30 s.
- Manual titration of a second aliquot of the same sample by me, 25 mL burette, read to 0.05 mL.
- 8 samples done so far out of the 30 planned. Data in `data/titration.csv`.
- Robot minus manual endpoint volume: mean +0.043 mL (SD 0.028 mL), range +0.01 to +0.08 mL. The robot endpoint was higher in all 8 samples. Relative to the mean manual volume of 11.96 mL this is about 0.4%.
- Preliminary: n = 8, one operator, one day, one batch of titrant.
- The sign is consistent, so this looks like a systematic offset and not noise. Candidates: the hue threshold is conservative, so the arm adds several more 10 µL steps after a person would have stopped; or I stop early by eye. We cannot say which method is closer to the truth: accuracy against a certified reference (KHP primary standard) has not yet been measured. What we have is agreement between two methods, nothing more.
- TODO: run the primary standard on both methods (Kwabena is ordering it).
- TODO: try a 15 s hold and see whether the offset shrinks.

## 2026-03-09 (Mon): timing

- Robot time per titration from the controller log, same 8 runs: mean 400 s (6 min 40 s), shortest 384 s, longest 420 s.
- I guess about 4 minutes for a manual titration, but that is a guess: nobody has timed it. So per sample the arm is probably slower than a person. The point of the arm is that it runs unattended, not that it is quick.
- TODO: time 10 manual titrations properly before we put any throughput comparison on a slide.

## 2026-03-11 (Wed): reliability, and what is still missing

- Tip pickup failed twice in 46 pickups so far (arm stopped and waited for me both times). Kwabena suspects the tip rack is 0.5 mm off after the last re-homing.
- Carry-over between samples: not yet tested. The tip is changed for every sample but the stir bar and the camera shroud are shared. Plan: alternate high and blank samples, 5 pairs.
- Overnight unattended run of all 30 samples: not yet attempted, and pointless until the tip pickup fault is fixed.
- The remaining 22 endpoint comparisons: waiting for the new titrant batch.

## Open TODO list

1. Primary standard on both methods (accuracy, not just agreement).
2. Remaining 22 of 30 comparison samples.
3. Carry-over test.
4. Dispense test with 50% glycerol.
5. Fix tip rack offset, then the overnight run.
6. Time the manual method.

## What I would put on the poster today

Dispense precision is fine at 50 and 200 µL and marginal at 10 µL. The endpoint agrees with manual titration to within 0.08 mL on 8 samples, with a small consistent positive offset. Everything else is open.
