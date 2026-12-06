-- Warehouse tour: real queries on warehouse/mas.duckdb, read-only.
-- Run all:      duckdb -readonly warehouse/mas.duckdb < infra/warehouse/tour.sql
-- Interactive:  duckdb -readonly warehouse/mas.duckdb   (then paste one block at a time)
-- Browser UI:   duckdb -ui warehouse/mas.duckdb          (DuckDB's own explorer at localhost:4213)

.mode box

-- 1. The layers: raw -> staging -> marts (star schema) -> meta (run log)
SELECT table_schema AS layer, count(*) AS tables
FROM information_schema.tables GROUP BY 1 ORDER BY 1;

-- 2. Rows per raw source
SELECT 'qmsum_examples' AS source, count(*) AS rows FROM raw.qmsum_examples
UNION ALL SELECT 'mast_traces',    count(*) FROM raw.mast_traces
UNION ALL SELECT 'session_events', count(*) FROM raw.session_events
UNION ALL SELECT 'm1_eval_scores', count(*) FROM raw.m1_eval_scores;

-- 3. Last pipeline run, stage by stage
SELECT stage, rows_in, rows_out, round(duration_s, 2) AS seconds, status
FROM meta.pipeline_runs
WHERE run_id = (SELECT run_id FROM meta.pipeline_runs ORDER BY started_at DESC LIMIT 1)
ORDER BY started_at;

-- 4. Quality gates of that run (24, all must pass)
SELECT count(*) AS gates, sum(passed::int) AS passed
FROM meta.quality_checks
WHERE run_id = (SELECT run_id FROM meta.quality_checks ORDER BY checked_at DESC LIMIT 1);

-- 5. Model 1 results on the 281 test meetings, recomputed from the fact table (mean over seeds)
-- view: 'selection' = extractive models, 'contract' = generators (invalid output scores as empty)
SELECT view, candidate, count(DISTINCT seed) AS seeds,
       round(avg(rouge_l), 2) AS rouge_l,
       round(100 * avg(coalesce(valid, 1)), 1) AS valid_pct
FROM marts.fact_m1_eval
GROUP BY ALL ORDER BY view, rouge_l DESC;

-- 6. MAST: most common failure modes (star-schema join)
SELECT d.code, d.name, d.category, count(*) AS traces
FROM marts.fact_trace_failure f JOIN marts.dim_failure_mode d ON d.code = f.failure_code
GROUP BY ALL ORDER BY traces DESC LIMIT 8;

-- 7. Demo session: who did what (people and agents)
SELECT p.display_name, p.kind, e.event_type, count(*) AS events
FROM marts.fact_session_event e JOIN marts.dim_participant p USING (participant_key)
GROUP BY ALL ORDER BY events DESC LIMIT 10;
