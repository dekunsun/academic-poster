# Evidence: `claims.json`

Every number that can appear on the poster is listed here before any layout. The poster binds each displayed
number to its record with `data-claim="<id>"`.

`claims.mjs` reads **all** visible text, not just the tagged numbers. Any other number must equal the value of
some claim, or it fails as UNTRACED_NUMBER. Not counted:
- panel numbers, and labels such as "Fig. 3", "Table 2", "§5.6" or "arXiv:2603.12612", also in Chinese,
  Japanese and Korean (图2, 表1, 第3节, 그림 2);
- names with digits: GPT-4, Llama-3 70B, L2, 3D, hit@50;
- years, dates such as 2024-05-12, subscripts, affiliation marks in the masthead, and maths in `<math>`.

Both ends of a range count: "35–99%" needs a claim for 35 and for 99%, or one claim with the value `35–99%`.

A unit may touch its number: `500ms`, `3.2GHz` and `2x` are checked like `500 ms`. Where the unit is also a
common name, the joined form is **not** checked: G, T, A, B, M, D, F, S, L, C, N, J, `k`, `d`, `m`, `pm` and `in`
(5G, 3T, 2A, 16S; model sizes such as 7B). A joined K is checked (`300K`) unless it reads as a name (`4K`, `ImageNet 21K`).
Put a space before such a unit (`7 T`, `10 m`), and tag the number.

A number with no `data-claim` whose value equals some claim's value is let through, since a finding is often
repeated in a sentence. Nothing ties it to that claim, though: `claims.mjs` lists these as `untaggedMatches`
for a person to check. Tag every finding, repeats included, and the list stays empty.

For anything else that is not a finding (a model called "Gemma 4", "Fix 1", an RTX 4090, a licence version),
wrap it in `<span data-noclaim>`. Use that sparingly: a result is never a non-finding.

## Format

```json
{
  "version": 1,
  "sources": {
    "root": "../my-project",
    "repository": "https://github.com/me/my-project",
    "commit": "3f2c1ab"
  },
  "claims": [
    {
      "id": "C1",
      "value": "0.95",
      "unit": "value F1",
      "status": "Verified",
      "source": { "file": "README.md", "locator": "Finding 1, table row 2", "quote": "| Modern OCR | 0.95 | 0.98 |" },
      "conditions": "Butler test pages, modern OCR",
      "qualifiers": []
    },
    {
      "id": "C3",
      "value": "+0.35",
      "unit": "value F1",
      "status": "Derived",
      "derived": { "from": ["C1", "C2"], "formula": "C1 - C2", "decimals": 2 },
      "conditions": "same pages as C1 and C2"
    }
  ]
}
```

### `sources`
- `root` is the folder the source files live in, relative to `claims.json`.
- `repository` and `commit` record where a public source can be fetched, so anyone can check it.
- `claims.mjs --sources <dir>` overrides `root`.

### Each claim

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Short and unique (`C1`, `C2`, …) |
| `value` | yes | Exactly as it will be shown (`0.95`, `14 / 34`, `−0.0053`, `198:1`) |
| `unit` | yes | What the number measures |
| `status` | yes | See below |
| `source` | yes, except Derived | `file` (relative to the sources root), `locator` (table, section, line, field), `quote` (copied from the file, unchanged), and for a table row `cell` (see below) |
| `conditions` | yes | Baseline, dataset, split, setting: whatever the number depends on |
| `qualifiers` | no | Words that must stay next to the number on the poster ("exploratory", "single run", "in 2 of 3 settings") |
| `derived` | Derived only | `from` (claim ids), `formula` (`+ - * / ( )`, ids, numbers), `decimals` |

### Quotes
- **Copy them; never paraphrase.** The check ignores Markdown emphasis (`**`, `_`, backticks), table pipes
  and line breaks, but nothing else.
- For a long passage, quote the shortest span that contains the number.
- To skip words in the middle, use `...`. The parts must be in the file in that order, within about 3,000
  characters of each other.
