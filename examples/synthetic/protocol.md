# SYNTHETIC EXAMPLE — not real research

## Pre-registered protocol: "Does label smoothing improve calibration on a toy classifier?"

- Dataset: synthetic 2-class Gaussian blobs, seed 1234, 10,000 train / 2,000 held-out test.
- Model: logistic regression, 100 epochs, SGD lr=0.1.
- Conditions: label smoothing epsilon in {0.0, 0.1}.
- Primary metric: expected calibration error (ECE, 15 bins) on the held-out test split.
- Decision rule: we claim improvement only if ECE(0.1) < ECE(0.0) by at least 0.01 across 5 seeds (mean).
- The held-out split is not inspected before this protocol is sealed.
