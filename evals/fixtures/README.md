# Test fixtures

Everything here is the author's own work or openly licensed, and is used only by `evals/run.mjs`.

| Path | What | Source and licence |
| --- | --- | --- |
| `bio/source/README.md` | The BioEvidenceBench README, unchanged, at commit `c10bf94` | [BioEvidenceBench](https://github.com/dekunsun/BioEvidenceBench), © Dekun Sun, MIT |
| `bio/fig/f1-by-text.png`, `names-vs-f1.png`, `link-recall.png`, `qr_repo.svg` | Figures and the repository QR code from the same project | © Dekun Sun, MIT |
| `bio/fig/hook-scan-grey.png` | Detail of Reeve, *Conchologia iconica* (1849), BHL page 8966790 | Biodiversity Heritage Library via the IMPACT ground-truth set, CC BY 3.0 |
| `bio/poster.html`, `bio/claims.json`, `bio/fig/figures.json` | A poster made with this plugin from the files above, its source records and its figure manifest | © Dekun Sun, MIT |

The test that reads a PDF builds its own small PDF from the figures above while it runs; no third-party paper is
stored here.
