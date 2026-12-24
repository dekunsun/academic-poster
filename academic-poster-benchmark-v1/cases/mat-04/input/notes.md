# Lab notes: ZIF-8 / 6FDA-DAM mixed-matrix membranes for CO₂/N₂

*Synthetic study written for the Academic Poster Benchmark; not real research.*

Notebook of Rutendo Okwuosa, Membrane Separations Lab, Tidewater Institute of Technology.
Supervisor: Prof. Caius Abergavenny. SEM help: Linnea Sjöberg.
Contact: r.okwuosa@tidewater-tech.example

**Question.** Does adding ZIF-8 nanoparticles to a 6FDA-DAM polyimide film raise CO₂ permeability without costing CO₂/N₂ selectivity? I need a poster for the group retreat on 2026-12-04, so this file collects what exists so far.

## 2026-10-12 (Mon): casting

- ZIF-8 batch Z-14, particle size about 90 nm by DLS. Primed with 10% of the polymer before adding the rest, as in the group protocol.
- Dopes in chloroform at nominal loadings of 0, 5, 10, 15 and 20 wt% ZIF-8. Two films per loading (A and B) cast from the same dope into glass rings.
- Slow evaporation under a funnel for 48 h, then 120 °C under vacuum for 24 h.
- Loadings are nominal (from weighed masses). TGA to check the real loading: not done yet.

## 2026-10-14 (Wed): films out of the oven

- 0, 5, 10, 15 wt%: free-standing, look uniform. Thickness by micrometer 62–75 µm (per film in the CSV).
- 20 wt%: both films cracked during drying and could not be mounted. No permeation data exist at this loading.
- TODO: repeat the 20 wt% casting with a slower evaporation and a lower drying temperature.

## 2026-10-19 to 2026-10-23: single-gas permeation

Constant-volume rig, 35 °C, 2 bar feed, pure N₂ first, then pure CO₂. Permeability in Barrer. Full table in `data/permeation.csv`; summary here.

| Loading (wt%) | Film | P(CO₂) (Barrer) | P(N₂) (Barrer) | Ideal selectivity |
|---|---|---|---|---|
| 0 | A | 412 | 18.9 | 21.8 |
| 0 | B | 428 | 19.3 | 22.2 |
| 5 | A | 505 | 22.4 | 22.5 |
| 5 | B | 521 | 23.6 | 22.1 |
| 10 | A | 640 | 27.1 | 23.6 |
| 10 | B | 668 | 28.9 | 23.1 |
| 15 | A | 702 | 33.0 | 21.3 |
| 15 | B | 815 | 47.9 | 17.0 |

Notes to self:

- Neat polymer: mean P(CO₂) 420 Barrer. At 5 wt% the mean is 513 Barrer, at 10 wt% it is 654 Barrer, i.e. 56% above the neat films.
- Ideal selectivity at 10 wt% (23.6 and 23.1) is a little above the neat films (21.8 and 22.2). With two films per loading I can't claim an improvement; the honest reading is "selectivity roughly maintained up to 10 wt%".
- 15 wt%: the two films disagree badly, 702 against 815 Barrer, and film B has a much higher N₂ permeability, which pulls its selectivity down to 17.0. That pattern looks like non-selective gaps at the particle–polymer interface or a pinhole. I won't average the two; report them separately and flag B as a suspected defect until SEM says otherwise.
- "Ideal selectivity" here is the ratio of two single-gas permeabilities. It is not a mixed-gas separation factor.

Figure: `fig/f1.svg` (P(CO₂) against loading, every film as its own point).

## 2026-11-03 (Tue): first aging check

- Re-measured film 10-A after 14 days stored in lab air: P(CO₂) 548 Barrer, down from 640, a loss of 14.4%. P(N₂) 23.9 Barrer, so ideal selectivity 22.9. See `data/aging.csv`.
- Only this one film has been re-measured. The neat films have not been re-measured yet, so I can't say whether the filler slows, speeds up or does not affect physical aging.
- TODO: re-measure 0-A and 0-B at the same age; continue to 30 and 60 days.

## 2026-11-10 (Tue): meeting with Caius

- He asked whether the 10 wt% result holds under a realistic feed. I don't know yet. Mixed-gas permeation (15/85 CO₂/N₂) has not been measured; the mixed-gas rig is booked for the week of 2026-11-24.
- Humid feed: not measured. No plan yet.
- CO₂ plasticisation (pressure sweep to 20 bar): not measured.
- SEM cross-sections of 10-B and 15-B are with Linnea; images pending. Until then, the defect explanation for 15-B is a guess.
- He also pointed out that everything so far uses one ZIF-8 batch and one dope per loading.

## Where this stands

- Preliminary. Two films per loading, one particle batch, single-gas data at one temperature and one pressure.
- Solid enough to show: permeability rises with loading up to 10 wt% and ideal selectivity is roughly maintained there.
- Not solid: anything at 15 wt% (films disagree), anything at 20 wt% (no data), anything about aging trends, anything about mixed-gas or humid performance.

## Open TODOs

- [ ] Recast 20 wt%
- [ ] TGA on all films for actual loading
- [ ] Mixed-gas run, week of 2026-11-24
- [ ] Aging: neat films at 14 days; all films at 30 and 60 days
- [ ] SEM images from Linnea
- [ ] Third film per loading if the dope volume allows
