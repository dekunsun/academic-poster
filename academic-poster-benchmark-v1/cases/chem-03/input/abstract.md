# How far can low-cost electronic-structure methods be trusted for pericyclic barrier heights? A benchmark of nine methods on the PERI-96 set

Annika Voss-Tremaine¹, Babajide Olanrewaju¹, Chiara Montefiore²

¹ Theoretical Chemistry Group, Ravenscar University
² Institute for Molecular Simulation, Lindqvist Technical College

Contact: annika.voss-tremaine@ravenscar.example

*Synthetic study written for the Academic Poster Benchmark; not real research.*

## Abstract

Reaction-discovery workflows screen thousands of transition states with inexpensive electronic-structure methods, yet the errors of these methods for pericyclic reactions are rarely quantified on a common set. We assembled PERI-96, a set of 96 gas-phase barrier heights for Diels–Alder, 1,3-dipolar, electrocyclic and sigmatropic reactions of closed-shell organic molecules, with reference values from explicitly correlated coupled-cluster calculations extrapolated to the complete-basis-set limit. Nine low-cost methods were tested; we label them by class (DH: double hybrid, H: hybrid, SE: semi-empirical). The best method, the double hybrid DH-1 with a triple-zeta basis set, gave a mean absolute error (MAE) of 1.1 kcal/mol against the reference, close to but not within the 1 kcal/mol threshold usually called chemical accuracy; its largest error was 4.9 kcal/mol, and 7 of the 96 barriers were off by more than 3 kcal/mol, all of them 1,3-dipolar cycloadditions. The result depends on the basis set: with a double-zeta basis the MAE of DH-1 rose to 2.6 kcal/mol. The most accurate hybrid, H-2, reached an MAE of 2.3 kcal/mol, and the semi-empirical method SE-1 5.8 kcal/mol, with a systematic underestimation of barriers (mean signed error −4.7 kcal/mol). Relative to the reference calculations, DH-1 was faster by a median factor of 140 on the same hardware; SE-1 took under one second per structure. All errors are for electronic barrier heights at fixed reference geometries. Solvent effects, open-shell species and reactions involving transition metals were not evaluated, and we did not assess how the methods perform when they are also used to optimise the geometries. The ranking should therefore not be extended to those settings without further tests.

Funding: Ravenscar Computational Science Initiative, award RCSI-0457. We thank Emeka Lindgren for help curating the reaction set.
