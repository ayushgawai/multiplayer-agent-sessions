"""Shared bits for the real-data benchmarks: deterministic split, bootstrap CI, result files."""
import hashlib
import json
import random
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data"
RESULTS = ROOT / "results"


def split_of(group: str, test_pct: int = 20) -> str:
    """Stable train/test assignment by group key (no group appears in both)."""
    return "test" if int(hashlib.sha256(group.encode()).hexdigest(), 16) % 100 < test_pct else "train"


def bootstrap_diff(a: list[float], b: list[float], n: int = 2000, seed: int = 13) -> dict:
    """Paired bootstrap of mean(b) - mean(a) over examples: point estimate and 95% CI."""
    rng = random.Random(seed)
    k = len(a)
    diffs = sorted(sum(b[i] - a[i] for i in (rng.randrange(k) for _ in range(k))) / k for _ in range(n))
    return {"diff": sum(b) / k - sum(a) / k, "ci95": [diffs[int(0.025 * n)], diffs[int(0.975 * n)]]}


def bootstrap_metric(y: list, preds: dict[str, list], metric, n: int = 1000, seed: int = 13) -> dict:
    """95% CI of a corpus-level metric (e.g. macro-F1) for each system, same resamples for all."""
    rng = random.Random(seed)
    k = len(y)
    samples = {name: [] for name in preds}
    for _ in range(n):
        idx = [rng.randrange(k) for _ in range(k)]
        yy = [y[i] for i in idx]
        for name, p in preds.items():
            samples[name].append(metric(yy, [p[i] for i in idx]))
    return {name: sorted(v)[int(0.025 * n)::max(1, int(0.95 * n))][:2] for name, v in samples.items()}


def save(name: str, result: dict) -> Path:
    RESULTS.mkdir(exist_ok=True)
    sha = subprocess.run(["git", "rev-parse", "--short", "HEAD"], capture_output=True, text=True, cwd=ROOT).stdout.strip()
    result = {"git_sha": sha, **result}
    path = RESULTS / f"{name}.json"
    path.write_text(json.dumps(result, indent=2))
    return path


def openai_chat(messages: list[dict], model: str = "gpt-4.1", json_mode: bool = True, max_tokens: int = 2000) -> str:
    """One chat completion over plain HTTPS. Key from OPENAI_API_KEY; temperature 0; retries on 429/5xx and network errors."""
    import os
    import time
    import urllib.error
    import urllib.request

    body = {"model": model, "messages": messages, "temperature": 0, "max_tokens": max_tokens}
    if json_mode:
        body["response_format"] = {"type": "json_object"}
    req = urllib.request.Request(
        "https://api.openai.com/v1/chat/completions", data=json.dumps(body).encode(),
        headers={"Authorization": f"Bearer {os.environ['OPENAI_API_KEY']}", "Content-Type": "application/json"},
    )
    for attempt in range(6):
        try:
            with urllib.request.urlopen(req, timeout=300) as r:
                return json.loads(r.read())["choices"][0]["message"]["content"]
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 502, 503) or attempt == 5:
                raise
            time.sleep(2 ** attempt * 3)
        except OSError:  # TLS resets, timeouts, dropped connections
            if attempt == 5:
                raise
            time.sleep(2 ** attempt * 2)
    raise RuntimeError("unreachable")
