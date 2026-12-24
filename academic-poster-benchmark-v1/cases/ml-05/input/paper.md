> Synthetic study written for the Academic Poster Benchmark; not real research.

# Domain-Adaptive Pretraining Did Not Improve Extraction of Synthesis Conditions with a 125 M-Parameter Language Model

**Ingrid Solheim-Okoye**¹, **Rafael Montanari**¹, **Yeon-jae Whitcombe**²

¹ Laboratory for Scientific Text Mining, Brackenridge University
² Tidewater Materials Data Centre

Correspondence: i.solheim-okoye@brackenridge.example

## Abstract

Continuing the pretraining of a general-purpose language model on in-domain text before fine-tuning, known as domain-adaptive pretraining (DAPT), is widely recommended for scientific text. We tested it on one concrete task: extracting synthesis conditions (temperatures, times, precursors and five other entity types) from materials-science abstracts with a 125 M-parameter encoder. DAPT on 800,000 unlabelled abstracts lowered masked-token perplexity from 9.8 to 5.2, but test micro-F1 after fine-tuning was 78.4% with DAPT and 78.1% without, over ten seeds each. The paired difference of 0.3 points (95% CI −0.54 to 1.14) was not statistically significant (p = 0.44). No entity type and no training-set size showed a significant benefit. The study could detect a difference of about 1.2 points; smaller effects cannot be excluded. For this model size and task, 31 GPU-hours of DAPT bought no measurable gain.

## 1. Motivation

Small encoders remain the practical choice for extracting structured data from large literature collections, because they are cheap to run over millions of abstracts. DAPT [1] is the standard advice for adapting such a model to scientific language, and reductions in masked-token perplexity are often presented as evidence that the adaptation worked [2]. Whether lower perplexity translates into better extraction is an empirical question, and negative answers are rarely written up. We planned this study expecting a gain of two to three F1 points, and we report what we found instead.

## 2. Data and models

**SynthCond-1k** is a synthetic corpus of 1,150 materials-synthesis abstracts annotated with eight entity types: temperature, time, precursor, solvent, atmosphere, pressure, heating rate and target material. It is split into 800 training, 150 development and 200 test abstracts. Two annotators labelled every abstract following a written guideline [3]; disagreements were resolved by a third.

**MatAbs-800k** is a synthetic collection of 800,000 unlabelled abstracts in the same style, used only for DAPT. It has no overlap with SynthCond-1k.

**Models.** The *base* model is a 125 M-parameter general-domain encoder. The *DAPT* model is the same encoder after 3 further epochs of masked-token pretraining on MatAbs-800k (31 GPU-hours). Both are fine-tuned for token classification with identical hyperparameters, chosen on the development set for the base model: learning rate 3e-5, batch size 16, 20 epochs.

**Evaluation.** Entity-level micro-F1 on the 200 test abstracts, exact span match. Each configuration is fine-tuned with ten random seeds unless stated otherwise; seed k of the base model and seed k of the DAPT model share the same data order, and comparisons are two-sided paired t-tests over seeds.

## 3. Results

### 3.1 Main comparison

Figure 1 shows the ten seeds. The DAPT model reached a mean micro-F1 of 78.4% (SD 0.97; seeds from 76.8% to 79.8%), the base model 78.1% (SD 0.83; 76.9% to 79.4%). The DAPT model was ahead on 6 of the 10 seeds and behind on 4. The mean paired difference was 0.3 points, with a 95% confidence interval from −0.54 to 1.14 that includes zero (t(9) = 0.81, p = 0.44). The spread between seeds of the same model is about three times the difference between the models.

![Figure 1](fig/f1.svg)

**Figure 1.** Test micro-F1 for each fine-tuning seed. Squares: base model. Filled circles: DAPT model. Dashed and dotted lines: means.

### 3.2 Training-set size

A common expectation is that DAPT helps most when labelled data are scarce. We fine-tuned on random subsets of 100, 200 and 400 training abstracts (three seeds each) and on all 800 (the ten seeds above). Figure 2 shows that the two learning curves are nearly on top of each other. The largest difference, 0.8 points at 100 abstracts (62.0% against 61.2%), is smaller than the standard deviation across seeds at that size (1.9 points). With three seeds we did not test these differences individually.

