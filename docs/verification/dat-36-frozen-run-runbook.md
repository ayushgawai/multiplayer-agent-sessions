# DAT-36 — frozen MAST runs: what is ready, and what is still missing

**Owner:** Shriram Dundigalla
**Date:** 2026-12-06
**Code:** `models/baseline_mast/judges.py` (`GeminiJudge`), `run_batch.py`, `score_run.py`

## The honest headline

The pipeline is ready and validated at full scale. **The published baseline has
not been reproduced, and cannot be from this repository**, for a reason that is
not about effort or budget: the paper's judge is OpenAI `o1`, and no `o1` access
exists on this project. Every run we can perform uses a substitute judge, which
is a documented deviation and must never be written up as a reproduction.

Two further limits are worth stating plainly, because they bound what any
substitute run can claim:

1. The frozen manifest exposes **4 traces with current-taxonomy human labels**,
   against the paper's 1,642-trace comparison. Agreement with *human* labels
   therefore cannot be measured at a meaningful n. What a full run measures is
   agreement with the **released o1 annotations**, which is a different and
   weaker claim: how closely a substitute tracks the paper's judge, not how
   closely it tracks the truth.
2. The frozen prompt carries a 20,798-token few-shot preamble. With it, 195 of
   the 1,638 traces exceed a 128k context and 42 exceed 200k. The reference
   judge could not have read those whole. A 1M-context judge can, so a
   long-context substitute is not merely a cheaper o1, it sees more.

## What has been validated, at full scale, for free

Using the deterministic `--stub-judge`, the whole frozen path was exercised over
the complete manifest:

| Check | Result |
|---|---|
| Full manifest executes | 1,638 attempted, 1,638 succeeded, 0 failed |
| Every reply parses | `parse_status_counts: {ok: 1638}` |
| Resume guard | re-run attempted 0, skipped 1,638 |
| Scoring at full scale | 1,638 scored |
| Negative control | Cohen's kappa **−0.011** |

That last row is worth keeping. A judge with no signal scores at chance against
a 22.4% positive base rate, which shows the metric is not inflated by the class
imbalance. Any real judge must clear it by a wide margin to mean anything.

The `GeminiJudge` path was then driven end to end against a local stand-in for
the Gemini endpoint: 25 records, 25 succeeded, 25 parsed, token accounting
recorded (2,570,928 prompt tokens, ~103k per record), scored, and the run
manifest correctly naming `gemini-2.5-flash` as the model. The only untested
element is the real network endpoint.

## What is missing

A judge that is both capable enough and available in volume. A Gemini key was
obtained and the adapter works against the live endpoint — 40 real traces were
judged, parsed and scored on 6 December — but the free tier does not provide
one:

| Model | Free-tier limit, measured 6 Dec | Agreement (kappa, n=40) | Verdict |
|---|---|---|---|
| `gemini-3.5-flash` | **20 requests/day** | not measurable | 82 days for 1,638 |
| `gemini-3.5-flash-lite` | ample, 40+ with no 429 | **0.029** | no real signal |
| `claude-opus-5-5` (4 Dec) | needs paid credit | 0.233 | capable, not free |

The capable models are rate-limited or paid; the model with quota scores barely
above the stub judge's −0.011 and spends 126 output tokens per trace against
Claude's 3,342. See `models/baseline_mast/results/gemini-pilot-2026-12-06/`.

So the remaining blocker is budget or quota, not engineering.

## Running it, once a key exists

```bash
export GEMINI_API_KEY=...

python -m models.baseline_mast.run_batch \
  --manifest  data/mast/eval_manifest.json \
  --dataset   data/mast/hf/MAD_full_dataset.json \
  --reference released_llm_annotation \
  --result-dir models/baseline_mast/results/frozen-<date>/gemini_full \
  --judge-provider gemini \
  --judge-model    gemini-2.5-flash \
  --judge-min-interval 4.5

python -m models.baseline_mast.score_run \
  models/baseline_mast/results/frozen-<date>/gemini_full
```

Start with `--limit 25` and read the result before committing to the full set.

`--judge-min-interval` spaces request starts so a free-tier requests-per-minute
limit is respected rather than discovered through backoff; 4.5 seconds is a
conservative start for a ~15/minute allowance. Free-tier quotas change, so
measure rather than trust this number.

**The run does not need to finish in one sitting.** Resume is verified: re-run
the identical command and already-completed records are skipped, so a run
interrupted by a daily quota continues the next day into the same result
directory. `--retry-failed` re-attempts only the records in `failures.jsonl`.
The resume guard refuses to append if the manifest version, dataset hash,
prompt hash, parser version, model id or model settings differ, so a run cannot
be silently completed by a different judge.

Expect roughly 136M prompt tokens over the full manifest, scaled from the 4
December pilot's measured 83,160 tokens per trace. That figure is what makes a
free tier the deciding factor rather than a convenience.

## How the result must be written up

The run manifest records the model id and endpoint host for exactly this
reason. The comparison table should name the judge in the row label, state the
reference as the released o1 annotations rather than human labels, and sit
beside the paper's `o1` row without being presented as the same measurement.
The pilot's README is the right precedent: it leads with "it is not a
reproduction of the paper."

Downstream, DAT-38 (compare with published values) and DAT-39 (error analysis)
both consume this output and are blocked until it exists.
