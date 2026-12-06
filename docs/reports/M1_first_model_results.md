# M1 first model: ModernBERT selector (m1-b) on QMSum

Final report section 4.5 (First Model Implementation). Branch `m1-b-train-eval`, PR #93.

## What the model does

Model 1 writes a catch-up for someone who joins a session late. Every claim must cite the
session events that support it (contract `m1-input-v1` to `m1-output-v1`, ADR-005).

m1-b is an extractive selector. A ModernBERT-base cross-encoder (`answerdotai/ModernBERT-base`,
revision `8949b909`) scores each (query, event) pair for relevance. The highest-scoring events
fill M1-A's fixed template (same keyword status rules, same three-claims-per-category limit), so
every claim is an event's own text and cites exactly that event. It cannot invent a claim. The
only thing it learns is which events matter for the query.

## Training

| Setting | Value |
|---|---|
| Data | QMSum `m1_v1` train split: 1,257 queries, 144,838 (query, span) pairs |
| Labels | Weak relevance: a span is positive if it is among the 3 spans sharing the most content words with the reference summary, and shares at least 2. Training-only, never used as evidence labels |
| Class balance | Positives are 2.7% of pairs. Training keeps every positive and samples 4 negatives per positive with the run seed |
| Optimisation | 3 epochs, effective batch 16, learning rate 2e-5, 6% warmup, AdamW, bf16 |
| Input length | 512 tokens per (query, span) pair. Spans average 18 words; 0.04% exceed 512 words |
| Seeds | 13, 29, 47 (ADR-005), each a full independent run |
| Hardware | RTX 5080 Laptop GPU, 16 GB |

Two settings changed before any test result existed. Negative sampling cut one epoch from
~145k to ~20k pairs, so three seeds fit in an evening. `max_seq_len` went from 4,096 to 512,
because long padded batches overflowed the 16 GB card into system memory and slowed training
five-fold.

## Evaluation protocol

QMSum test split `m1_v1/test.jsonl`: 281 queries from held-out meetings. The script verifies the
split against `MANIFEST.json` before scoring and is `eval/qmsum_aux_eval.py`.

* **Selection view.** Each candidate scores every span. The top 3 spans, in transcript order,
  form the summary (3 spans average ~53 words; references average ~65). Metrics: ROUGE-1/2/L
  per ADR-004, and BERTScore-F1 with the ADR-005 settings (roberta-large, layer 17, no IDF, no
  baseline rescaling).
* **Contract view.** The candidate's full `m1-output-v1` output, validated with
  `validate_m1_pair`: the schema-valid rate.
* **Baselines.** Lead-3 (first three spans) and m1-a BM25, the parameter-free control.
* **Uncertainty.** m1-b is reported per seed and as a mean. A paired bootstrap over the 281
  test queries (2,000 resamples) gives a 95% CI for m1-b minus m1-a.

QMSum has no critical facts, status labels or human edits, so this is not the ADR-005 winner
selection. That still runs on the annotated session split. These results show that the trained
model ranks evidence better than the control on held-out meetings.

## Results

QMSum test split, 281 queries. ROUGE is F1 on a 0–100 scale. Files are in `eval/results/qmsum_aux/`.

| Candidate | ROUGE-1 | ROUGE-2 | ROUGE-L | BERTScore-F1 | Contract valid | Latency p95 (ms) |
|---|---|---|---|---|---|---|
| Lead-3 | 21.87 | 7.11 | 14.85 | 0.8256 | n/a | 0.1 |
| m1-a (BM25) | 24.66 | 8.26 | 16.88 | **0.8291** | 100% | 10.9 |
| m1-b seed 13 | 25.79 | 9.23 | 17.10 | 0.8279 | 100% | 866.0 |
| m1-b seed 29 | 25.89 | 9.22 | 17.26 | 0.8285 | 100% | 862.9 |
| m1-b seed 47 | 26.03 | 9.31 | 17.37 | 0.8285 | 100% | 859.6 |
| **m1-b (mean of 3 seeds)** | **25.90** | **9.25** | **17.24** | 0.8283 | **100%** | 862.9 |

Paired bootstrap, m1-b (mean of 3 seeds) minus m1-a, 2,000 resamples over the 281 queries:

