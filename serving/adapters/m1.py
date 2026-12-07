"""M1 catch-up adapter: real candidates behind the uniform serving API.

Inputs (one of):
  * ``events`` + ``query``: an ``m1-input-v1``-style event list (``event_id``, ``event_type``,
    ``text``; ``actor_id`` optional), or
  * ``session_events`` + ``query``: raw session-service ``SessionEvent`` dicts; text is taken
    from the payload and prefixed with the actor's display name, or
  * ``context_spans`` + ``query``: a list of transcript lines (QMSum style).

Params: ``candidate`` = ``m1-a`` (BM25 control, CPU, default) or ``m1-b`` (fine-tuned
ModernBERT selector; needs torch and the checkpoint under ``checkpoints/m1-b/seed-<seed>``).

Output: the ``m1-output-v1`` catch-up (every claim cites the event it came from), validated
against its input, plus the per-event relevance scores the candidate used.
"""

from __future__ import annotations

import json
import os
import threading
from functools import lru_cache
from typing import Any

from eval.contracts.m1 import M1Input, M1Output, validate_m1_pair

SKIP_TYPES = {"doc_update", "join", "leave", "rejected"}  # rejected = a write the service refused
PAYLOAD_TEXT_KEYS = ("text", "thought", "output", "error", "summary", "reason", "message")
_LOCK = threading.Lock()


class CandidateUnavailable(RuntimeError):
    """The requested candidate cannot run here (missing torch or checkpoint)."""


def session_event_text(event: dict[str, Any]) -> str:
    payload = event.get("payload") or {}
    parts = [str(payload[k]) for k in PAYLOAD_TEXT_KEYS if payload.get(k) not in (None, "")]
    if payload.get("tool"):
        parts.insert(0, f"[{payload['tool']}]")
    text = " ".join(parts).strip()
    name = (event.get("actor") or {}).get("display_name")
    return f"{name}: {text}" if name and text else text


def to_m1_input(inputs: dict[str, Any]) -> M1Input:
    query = str(inputs.get("query") or "What happened while I was away?")
    events: list[dict[str, Any]]
    if "session_events" in inputs:
        events = []
        for raw in inputs["session_events"]:
            text = session_event_text(raw)
            if raw.get("type") in SKIP_TYPES or not text:
                continue
            events.append(
                {
                    "event_id": raw["event_id"],
                    "sequence": len(events),
                    "event_type": raw["type"],
                    "actor_id": (raw.get("actor") or {}).get("id"),
                    "text": text,
                }
            )
        session_id = str(inputs.get("session_id") or "live-session")
    elif "context_spans" in inputs:  # QMSum-style transcript lines; same event type as the QMSum adapter
        events = [
            {"event_id": f"span-{i}", "sequence": i, "event_type": "doc_update", "actor_id": None, "text": str(t)}
            for i, t in enumerate(inputs["context_spans"])
            if str(t).strip()
        ]
        session_id = str(inputs.get("session_id") or "demo")
    else:
        events = [
            {
                "event_id": str(e["event_id"]),
                "sequence": i,
                "event_type": e.get("event_type", "instruction"),
                "actor_id": e.get("actor_id"),
                "text": str(e["text"]),
            }
            for i, e in enumerate(inputs.get("events") or [])
        ]
        session_id = str(inputs.get("session_id") or "demo")
    if not events:
        raise ValueError("no events with text to summarize")
    return M1Input.model_validate(
        {"example_id": str(inputs.get("example_id") or session_id), "session_id": session_id, "query": query, "events": events}
    )


def bm25_scores(model_input: M1Input) -> list[float]:
    from models.m1_catchup import bm25

    index = bm25.BM25Index([bm25.tokenize(e.text) for e in model_input.events])
    return list(index.scores(bm25.tokenize(model_input.query)))


@lru_cache(maxsize=2)
def _selector(seed: int) -> Any:
    try:
        import yaml

        from eval.qmsum_aux_eval import REPO_ROOT
        from models.m1_catchup.modernbert import Selector
    except ImportError as exc:  # torch / transformers missing
        raise CandidateUnavailable(f"m1-b needs torch and transformers: {exc}") from exc
    config = yaml.safe_load((REPO_ROOT / "eval" / "configs" / "m1-b.yaml").read_text(encoding="utf-8"))
    config["train"]["checkpoint_uri"] = f"file://{REPO_ROOT / 'checkpoints' / 'm1-b'}/"
    try:
        return Selector(config, seed)
    except FileNotFoundError as exc:
        raise CandidateUnavailable(str(exc)) from exc


def m1b_available(seed: int = 13) -> bool:
    try:
        _selector(seed)
    except CandidateUnavailable:
        return False
    return True


def run_candidate(model_input: M1Input, candidate: str, seed: int = 13) -> tuple[dict[str, Any], list[float]]:
    if candidate == "m1-a":
        from models.m1_catchup import bm25

        return bm25.predict(model_input), bm25_scores(model_input)
    if candidate == "m1-b":
        from models.m1_catchup.modernbert import fill_template

        selector = _selector(seed)
        with _LOCK:  # one model, one request at a time
            scores = selector.scores(model_input)
        return fill_template(model_input, scores), scores
    raise ValueError(f"unknown M1 candidate {candidate!r}; live serving supports m1-a and m1-b")


def predict(inputs: dict[str, Any], params: dict[str, Any]) -> dict[str, Any]:
    candidate = str(params.get("candidate") or os.environ.get("M1_CANDIDATE", "m1-a"))
    seed = int(params.get("seed", 13))
    model_input = to_m1_input(inputs)
    output, scores = run_candidate(model_input, candidate, seed)
    validate_m1_pair(model_input, M1Output.model_validate(output))
    lines = [f"{c}: {item['text']}" for c in ("completed", "in_progress", "blocked", "decisions", "pending_actions") for item in output[c]]
    return {
        "candidate": candidate,
        "catchup": output,
        "summary": "\n".join(lines),
        "event_scores": {e.event_id: round(s, 4) for e, s in zip(model_input.events, scores)},
        "events": [json.loads(e.model_dump_json()) for e in model_input.events],
    }
