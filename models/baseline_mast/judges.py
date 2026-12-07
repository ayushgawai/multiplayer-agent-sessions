"""MAST 02 (DAT-26) judge adapters: Anthropic Messages, Google Gemini, and OpenAI-compatible.

These substitute for the paper's o1 reference judge. The run manifest records the model id
and endpoint host actually used, so a substitute-judge run is never mistaken for the reference.

`GeminiJudge` exists because the frozen MAST prompt does not fit an o1-class context on this
dataset: with the 20.8k-token few-shot template in front of it, 195 of the 1,638 manifest
traces exceed 128k tokens and 42 exceed 200k, while none exceed 1M. A long-context judge can
therefore read every trace whole, where the reference judge could not. It also has a free
tier, which is the only reason a full-manifest run is reachable for this project at all.
Both facts are deviations from the paper and belong in the run write-up, not in silence.

`OpenAICompatJudge` targets a self-hosted open-weight judge (vLLM, SGLang, Ollama and the
hosted providers all speak the same `/v1/chat/completions` shape). The free Gemini tier caps
at 20 requests per day per model, so renting a GPU is the only way to judge a sample large
enough to mean anything. Unlike the hosted adapters it takes no default base URL and does not
insist on an API key, because a pod on a private URL usually has neither.
"""

from __future__ import annotations

import json
import os
import time
import urllib.error
import urllib.request
from typing import Any

from models.baseline_mast.run_batch import JudgeCall


class AnthropicJudge:
    """Substitutes for the paper's o1 reference judge; the run manifest
    records the actual model."""

    def __init__(
        self,
        model: str,
        base_url: str | None = None,
        api_key_env: str = "ANTHROPIC_API_KEY",
        base_url_env: str | None = None,
        temperature: float = 1.0,
        max_tokens: int = 4096,
        timeout_s: float = 600.0,
    ) -> None:
        self._model_id = model
        self._temperature = temperature
        self._max_tokens = max_tokens
        self._timeout_s = timeout_s
        if base_url_env and base_url_env in os.environ:
            resolved_base = os.environ[base_url_env]
        elif base_url:
            resolved_base = base_url
        else:
            resolved_base = "https://api.anthropic.com"
        self._base_url = resolved_base.rstrip("/")
        self._api_key = os.environ.get(api_key_env)
        if not self._api_key:
            raise ValueError(f"Missing API key: set {api_key_env}")

    @property
    def model_id(self) -> str:
        return self._model_id

    @property
    def model_settings(self) -> dict[str, Any]:
        host = self._base_url.split("://")[-1].split("/")[0]
        return {
            "temperature": self._temperature,
            "max_tokens": self._max_tokens,
            "base_url": host,
        }

    def judge(self, prompt: str) -> JudgeCall:
        payload = json.dumps({
            "model": self._model_id,
            "max_tokens": self._max_tokens,
            "temperature": self._temperature,
            "messages": [{"role": "user", "content": prompt}],
        }).encode()
        req = urllib.request.Request(
            f"{self._base_url}/v1/messages",
            data=payload,
            headers={
                "x-api-key": self._api_key,
                "anthropic-version": "2023-06-01",
                "content-type": "application/json",
            },
            method="POST",
        )
        retry_delays = [5, 15, 45]
        start = time.perf_counter()
        for attempt in range(4):
            try:
                with urllib.request.urlopen(req, timeout=self._timeout_s) as resp:
                    data = json.loads(resp.read().decode())
                    latency = (time.perf_counter() - start) * 1000
                    text = "".join(
                        c["text"]
                        for c in data.get("content", [])
                        if c.get("type") == "text"
                    )
                    usage = data.get("usage", {})
                    return JudgeCall(
                        raw_response=text,
                        latency_ms=round(latency, 2),
                        retry_count=attempt,
                        prompt_tokens=usage.get("input_tokens"),
                        completion_tokens=usage.get("output_tokens"),
                    )
            except urllib.error.HTTPError as exc:
                if (exc.code == 429 or 500 <= exc.code < 600) and attempt < 3:
                    time.sleep(retry_delays[attempt])
                    continue
                latency = (time.perf_counter() - start) * 1000
                return JudgeCall(
                    raw_response="",
                    latency_ms=round(latency, 2),
                    retry_count=attempt,
                    error=f"{exc.__class__.__name__}: {str(exc)}"[:300],
                )
            except Exception as exc:
                latency = (time.perf_counter() - start) * 1000
                return JudgeCall(
                    raw_response="",
                    latency_ms=round(latency, 2),
                    retry_count=attempt,
                    error=f"{exc.__class__.__name__}: {str(exc)}"[:300],
                )


