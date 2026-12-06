# Data warehouse and cloud: what the final demo shows, and why

DATA 298A, Team 4. First written for Team Meeting 2 (12 November 2026); updated for the final demo
after the feedback "the local DuckDB pipeline, data warehouse cloud should be done in final demo".
The same argument is in Workbook 2, section 4.2, Table 39.

## Short answer

* **Warehouse: yes, and it is now part of the product.** The DuckDB warehouse ingests the
  product's own session event log and the Model 1 evaluation outputs, next to the two pinned
  public datasets. It is shown live in the demo: the **Data pipeline** tab runs the pipeline and
  animates each stage and quality gate from the real log.
* **Cloud: not for 298A, by decision.** Everything the pipeline does fits on one machine in
  about 8 seconds. A cloud account would add cost and credentials, would make the project
  impossible to verify without our keys, and would not change one result. The warehouse is
  cloud-ready: `--db md:<name>` points the same pipeline at MotherDuck (hosted DuckDB); that path
  is in the code but has not yet been run against a hosted account. The cloud
  deployment is planned for 298B, when the first participant outside the team needs access.

## What the warehouse does in the final demo

```
session service ──export──▶ raw ──clean──▶ staging ──transform──▶ marts ──▶ demo UI + reports
M1 eval results ─┘           ▲                                      │
QMSum, MAST (sha256 pinned) ─┘                    24 quality gates ─┴─▶ meta.pipeline_runs
```

| Rubric item | What we have | Where |
|---|---|---|
| Ingestion | Four sources: session events exported from the session service API, Model 1 per-example scores, and the QMSum and MAST datasets (pinned, SHA-256 verified). Landed in `raw` with source digest and load time | `scripts/export_session_events.py`, `infra/warehouse/pipeline.py` |
| Transformation | Validation, de-duplication and type checks into `staging`; star schema in `marts` (6 dimensions, 5 facts, 22 tables in all) | `infra/warehouse/pipeline.py` |
| Data warehouse | DuckDB file, rebuilt by one command. The Model 1 results table is computed from `marts.fact_m1_eval` and matches the committed report | `warehouse/mas.duckdb` |
| Monitoring and management | 24 quality gates in `meta.quality_checks` (reconciliations between layers, key integrity, no event without a participant, no sequence gaps, one score per test example per run); per-stage run history in `meta.pipeline_runs`; fail-fast; idempotent reruns; tests in CI | `pipeline.py --report`, Data pipeline tab, `.github/workflows/ci.yml` |

The demo loop is the product loop: teammates and agents work in a session, the session log is
exported, the pipeline rebuilds the marts, and the same warehouse holds both the session
analytics and the evaluation of the model that summarises those sessions.

## The cloud decision, question by question

| Question | Our workload | Decision |
|---|---|---|
| Is anything scheduled? | Runs are triggered by a code change (CI), by `scripts/demo.sh`, or by the Run button. Public datasets are pinned and never change. | A scheduler would be idle. The first step up is a scheduled GitHub Actions job. |
| Is the graph complex? | Four stages, linear. | An ordered list with fail-fast expresses it fully. Each stage is a plain function, so moving it into an Airflow task later is mechanical. |
| Is the data too big for one machine? | About 220 MB raw; the largest table is about 23,000 rows. | DuckDB runs the whole pipeline in about 8 s. |
| Do we need cloud compute? | One 16 GB GPU (RTX 5080 Laptop), at $0. | No cloud GPU (decided in Workbook 1, section 2.3). |
| Reproducibility? | Clone, one command, no account. | Local-first is the verifiable option for a graded project. |
| Can it move to the cloud? | Same SQL, same code. | `--db md:<name>` targets MotherDuck (not yet run against an account); raw files map to S3 and stages to Airflow tasks if the graph grows. |

## When we move to the cloud (298B)

1. **First participant outside the team.** The controlled study needs the platform reachable
   from outside, so the session service, managed PostgreSQL and the warehouse move to the cloud
   together (FR-8).
2. **Recurring ingestion.** When sessions are recorded daily, the export becomes a schedule with
   a freshness requirement: first a scheduled CI job, then Airflow if dependencies grow.
3. **Checkpoints.** The shared checkpoint utility already accepts `s3://` URIs (PR #32).

## Likely follow-up questions

**What happens if a stage fails halfway?** The run stops at that stage, the error is written to
`meta.pipeline_runs`, and the exit code is non-zero; the UI shows the stage in red. Layer tables
are replaced on each run, so rerunning after a fix gives the same warehouse as a clean run.

**Who is alerted?** Pipeline tests run on every pull request, so a broken stage or gate is a red
check. Between changes, monitoring is the run history plus the gates, which is enough while runs
are triggered by people. Trigger 2 is when paging becomes necessary.

**How is session data governed?** Today the sessions are demo sessions. Pseudonymised study data
brings access control, backup and retention, which are part of the 298B deployment work.
