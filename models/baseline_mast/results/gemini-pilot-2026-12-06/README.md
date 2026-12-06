# Gemini judge pilot, 6 December 2026

A second substitute judge over **the same 40 manifest records** as the
4 December Claude pilot, so the two are directly comparable: same frozen
prompt `mast-judge-v1`, same runner, same parser, same reference.

**This is not a reproduction of the paper.** The paper's judge is OpenAI o1 and
we have no o1 access. Both rows below are substitutes measured against the
**released o1 annotations**, not against human labels.

## Result

| Judge | n | Accuracy | Precision | Recall | F1 | Cohen's kappa | Flags failures at |
|---|---|---|---|---|---|---|---|
| `gemini-3.5-flash-lite` | 40 | **0.859** | 0.333 | 0.026 | 0.048 | **0.029** | 1.1% |
| `claude-opus-5-5` | 40 | 0.702 | 0.268 | 0.675 | 0.384 | **0.233** | 34.6% |
| stub judge (control) | 1638 | 0.652 | 0.215 | 0.209 | 0.212 | **−0.011** | 21.7% |
| released o1 reference | — | — | — | — | — | — | 13.8% |

Paper target, o1 against human labels: accuracy 0.94, F1 0.80, kappa 0.77.

## What it shows

**Accuracy is the wrong headline, and this pilot is a clean demonstration of
why.** `gemini-3.5-flash-lite` has the best accuracy in the table and the worst
agreement. It reaches 0.859 by almost never flagging anything: it marks a
failure on 1.1% of label cells where the reference marks 13.8%. Against a
sparse positive class, a judge that abstains scores well and learns nothing.

Cohen's kappa separates them, and the stub judge is what makes the number
readable. A judge with no signal at all scores −0.011. `flash-lite` scores
0.029. The gap between a cheap judge and no judge is, on this evidence, not
meaningful. `claude-opus-5-5` at 0.233 is weak against the paper's 0.77 but is
unambiguously doing the task.

The completion-token counts corroborate it. `flash-lite` spends a mean of 126
output tokens per trace; `claude-opus-5-5` spends 3,342, a factor of 26. The
cheap model is not reading a 109k-token trace and deliberating over fourteen
failure modes, it is emitting a column of "no".

The two substitutes also fail in opposite directions: Gemini under-flags by
12x, Claude over-flags by 2.5x. Neither brackets the reference. A substitute
judge is therefore not a free variable in this experiment, and no single
substitute run should be reported as "the MAST baseline".

## Why the full manifest was not run

Free-tier quota, not cost. Measured on 6 December:

| Model | Free-tier limit | Fit for the full 1,638 |
|---|---|---|
| `gemini-3.5-flash` | **20 requests/day** | 82 days |
| `gemini-3.5-flash-lite` | ample (40+ consecutive, no 429) | quota fine, judgement not |

The capable model is rate-limited to 20 calls a day; the model with quota does
not do the task. That is the whole blocker, and no amount of runtime fixes it.

## Provenance

Each `run_manifest.json` records the model id, endpoint host, prompt SHA-256,
parser version, dataset SHA-256 and frozen manifest version, so neither of
these runs can be mistaken for the reference condition. Generated with:

```bash
python -m models.baseline_mast.run_batch \
  --manifest data/mast/eval_manifest.json \
  --dataset  data/mast/hf/MAD_full_dataset.json \
  --reference released_llm_annotation \
  --result-dir models/baseline_mast/results/gemini-pilot-2026-12-06/gemini_lite40 \
  --judge-provider gemini --judge-model gemini-3.5-flash-lite \
  --judge-min-interval 1 --limit 40
```

Runs are resumable: an interrupted run continues into the same directory and
skips completed records, which is how this one was finished across two
sessions.
