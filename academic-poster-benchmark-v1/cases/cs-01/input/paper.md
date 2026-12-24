# Tidewater: Deferring Compaction to Idle Zones Reduces Write Amplification in Log-Structured Stores on Zoned Flash

*Synthetic study written for the Academic Poster Benchmark; not real research.*

Marisol Okonjo-Brandt¹, Teodor Halvorsen¹, Priyanka Deshmukh-Laine²

¹ Department of Computer Science, Kestrel Bay University
² Storage Systems Group, Aldermoor Institute of Technology

Correspondence: m.okonjo-brandt@kestrelbay.example

## Abstract

Log-structured merge (LSM) key-value stores rewrite the same data many times during compaction. On zoned flash, where a zone can only be appended to or reset as a whole, each rewrite costs device lifetime. We present Tidewater, a compaction scheduler that postpones the merge of a level until one of the zones holding that level becomes idle, and then merges in units of whole zones. We implemented Tidewater in Harrowdb, an open-source LSM engine, and compared it with the engine's default leveled compaction (LC) on a zoned NVMe drive. With 4 KB values, Tidewater lowered write amplification by 18% to 31% across four workloads (five runs each). The benefit depends on value size: it appears only for values of 1 KB or larger, and at 128 B and 512 B the difference from LC was not statistically significant. The median 99th-percentile (p99) write latency over all runs fell from 6.4 ms to 4.25 ms, but 3 of the 20 Tidewater runs still exceeded our 5 ms target. Tidewater pays for these gains with space: peak space amplification rose from 1.12 to 1.31. We did not evaluate crash-recovery time or multi-tenant devices.

## 1. Introduction

A leveled LSM tree keeps each level sorted by merging incoming files into the next level as soon as a size threshold is crossed [1]. The policy bounds read cost and space use, but every byte a user writes is rewritten once per level it passes through, and sometimes more. The ratio of bytes written to the device to bytes written by the user is the write amplification (WA). On conventional drives, a high WA costs throughput. On zoned flash it also costs endurance directly, because the host, not the drive, performs all garbage collection [2].

Zoned drives change the cost model in a second way. A zone is reclaimed only by resetting it, so a compaction that leaves a zone half full of live data forces a later copy of that data. Leveled compaction is unaware of zones: it chooses files by key range and size, and the live data it leaves behind is scattered across zones [3].

Tidewater starts from one observation. In update-heavy workloads, most zones that hold a level's files stop receiving new invalidations for long periods; we call such a zone *idle*. Merging a level while its zones are still being invalidated wastes work, since part of the output will be invalidated again before the next merge. Tidewater therefore waits.

Our contributions are:

- a zone-aware scheduler that defers a level's compaction until a zone becomes idle, bounded by a space budget (Section 2);
- an evaluation on four workloads and five value sizes against leveled compaction in the same engine (Section 4);
- an account of what the approach costs in space and where it does not help (Sections 4.2 and 5).

## 2. Design

Tidewater keeps, for every zone, a counter of bytes invalidated during the last *T* seconds. A zone is idle when this counter is below 1% of the zone's capacity; we use *T* = 30 s in all experiments. When a level exceeds its size threshold, LC would compact at once. Tidewater instead marks the level as *pending* and compacts it only when (a) one of its zones becomes idle, or (b) the store's total size exceeds a space budget, set to 1.35 times the size of the live data. Rule (b) guarantees that deferral cannot grow the store without bound.

When a pending level is compacted, Tidewater selects input files zone by zone, so that the zones it reads are emptied completely and can be reset without copying. Output files are sized to fill whole zones. Read paths are unchanged: pending levels are searched exactly as in LC, so point-lookup cost rises only by the number of extra files a pending level holds.

The scheduler adds 1,140 lines of code to Harrowdb and changes no on-disk format.

## 3. Experimental setup

**Hardware.** All runs used one server with a 32-core processor, 128 GB of memory and a 4 TB zoned NVMe solid-state drive with 1 GiB zones. We had two units of the same drive model and alternated between them; we had no access to a second model.

**Baseline.** The baseline is Harrowdb's default leveled compaction (LC) with its default settings, on the same drive and with the same zone allocator. We did not compare against tiered or universal compaction, which trade read cost for lower WA and would be a different point in the design space.

**Workloads.** Four workloads follow common key-value benchmark mixes [4]: *Ingest* (100% inserts), *Update-heavy* (50% updates, 50% reads), *Mixed* (25% updates, 70% reads, 5% inserts) and *Scan-heavy* (5% updates, 95% short range scans). Keys are 24 bytes and are drawn from a Zipfian distribution with skew 0.99, except in Ingest, where they are uniform.

**Procedure.** Each run preloads 200 GiB of data, then issues requests until 400 GiB of user data have been written. Every configuration was run five times (*n* = 5), each from a freshly reset drive. WA is the number of bytes written to the device divided by the number of bytes written by the user, measured over the 400 GiB phase. Differences between systems were tested with Welch's two-sided *t*-test at α = 0.05.

## 4. Results

### 4.1 Experiment 1: write amplification across workloads

Table 1 and Figure 1 give WA for the four workloads with 4 KB values. Tidewater lowered WA in every workload; the reduction ranged from 18.0% (Ingest) to 31.0% (Update-heavy), and all four differences were significant (*p* < 0.001). The reduction is largest where updates are frequent and skewed, because that is where a level's zones are most often still being invalidated when LC would compact them.

**Table 1.** Write amplification with 4 KB values, mean ± standard deviation over five runs.

