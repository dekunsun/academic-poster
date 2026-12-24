> Synthetic study written for the Academic Poster Benchmark; not real research.

# Self-Supervised Pretraining Helps Micrograph Defect Segmentation Only When Labels Are Scarce

**Rosalind Achebe-Thorne**¹, **Lukas Vainio**¹, **Parisa Montclair**²

¹ Vision and Imaging Group, Dunmere Institute of Technology
² Department of Materials Characterisation, Ashgrove University

Contact: r.achebe-thorne@dunmere.example

## Abstract

Pixel-level labels for electron micrographs are expensive, and self-supervised pretraining on unlabelled images is often proposed as a way to need fewer of them. We test how far this holds for grain-boundary defect segmentation. An encoder-decoder network with 31 M parameters was pretrained by masked-patch reconstruction on GrainScope-48k, a set of 48,000 unlabelled scanning electron micrographs, and then fine-tuned on 50, 200 or 500 labelled images. The baseline is the same network trained from random initialisation on the same labels. All results are mean intersection-over-union (mIoU) on 100 held-out test images, averaged over three fine-tuning seeds.

With 50 labelled images, pretraining raised mIoU from 52.9% to 61.4%, a gain of 8.5 percentage points. With 200 labelled images the gain was 3.5 points (65.2% to 68.7%). With 500 labelled images the two models were close, 70.9% and 71.8%, and the difference of 0.9 points was not statistically significant (paired t-test over seeds, p = 0.31). Pretraining took 46 GPU-hours, which is repaid only when fewer than a few hundred labelled images are available.

All training and test images came from a single microscope. On 40 images from a second instrument, the pretrained model fine-tuned on 500 labels reached 58.3% mIoU without adaptation; this set is too small for a reliable comparison between the two models, and we report it only as a warning that the in-distribution numbers do not transfer. We did not compare against encoders pretrained with supervision on natural images, so we cannot say whether self-supervision on micrographs is better than that cheaper alternative. With three seeds, the smaller differences reported here are uncertain.

Supported by Dunmere internal grant DIT-V-0318.
