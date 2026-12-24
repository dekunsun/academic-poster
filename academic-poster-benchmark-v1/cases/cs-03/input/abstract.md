# Profile-Guided Inlining in an Ahead-of-Time Bytecode Compiler: Speedups Are Real but Uneven

*Synthetic study written for the Academic Poster Benchmark; not real research.*

Wiremu Tane-Harcourt¹, Ekaterina Volkonskaya¹, Dawit Gebremariam²

¹ Programming Systems Group, Glenhollow University
² Compiler Laboratory, Estuary Institute of Computing

Contact: w.tane-harcourt@glenhollow.example

## Abstract

Ahead-of-time compilers for stack bytecode usually decide what to inline from the size of the callee alone. We added a profile-guided inliner to Bramble, an ahead-of-time compiler for Larkspur bytecode, which ranks call sites by measured call frequency and inlines the hottest sites first under a code-growth budget. We evaluated it on the 23 single-threaded programs of the Fernbank suite, with profiles collected on the training inputs and timing done on the separate reference inputs (10 runs per program). The baseline is the same compiler at its highest optimisation level (`-O2`) with its size-based inliner; we did not compare against a just-in-time compiler.

The geometric-mean speedup over the baseline was 7.4%, but the effect was uneven: per-program changes ranged from a 2.1% slowdown to a 19.6% speedup. Seventeen of the 23 programs became significantly faster (*p* < 0.05), four showed no significant change, and two became slower. The speedup depends on a representative profile. When the profile was collected on an input with a different program configuration, the geometric-mean speedup fell to 2.9%. The gains have a price: the median increase in code size was 11.3% (largest increase 27.0%), and compile time rose by 38% on average, not counting the profiling run itself.

These results are for one 64-bit instruction set and one machine. Multi-threaded programs were not evaluated, because the profiler does not yet attribute calls to threads, and we did not measure energy use. We conclude that profile-guided inlining is worth offering as an option in this compiler, but not as a default: its average benefit hides regressions on individual programs, and it needs a profile that matches production inputs.

*This work was supported by the Glenhollow Open Toolchain Initiative, grant GOT-3306. We thank Saoirse Mbeki-Lindgren for maintaining the benchmark machines.*
