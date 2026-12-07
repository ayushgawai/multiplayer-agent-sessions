"""OpenAICompatJudge: real HTTP against a local stand-in for a vLLM server.

Linear: DAT-36. This adapter exists to drive a rented GPU, so every minute it
is broken costs money that the free-tier adapters did not. These tests serve
the `/v1/chat/completions` wire format from a local server and drive the
adapter through it, so the request shape, the reply parsing, the token
accounting, the retry path and the pacing are all checked before a pod is
started.

The two behaviours that differ from the hosted adapters get the most
attention: the endpoint is mandatory, and the API key is not.
"""

from __future__ import annotations

import json
import threading
import time
from http.server import BaseHTTPRequestHandler, HTTPServer
from typing import Any

import pytest

from models.baseline_mast.judges import OpenAICompatJudge

KEY_ENV = "MAST_TEST_OPENAI_KEY"
URL_ENV = "MAST_TEST_OPENAI_URL"


def reply(text: str, prompt_tokens: int = 11, out_tokens: int = 3) -> dict[str, Any]:
    return {
        "choices": [
            {"message": {"role": "assistant", "content": text}, "finish_reason": "stop"}
        ],
        "usage": {"prompt_tokens": prompt_tokens, "completion_tokens": out_tokens},
    }


class FakeOpenAI:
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

    def __enter__(self) -> FakeOpenAI:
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
def no_key(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv(KEY_ENV, raising=False)


@pytest.fixture
def key(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv(KEY_ENV, "secret-value")


def make(server: FakeOpenAI, **kw: Any) -> OpenAICompatJudge:
    return OpenAICompatJudge(
        "qwen-test", base_url=server.base_url, api_key_env=KEY_ENV, timeout_s=5, **kw
    )


def test_an_endpoint_is_required(no_key: None) -> None:
    """Falling back to a public endpoint would misattribute the run."""
    with pytest.raises(ValueError, match="endpoint"):
        OpenAICompatJudge("qwen-test", api_key_env=KEY_ENV)


def test_the_endpoint_can_come_from_the_environment(
    no_key: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv(URL_ENV, "http://pod.invalid:8000")

    judge = OpenAICompatJudge("qwen-test", api_key_env=KEY_ENV, base_url_env=URL_ENV)

    assert judge.model_settings["base_url"] == "pod.invalid:8000"


def test_a_missing_key_is_fine_because_a_private_pod_has_no_auth(no_key: None) -> None:
    with FakeOpenAI([(200, reply("VERDICT"))]) as s:
        call = make(s).judge("the frozen prompt")

        assert "authorization" not in s.headers[0]
    assert call.raw_response == "VERDICT"


def test_a_key_is_sent_as_a_bearer_token_when_present(key: None) -> None:
    with FakeOpenAI([(200, reply("ok"))]) as s:
        make(s).judge("p")

        assert s.headers[0]["authorization"] == "Bearer secret-value"


def test_the_request_names_itself_in_the_user_agent(no_key: None) -> None:
    """Runpod's pod proxy answers 403 to urllib's default agent string."""
    with FakeOpenAI([(200, reply("ok"))]) as s:
        make(s).judge("p")

        assert "urllib" not in s.headers[0]["user-agent"].lower()


def test_unreachable_endpoint_returns_error_not_exception(no_key: None) -> None:
    judge = OpenAICompatJudge(
        "qwen-test", base_url="http://127.0.0.1:9", api_key_env=KEY_ENV, timeout_s=2
    )

    call = judge.judge("prompt")

    assert call.error and call.raw_response == ""


def test_the_key_is_never_exposed_in_settings(key: None) -> None:
    judge = OpenAICompatJudge(
        "qwen-test", base_url="http://example.invalid", api_key_env=KEY_ENV
    )

    assert "secret-value" not in str(judge.model_settings)
    assert judge.model_settings["base_url"] == "example.invalid"


def test_a_normal_reply_is_returned_with_its_token_counts(no_key: None) -> None:
    with FakeOpenAI([(200, reply("VERDICT", prompt_tokens=83160, out_tokens=42))]) as s:
        call = make(s).judge("the frozen prompt")

    assert call.raw_response == "VERDICT"
    assert call.prompt_tokens == 83160
    assert call.completion_tokens == 42
    assert call.error is None


def test_the_request_carries_the_prompt_and_model(no_key: None) -> None:
    with FakeOpenAI([(200, reply("ok"))]) as s:
        make(s, temperature=1.0, max_tokens=16000).judge("the frozen prompt")

        sent, path = s.requests[0], s.paths[0]

    assert sent["model"] == "qwen-test"
    assert sent["messages"] == [{"role": "user", "content": "the frozen prompt"}]
    assert sent["max_tokens"] == 16000
    assert sent["temperature"] == 1.0
    assert path == "/v1/chat/completions"


@pytest.mark.parametrize(
    ("payload", "expected"),
    [
        (
            {"choices": [{"message": {"content": ""}, "finish_reason": "length"}]},
            "length",
        ),
        (
            {"choices": [{"message": {}, "finish_reason": "content_filter"}]},
            "content_filter",
        ),
        ({"choices": []}, "no choices"),
    ],
)
def test_a_reply_with_no_text_is_an_error_not_an_empty_parse(
    no_key: None, payload: dict[str, Any], expected: str
) -> None:
    """The parser must never be handed an empty string to guess at."""
    with FakeOpenAI([(200, payload)]) as s:
        call = make(s).judge("p")

    assert call.raw_response == ""
    assert call.error and expected in call.error


def test_rate_limiting_is_retried_then_succeeds(
    no_key: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr("models.baseline_mast.judges.time.sleep", lambda _s: None)
    script = [(429, {"error": "rate limited"}), (200, reply("after backoff"))]

    with FakeOpenAI(script) as s:
        call = make(s).judge("p")

    assert call.raw_response == "after backoff"
    assert call.retry_count == 1


def test_a_server_error_is_retried(
    no_key: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    """vLLM returns 500 while a model is still loading."""
    monkeypatch.setattr("models.baseline_mast.judges.time.sleep", lambda _s: None)
    script = [(503, {"error": "unavailable"}), (200, reply("recovered"))]

    with FakeOpenAI(script) as s:
        call = make(s).judge("p")

    assert call.raw_response == "recovered"


def test_persistent_rate_limiting_gives_up_without_raising(
    no_key: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr("models.baseline_mast.judges.time.sleep", lambda _s: None)
    script = [(429, {"error": "rate limited"})] * 4

    with FakeOpenAI(script) as s:
        call = make(s).judge("p")

    assert call.raw_response == "" and call.error
    assert call.retry_count == 3


def test_a_client_error_is_not_retried(no_key: None) -> None:
    """A wrong model name is not a transient fault; retrying only burns GPU time."""
    with FakeOpenAI([(400, {"error": "unknown model"})]) as s:
        call = make(s).judge("p")

        assert len(s.requests) == 1
    assert call.error and call.retry_count == 0


def test_pacing_holds_calls_apart(no_key: None) -> None:
    with FakeOpenAI([(200, reply("a")), (200, reply("b"))]) as s:
        judge = make(s, min_interval_s=0.25)
        start = time.monotonic()
        judge.judge("one")
        judge.judge("two")
        elapsed = time.monotonic() - start

    assert elapsed >= 0.25


def test_pacing_defaults_to_no_delay(no_key: None) -> None:
    with FakeOpenAI([(200, reply("a")), (200, reply("b"))]) as s:
        judge = make(s)
        start = time.monotonic()
        judge.judge("one")
        judge.judge("two")
        elapsed = time.monotonic() - start

    assert elapsed < 0.25
