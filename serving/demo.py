"""Demo API: held-out QMSum test meetings, every candidate's catch-up, and the measured results.

Everything here is read from committed artifacts; nothing is invented at request time.

* Lead-3 and m1-a (BM25) are recomputed on CPU (deterministic, identical to the eval).
* m1-b (ModernBERT, seed 13) comes from ``eval/results/demo/m1-b_seed13_test.jsonl``,
  exported on the GPU host by ``scripts/export_m1b_outputs.py``.
* m1-c / m1-d (QLoRA generators, seed 13) come from the eval's cached generations in
  ``eval/results/qmsum_aux/predictions/`` when present.
* Per-example ROUGE is computed with the project metric (``eval.metrics.summarization``).
"""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any

from fastapi import APIRouter, HTTPException

from eval.contracts.m1 import M1_CATEGORIES, M1Input, qmsum_row_to_m1_input
from eval.metrics.summarization import compute_rouge_metrics

REPO = Path(__file__).resolve().parents[1]
RESULTS = REPO / "eval" / "results"
TOP_K = 3

CANDIDATES = [
    {"id": "lead-3", "label": "Lead-3", "kind": "baseline", "about": "First three transcript spans. No model."},
    {"id": "m1-a", "label": "m1-a BM25", "kind": "baseline", "about": "Keyword ranking plus fixed template. Parameter-free control."},
    {"id": "m1-b", "label": "m1-b ModernBERT (ours)", "kind": "ours", "about": "Fine-tuned cross-encoder picks the evidence; extractive, every claim cited."},
    {"id": "m1-c", "label": "m1-c Phi-4-mini QLoRA (ours)", "kind": "ours", "about": "Fine-tuned generator writes the catch-up as JSON with citations."},
    {"id": "m1-d", "label": "m1-d Qwen3.5-4B QLoRA (ours)", "kind": "ours", "about": "Fine-tuned generator writes the catch-up as JSON with citations."},
]

router = APIRouter(prefix="/v1/demo", tags=["demo"])


def _jsonl(path: Path) -> dict[str, dict[str, Any]]:
    if not path.exists():
        return {}
    rows = (json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip())
    return {r["id"]: r for r in rows}


def _json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None


@lru_cache(maxsize=1)
def test_rows() -> dict[str, dict[str, Any]]:
    return _jsonl(REPO / "data" / "splits" / "m1_v1" / "test.jsonl")


@lru_cache(maxsize=1)
def precomputed() -> dict[str, dict[str, dict[str, Any]]]:
    preds = RESULTS / "qmsum_aux" / "predictions"
    return {
        "m1-b": _jsonl(RESULTS / "demo" / "m1-b_seed13_test.jsonl"),
        "m1-c": _jsonl(preds / "test_m1-c_seed13.jsonl"),
        "m1-d": _jsonl(preds / "test_m1-d_seed13.jsonl"),
    }


def projection(output: dict[str, Any]) -> str:
    """ADR-004 scoring text; malformed generator items contribute nothing."""

    return "\n".join(
        " ".join(item["text"].split())
        for c in M1_CATEGORIES
        for item in (output.get(c) if isinstance(output.get(c), list) else [])
        if isinstance(item, dict) and isinstance(item.get("text"), str)
    )


def rouge(text: str, reference: str) -> dict[str, float]:
    r = compute_rouge_metrics([text], [reference])
    return {k: round(r[k], 2) for k in ("rouge_1", "rouge_2", "rouge_l")}


def top_k(scores: list[float], k: int = TOP_K) -> list[int]:
    return sorted(sorted(range(len(scores)), key=lambda i: (-scores[i], i))[:k])


def selection_text(model_input: M1Input, idx: list[int]) -> str:
    return "\n".join(" ".join(model_input.events[i].text.split()) for i in idx)


def candidate_view(cid: str, model_input: M1Input, reference: str) -> dict[str, Any] | None:
    from adapters.m1 import bm25_scores
    from models.m1_catchup import bm25
    from models.m1_catchup.candidates import validation_error

    view: dict[str, Any] = {"id": cid}
    if cid == "lead-3":
        scores = [-float(i) for i in range(len(model_input.events))]
        output = None
    elif cid == "m1-a":
        scores, output = bm25_scores(model_input), bm25.predict(model_input)
    else:
        row = precomputed()[cid].get(model_input.example_id)
        if row is None:
            return None
        output, scores = row["output"], row.get("span_scores")
    if scores is not None:
        idx = top_k(scores)
        view["selection"] = [model_input.events[i].event_id for i in idx]
        view["selection_rouge"] = rouge(selection_text(model_input, idx), reference)
        if cid != "lead-3":
            view["scores"] = [round(s, 4) for s in scores]
    if output is not None:
        error = validation_error(output, model_input)
        view["valid"] = error is None
        view["error"] = error[:240] if error else None
        view["catchup"] = {c: output.get(c, []) for c in M1_CATEGORIES} if "_raw_text" not in output else None
        view["raw_text"] = output.get("_raw_text")
        view["catchup_rouge"] = rouge(projection(output) if error is None else "", reference)
    return view


