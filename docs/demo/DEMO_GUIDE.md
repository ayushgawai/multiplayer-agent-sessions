# Demo guide: Model 1 catch-up, end to end

What the demo shows: someone joins a live human-and-agent session late and gets a catch-up of
what was completed, what is in progress or blocked, what was decided, and what is still pending.
Every claim cites the session event it came from. On held-out meetings, the trained models are
compared with the baselines, and the numbers are read from the committed result files.

## Run it

```bash
scripts/demo.sh          # first run installs Python and Node dependencies (a few minutes)
```

The script starts four services and prints a session id and join code:

| Service | Port | What it is |
|---|---|---|
| Model serving | 8001 | M1 catch-up API (`/v1/models/m1/predict`) and demo API (`/v1/demo/*`) |
| Session service | 8000 | Event log, join, rollback, live stream. On join it asks serving for the catch-up |
| CRDT server | 1234 | Shared document editing |
| Web client | 5173 | The four demo tabs |

Needs Python 3.10+ and Node 20+. m1-b runs live only when its checkpoint is present at
`checkpoints/m1-b/seed-13/step-3324/` (model.safetensors, config.json, tokenizer files; about
250 MB; copy it from the GPU machine or the team drive). Without it, live catch-ups use m1-a
(BM25). The explorer and results tabs still show every model, because they read the committed
evaluation outputs.

Terminal-only fallback, if the browser misbehaves: `python scripts/demo_cli.py --live`.

Slides: `docs/slides/T4-Model1-Demo.pptx` (8 slides, speaker notes with script and Q&A), or open
`docs/presentation-m1/presenter.html` for the presenter view. Rebuild after a number changes with
`python docs/presentation-m1/build.py`.

## Five-minute talk track

1. **Live session** (`#session`). Join with the printed id and code as "Late joiner". The
   "While you were away" box is the model's catch-up, returned by the join call itself. Press
   **Catch me up** and switch between m1-b and m1-a. Point at the chips: `#8` is event 8 in the
   log below, and the model can only cite events that exist.
2. **Try it live** (`#tryit`). Edit the transcript, for example add "Marco (reviewer): We
   decided to delay the launch to Monday", and press Catch me up. Both models run live. On a
   short session both catch-ups are similar. The ranking at the bottom shows the difference:
   BM25 scores keyword matches only, while m1-b grades every event.
3. **Catch-up explorer** (`#explorer`). Held-out QMSum test meetings that were never used in
   training. It opens on a long meeting where the difference is clear (`qmsum_test_27_s0`:
   evidence ROUGE-1 41.5 for m1-b vs 14.3 for BM25). Click a citation chip to jump to the span in
   the transcript. The bars show each model's relevance score. The list shows wins, ties and
   losses honestly, so pick a loss too if asked.
4. **Results vs baselines** (`#results`). Over all 281 held-out queries, m1-b beats Lead-3 on
   every metric. Against BM25 it gains on ROUGE-1 (+1.24) and ROUGE-2 (+1.00), and both 95%
   confidence intervals exclude zero. Every output is valid and cited. Three seeds agree within
   0.3 points. The generator m1-c beats BM25 on all three ROUGE scores (ROUGE-L +2.81, 3 seeds). The
   larger m1-d (seed 13 so far) ties BM25, so m1-c is the generator we carry forward.

## What we can claim, and what we cannot

Safe to claim:
* m1-b is significantly better than BM25 on ROUGE-1 and ROUGE-2, with paired bootstrap CIs.
* It beats Lead-3 on every metric.
* All of m1-b's outputs are valid and every claim is cited.
* Results are stable across 3 seeds.
* The whole product loop runs: session, then join, then model catch-up, then cited claims.
* Averaged over 3 seeds, the m1-c generator beats BM25 on ROUGE-1, ROUGE-2 and ROUGE-L, and all
  three 95% CIs exclude zero. ROUGE-L is +2.81, from 19.20 vs 16.39. This uses strict scoring,
  where an invalid output counts as empty.
* m1-c beats the larger m1-d (Qwen3.5-4B): the bigger base model did not help at this budget.

Say plainly:
* The ROUGE-L and BERTScore differences against BM25 are within noise.
* m1-b is about 80 times slower than BM25 (863 ms vs 11 ms p95 per query on GPU), though still
  interactive.
* QMSum is meeting summarization, not our product sessions. Final model selection (critical-fact
  recall, citation validity, status accuracy) runs on the annotated product-session split.
* The MAST numbers are a pipeline pilot with a substitute judge. They are not a reproduction of
  the paper's o1 result.
* About 24% of m1-c's outputs are invalid, mostly from repeated claims or JSON cut off at the token
  limit. A generator can also cite a real event that does not support its claim: see the
  showcase meeting, where "not attractive enough" cites span #1. m1-b cannot make that error,
  because its claims are verbatim event text. So m1-c gives the better summaries and m1-b gives
  the safer catch-ups.
* m1-d (seed 13): ROUGE-L 17.09 vs BM25 16.39, CI includes zero, 69% valid, p95 about 22.6 s.

## Likely questions

* **Why extractive?** Every claim is an event's own text and cites that event, so the model
  cannot invent a fact. Hallucination is the main risk for a catch-up.
* **How was it trained?** QMSum train split, 1,257 queries. A span is weakly labelled relevant if
  it is among the 3 sharing the most content words with the reference summary. Four negatives are
  sampled per positive, ModernBERT-base is fine-tuned for 3 epochs, and each seed takes about
  11 minutes on an RTX 5080 Laptop GPU.
* **Is the gain just luck?** A paired bootstrap over the 281 test queries (2,000 resamples) puts
  the ROUGE-1 gain between +0.43 and +2.14. Three independent seeds land within 0.3 of each other.
* **Where does it lose?** On per-query ROUGE-L it loses slightly more often than it wins (111 wins,
  136 losses). Its gains are larger when it wins.

## Files

* Backend: `serving/adapters/m1.py` (live models), `serving/demo.py` (demo API),
  `session-service/app/routes/sessions.py` (catch-up on join)
* Frontend: `client/src/components/demo/`, `client/src/components/CatchMeUp.tsx`
* Slides: `docs/presentation-m1/`, `docs/slides/T4-Model1-Demo.pptx`
* Scripts: `scripts/demo.sh`, `scripts/demo_cli.py`, `scripts/seed_demo_session.py`,
  `scripts/export_m1b_outputs.py`
* Results: `eval/results/qmsum_aux/`, `eval/results/demo/`, `eval/results/m1-*-training/`