class GeminiJudge:
    """Substitutes for the paper's o1 reference judge, via Google's REST API.

    Paced rather than fired as fast as the loop can go: the free tier is
    limited by requests per minute, and a full manifest run is long enough
    that tripping the limit on every call would cost more in backoff than
    the pacing costs outright. `min_interval_s` is the floor between the
    start of one call and the next.
    """

    DEFAULT_BASE_URL = "https://generativelanguage.googleapis.com"

    def __init__(
        self,
        model: str,
        base_url: str | None = None,
        api_key_env: str = "GEMINI_API_KEY",
        base_url_env: str | None = None,
        temperature: float = 1.0,
        max_tokens: int = 16000,
        timeout_s: float = 600.0,
        min_interval_s: float = 0.0,
    ) -> None:
        self._model_id = model
        self._temperature = temperature
        self._max_tokens = max_tokens
        self._timeout_s = timeout_s
        self._min_interval_s = min_interval_s
        self._next_allowed_at = 0.0
        if base_url_env and base_url_env in os.environ:
            resolved_base = os.environ[base_url_env]
        elif base_url:
            resolved_base = base_url
        else:
            resolved_base = self.DEFAULT_BASE_URL
        self._base_url = resolved_base.rstrip("/")
        api_key = os.environ.get(api_key_env)
        if not api_key:
            raise ValueError(f"Missing API key: set {api_key_env}")
        self._api_key: str = api_key

    @property
    def model_id(self) -> str:
        return self._model_id

    @property
    def model_settings(self) -> dict[str, Any]:
        host = self._base_url.split("://")[-1].split("/")[0]
        return {
            "temperature": self._temperature,
            "max_tokens": self._max_tokens,
            "base_url": host,
        }

    def _wait_for_slot(self) -> None:
        delay = self._next_allowed_at - time.monotonic()
        if delay > 0:
            time.sleep(delay)
        self._next_allowed_at = time.monotonic() + self._min_interval_s

    def _request(self, prompt: str) -> urllib.request.Request:
        payload = json.dumps(
            {
                "contents": [{"role": "user", "parts": [{"text": prompt}]}],
                "generationConfig": {
                    "temperature": self._temperature,
                    "maxOutputTokens": self._max_tokens,
                },
            }
        ).encode()
        return urllib.request.Request(
            f"{self._base_url}/v1beta/models/{self._model_id}:generateContent",
            data=payload,
            headers={
                "x-goog-api-key": self._api_key,
                "content-type": "application/json",
            },
            method="POST",
        )

    @staticmethod
    def _text_of(data: dict[str, Any]) -> str:
        candidates = data.get("candidates") or []
        if not candidates:
            return ""
        parts = (candidates[0].get("content") or {}).get("parts") or []
        return "".join(p.get("text", "") for p in parts)

    def judge(self, prompt: str) -> JudgeCall:
        retry_delays = [5, 15, 45]
        start = time.perf_counter()
        for attempt in range(4):
            try:
                self._wait_for_slot()
                with urllib.request.urlopen(
                    self._request(prompt), timeout=self._timeout_s
                ) as resp:
                    data = json.loads(resp.read().decode())
                latency = (time.perf_counter() - start) * 1000
                usage = data.get("usageMetadata", {})
                text = self._text_of(data)
                if not text:
                    # A truncated or filtered reply is a model-side failure. Report
                    # why, so the parser is never handed an empty string to guess at.
                    reason = (data.get("candidates") or [{}])[0].get(
                        "finishReason", "no candidates"
                    )
                    return JudgeCall(
                        raw_response="",
                        latency_ms=round(latency, 2),
                        retry_count=attempt,
                        prompt_tokens=usage.get("promptTokenCount"),
                        completion_tokens=usage.get("candidatesTokenCount"),
                        error=f"empty reply, finishReason={reason}",
                    )
                return JudgeCall(
                    raw_response=text,
                    latency_ms=round(latency, 2),
                    retry_count=attempt,
                    prompt_tokens=usage.get("promptTokenCount"),
                    completion_tokens=usage.get("candidatesTokenCount"),
                )
            except urllib.error.HTTPError as exc:
                if (exc.code == 429 or 500 <= exc.code < 600) and attempt < 3:
                    time.sleep(retry_delays[attempt])
                    continue
                latency = (time.perf_counter() - start) * 1000
                return JudgeCall(
                    raw_response="",
                    latency_ms=round(latency, 2),
                    retry_count=attempt,
                    error=f"{exc.__class__.__name__}: {str(exc)}"[:300],
                )
            except Exception as exc:
                latency = (time.perf_counter() - start) * 1000
                return JudgeCall(
                    raw_response="",
                    latency_ms=round(latency, 2),
                    retry_count=attempt,
                    error=f"{exc.__class__.__name__}: {str(exc)}"[:300],
                )
        return JudgeCall(
            raw_response="",
            latency_ms=round((time.perf_counter() - start) * 1000, 2),
            retry_count=4,
            error="retries exhausted",
        )


