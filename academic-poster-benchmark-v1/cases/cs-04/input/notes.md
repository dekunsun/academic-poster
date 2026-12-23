# Lab notes: encrypted DNS latency from home networks (working title)

*Synthetic study written for the Academic Poster Benchmark; not real research.*

Notebook kept by Nomvula Dlamini-Åkesson, with Rafael Quintanilha (probe firmware) and Hye-jin Seo (analysis).
Supervisor: Prof. Bartholomew Okeke. Network Measurement Lab, Tarn Valley University.
Contact: n.dlamini@tarnvalley.example. Probe hardware paid from TVU seed award SA-2025-118.

**Question.** How much slower is DNS over HTTPS (DoH) than ordinary unencrypted DNS (Do53) when measured from inside home networks, rather than from data centres?

**Plan.** 14 vantage points: 11 home broadband lines (fibre, cable, DSL) and 3 cellular. Each probe sends one query every 30 s per protocol for 7 days (20,160 queries per protocol), random names from a fixed list of 2,000 domains, to the same public resolver over both protocols. DoH queries reuse an open connection ("warm"); cold-start queries (new connection, full handshake) are a separate test.

---

## 3 March

Probes V01–V06 shipped to volunteers last week, all six online today. Rafael flashed firmware 0.4.

Problem found tonight: V06 logs times in microseconds, the others in milliseconds (old build of the logger). Values from V06 looked 1000 times too slow. Hye-jin converts V06 on import; `latency_summary.csv` is in ms everywhere. TODO: re-flash V06 before the next round so this cannot happen again.

## 10 March

First 7-day window complete for V01–V06. V07–V09 installed (two DSL lines, one cable). V10 and V11 (fibre) are with volunteers but not yet online. The three cellular probes (V12–V14) are not deployed: SIM contracts are still with purchasing.

## 17 March

7-day windows complete for all nine online probes. Summary in `data/latency_summary.csv`, draft plot in `fig/f1.svg`.

Warm DoH vs Do53, median resolution time per vantage point:

- Median across the nine vantage points: Do53 17.4 ms, warm DoH 23.9 ms. So about 6.5 ms slower at the median.
- DoH was slower on 7 of the 9 lines. On the two DSL lines (V07, V08) DoH was slightly *faster* (by 1.8 ms and 1.7 ms). No explanation yet. Guess: the DSL modems forward Do53 through a slow built-in proxy. Not checked.
- Tail is worse than the median suggests: the DoH 95th percentile was 1.8 to 3.4 times the Do53 95th percentile, depending on the line (worst: V06, 133 ms vs 39 ms).

These are nine lines, all volunteers from our own department, all in one metropolitan area and all over IPv4. Preliminary. Do not quote the 6.5 ms as "the cost of DoH".

## 19 March

Hye-jin checked whether the DoH penalty follows distance to the resolver. Per-line difference (DoH median minus Do53 median) against round-trip time to the resolver: Pearson r = 0.70, n = 9. With nine points the interval on r is very wide, and the two DSL lines pull the fit. We have not tested any causal explanation; access type and round-trip time are confounded here (all fibre lines are close to the resolver). Treat as a hint for what to measure next, nothing more.

Bartholomew asked whether one resolver is enough. Agreed it is not: everything so far uses a single public resolver. A second and third resolver are configured in firmware 0.5 but no data yet.

## 24 March

Cold-start test (new connection for every query, 500 queries per probe) ran on four probes only: V01, V02, V04, V05. Median cold DoH resolution time per probe: 96, 88, 131 and 142 ms (file `data/cold_start.csv`), i.e. 88 to 142 ms, several times the warm figure. The other five probes run firmware 0.4, which cannot force a new connection; cold-start on those is not yet measured.

Rafael: firmware 0.5 for all probes by mid-April.

---

## Status of results

| Item | Status |
|---|---|
| Warm DoH vs Do53, IPv4, 9 home lines | done, preliminary |
| V10, V11 (fibre) | probes not online, no data |
| Cellular (V12–V14) | not deployed, not yet measured |
| IPv6 | not yet measured (firmware 0.4 is IPv4 only) |
| Cold-start DoH | 4 of 9 probes; remaining 5 not yet measured |
| Second and third resolver | configured, no data yet |
| Query failure rates | logged but not yet analysed |
| Effect on page load time | not measured; out of scope for now |

## TODO

- [ ] Re-flash V06 (unit bug) and all firmware 0.4 probes.
- [ ] Bring V10 and V11 online; chase purchasing about SIM cards.
- [ ] IPv6 round once firmware 0.5 is out.
- [ ] Analyse failure and timeout counts; DoH timeouts looked more frequent on V09 but nobody has counted.
- [ ] Bootstrap confidence intervals for the per-line medians. None computed so far.
- [ ] Ask the two DSL volunteers for modem model numbers.

## Draft message for the poster (to be checked)

From nine home broadband lines in one city, warm DoH was a few milliseconds slower than Do53 at the median (23.9 ms vs 17.4 ms) and two to three times slower in the tail; first-query cost is much higher (88–142 ms on the four lines tested). Cellular, IPv6 and other resolvers are still to come.