@lru_cache(maxsize=1)
def example_index() -> list[dict[str, Any]]:
    per_example = _json(RESULTS / "qmsum_aux" / "qmsum_test_per_example.json") or {"example_ids": [], "runs": {}}
    names = {"lead-3": "lead-3", "m1-a": "m1-a (BM25)", "m1-b": "m1-b (ModernBERT) seed 13"}
    pos = {eid: i for i, eid in enumerate(per_example["example_ids"])}
    out = []
    for eid, row in test_rows().items():
        scores: dict[str, dict[str, float]] = {"rouge_1": {}, "rouge_l": {}}
        for metric, by_candidate in scores.items():
            for cid, name in names.items():
                values = per_example["runs"].get(name, {}).get(f"per_example_{metric}")
                if values and eid in pos:
                    by_candidate[cid] = round(values[pos[eid]], 2)
        out.append(
            {
                "id": eid,
                "meeting": eid.rsplit("_", 1)[0],
                "query": row["query"],
                "n_spans": len(row["context_spans"]),
                "selection_rouge_1": scores["rouge_1"],
                "selection_rouge_l": scores["rouge_l"],
                "available": [c["id"] for c in CANDIDATES if c["id"] in ("lead-3", "m1-a") or eid in precomputed().get(c["id"], {})],
            }
        )
    return out


@router.get("/candidates")
def candidates() -> list[dict[str, Any]]:
    return CANDIDATES


@router.get("/examples")
def examples() -> list[dict[str, Any]]:
    return example_index()


@router.get("/examples/{example_id}")
def example(example_id: str) -> dict[str, Any]:
    row = test_rows().get(example_id)
    if row is None:
        raise HTTPException(status_code=404, detail=f"unknown test example {example_id}")
    model_input = qmsum_row_to_m1_input(row)
    reference = row["reference_summary"]
    views = [v for c in CANDIDATES if (v := candidate_view(c["id"], model_input, reference)) is not None]
    return {
        "id": example_id,
        "query": row["query"],
        "reference": reference,
        "events": [{"event_id": e.event_id, "text": e.text} for e in model_input.events],
        "candidates": views,
    }


@router.get("/results")
def results() -> dict[str, Any]:
    qa = RESULTS / "qmsum_aux"
    training = {
        c: [d for s in (13, 29, 47) if (d := _json(RESULTS / f"{c}-training" / f"seed-{s}.json"))]
        for c in ("m1-b", "m1-c", "m1-d")
    }
    generators = {}
    for g in ("m1-c", "m1-d"):
        summary = _json(qa / f"qmsum_test_{g}_summary.json")
        done = {s: len(_jsonl(qa / "predictions" / f"test_{g}_seed{s}.jsonl")) for s in (13, 29, 47)}
        generators[g] = {"summary": summary, "generated_per_seed": done, "n_test": len(test_rows())}
    return {
        "selection": _json(qa / "qmsum_test_summary.json"),
        "generators": generators,
        "training": training,
        "mast_pilot": _json(REPO / "models" / "baseline_mast" / "results" / "pilot-2026-12-04" / "summary.json"),
    }


# ----------------------------------------------------------------------------------------------
# Warehouse (infra/warehouse/pipeline.py, DuckDB): summary for the data-pipeline tab, and a live run
# ----------------------------------------------------------------------------------------------

WAREHOUSE = REPO / "warehouse" / "mas.duckdb"
_RUN: dict[str, Any] = {"running": False, "lines": [], "exit_code": None}
WAREHOUSE_QUERIES = {
    "m1_candidates": """SELECT view, candidate, count(DISTINCT seed) AS seeds, round(avg(rouge_1), 2) AS rouge_1,
        round(avg(rouge_l), 2) AS rouge_l, round(100 * avg(coalesce(valid, 1)), 0) AS valid_pct
        FROM marts.fact_m1_eval GROUP BY 1, 2 ORDER BY 1 DESC, rouge_l DESC""",
    "session_activity": """SELECT p.display_name, p.kind, count(*) AS events
        FROM marts.fact_session_event f JOIN marts.dim_participant p USING (participant_key)
        WHERE f.event_type <> 'join' GROUP BY 1, 2 ORDER BY events DESC, 1""",
    "failure_modes": """SELECT d.code, d.name, d.category, count(*) AS traces
        FROM marts.fact_trace_failure f JOIN marts.dim_failure_mode d ON d.code = f.failure_code
        GROUP BY ALL ORDER BY traces DESC LIMIT 6""",
}


