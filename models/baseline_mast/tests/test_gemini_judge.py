"""GeminiJudge: real HTTP against a local stand-in for the Gemini endpoint.

Linear: DAT-36. The judge is the one part of the MAST pipeline that cannot be
exercised without a key, so it is the part most likely to fail on the first
real run. These tests serve the actual wire format from a local server and
drive the adapter through it, so the request shape, the reply parsing, the
token accounting, the retry path and the pacing are all checked before any
quota is spent.
"""

from __future__ import annotations

import json
import threading
import time
from http.server import BaseHTTPRequestHandler, HTTPServer
from typing import Any

import pytest

from models.baseline_mast.judges import GeminiJudge

KEY_ENV = "MAST_TEST_GEMINI_KEY"


def reply(text: str, prompt_tokens: int = 11, out_tokens: int = 3) -> dict[str, Any]:
    return {
        "candidates": [{"content": {"parts": [{"text": text}]}, "finishReason": "STOP"}],
        "usageMetadata": {
            "promptTokenCount": prompt_tokens,
            "candidatesTokenCount": out_tokens,
        },
    }


class FakeGemini:
    """Serves a scripted sequence of responses and records what it received."""

    def __init__(self, script: list[tuple[int, dict[str, Any]]]) -> None:
        self.script = list(script)
        self.requests: list[dict[str, Any]] = []
        self.headers: list[dict[str, str]] = []
        self.paths: list[str] = []
        outer = self

        class Handler(BaseHTTPRequestHandler):
            def do_POST(self) -> None:  # noqa: N802 - name fixed by BaseHTTPRequestHandler
                body = self.rfile.read(int(self.headers.get("Content-Length", 0)))
                outer.requests.append(json.loads(body))
                # HTTP headers are case-insensitive and urllib re-cases them.
                outer.headers.append({k.lower(): v for k, v in self.headers.items()})
                outer.paths.append(self.path)
                status, payload = (
                    outer.script.pop(0) if outer.script else (200, reply("{}"))
                )
                raw = json.dumps(payload).encode()
                self.send_response(status)
                self.send_header("content-type", "application/json")
                self.send_header("content-length", str(len(raw)))
                self.end_headers()
                self.wfile.write(raw)

            def log_message(self, *args: Any) -> None:
                pass

        self.server = HTTPServer(("127.0.0.1", 0), Handler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)

    def __enter__(self) -> FakeGemini:
        self.thread.start()
        return self

    def __exit__(self, *exc: object) -> None:
        self.server.shutdown()
        self.server.server_close()

    @property
    def base_url(self) -> str:
        host, port = self.server.server_address[:2]
        return f"http://{host}:{port}"


