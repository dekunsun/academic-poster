# Why Academic Poster: three pain points

Researchers lose days to poster layout, can't easily check that a poster's numbers match the work, and often
have to make a poster before any paper exists. Academic Poster is built around these three problems. Each section
gives the evidence, then what the plugin does about it and what it does not do yet.

## 1. Layout takes most of the time

**Evidence**

- The most common time to make one poster is 2–3 days (42 of 90 surveyed life scientists); 29 of 90 take a week
  or more. About 71% spend half or more of that time on visual design, and only 6 of 90 had any design
  training. ([Jambor 2023, Frontiers in Bioinformatics](https://pmc.ncbi.nlm.nih.gov/articles/PMC10646475))
- 17 of 23 interviewees start by editing an old poster, usually a PowerPoint file. (same study)
- General tools fight the format: PowerPoint caps a page at 56 in and silently shrinks overflowing text; LaTeX
  poster classes don't flow text between columns. ([Better Posters, Dec 2024](https://betterposters.beehiiv.com/p/how-powerpoint-sabotages-your-poster))
- Every venue wants a different board. In 2026 alone: ICLR 1.90 × 0.90 m (2.1:1), CVPR 84 × 42 in (2:1),
  NeurIPS 140 × 90 cm (1.56:1), AAAI and MICCAI A0 portrait, and most workshops about 24 × 36 in portrait
  ([ICLR](https://iclr.cc/Conferences/2026/PosterInstructions),
  [CVPR](https://cvpr.thecvf.com/Conferences/2026/PosterPrinting),
  [NeurIPS](https://neurips.cc/Conferences/2026/PosterInstructions),
  [AAAI](https://aaai.org/conference/aaai/aaai-26/poster-guidelines/),
  [MICCAI](https://conferences.miccai.org/2026/en/MAIN-CONFERENCE-PRESENTATION-INSTRUCTIONS.html)).
  Resizing a finished poster breaks its layout.
- AI generators still overflow and leave gaps: PosterMELD reports 81.3% of its posters print-ready on 621
  papers, about 3.4× P2P and 5.2× PosterGen, so most earlier output needed fixing by hand.
  ([PosterMELD, arXiv 2608.02218](https://arxiv.org/abs/2608.02218); [Paper2Poster](https://arxiv.org/html/2505.21497v2))

**What Academic Poster does**

- Lays out row heights, box widths and type size automatically, at five fixed type sizes, for the least empty
  space, then measures the result in a real browser: overflow, cut-off rows, small type, figures under 150 dpi,
  missing CJK fonts.
- Builds three to five finished drafts side by side, so you choose by looking instead of re-arranging boxes.
- Follows a poster you made before: it reads the header, colours and grid from a PDF or image, and carries the
  style only.
- Exports the PDF at the board's size, within about 0.1–0.2 mm.

**Not yet:** boards other than A0 and A1 (portrait or landscape). For any other venue size it uses the closest
of the four and says so.

## 2. Scientific content must stay true to the work

**Evidence**

- Image-generating models write garbled or invented text on posters.
  ([Paper2Poster](https://arxiv.org/html/2505.21497v2); [PosterGen](https://arxiv.org/html/2508.17188v1))
- The main benchmark, PaperQuiz, measures how much of the paper a poster conveys, not whether each number is
  right. We found no generator that checks each number on the poster against its source.
  ([Paper2Poster](https://arxiv.org/html/2505.21497v2))
- 67% of researchers get no feedback from co-authors on their poster, so a wrong number may never be caught.
  ([Jambor 2023](https://pmc.ncbi.nlm.nih.gov/articles/PMC10646475))

**What Academic Poster does**

- Writes a fact sheet before any layout: every number the poster may use, with where it is in the source
  ("Table 2", "Fig. 3b", "results/summary.json"). A number with no place in the source does not go on the poster.
- Gives every headline number its source on the poster (`data-src`), and the check lists any number without one.
- Flags every number you edit by hand (a typo, say) until you check it against the source.
- Uses the work's own figures; a chart is redrawn only from printed numbers, and its caption says so.

**Not yet:** it does not compare numbers with the source automatically. It makes every number traceable and
tells you which ones to check.

## 3. Often there is no finished paper yet

**Evidence**

- Many meetings take posters on an abstract alone, months before a paper, for example
  [SfN](https://www.sfn.org/meetings/neuroscience-2026/call-for-abstracts/presentation-formats/poster-sessions).
- Paper-to-poster systems (Paper2Poster, P2P, PosterGen, PosterMELD) all take a finished paper as input.
  Research has started to widen the inputs: Any2Poster (June 2026) takes eight formats, PDF, web pages, PPTX,
  DOCX, Markdown, LaTeX, Jupyter notebooks and video, and scores 87.25% average quiz accuracy across them against
  58.30% for Paper2Poster, which accepts only PDF and LaTeX. Its benchmark is English only and scored by
  vision-language models. ([Any2Poster, arXiv 2606.02915](https://arxiv.org/abs/2606.02915))

**What Academic Poster does today**

- Reads a LaTeX or Overleaf project, a preprint, or a repository (its README and result files), as well as a
  finished PDF, and treats each as the source for the fact sheet.
- Can follow an earlier poster's style.
- Can make layout-only drafts (each box's plan and word budget, no text) while the text is not ready.

**Not yet:** an explicit path for an abstract, Jupyter notebooks, raw data or a folder of figures, where each
number's source would be a notebook cell or a data file.

## What it does not solve

Venue sizes beyond A0 and A1, accessibility checks (contrast, colour-blind simulation, tagged PDF), word-density
limits, e-poster formats and PPTX export are open. Readers rarely stop at posters (fewer than 5% of delegates
read any study poster in one measured session, [Goodhand et al. 2011](https://pmc.ncbi.nlm.nih.gov/articles/PMC5922734)),
so one clear finding and few words matter more than any template.