def _rows(con: Any, sql: str) -> list[dict[str, Any]]:
    cur = con.execute(sql)
    cols = [d[0] for d in cur.description]
    return [dict(zip(cols, (v.isoformat() if hasattr(v, "isoformat") else v for v in r))) for r in cur.fetchall()]


@router.get("/warehouse")
def warehouse() -> dict[str, Any]:
    if _RUN["running"]:
        raise HTTPException(status_code=409, detail="pipeline is running")
    if not WAREHOUSE.exists():
        return {"exists": False}
    import duckdb

    con = duckdb.connect(str(WAREHOUSE), read_only=True)
    try:
        last = con.execute("SELECT max(run_id) FROM meta.pipeline_runs").fetchone()[0]
        tables = _rows(con, """SELECT schema_name AS layer, table_name AS name, estimated_size AS rows
            FROM duckdb_tables() WHERE schema_name IN ('raw', 'staging', 'marts', 'meta') ORDER BY 1, 2""")
        for t in tables:  # exact counts; the tables are small
            t["rows"] = con.execute(f'SELECT count(*) FROM "{t["layer"]}"."{t["name"]}"').fetchone()[0]
        return {
            "exists": True,
            "run": _rows(con, f"SELECT stage, duration_s, rows_in, rows_out, status, git_sha, started_at FROM meta.pipeline_runs WHERE run_id = '{last}' ORDER BY started_at"),
            "runs_total": con.execute("SELECT count(DISTINCT run_id) FROM meta.pipeline_runs").fetchone()[0],
            "checks": _rows(con, "SELECT check_name, expected, actual, passed FROM meta.quality_checks WHERE run_id = (SELECT max(run_id) FROM meta.quality_checks)"),
            "tables": tables,
            **{k: _rows(con, q) for k, q in WAREHOUSE_QUERIES.items()},
        }
    finally:
        con.close()


def _run_pipeline() -> None:
    import subprocess
    import sys

    lines: list[str] = _RUN["lines"]
    code = 0
    for cmd in ([sys.executable, str(REPO / "scripts" / "export_session_events.py")],
                [sys.executable, str(REPO / "infra" / "warehouse" / "pipeline.py")]):  # fmt: skip
        proc = subprocess.Popen(cmd, cwd=REPO, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, bufsize=1)
        for line in proc.stdout or []:
            lines.append(line.rstrip())
        code = proc.wait()
        if code and "export_session_events" in cmd[1]:
            lines.append("session export skipped (session service unreachable); running on existing exports")
            code = 0
        elif code:
            break
    _RUN.update(running=False, exit_code=code)


@router.post("/warehouse/run")
def warehouse_run() -> dict[str, Any]:
    import threading

    if _RUN["running"]:
        raise HTTPException(status_code=409, detail="pipeline is already running")
    _RUN.update(running=True, lines=[], exit_code=None)
    threading.Thread(target=_run_pipeline, daemon=True).start()
    return {"started": True}


@router.get("/warehouse/run")
def warehouse_run_status(since: int = 0) -> dict[str, Any]:
    return {"running": _RUN["running"], "exit_code": _RUN["exit_code"], "lines": _RUN["lines"][since:], "next": len(_RUN["lines"])}


@router.post("/warehouse/query")
def warehouse_query(body: dict[str, str]) -> dict[str, Any]:
    """Read-only SQL for the warehouse browser: one statement, at most 200 rows, no file or network access."""
    sql = (body.get("sql") or "").strip().rstrip(";")
    if not sql or ";" in sql:
        raise HTTPException(status_code=400, detail="send exactly one SQL statement")
    if not WAREHOUSE.exists():
        raise HTTPException(status_code=404, detail="warehouse not built; run infra/warehouse/pipeline.py")
    import duckdb

    con = duckdb.connect(str(WAREHOUSE), read_only=True, config={"enable_external_access": False})
    try:
        cur = con.execute(sql)
        if cur.description is None:
            raise HTTPException(status_code=400, detail="statement returned no rows")
        cols = [d[0] for d in cur.description]
        rows = cur.fetchmany(201)
        fmt = lambda v: v.isoformat() if hasattr(v, "isoformat") else v if isinstance(v, (int, float, str, bool, type(None))) else str(v)  # noqa: E731
        return {"columns": cols, "rows": [[fmt(v) for v in r] for r in rows[:200]], "truncated": len(rows) > 200}
    except duckdb.Error as e:
        raise HTTPException(status_code=400, detail=str(e).splitlines()[0]) from e
    finally:
        con.close()