![Figure 2](fig/f2.svg)

**Figure 2.** Micro-F1 against the number of labelled training abstracts (log scale). Three seeds at 100, 200 and 400; ten seeds at 800.

### 3.3 Entity types

Figure 3 breaks the ten-seed result down by entity type. Differences between the DAPT and base models ranged from −1.1 points (solvent) to +1.6 points (precursor). Five of the eight types were nominally higher with DAPT and three were lower. The smallest uncorrected p-value was 0.04, for precursor; after Holm correction over eight tests no difference was significant. We therefore do not interpret the precursor result as an effect.

![Figure 3](fig/f3.svg)

**Figure 3.** Test F1 by entity type, mean of ten seeds. Left bar of each pair: base model. Right bar: DAPT model.

### 3.4 Pretraining corpus size and perplexity

If DAPT helped but 800,000 abstracts were too few, F1 should rise with corpus size. We repeated DAPT with 50,000 and 200,000 abstracts (five fine-tuning seeds each). Micro-F1 was 78.1% with no DAPT, 78.0% with 50,000 abstracts, 78.3% with 200,000 and 78.4% with 800,000 (Figure 4): a total movement of 0.4 points, with no step larger than the seed noise.

Over the same range the masked-token perplexity on held-out abstracts fell steadily, from 9.8 for the base model to 7.9, 6.1 and 5.2 (Figure 5), a reduction of 47%. The pretraining objective improved as expected; the downstream task did not follow. In this study, perplexity on in-domain text was not a useful predictor of extraction quality.

![Figure 4](fig/f4.svg)

**Figure 4.** Micro-F1 against the number of unlabelled abstracts used for DAPT.

![Figure 5](fig/f5.svg)

**Figure 5.** Masked-token perplexity on held-out abstracts against the number of unlabelled abstracts used for DAPT. Lower is better.

## 4. Discussion

We see three possible readings. First, the task may be limited by annotation consistency: inter-annotator F1 before adjudication was 84.6%, so both models are within about 6 points of the agreement between humans, and little headroom is left. Second, synthesis conditions are expressed with numbers, units and a small vocabulary of chemical names, which a general-domain model may already handle. Third, the effect may exist but be smaller than we could detect. Our data do not distinguish between these readings.

What the data do support is narrower: for a 125 M-parameter encoder on this extraction task, DAPT on up to 800,000 abstracts did not produce a gain that ten seeds could detect.

## 5. Limitations

- One model size. Smaller or larger models were not tested, and DAPT may matter more for a smaller model.
- One task and one corpus, both synthetic and in English. Relation extraction and full-text articles were not evaluated.
- Sensitivity. With ten seeds and a standard deviation of the paired differences of 1.18 points, the minimum difference detectable with 80% power is about 1.2 points. A true gain below that would have been missed.
- Hyperparameters were tuned for the base model only and reused for the DAPT model. Retuning might favour DAPT slightly.
- The test set has 200 abstracts; per-entity results for rare types (pressure, heating rate) rest on few mentions.

## 6. Conclusion

Lower perplexity after domain-adaptive pretraining did not carry over to better extraction of synthesis conditions. We recommend that a DAPT step be justified by a downstream comparison over several seeds, and not by perplexity alone.

## Acknowledgements

We thank Bartholomew Nwosu-Faber for help with the annotation guidelines. Funded by the Tidewater Open Data Initiative, award TODI-88-141.

## References

[1] G. Hartmann-Diaz and O. Feldspar. "Keep pretraining: adapting language models to domains." *Transactions of the Imaginary Society for Language Processing*, 12:401–418, 2020.

[2] N. Oyelaran. "Perplexity as a proxy for domain fit." *Workshop on Fictional Scientific Text Mining*, 2021.

[3] C. Lindgren-Abara and T. Mwangi. "Annotating synthesis procedures: a guideline." *Tidewater Materials Data Centre Report 9*, 2022.
