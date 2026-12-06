# Code walkthrough (for the TA)

A 15 to 20 minute tour of the repository, in the order a reviewer usually asks: data and EDA, the
warehouse, the platform, the models, evaluation and results. Each stop names the file to open, what
to say, and one thing to show or run. Links are relative to this file.

Before you start, have the demo running (`scripts/demo.sh`, see [DEMO_GUIDE.md](DEMO_GUIDE.md)) and the
repo open in your editor.

## 0. Map of the repository (1 min)

| Folder | What lives there |
|---|---|
| [data/](../../data/) | Download scripts, EDA, splits, data dictionaries |
| [infra/warehouse/](../../infra/warehouse/) | DuckDB warehouse pipeline (raw, staging, marts, 24 gates) |
| [session-service/](../../session-service/) | FastAPI service, append-only event log, join, rollback |
| [crdt-server/](../../crdt-server/) | Yjs CRDT server for the shared document |
| [client/](../../client/) | React web client (six tabs) |
| [agent-runtime/](../../agent-runtime/) | LangGraph plan, act, observe loop |
| [serving/](../../serving/) | Model serving API and the demo API |
| [models/m1_catchup/](../../models/m1_catchup/) | Model 1 candidates and training |
| [eval/](../../eval/) | Experiment contract, harness, metrics, results |
| [benchmarks/](../../benchmarks/) | Real-data tests for M1 RAG, M2, M3, M4 |
| [models/baseline_mast/](../../models/baseline_mast/) | MAST judge prompt, parser, batch runner, scorer |
| [docs/decisions/](../../docs/decisions/) | Architecture decision records (ADR-001 to 006) |

Say: one owner per folder ([CONTEXT.md](../../CONTEXT.md), "Ownership"); folders talk over HTTP
or committed file formats only.

## 1. Data and EDA (3 min)

**Download, pinned by checksum**
- [data/scripts/download_qmsum.py](../../data/scripts/download_qmsum.py), [data/scripts/download_mast.py](../../data/scripts/download_mast.py)
- Counts and SHA-256 per file: [data/qmsum/STATS.md](../../data/qmsum/STATS.md), [data/mast/STATS.md](../../data/mast/STATS.md)
- Benchmarks data: [benchmarks/fetch.py](../../benchmarks/fetch.py) downloads and checks SHA-256 for IRC, MergeBERT, RouterBench, Who&When.

**Data dictionary and taxonomy**
- [data/mast/DATA_DICTIONARY.md](../../data/mast/DATA_DICTIONARY.md), [data/mast/TAXONOMY.md](../../data/mast/TAXONOMY.md) (14 failure modes)

**EDA**
- [data/scripts/eda_mast.py](../../data/scripts/eda_mast.py): `clean_records` (line 152) keeps null labels null, keys by (trace_key, trace_id), drops 4 all-null records: 1,642 raw, 1,638 scorable.
- Output: [data/mast/EDA_SUMMARY.json](../../data/mast/EDA_SUMMARY.json); test: [data/tests/test_eda_mast.py](../../data/tests/test_eda_mast.py)
- Figures: [docs/reports/figures/](../../docs/reports/figures/) (`fig6_qmsum_distributions.png`, `fig06_mast_prevalence.png`, `fig07_mast_failures_per_trace.png`, `fig08_mast_correlation.png`)
- Generators: [docs/reports/generate_t4a6_figures.py](../../docs/reports/generate_t4a6_figures.py), facts: [docs/reports/t4a6_data_facts.py](../../docs/reports/t4a6_data_facts.py)

**Splits, no leakage**
- [data/scripts/make_splits.py](../../data/scripts/make_splits.py): `build_m1_splits` (line 96). QMSum 1,257 train / 281 test, by meeting.
- Manifest with hashes: [data/splits/m1_v1/MANIFEST.json](../../data/splits/m1_v1/MANIFEST.json)
- Benchmarks: [benchmarks/_util.py](../../benchmarks/_util.py) `split_of` (line 13), SHA-256 of the group key, so no merge or prompt is in both sets.

