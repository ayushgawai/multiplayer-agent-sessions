"""Real M1 adapter (m1-a path, CPU) and the demo API."""

from __future__ import annotations

from fastapi.testclient import TestClient

from serve import app

client = TestClient(app)

ACTOR = {"kind": "human", "id": "p1", "display_name": "Ana", "role": "author"}


def session_event(i: int, type_: str, payload: dict) -> dict:
    return {"event_id": f"e{i}", "session_id": "s1", "seq": i, "ts": "2026-12-05T00:00:00Z",
            "actor": ACTOR, "type": type_, "payload": payload}


def test_m1_session_events_catchup_cites_real_events() -> None:
    events = [
        session_event(0, "join", {"role": "author"}),
        session_event(1, "instruction", {"text": "We decided to ship the parser on Friday."}),
        session_event(2, "agent_step", {"thought": "Blocked: the test fixture is missing."}),
        session_event(3, "doc_update", {"bytes": 120}),
    ]
    resp = client.post("/v1/models/m1/predict", json={"inputs": {"query": "what was decided?", "session_events": events}})
    assert resp.status_code == 200, resp.text
    out = resp.json()["outputs"]
    assert out["candidate"] == "m1-a"
    cited = {i for c in out["catchup"].values() if isinstance(c, list) for item in c for i in item["source_event_ids"]}
    assert cited and cited <= {"e1", "e2"}  # join and doc_update carry no text and are skipped
    assert out["events"][0]["text"].startswith("Ana: ")


def test_m1_unknown_candidate_is_422() -> None:
    resp = client.post("/v1/models/m1/predict", json={"inputs": {"context_spans": ["a b"]}, "params": {"candidate": "m9"}})
    assert resp.status_code == 422


def test_demo_example_has_baselines_and_scores() -> None:
    first = client.get("/v1/demo/examples").json()[0]
    body = client.get(f"/v1/demo/examples/{first['id']}").json()
    ids = [c["id"] for c in body["candidates"]]
    assert ids[:2] == ["lead-3", "m1-a"]
    bm25 = body["candidates"][1]
    assert bm25["valid"] is True and len(bm25["selection"]) == 3
    assert 0 <= bm25["selection_rouge"]["rouge_l"] <= 100
    assert client.get("/v1/demo/examples/nope").status_code == 404


def test_demo_results_reads_committed_summary() -> None:
    body = client.get("/v1/demo/results").json()
    assert body["selection"]["n_examples"] == 281
    assert len(body["training"]["m1-b"]) == 3


def test_demo_warehouse_summary_reads_the_duckdb_marts() -> None:
    out = client.get("/v1/demo/warehouse").json()
    if not out["exists"]:  # fresh clone: the warehouse is built by infra/warehouse/pipeline.py
        return
    assert {r["stage"] for r in out["run"]} == {"ingest", "clean", "transform", "quality"}
    assert out["checks"] and all(c["passed"] for c in out["checks"])
    assert {t["layer"] for t in out["tables"]} >= {"raw", "staging", "marts", "meta"}


def test_demo_warehouse_query_is_read_only_and_single_statement() -> None:
    from demo import WAREHOUSE

    if not WAREHOUSE.exists():
        return
    ok = client.post("/v1/demo/warehouse/query", json={"sql": "SELECT count(*) AS n FROM marts.fact_m1_example"})
    assert ok.status_code == 200 and ok.json()["columns"] == ["n"]
    assert client.post("/v1/demo/warehouse/query", json={"sql": "SELECT 1; SELECT 2"}).status_code == 400
    assert client.post("/v1/demo/warehouse/query", json={"sql": "DROP TABLE marts.dim_llm"}).status_code == 400
    assert client.post("/v1/demo/warehouse/query", json={"sql": "SELECT * FROM read_text('/etc/hosts')"}).status_code == 400
