# Real-data benchmarks (M1 RAG, M2, M3, M4)

Every model is tested on public data with labels from people or real outcomes. No synthetic data.
Each script writes `results/<name>.json` with the git SHA, split sizes, every system's score and
paired-bootstrap 95% CIs.

| Model | Dataset (labels from) | Train / test | Baseline | Ours | Gain, 95% CI |
|---|---|---|---|---|---|
| M2 addressee | Ubuntu IRC, ACL 2019 (people linked each reply; test triple-annotated) | 36,450 / 2,637 | previous speaker 43.7% | ranker 85.6% | +41.9 [39.7, 44.0] pts |
| M3 conflicts | MergeBERT, FSE 2022 (resolution the developer committed) | 109,898 / 26,895 | last writer wins 19.2% | 70.5%, macro-F1 0.695 | +51.4 [50.6, 52.1] pts |
| M3 safe mode @0.7 | same | same | silent wrong merges 80.8% | 6.2%, 38% auto-resolved at 83.7% | |
| M4 routing | RouterBench 2024 (graded answers of 11 LLMs) | 29,097 / 7,400 | GPT-4 always: 84.3% at cost 1.0 | 77.8% at 0.46 | −6.6 [−7.4, −5.7] pts |
| M4 attribution | Who&When, ICML 2025 (people marked the failing agent) | test only, 184 | most active 39.1% | GPT-4.1 judge 65.2% | +26.1 [15.8, 36.4] pts |
| M1 RAG m1-f (GPT-4.1) | QMSum (human summaries) | 1,257 / 281 | BM25 ROUGE-L 16.39 | 22.32, 98% valid | +5.93 [4.82, 6.99] |
| M1 RAG m1-e (Phi-4-mini, zero-shot) | same | same | BM25 ROUGE-L 16.39 | 15.81, 71% valid | −0.58 [−2.14, 0.91], tie |

Splits never put one group in both train and test: M3 by merge scenario, M4 by prompt id
(`_util.split_of`, SHA-256 of the key), M2 the official split. RouterBench's cost weight is tuned on
a validation slice of train. The Who&When judge is given the task's correct answer, so it is not
directly comparable with the paper's 53.5%. Costs are relative to GPT-4, not prices.

```bash
python benchmarks/fetch.py                 # downloads into benchmarks/data/ (gitignored), checks SHA-256
cd benchmarks
python m2_addressee.py
python m3_conflicts.py
python m4_routing.py
OPENAI_API_KEY=... python m4_attribution.py   # judge calls cached in results/m4_attribution_judge_cache.jsonl
cd .. && python benchmarks/m1_rag.py          # m1-e on a CUDA/MPS GPU; --api for m1-f (GPT-4.1)
python -m eval.qmsum_aux_eval --split test --generator m1-e --seeds 0
```

Needs pandas, pyarrow, scikit-learn, scipy; m1_rag.py also needs torch and transformers.
