# MAST judge pilot, 4 December 2026

A pilot of the MAST baseline pipeline end to end: frozen prompt `mast-judge-v1`, the runner
(`run_batch.py`), the judge adapter (`judges.py`), the parser and `score_run.py`.

**It is not a reproduction of the paper.** The paper's judge is OpenAI o1, and we have no o1
access. This pilot uses a substitute judge, `claude-opus-5-5` at temperature 1.0, recorded in
each run manifest. It measures how closely a different judge agrees with the released labels.

| Run | Reference | Traces | Accuracy | Precision | Recall | F1 | Cohen's kappa | Positive rate (judge / reference) |
|---|---|---|---|---|---|---|---|---|
| `mast_llm40` | released o1 annotations, first 40 manifest records | 40 | 0.702 | 0.268 | 0.675 | 0.384 | 0.233 | 0.346 / 0.138 |
| `mast_human` | human 2-of-3 majority, the 4 current-taxonomy traces | 4 | 0.750 | 0.381 | 0.889 | 0.533 | 0.398 | 0.375 / 0.161 |

Paper target (o1 against human labels): accuracy 0.94, kappa 0.77.

What the pilot shows:
* The pipeline works: 44/44 calls succeeded and 44/44 replies parsed.
* The substitute judge over-flags. It marks about 2.5 times as many failure modes as either
  reference, so recall is high and precision is low.
* n = 4 for the human reference is a sanity check only (see the manifest's note on n).

Next: run the full 1,638 records with the paper's judge, or a documented substitute, then do
error analysis per failure code (DAT-38, DAT-39). Cost is about 83k prompt tokens per trace.