- A word broken across lines with a hyphen (`evalu-` / `ation`) matches either way.
- Numbers are read as numbers: `1,234` is 1234, but `1.76 312.0` stays two numbers. Number words count:
  `nine` never matches a quote that says `eight`.
- LaTeX numbers are read as printed: a quote with `45\%`, `8{,}000` or `$3.5\times10^{-9}$` supports `45%`,
  `8,000` and `3.5×10⁻⁹`. Copy the quote as the `.tex` file has it.
- **Exact match.** Every number in `value` must be in the quote as written: same digits, same sign, same
  exponent (`10⁻³`, `10^-3` and `1e-3` each match only themselves), the same comparison sign (`<`, `>`, `≤`,
  `≥`, `≈`) and the same `%` or unit word right after it (`5 mg` is not `5 g`; `95%` is not `95`). The poster
  must then show `value` itself, character for character. A `%` may stand outside the tag, or in the head of the
  table column or row: a bare `95` then supports a quoted `95%`.
- **Rounding only when declared.** To show `0.95` for a quoted `0.9512`, add `"rounded": true` to `source`.
  Without it the check fails. Rounding never changes a sign, and any other change is Derived.
- **Other units, round tens.** File the source's number as its own claim, and the poster's number as Derived
  from it: 6.8 h shown as `408 min` is `"formula": "C1 * 60"`; 968 ns shown as `about 970 ns` is
  `"formula": "C1", "decimals": -1` (tens; -2 is hundreds).
- **What no script can judge.** Whether the unit, baseline and conditions stated on the poster are the ones
  the source means. `claims.mjs --json` lists every claim's `unit` and `conditions` under `humanReview`; tell
  the person to confirm them.
- **Sources folder.** `sources.root` in `claims.json` must be inside the folder that holds `claims.json`.
  A wider folder has to be given by the person, with `--sources <folder>`.
- **After a hand edit** in the browser, the number stays flagged. Update its record and quote, then run
  `claims.mjs --accept-edits`: the mark is cleared only if the new value passes its source check.
- **Table rows.** A row holds several numbers, so a value from the wrong column would still be "in the
  quote". Give `"cell": n`, the 1-based position of the value among the row's non-empty cells (split by `|`
  or by two or more spaces). The check then requires the value in that cell. Rows from `tables.mjs` are
  written for this: one row a line, ` | ` between cells, a dash in an empty cell.

## Statuses

| Status | Use when | On the poster |
|---|---|---|
| Verified | The quote is in the source file and contains the value | Allowed |
| Derived | Computed from Verified or Derived claims; the formula reproduces the value | Allowed; say "difference", "ratio" and so on |
| Unverified | The source exists but cannot be checked by machine (a scan, a photo, a talk) | Allowed only on a draft; the report lists it |
| Conflicting | The source says something else | Not allowed: fix the poster or the record |
| User-modified | Edited by hand after it was checked | Draft until re-checked |

`claims.mjs` decides Verified and Conflicting by reading the file. The `status` you write is a claim about
the evidence, and the script tests it:
- a Verified record whose quote is not in the file, or whose quote lacks the value, fails as Conflicting;
- a Verified record whose file cannot be opened is NOT VERIFIED.

**Qualifiers** must sit with their number on the poster. They count only in:
- the same sentence block, list item, stat card or table row;
- for a table, its caption and header row;
- for a table or a group of stat cards, the sentence right before it;
- the panel's lead sentence (`.lede`).

Write the qualifier as the poster says it: "one submission" is not found in "one borderline submission".

## Final re-check, before delivery

Read every sentence with a number and compare it with its record:

1. **Number and unit.** Same digits, same unit, same rounding direction.
2. **Baseline.** "+0.35" says over what.
3. **Conditions.** Dataset, split, model, setting.
4. **Qualifiers.** "suggests" stays "suggests"; "exploratory", "single run" and "n = 3" stay attached.
5. **Scope.** No claim broader than the source: one dataset is not "in general".

Then run `claims.mjs` again.

## Never

- Invent a number, a result, a figure, an error bar or a significance mark.
- Fill a box with plausible results the work does not have. Leave it out and say so.
- Invent affiliations, venues, acceptance or funding.