@pytest.fixture
def key(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv(KEY_ENV, "secret-value")


def make(server: FakeGemini, **kw: Any) -> GeminiJudge:
    return GeminiJudge(
        "gemini-test", base_url=server.base_url, api_key_env=KEY_ENV, timeout_s=5, **kw
    )


def test_missing_key_fails_at_construction(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv(KEY_ENV, raising=False)
    with pytest.raises(ValueError):
        GeminiJudge("gemini-test", api_key_env=KEY_ENV)


def test_unreachable_endpoint_returns_error_not_exception(key: None) -> None:
    judge = GeminiJudge(
        "gemini-test", base_url="http://127.0.0.1:9", api_key_env=KEY_ENV, timeout_s=2
    )

    call = judge.judge("prompt")

    assert call.error and call.raw_response == ""


def test_the_key_is_never_exposed_in_settings(key: None) -> None:
    judge = GeminiJudge(
        "gemini-test", base_url="http://example.invalid", api_key_env=KEY_ENV
    )

    assert "secret-value" not in str(judge.model_settings)
    assert judge.model_settings["base_url"] == "example.invalid"


def test_a_normal_reply_is_returned_with_its_token_counts(key: None) -> None:
    with FakeGemini([(200, reply("VERDICT", prompt_tokens=83160, out_tokens=42))]) as s:
        call = make(s).judge("the frozen prompt")

    assert call.raw_response == "VERDICT"
    assert call.prompt_tokens == 83160
    assert call.completion_tokens == 42
    assert call.error is None


def test_the_request_carries_the_prompt_key_and_model(key: None) -> None:
    with FakeGemini([(200, reply("ok"))]) as s:
        make(s, temperature=1.0, max_tokens=16000).judge("the frozen prompt")

        sent, headers, path = s.requests[0], s.headers[0], s.paths[0]

    assert sent["contents"][0]["parts"][0]["text"] == "the frozen prompt"
    assert sent["generationConfig"]["maxOutputTokens"] == 16000
    assert sent["generationConfig"]["temperature"] == 1.0
    assert headers["x-goog-api-key"] == "secret-value"
    assert path == "/v1beta/models/gemini-test:generateContent"


def test_multi_part_replies_are_joined(key: None) -> None:
    payload = {
        "candidates": [
            {"content": {"parts": [{"text": "first "}, {"text": "second"}]}},
        ],
        "usageMetadata": {},
    }
    with FakeGemini([(200, payload)]) as s:
        call = make(s).judge("p")

    assert call.raw_response == "first second"


@pytest.mark.parametrize(
    ("payload", "expected"),
    [
        ({"candidates": [{"finishReason": "MAX_TOKENS", "content": {}}]}, "MAX_TOKENS"),
        ({"candidates": [{"finishReason": "SAFETY", "content": {}}]}, "SAFETY"),
        ({"candidates": []}, "no candidates"),
    ],
)
def test_a_reply_with_no_text_is_an_error_not_an_empty_parse(
    key: None, payload: dict[str, Any], expected: str
) -> None:
    """The parser must never be handed an empty string to guess at."""
    with FakeGemini([(200, payload)]) as s:
        call = make(s).judge("p")

    assert call.raw_response == ""
    assert call.error and expected in call.error


def test_rate_limiting_is_retried_then_succeeds(
    key: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr("models.baseline_mast.judges.time.sleep", lambda _s: None)
    script = [(429, {"error": "rate limited"}), (200, reply("after backoff"))]

    with FakeGemini(script) as s:
        call = make(s).judge("p")

    assert call.raw_response == "after backoff"
    assert call.retry_count == 1


def test_a_server_error_is_retried(key: None, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("models.baseline_mast.judges.time.sleep", lambda _s: None)
    script = [(503, {"error": "unavailable"}), (200, reply("recovered"))]

    with FakeGemini(script) as s:
        call = make(s).judge("p")

    assert call.raw_response == "recovered"


def test_persistent_rate_limiting_gives_up_without_raising(
    key: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr("models.baseline_mast.judges.time.sleep", lambda _s: None)
    script = [(429, {"error": "rate limited"})] * 4

    with FakeGemini(script) as s:
        call = make(s).judge("p")

    assert call.raw_response == "" and call.error
    assert call.retry_count == 3


def test_a_client_error_is_not_retried(key: None) -> None:
    """A bad key is not a transient fault; retrying only burns time."""
    with FakeGemini([(400, {"error": "bad request"})]) as s:
        call = make(s).judge("p")

        assert len(s.requests) == 1
    assert call.error and call.retry_count == 0


def test_pacing_holds_calls_apart(key: None) -> None:
    """The free tier is requests-per-minute limited, so calls are spaced."""
    with FakeGemini([(200, reply("a")), (200, reply("b"))]) as s:
        judge = make(s, min_interval_s=0.25)
        start = time.monotonic()
        judge.judge("one")
        judge.judge("two")
        elapsed = time.monotonic() - start

    assert elapsed >= 0.25


def test_pacing_defaults_to_no_delay(key: None) -> None:
    with FakeGemini([(200, reply("a")), (200, reply("b"))]) as s:
        judge = make(s)
        start = time.monotonic()
        judge.judge("one")
        judge.judge("two")
        elapsed = time.monotonic() - start

    assert elapsed < 0.25
