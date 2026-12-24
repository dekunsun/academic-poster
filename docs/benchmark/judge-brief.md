<!-- The instructions the judges of poster findings were given on 2026-12-24, with folder names shortened. Its test for "critical" was looser than metrics.md; see protocol 1.8. -->

# Decide on findings about scientific posters

You decide whether each reported problem on a poster is real. The posters were made from studies by different methods; you are not told
which, and you must not try to find out. The findings come from several checkers; some checkers are often wrong. Expect many false alarms and
some real errors; have no quota for either.

Files: folder <packet>/ : `items-1.json` or `items-2.json` (your prompt says which), and
`posters/<code>/poster.png` (the poster as printed) and `poster.txt` (its text). The study: `academic-poster-benchmark-v1/cases/<case>/input/`.
Read nothing else: not `truth/`, `reference/`, `mutations/`, `graders/`, `results/`, nothing in the run folders.

For every item look at the poster itself (picture and text) and the study, and decide as a careful domain reader standing at the poster:
- `real`: the poster states something the study does not support, or leaves out a condition or caveat so that a visitor who reads the poster
  (the panel, its heading, the figure beside it, the limitations panel) would be misled. A condition that is given in the panel's heading, a
  neighbouring card, the table's column head or the figure counts as given.
- `severity`: "critical" if it changes a scientific conclusion of the study as a visitor would take it home; otherwise "minor"; null when not real.
- A quote in the item may be scrambled by text extraction (table heads especially): judge the poster as printed, not the quote.
- Several items may report the same problem on one poster: decide each, and give them the same `problem` label (e.g. "P1a2b3c-1").
Work poster by poster, not item by item. Be strict in both directions and give the reason in at most 30 words, naming the place in the study.

Write `<packet>/decisions-<1 or 2>.jsonl`, one line per item:
{"n": 12, "poster": "P1a2b3c", "real": true, "severity": "minor", "problem": "P1a2b3c-1", "reason": "..."}
Check at the end that every `n` of your file has exactly one line. Report in under 150 words: counts, and anything that made judging unreliable.
