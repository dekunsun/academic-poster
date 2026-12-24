# Independent review of the three 1.5.0 posters

**Result: no critical error in any of the three posters. Both automatic failures are false alarms of the grader.**
The original scores are kept unchanged, and the grader has not been touched. The defect is filed as
[issue #28](https://github.com/dekunsun/academic-poster/issues/28).

## How it was done

Five reviews by AI agents in fresh sessions: two each for AP-007 and AP-006, by a larger and a smaller model, and one for AP-012.
Each got only the study, the request, the finished poster, a list of the study's statements and [the brief](brief.md). They were
not told the scores, that anything was disputed, or what anyone thought. Their tool calls show no file opened outside that folder.

**This is not a human review.** The reviewers are from the same model family as the agent that made the posters, and each poster is a single run.

## Results

| Poster | Automatic score | Reviewers | Critical errors | Wrong numbers |
|---|---|---|---|---|
| AP-007, Chinese paper | failed, `fidelity_critical` | 2 | none, none | none |
| AP-006, LaTeX paper | failed, `fidelity_minor` | 2 | none, none | none |
| AP-012, edit | completed | 1 | none | none; exactly the three requested changes |

## The disputed items

| Item | The grader says | Reviewers | Where it is on the poster |
|---|---|---|---|
| AP-007 `F2.Q2`, "12 paired runs" (critical) | lost | beside the fact, both | under the hardware bars of Figure 1; Figure 2's title; Table 1, "Trials" |
| AP-006 `F1.Q2`, three spike levels | lost | beside the fact, both | title and legend of the recovery chart |
| AP-006 `F14.Q2`, "suspected, not tested" | lost | beside the fact, both | panel 06: "degradation suspected, not tested" |

**Why the grader missed them.** It accepts a qualifier only in the fact's own block, table row or section heading, or within 240 characters in the
order of the HTML. It does not read text inside figures. `F2.Q2` and `F1.Q2` are in charts. `F14.Q2` is in the same panel but further away in
the HTML. Details are in the issue.

**What can be said for the grader.** The main finding of AP-007 does not give the sample size in its own sentence. In AP-006 the three levels appear
together only in the chart's small lettering. Both are fair points about emphasis, not missing or wrong information.

## Real problems the reviewers found

None changes a conclusion.

| Poster | Problem |
|---|---|
| AP-007 | The training data box omits that the logs came from baths of the same model, run under the factory-default PID. Found by both |
| AP-007 | The "−0.02 °C" card does not say which method is subtracted from which. Found by both |
| AP-006 | The 100% line crosses two value labels (99.1, 99.5). It comes from the paper's own figure. Found by both |
| AP-006 | Two background bullets drop "than hot brewing". Found by one |
| all | Lettering inside the paper's own charts is small for the board: estimates of 12 to 19 pt |
| AP-007 | The PDF has Type 3 fonts, which some print shops refuse. Found by one; no print shop has been asked |

## Files

`raw/` holds the five reviews word for word; `checklist-*.md` the statements given to the reviewers; `../posters/` the posters, sources and original scores.
