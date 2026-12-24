# Lab notes: CX-41 and mitochondrial network fragmentation in MF-7 fibroblasts

*Synthetic study written for the Academic Poster Benchmark; not real research.*

Notebook of Noor Abdelrahman-Lind, Cell Dynamics Lab, Greywater Institute of Molecular Biology. Supervisor: Casimir Wojcik. Imaging help: Tevita Faleafa (Greywater Light Microscopy Facility). Contact: noor.al@greywater-imb.example

Working title for the retreat poster: **Does the candidate uncoupler CX-41 fragment the mitochondrial network in mouse fibroblasts? First imaging results.**

## Question

CX-41 came out of Casimir's respirometry screen as a possible mild uncoupler. If it uncouples, the mitochondrial network should fragment within an hour. Aim: quantify fragmentation in MF-7 cells (immortalised mouse fibroblasts, stably expressing mito-GFP) as a function of CX-41 concentration.

## Protocol (as run so far)

- 96-well glass-bottom plates, 8,000 cells per well, imaged 24 h after seeding.
- Conditions: vehicle (0.1% DMSO), CX-41 at 1, 5 and 20 µM; three wells per condition per plate; 60 min at 37 °C before imaging.
- Spinning-disk confocal, 60× oil objective, four fields per well.
- Analysis: maximum projection, cell masks, skeletonised mitochondrial signal. A cell is scored "fragmented" when its mean branch length is below 1.5 µm. The threshold was set by eye on vehicle cells from plate 1.

## Entries

**12 Oct.** Plate 1 seeded (passage 14, thaw of 2 Oct).

**13 Oct.** Plate 1 treated and imaged. All 12 wells acquired. The 20 µM wells look sparse: many rounded cells, some detached.

**15 Oct.** Segmentation of plate 1 finished. Results in `data/wells.csv`. Fragmented fraction, pooled over the three wells: vehicle 22 of 155 cells (14.2%), 1 µM 30 of 183 (16.4%), 5 µM 70 of 151 (46.4%), 20 µM 59 of 71 (83.1%). The wells are noisy at 1 µM (7.1%, 15.3% and 25.0%).

Only 71 cells could be segmented at 20 µM (20, 24 and 27 per well) against 151 to 183 in the other conditions. So fewer than half the usual number of cells survived or stayed attached. The 83% may be dying cells and not a specific effect on fission. Viability has not been measured at any concentration.

**16 Oct.** Live series on plate 1 leftover well C4 (5 µM), one field, 31 cells tracked, frames at 0, 10, 20, 30, 45 and 60 min, file `data/timecourse_P1_C4.csv`. Fragmented cells: 5, 6, 9, 13, 15, 16 of 31, i.e. from 16.1% to 51.6% over 60 min. One well, one field, so this is an anecdote for now.

**19 Oct.** Plate 2 seeded (passage 15, same thaw as plate 1).

**20 Oct.** Plate 2 treated and imaged, same settings.

**23 Oct.** Segmentation of plate 2 done for vehicle, 1 µM and 5 µM. The 20 µM wells fail in the masking step (too few cells, debris); not yet segmented. Plate 2: vehicle 36 of 186 (19.4%), 1 µM 32 of 156 (20.5%), 5 µM 72 of 148 (48.6%).

Both plates pooled: vehicle 58 of 341 cells (17.0%), 1 µM 62 of 339 (18.3%), 5 µM 142 of 299 (47.5%). 20 µM: plate 1 only, 59 of 71 (83.1%). Mean branch length per well goes the same way: about 2.8 µm in vehicle, 1.8 µm at 5 µM.

Figure draft: `fig/f1.svg` (one marker per well).

**26 Oct.** Meeting with Casimir. Points:

- The two plates come from the same thaw, one passage apart. They are technical repeats, not independent biological replicates. n = 1 for now. No statistics until there are three independent experiments.
- 1 µM is indistinguishable from vehicle by eye; do not claim "no effect at 1 µM" either, the wells are too noisy.
- 5 µM looks real and is consistent across both plates (six wells, 38% to 54%, all above every vehicle well).
- Do not put 20 µM on the poster as a dose-response point without a viability control.
- We have no evidence yet that CX-41 uncouples in these cells. Fragmentation is compatible with uncoupling but also with general toxicity.

**28 Oct.** Checked the automated scoring against my own manual calls on 40 cells from plate 1 (10 per condition): 34 of 40 agree (85%). All six disagreements are cells I called "intermediate". The scoring was not blinded: I knew the condition.

## Not yet measured / missing

- Membrane potential (TMRM): dye arrived 27 Oct, no experiment run yet.
- Cellular ATP: not measured.
- Viability (propidium iodide or similar): not measured at any concentration.
- Plate 2, 20 µM: images exist, segmentation pending.
- Reversibility after washout: not tested.
- Positive control with a known uncoupler: not included on plates 1 and 2.
- Independent biological replicates: none yet (need two more thaws).
- Blinded manual validation by a second person: not done.

## TODO

- [ ] Fix masking for sparse wells, finish plate 2 at 20 µM.
- [ ] Plates 3 and 4 from new thaws, with a known-uncoupler positive control and a viability stain; add 2.5 and 10 µM.
- [ ] TMRM at 5 µM, 60 min.
- [ ] Ask Tevita to score 100 cells blind.

## What I think can go on the poster today

Preliminary: at 5 µM CX-41 for 60 min, roughly half of MF-7 cells (47.5%, 142 of 299, two plates from one thaw) had a fragmented network, against 17.0% in vehicle. Everything else is open.