| Metric | Difference | 95% CI | Resamples above zero |
|---|---|---|---|
| ROUGE-1 | +1.24 | [+0.43, +2.14] | 99.8% |
| ROUGE-2 | +1.00 | [+0.49, +1.58] | 100% |
| ROUGE-L | +0.36 | [−0.21, +1.02] | 87.5% |
| BERTScore-F1 | −0.0008 | [−0.0023, +0.0009] | 20.2% |

**What this shows**

* m1-b beats Lead-3 on every metric, and beats BM25 on ROUGE-1 and ROUGE-2. Both CIs exclude
  zero. The trained selector finds spans that share more of the reference's words and word pairs.
* ROUGE-L is +0.36 in favour of m1-b, but the CI includes zero. BERTScore is a tie (difference
  under 0.001). On the ADR-005 ranking metric (ROUGE-L, 1.0-point margin), m1-b and BM25 tie on
  QMSum.
* The three seeds differ by at most 0.27 ROUGE-L and 0.24 ROUGE-1, so training is stable.
* Every output from both models passes `validate_m1_pair`: 100% contract-valid, every claim cited.
* m1-b costs about 80 times more latency than BM25 (863 ms vs 11 ms p95 per query, on the GPU).
  ADR-005 breaks a quality tie by latency p95, so on QMSum alone BM25 would rank first. Whether
  m1-b's ROUGE-1/2 gain carries over to critical-fact recall is the question `session_test` answers.

**Provenance.** Git commit `12513b5`. The split hash matches `MANIFEST.json` (281 rows). The
loaded BERTScore snapshot is the contract revision `722cf37b`. The three checkpoints are in
`checkpoints/m1-b/seed-{13,29,47}/step-3324`. The training summaries are in
`eval/results/m1-b-training/`.

## Generative candidate m1-c (Phi-4-mini QLoRA)

m1-c writes the catch-up itself, as `m1-output-v1` JSON with a citation on every claim.

**Training.** QLoRA (4-bit NF4, r 16), 3 epochs, 237 steps per seed, max 1,024 tokens. Each seed
took about 58 minutes, with 7.9 GB peak VRAM. Training loss went from 1.54 to 0.91, averaged over
3 seeds. The 1,024-token cap was set before any test result: at 4,096 tokens a step took about
5 minutes because VRAM spilled into system memory. The cap is one of the context lengths in the
planned ablation. 542 of 1,255 training examples were truncated to fit it.

**Evaluation.** Strict contract view on the same 281 test queries. An output that fails the
contract (unparseable JSON, a duplicate claim, an unknown citation) scores as empty text. BM25 is
scored on its own full structured catch-up, the same view. All three seeds:

| Candidate | ROUGE-1 | ROUGE-2 | ROUGE-L | BERTScore-F1 | Valid |
|---|---|---|---|---|---|
| m1-a (BM25) | 24.26 | 8.25 | 16.39 | 0.8274 | 100% |
| m1-c seed 13 | 27.11 | 9.80 | 19.58 | 0.6767 | 77% |
| m1-c seed 29 | 26.06 | 9.56 | 19.00 | 0.6667 | 76% |
| m1-c seed 47 | 26.38 | 9.79 | 19.02 | 0.6613 | 75% |
| **m1-c (mean of 3 seeds)** | **26.52** | **9.72** | **19.20** | 0.6682 | 76% |

Paired bootstrap, m1-c (mean of 3 seeds) minus BM25, 2,000 resamples:

| Metric | Difference | 95% CI | Resamples above zero |
|---|---|---|---|
| ROUGE-1 | +2.26 | [+0.53, +4.07] | 99.3% |
| ROUGE-2 | +1.47 | [+0.18, +2.74] | 98.7% |
| ROUGE-L | +2.81 | [+1.34, +4.30] | 100% |

All three intervals exclude zero, ROUGE-L included. m1-b's ROUGE-L gain did not reach
significance. The seeds differ by at most 1.05 ROUGE-1 and 0.58 ROUGE-L.

**Why BERTScore is lower.** Every invalid output scores 0. On the valid outputs alone (212 to 217
per seed), m1-c averages BERTScore 0.876 against BM25's 0.830 on the same queries, ROUGE-1 34.8
against 24.7, and ROUGE-L 25.2 against 17.0.