Show: open `EDA_SUMMARY.json` and one figure.

## 2. Warehouse: DuckDB (3 min)

**Where it is**: one file, `warehouse/mas.duckdb`, built by
[infra/warehouse/pipeline.py](../../infra/warehouse/pipeline.py). It is gitignored; rebuild with
`python infra/warehouse/pipeline.py` (about 9 s).

**Code**
- `ingest` (line 83): four sources into `raw.*`, refuses a file whose SHA-256 does not match.
- `ingest_product` (line 143): session events exported by [scripts/export_session_events.py](../../scripts/export_session_events.py).
- `clean` (line 181): validation and de-duplication into `staging.*`.
- `transform` (line 254): star schema in `marts.*` (5 dims, 6 facts).
- `quality` (line 322): 24 gates; any failure stops the run (line 396).
- `run` (line 433): logs each stage to `meta.pipeline_runs` and each gate to `meta.quality_checks`.
- Docs and a sample run: [infra/warehouse/README.md](../../infra/warehouse/README.md), [infra/warehouse/SAMPLE_RUN.md](../../infra/warehouse/SAMPLE_RUN.md); tests: [infra/warehouse/test_pipeline.py](../../infra/warehouse/test_pipeline.py)

**Show it in the UI**: Data pipeline tab, http://localhost:5173/#pipeline
- Press **Run pipeline**: stages and 24 gates turn green from the live log.
- **Layers** card: click any table (for example `fact_m1_eval`) to open its rows.
- **Explore the warehouse** card: read-only SQL on the DuckDB file, with presets (All tables, Star schema columns, M1 results, Session events, MAST failure modes, Pipeline runs, Quality checks).
- API behind it: [serving/demo.py](../../serving/demo.py) `warehouse` (line 222), `warehouse_run` (line 269), `warehouse_query` (line 285; read-only, no file or network access, one statement, 200 rows).
- UI: [client/src/components/demo/Pipeline.tsx](../../client/src/components/demo/Pipeline.tsx)

**Show it with real DB commands** (DuckDB CLI: `brew install duckdb`)
- Whole tour, 7 queries: `duckdb -readonly warehouse/mas.duckdb < infra/warehouse/tour.sql` ([tour.sql](../../infra/warehouse/tour.sql)): layers, rows per source, last run per stage, 24 gates, Model 1 results (same numbers as the deck), MAST failure modes, who did what in the demo session.
- Interactive: `duckdb -readonly warehouse/mas.duckdb`, then `.tables`, `DESCRIBE marts.fact_m1_eval;`, or paste any block from `tour.sql`.
- Browser explorer: `duckdb -ui warehouse/mas.duckdb` opens DuckDB's own UI at http://localhost:4213 (table tree on the left, SQL cells on the right). Needs internet the first time. Close the demo's Run pipeline first, since the UI opens the file for writing.

## 3. Platform (3 min)

**Event contract** ([ADR-001](../../docs/decisions/ADR-001-freeze-session-event.md), [ADR-002](../../docs/decisions/ADR-002-persist-event-log.md))
- [session-service/app/schemas.py](../../session-service/app/schemas.py): `EventType` (line 27), `SessionEvent` (line 69).

**Session service**
- [session-service/app/routes/sessions.py](../../session-service/app/routes/sessions.py): `join_session` (line 61) returns the catch-up in the join response via `model_catchup` (line 33); `append_event` (line 94); `rollback` (line 104); WebSocket stream (line 118).
- [session-service/app/store.py](../../session-service/app/store.py): `append_event` (line 207) assigns gapless sequence numbers; `rollback` (line 291).

**Shared document**: [crdt-server/src/server.ts](../../crdt-server/src/server.ts); convergence test: [crdt-server/test/convergence.test.ts](../../crdt-server/test/convergence.test.ts)

**Agents**: [agent-runtime/runtime/loop.py](../../agent-runtime/runtime/loop.py) `AgentLoop` (line 65), with cancellation (line 42) for interrupt.