class OpenAICompatJudge:
    """An OpenAI-style `/v1/chat/completions` judge, for a self-hosted open-weight model.

    There is no default base URL on purpose. A judge that silently falls back to some
    public endpoint would let a run be attributed to the wrong model, and the whole point
    of these adapters is that `model_settings` records where the answer actually came from.

    The API key is optional for the same reason the base URL is required: a vLLM server on
    a private URL normally has no auth at all. Set `api_key_env` only when the endpoint
    wants a bearer token.
    """

    def __init__(
        self,
        model: str,
        base_url: str | None = None,
        api_key_env: str = "OPENAI_API_KEY",
        base_url_env: str | None = None,
        temperature: float = 1.0,
        max_tokens: int = 16000,
        timeout_s: float = 600.0,
        min_interval_s: float = 0.0,
    ) -> None:
        self._model_id = model
        self._temperature = temperature
        self._max_tokens = max_tokens
        self._timeout_s = timeout_s
        self._min_interval_s = min_interval_s
        self._next_allowed_at = 0.0
        if base_url_env and base_url_env in os.environ:
            resolved_base = os.environ[base_url_env]
        elif base_url:
            resolved_base = base_url
        else:
            raise ValueError(
                "OpenAICompatJudge needs an endpoint: pass base_url, or set "
                f"{base_url_env or '--judge-base-url-env'} in the environment"
            )
        self._base_url = resolved_base.rstrip("/")
        self._api_key = os.environ.get(api_key_env)

    @property
    def model_id(self) -> str:
        return self._model_id

    @property
    def model_settings(self) -> dict[str, Any]:
        host = self._base_url.split("://")[-1].split("/")[0]
        return {
            "temperature": self._temperature,
            "max_tokens": self._max_tokens,
            "base_url": host,
        }

    def _wait_for_slot(self) -> None:
        delay = self._next_allowed_at - time.monotonic()
        if delay > 0:
            time.sleep(delay)
        self._next_allowed_at = time.monotonic() + self._min_interval_s

    def _request(self, prompt: str) -> urllib.request.Request:
        payload = json.dumps(
            {
                "model": self._model_id,
                "messages": [{"role": "user", "content": prompt}],
                "temperature": self._temperature,
                "max_tokens": self._max_tokens,
            }
        ).encode()
        # Runpod's pod proxy answers 403 to urllib's default agent string, so name ourselves.
        headers = {"content-type": "application/json", "user-agent": "mast-baseline/1.0"}
        if self._api_key:
            headers["authorization"] = f"Bearer {self._api_key}"
        return urllib.request.Request(
            f"{self._base_url}/v1/chat/completions",
            data=payload,
            headers=headers,
            method="POST",
        )

    def judge(self, prompt: str) -> JudgeCall:
        retry_delays = [5, 15, 45]
        start = time.perf_counter()
        for attempt in range(4):
            try:
                self._wait_for_slot()
                with urllib.request.urlopen(
                    self._request(prompt), timeout=self._timeout_s
                ) as resp:
                    data = json.loads(resp.read().decode())
                latency = (time.perf_counter() - start) * 1000
                usage = data.get("usage") or {}
                choices = data.get("choices") or []
                message = (choices[0].get("message") or {}) if choices else {}
                text = message.get("content") or ""
                if not text:
                    # Same contract as GeminiJudge: a truncated or filtered reply is a
                    # model-side failure, reported rather than passed to the parser.
                    reason = choices[0].get("finish_reason") if choices else "no choices"
                    return JudgeCall(
                        raw_response="",
                        latency_ms=round(latency, 2),
                        retry_count=attempt,
                        prompt_tokens=usage.get("prompt_tokens"),
                        completion_tokens=usage.get("completion_tokens"),
                        error=f"empty reply, finish_reason={reason}",
                    )
                return JudgeCall(
                    raw_response=text,
                    latency_ms=round(latency, 2),
                    retry_count=attempt,
                    prompt_tokens=usage.get("prompt_tokens"),
                    completion_tokens=usage.get("completion_tokens"),
                )
            except urllib.error.HTTPError as exc:
                if (exc.code == 429 or 500 <= exc.code < 600) and attempt < 3:
                    time.sleep(retry_delays[attempt])
                    continue
                latency = (time.perf_counter() - start) * 1000
                return JudgeCall(
                    raw_response="",
                    latency_ms=round(latency, 2),
                    retry_count=attempt,
                    error=f"{exc.__class__.__name__}: {str(exc)}"[:300],
                )
            except Exception as exc:
                latency = (time.perf_counter() - start) * 1000
                return JudgeCall(
                    raw_response="",
                    latency_ms=round(latency, 2),
                    retry_count=attempt,
                    error=f"{exc.__class__.__name__}: {str(exc)}"[:300],
                )
        return JudgeCall(
            raw_response="",
            latency_ms=round((time.perf_counter() - start) * 1000, 2),
            retry_count=4,
            error="retries exhausted",
        )