**Failure modes.** About 24% of outputs per seed are invalid. Most repeat a claim. Fewer are JSON
cut off at the 768-token generation limit (on seed 13: 42 duplicates, 22 unparseable).

**Caveat: faithfulness.** The contract checks that every cited event exists. It does not check
that the event supports the claim. In the explorer's showcase meeting, m1-c's claim "the
prototype was not attractive enough" cites an event that does not say this. m1-b cannot make this
error, because each of its claims is an event's own text. Claim-level support is what the
annotated session split measures (unsupported-claim rate). So on QMSum, m1-c gives the better
summaries and m1-b gives the safer catch-ups.

**Latency.** p95 is about 12.5 s per query (mean of the seeds), amortized over batches of 8 on the
GPU, against 0.9 s for m1-b and 9 ms for BM25.

## Generative candidate m1-d (Qwen3.5-4B QLoRA)

Same recipe as m1-c on a larger base model: 3 seeds, 237 steps each, about 2.8 h per seed, 8.9 GB
peak VRAM. Seed 13 is scored on the 281 test queries under the same strict contract view. Seeds 29
and 47 are still generating.

| Candidate | ROUGE-1 | ROUGE-2 | ROUGE-L | BERTScore-F1 | Valid | Latency p95 |
|---|---|---|---|---|---|---|
| m1-a (BM25) | 24.26 | 8.25 | 16.39 | 0.8274 | 100% | 9 ms |
| m1-c (mean of 3 seeds) | **26.52** | **9.72** | **19.20** | 0.6682 | 76% | ~12.5 s |
| m1-d seed 13 | 23.62 | 8.30 | 17.09 | 0.6070 | 69% | ~22.6 s |

m1-d minus BM25 (paired bootstrap): ROUGE-L +0.70 [−0.91, +2.36], ROUGE-1 −0.64 [−2.75, +1.54].
Neither interval excludes zero. On its 195 valid outputs, m1-d scores ROUGE-L 24.6 and BERTScore
0.875 against BM25's 17.7 and 0.831 on the same queries, close to m1-c's valid-output quality. The
gap is validity: 31% of m1-d's outputs fail the contract, against 24% for m1-c. The larger base
model does not help at this training budget, so **m1-c is the generator we carry forward**. m1-d is
also slower, because the GPU machine lacks the fast kernels for its attention layers.

## System integration and live demo

The trained model runs inside the platform, not only in the evaluation script (PR #97).

* **Serving.** `/v1/models/m1/predict` runs m1-a or m1-b on session-service events. The output is
  validated against `m1-output-v1` before it is returned.
* **Join.** When a participant joins a session, the session service sends the event log to the M1
  service and returns the catch-up in `catchup_summary`. If the model is down, join still succeeds
  without a catch-up.
* **Client.** A late joiner sees "While you were away" on join and can rerun **Catch me up** with
  either model. Each claim shows a chip with the sequence number of the event it cites. Two more
  views help explain the results. The explorer puts the 281 held-out test queries side by side with
  their evidence and scores. The try-it panel runs both models on any pasted session.
* **Latency.** On a laptop CPU, m1-b answers a 12-event session in about 0.1 s once loaded, and in
  about 2.5 s for the first request after start-up.

`scripts/demo.sh` starts the whole stack and seeds the team story: five people and five agents
across four sessions (`client/src/data/team-story.json`). The team workspace view replays that day,
and a late joiner gets a live, cited catch-up from m1-b.
`docs/demo/DEMO_GUIDE.md` has the talk track.

## Limitations

* QMSum references are free-text meeting summaries, not catch-ups. They have no critical facts,
  status labels or citations, so these results measure evidence ranking only. They do not
  measure catch-up quality.
* Training labels are weak lexical-overlap labels. Part of m1-b's ROUGE-1/2 gain may come from
  learning that same overlap signal.
* The ADR-005 winner selection (critical-fact recall, citation validity, status accuracy) needs
  the annotated `session_test` split.

## Next steps

1. Run m1-a and m1-b on `session_test` once annotation is done, and apply the ADR-005 ranking.
2. Add m1-d seeds 29 and 47; cut the generators' invalid outputs (duplicate-claim filter, larger
   generation budget).
3. To reduce latency, score only the BM25 top-k spans with the cross-encoder (re-ranking).