| Workload | LC (baseline) | Tidewater | Reduction |
|---|---|---|---|
| Ingest | 11.84 ± 0.11 | 9.71 ± 0.07 | 18.0% |
| Update-heavy | 14.62 ± 0.19 | 10.09 ± 0.09 | 31.0% |
| Mixed | 12.95 ± 0.11 | 9.84 ± 0.10 | 24.0% |
| Scan-heavy | 12.10 ± 0.16 | 9.44 ± 0.11 | 22.0% |

![Figure 1](fig/f1.svg)

**Figure 1.** Write amplification by workload with 4 KB values. Bars are means of five runs; error bars are ± 1 standard deviation.

Throughput on the Update-heavy workload was 61.3 MiB/s with Tidewater and 58.9 MiB/s with LC. This difference was not statistically significant (*p* = 0.09), and we do not claim a throughput gain.

### 4.2 Experiment 2: value size

We repeated the Update-heavy workload with five value sizes (Figure 2). With values of 1 KB, 4 KB and 16 KB, Tidewater's WA was 15.0%, 31.0% and 29.0% lower than LC's. With small values the benefit disappears: at 512 B the WA was 10.86 against 11.08 for LC (2.0% lower, *p* = 0.18), and at 128 B it was 9.53 against 9.42 (1.2% higher, *p* = 0.41). Neither small-value difference was statistically significant.

The explanation is mechanical. With small values a zone holds many more keys, so under a skewed update pattern almost every zone keeps receiving invalidations and few zones ever qualify as idle. In the 128 B runs, 94% of compactions were triggered by the space budget (rule b) rather than by an idle zone, and Tidewater then behaves like LC with a larger size threshold.

![Figure 2](fig/f2.svg)

**Figure 2.** Write amplification against value size, Update-heavy workload, means of five runs.

### 4.3 Experiment 3: tail latency and space

Deferring compaction also removes some of the write stalls that occur when LC compacts several levels at once. Table 2 and Figure 3 report the p99 write latency of each configuration. Over all 20 runs per system, the median p99 write latency was 4.25 ms for Tidewater and 6.4 ms for LC. The improvement is not uniform: Tidewater's p99 stayed below our 5 ms target in 17 of 20 runs, and the slowest run, on the Scan-heavy workload, reached 9.7 ms. In that run a burst of budget-triggered compactions coincided with a long scan. LC met the target in 3 of 20 runs.

**Table 2.** p99 write latency in milliseconds with 4 KB values: median and slowest of five runs.

| Workload | LC median | LC slowest | Tidewater median | Tidewater slowest |
|---|---|---|---|---|
| Ingest | 5.2 | 6.1 | 3.6 | 4.4 |
| Update-heavy | 6.8 | 8.9 | 4.1 | 4.8 |
| Mixed | 6.4 | 7.7 | 4.3 | 5.6 |
| Scan-heavy | 7.1 | 10.4 | 4.7 | 9.7 |

![Figure 3](fig/f3.svg)

**Figure 3.** p99 write latency by workload. Bars show the median of five runs, diamonds the slowest run, and the dashed line the 5 ms target.

Mean latency moved the other way. The mean write latency on the Update-heavy workload was 212 µs with Tidewater and 198 µs with LC, about 7% higher, because pending levels add files to the write path's metadata checks. Tail latency is reported in milliseconds and mean latency in microseconds; the two should not be compared directly.

The cost of deferral is space. Peak space amplification (store size divided by live data size) was 1.31 with Tidewater and 1.12 with LC on the Update-heavy workload, that is, Tidewater needed about 17% more drive capacity at its peak. The value stays under the configured budget of 1.35.

## 5. Limitations

All measurements come from two units of a single drive model on one server; zone size, reset latency and over-provisioning differ between models, and we cannot say how the results transfer. Every run used a dedicated drive. We did not evaluate multi-tenant devices, where zones are shared between stores and another tenant's writes could prevent zones from becoming idle. We did not measure crash-recovery time; pending levels hold more files, so recovery may be slower, but we have no data. Read latency was recorded only as a sanity check and is not analysed here. Finally, the idle threshold (*T* = 30 s, 1% of capacity) was chosen on the Update-heavy workload and then reused; we did not tune it per workload, and did not study its sensitivity.

## 6. Conclusion

Waiting for a zone to go idle before compacting the level it belongs to lowers write amplification on zoned flash by 18% to 31% for 4 KB values, relative to leveled compaction in the same engine. The technique needs values of at least 1 KB to help, uses more space, and leaves occasional latency spikes on scan-heavy workloads. Whether it holds on shared devices and on other drive models is open.

## Acknowledgements

We thank Dr. Ingrid Vasquez-Moreau for lending the second drive and Callum Abernathy for help with the trace tooling. This work was supported by the Kestrel Bay Systems Research Fund under grant KB-SYS-2291.

## References

[1] R. Lindqvist and A. Oyelaran. Leveled merging in log-structured stores: cost bounds and practice. *Journal of Storage Engineering*, 14(2):101–129, 2019.

[2] H. Takemura, S. Brightwater and J. Elizondo. Host-managed garbage collection for zoned flash. In *Proceedings of the Workshop on Storage Architectures*, pages 33–41, 2021.

[3] D. Marchetti and L. Nwosu. Where does the live data go? Zone fragmentation under key-range compaction. *Systems Notes*, 7(4):12–20, 2022.

[4] P. Aaltonen and G. Ferreira. A workload suite for key-value stores. In *Proceedings of the Symposium on Data Systems Benchmarks*, pages 5–16, 2018.