**Client**: [client/src/components/workspace/Workspace.tsx](../../client/src/components/workspace/Workspace.tsx) (team graph and catch-up), [client/src/components/SessionView.tsx](../../client/src/components/SessionView.tsx) (live session), [client/src/lib/crdt.ts](../../client/src/lib/crdt.ts)

**Run it all**: [scripts/demo.sh](../../scripts/demo.sh); containers: [infra/docker-compose.yml](../../infra/docker-compose.yml)

## 4. Models (3 min)

**Model 1, catch-up** ([models/m1_catchup/README.md](../../models/m1_catchup/README.md), [MODEL_CARD.md](../../models/m1_catchup/MODEL_CARD.md))
- m1-a BM25: [models/m1_catchup/bm25.py](../../models/m1_catchup/bm25.py)
- m1-b ModernBERT: [models/m1_catchup/modernbert.py](../../models/m1_catchup/modernbert.py), `train` (line 96), `Selector` (line 151)
- m1-c / m1-d QLoRA: [models/m1_catchup/phi_qlora.py](../../models/m1_catchup/phi_qlora.py), [models/m1_catchup/qwen_qlora.py](../../models/m1_catchup/qwen_qlora.py), shared [models/m1_catchup/qlora.py](../../models/m1_catchup/qlora.py)
- m1-e / m1-f RAG: [benchmarks/m1_rag.py](../../benchmarks/m1_rag.py), `retrieve` (line 36); decision: [ADR-006](../../docs/decisions/ADR-006-m1-e-rag-candidate.md)
- Output contract and validator: [models/m1_catchup/candidates.py](../../models/m1_catchup/candidates.py) `validation_error` (line 206)
- Training entry: [models/m1_catchup/train.py](../../models/m1_catchup/train.py) `train` (line 106); configs: [eval/configs/](../../eval/configs/) (`m1-a.yaml` to `m1-f.yaml`)
- Training logs per seed: [eval/results/m1-b-training/](../../eval/results/m1-b-training/), [m1-c-training/](../../eval/results/m1-c-training/), [m1-d-training/](../../eval/results/m1-d-training/)

**Serving**
- [serving/serve.py](../../serving/serve.py) `predict` (line 68): `POST /v1/models/{model_id}/predict`
- [serving/adapters/m1.py](../../serving/adapters/m1.py) `run_candidate` (line 122): m1-b live, BM25 fallback; adapters for M2 to M4 in the same folder.

**Models 2 to 4** (real-data tests, [benchmarks/README.md](../../benchmarks/README.md))
- M2 addressee: [benchmarks/m2_addressee.py](../../benchmarks/m2_addressee.py), logistic-regression ranker over 12 features (`examples`, line 42)
- M3 conflicts: [benchmarks/m3_conflicts.py](../../benchmarks/m3_conflicts.py), gradient-boosted trees over 20 features (`features`, line 46), safe mode thresholds in `main` (line 95)
- M4 routing: [benchmarks/m4_routing.py](../../benchmarks/m4_routing.py), one logistic regression per LLM (`main`, line 42)
- M4 attribution: [benchmarks/m4_attribution.py](../../benchmarks/m4_attribution.py), GPT-4.1 judge (`judge`, line 46)

## 5. Evaluation and results (3 min)

**Contract and harness** ([ADR-004](../../docs/decisions/ADR-004-m1-rouge-contract.md), [ADR-005](../../docs/decisions/ADR-005-m1-experiment-contract.md))
- [eval/configs/m1-contract.yaml](../../eval/configs/m1-contract.yaml): shared settings every candidate must match.
- [eval/harness.py](../../eval/harness.py): refuses dirty data or code (`require_clean_tracked_dataset`, line 194) and checks the split manifest (`verify_split_manifest`, line 232).
- [eval/contracts/m1.py](../../eval/contracts/m1.py): input and output schema.

