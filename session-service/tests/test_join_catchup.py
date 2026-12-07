"""Join fills catchup_summary from the M1 model service when M1_SERVING_URL is set."""

from __future__ import annotations

import httpx

from app.routes import sessions


class _Event:
    def model_dump(self, mode: str) -> dict:
        return {"event_id": "e1"}


class _Resp:
    def raise_for_status(self) -> None:
        return None

    def json(self) -> dict:
        return {"outputs": {"summary": "decisions: ship Thursday"}}


def test_model_catchup_uses_serving(monkeypatch) -> None:
    seen = {}

    def fake_post(url, json, timeout):  # noqa: A002
        seen["url"], seen["n"] = url, len(json["inputs"]["session_events"])
        return _Resp()

    monkeypatch.setenv("M1_SERVING_URL", "http://m1:8001/")
    monkeypatch.setattr(sessions.httpx, "post", fake_post)
    assert sessions.model_catchup("s1", [_Event()]) == "decisions: ship Thursday"
    assert seen == {"url": "http://m1:8001/v1/models/m1/predict", "n": 1}


def test_model_catchup_never_breaks_join(monkeypatch) -> None:
    def down(*args, **kwargs):
        raise httpx.ConnectError("down")

    monkeypatch.setenv("M1_SERVING_URL", "http://m1:8001")
    monkeypatch.setattr(sessions.httpx, "post", down)
    assert sessions.model_catchup("s1", [_Event()]) is None
    monkeypatch.delenv("M1_SERVING_URL")
    assert sessions.model_catchup("s1", [_Event()]) is None
