# Demo guide: Model 1 catch-up, end to end

What the demo shows: someone joins a live human-and-agent session late and gets a catch-up of
what was completed, what is in progress or blocked, what was decided, and what is still pending.
Every claim cites the session event it came from. On held-out meetings, the trained models are
compared with the baselines, and the numbers are read from the committed result files.

## Run it

```bash
scripts/demo.sh          # first run installs Python and Node dependencies (a few minutes)
```

The script starts four services, seeds the demo session, builds the warehouse, and prints a
session id and join code:

| Service | Port | What it is |
|---|---|---|
| Model serving | 8001 | M1 catch-up API (`/v1/models/m1/predict`), demo API (`/v1/demo/*`), warehouse summary and live run (`/v1/demo/warehouse`), read-only SQL (`/v1/demo/warehouse/query`) |
| Session service | 8000 | Event log, join, rollback, live stream. On join it asks serving for the catch-up |
| CRDT server | 1234 | Shared document editing |
| Web client | 5173 | The demo tabs |

Needs Python 3.10+ and Node 20+, and internet on the first run. No API keys. The first run also
downloads the pinned MAST release (about 200 MB, public, no token) for the warehouse, and the
ModernBERT tokenizer from Hugging Face. Run once online before presenting so both are cached.

m1-b runs live only when its checkpoint is present (not in git, about 530 MB). Get
`m1-b-seed-13-step-3324.tar.gz` from the team drive and run `tar -xzf m1-b-seed-13-step-3324.tar.gz`
from the repo root; it creates `checkpoints/m1-b/seed-13/step-3324/`. The script then prints
"live M1 candidate: m1-b". Check in the UI: Our model (fine-tuned), Catch me up, and the answer
must say "fine-tuned m1-b" (it says "BM25 baseline" if the model failed to load). Without the
checkpoint, live catch-ups use m1-a (BM25); the explorer and results tabs still show every model,
because they read the committed evaluation outputs.

Terminal-only fallback, if the browser misbehaves: `python scripts/demo_cli.py --live`.

Final-demo slides: `docs/slides/T4-Final-Demo.pptx` (18 slides in the HTML deck, about 20 minutes, speaker notes with
script and Q&A; speakers in order: Ayush slides 1 to 5, Naman 6 to 7 (data pipeline, warehouse and datasets), Shriram 8 to 10, Manav 11 to 15 (accuracy, M3, M4, scoreboard, MAST baseline), Pramod 16 to 18: the product in six screens, the live front-end demo, then 298B plans and questions), or the animated version: open `docs/presentation-final/presenter.html`, press "Open the
room window", drag it to the projector and press F. Rebuild with
`python docs/presentation-m1/build.py docs/presentation-final docs/slides/T4-Final-Demo.pptx`.

Model 1 slides: `docs/slides/T4-Model1-Demo.pptx` (8 slides, speaker notes with script and Q&A), or open
`docs/presentation-m1/presenter.html` for the presenter view. Rebuild after a number changes with
`python docs/presentation-m1/build.py`.

**Demo branch.** The same day is a real branch on GitHub, `demo/team-day`: one side branch per
session, commits by each teammate and agent at the story's times, hand-offs as merges. It is
generated from `client/src/data/team-story.json` by `python scripts/make_demo_branch.py` (then
`git push -f origin demo/team-day`), which also writes the commit hashes the workspace links to.
The authors are labelled "(demo)" with example.com emails: it is a scripted scenario, not real
work by these people.

## Six-minute talk track

1. **Team workspace** (`#workspace`, opens first). A GitHub-style network graph of our demo day:
   each session is a branch forked from `demo/team-day`, each event a commit by a person or an
   agent (Ayush, Manav, Shriram, Naman and five agents). Dashed lines are hand-offs between
   sessions. `session/slide-outline` is inactive (Pramod paused it when he left) and
   `agent/planner-retry` is closed (Shriram stopped the loop). Pramod was away (yellow band).
   * Press **Join as Pramod**. His question types itself; press **Catch me up**.
   * The real m1-b model reads the 22 commits on the active branches (about 0.3 s). The blue glow
     is each commit's relevance score. The bot reply groups claims into done, in progress,
     blocked, decided, to do; each claim shows its branch and commit hash.
   * Hover a claim: its commit lights up. Click a hash: the commit opens on GitHub. Press
     **Pick up** on a to-do: Pramod resumes work and his commit lands on the graph. Switch to
     **Baseline (BM25)** and ask again to compare.
2. **Live session** (`#session`). The same story inside the real session service. The id, code
   and "Pramod" are prefilled; press **Join session**. "While you were away" comes back with the
   join call itself.
   **Catch me up** reruns it with either model; each chip is the cited event's number.
3. **Results** (`#results`). Three pictures: m1-b finds better evidence than BM25 and Lead-3
   (ROUGE-1 +1.24, CI above zero), the m1-c generator writes better catch-ups than BM25 (ROUGE-L
   +2.81 over 3 seeds, CI above zero; m1-d ties BM25), and 100% of m1-b's claims are cited. Open
   the details for the full tables.
4. **Data pipeline** (`#pipeline`). The DuckDB warehouse behind the numbers. Press **Run
   pipeline**: the demo session's events are exported from the session service, then four
   stages (ingest, clean, transform, quality) light up with real timings and the 24 quality
   gates turn green one by one (about 8 s). Below: row counts per layer (raw, staging, marts,
   meta), the Model 1 table recomputed from `marts.fact_m1_eval` (same numbers as the Results
   tab), and who did the work in the demo session. Click any table in **Layers** to open its
   rows, or use **Explore the warehouse**: read-only SQL on `warehouse/mas.duckdb` with presets
   (star schema, M1 results, session events, MAST failure modes, runs, gates). Why no cloud: see
   `docs/reports/T4-TA-aws-airflow-justification.md`. For a code tour, use
   [CODE_WALKTHROUGH.md](CODE_WALKTHROUGH.md).
5. **Explorer** (`#explorer`). Held-out QMSum test meetings never used in training. It opens on
   `qmsum_test_27_s0`: evidence ROUGE-1 41.5 for m1-b vs 14.3 for BM25. Pick a loss too if asked.
6. **Playground** (`#tryit`), only if asked: edit any line of the story and both models answer live.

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
* Frontend: `client/src/components/workspace/Workspace.tsx`, `client/src/components/demo/`,
  `client/src/components/CatchMeUp.tsx`
* Demo story (people, sessions, events, files): `client/src/data/team-story.json`; its GitHub
  branch: `scripts/make_demo_branch.py` and `client/src/data/team-story-commits.json`
* Slides: `docs/presentation-final/`, `docs/slides/T4-Final-Demo.pptx` (final demo);
  `docs/presentation-m1/`, `docs/slides/T4-Model1-Demo.pptx` (Model 1)
* Scripts: `scripts/demo.sh`, `scripts/demo_cli.py`, `scripts/seed_demo_session.py`,
  `scripts/export_m1b_outputs.py`
* Data pipeline: `infra/warehouse/pipeline.py`, `scripts/export_session_events.py`,
  `client/src/components/demo/Pipeline.tsx`
* Results: `eval/results/qmsum_aux/`, `eval/results/demo/`, `eval/results/m1-*-training/`