**Metrics and statistics**
- [eval/metrics/summarization.py](../../eval/metrics/summarization.py): ROUGE; [eval/metrics/classification.py](../../eval/metrics/classification.py): accuracy, F1, kappa.
- [eval/qmsum_aux_eval.py](../../eval/qmsum_aux_eval.py): `paired_bootstrap` (line 110), `evaluate` (line 125), strict contract view (invalid output scores as empty).
- Benchmarks: [benchmarks/_util.py](../../benchmarks/_util.py) `bootstrap_diff` (line 18).

**Result files** (every number in the deck comes from these)
- Model 1: [eval/results/qmsum_aux/qmsum_test_table.md](../../eval/results/qmsum_aux/qmsum_test_table.md) (evidence), [qmsum_test_m1-c_table.md](../../eval/results/qmsum_aux/qmsum_test_m1-c_table.md), [m1-d](../../eval/results/qmsum_aux/qmsum_test_m1-d_table.md), [m1-e](../../eval/results/qmsum_aux/qmsum_test_m1-e_table.md), [m1-f](../../eval/results/qmsum_aux/qmsum_test_m1-f_table.md)
- Written up: [docs/reports/M1_first_model_results.md](../../docs/reports/M1_first_model_results.md)
- M2 to M4: [benchmarks/results/](../../benchmarks/results/) (`m2_addressee.json`, `m3_conflicts.json`, `m4_routing.json`, `m4_attribution.json`)

**Show it in the UI**: Results tab (headline scores and CIs), Explorer tab (all 281 test meetings, model by model), Playground (paste any session, BM25 vs m1-b).

## 6. MAST baseline (1 min)

- Prompt and parser: [models/baseline_mast/judge_prompt.txt](../../models/baseline_mast/judge_prompt.txt), [models/baseline_mast/parse_judge.py](../../models/baseline_mast/parse_judge.py)
- Batch runner and provenance: [models/baseline_mast/run_batch.py](../../models/baseline_mast/run_batch.py), [models/baseline_mast/provenance.py](../../models/baseline_mast/provenance.py)
- Scorer: [models/baseline_mast/score_run.py](../../models/baseline_mast/score_run.py) `score` (line 33)
- Pilot: [models/baseline_mast/results/pilot-2026-12-04/README.md](../../models/baseline_mast/results/pilot-2026-12-04/README.md) (44 of 44 judged and parsed). Full 1,638-trace run: 298B.

## 7. Quality (30 s)

- CI on every pull request: [.github/workflows/ci.yml](../../.github/workflows/ci.yml)
- Tests next to each component: `eval/tests/`, `serving/tests/`, `session-service/tests/`, `infra/warehouse/test_pipeline.py`, `crdt-server/test/`, `client/src/tests/`

## Quick answers: where is...

| Question | File |
|---|---|
| The database? | `warehouse/mas.duckdb`, built by [infra/warehouse/pipeline.py](../../infra/warehouse/pipeline.py); UI: Data pipeline tab |
| The EDA? | [data/scripts/eda_mast.py](../../data/scripts/eda_mast.py), [data/mast/EDA_SUMMARY.json](../../data/mast/EDA_SUMMARY.json), [docs/reports/figures/](../../docs/reports/figures/) |
| The train/test split? | [data/scripts/make_splits.py](../../data/scripts/make_splits.py), [data/splits/m1_v1/MANIFEST.json](../../data/splits/m1_v1/MANIFEST.json) |
| Data quality checks? | `quality` in [infra/warehouse/pipeline.py](../../infra/warehouse/pipeline.py) (line 322) |
| Model training? | [models/m1_catchup/train.py](../../models/m1_catchup/train.py), configs in [eval/configs/](../../eval/configs/) |
| The results? | [eval/results/qmsum_aux/](../../eval/results/qmsum_aux/), [benchmarks/results/](../../benchmarks/results/) |
| Confidence intervals? | `paired_bootstrap` in [eval/qmsum_aux_eval.py](../../eval/qmsum_aux_eval.py) (line 110) |
| The live model call? | `join_session` in [session-service/app/routes/sessions.py](../../session-service/app/routes/sessions.py) (line 61) |
| Design decisions? | [docs/decisions/](../../docs/decisions/) |
