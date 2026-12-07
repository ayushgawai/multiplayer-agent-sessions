"""MAST 02 (DAT-26) judge adapter: any Anthropic Messages API compatible endpoint.

This substitutes for the paper's o1 reference judge. The run manifest records the model id
and endpoint host actually used, so a substitute-judge run is never mistaken for the reference.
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
