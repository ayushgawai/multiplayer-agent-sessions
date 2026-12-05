"""Uniform model serving. M1 runs real candidates (m1-a BM25, m1-b ModernBERT); M2-M4 are stubs."""

from __future__ import annotations

import sys
import time
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))  # repo root: eval/, models/

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field

import demo
from adapters import m1, m2, m3, m4

VERSION = "0.1.0"

app = FastAPI(
    title="Multiplayer Agent Sessions — Model Serving",
    version=VERSION,
)
# Local demo: the client dev server (another port) calls this API directly.
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
app.include_router(demo.router)


class PredictRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", protected_namespaces=())

    inputs: dict[str, Any]
    params: dict[str, Any] = Field(default_factory=dict)


class PredictResponse(BaseModel):
    model_config = ConfigDict(extra="forbid", protected_namespaces=())

    model_id: str
    version: str
    outputs: dict[str, Any]
    latency_ms: float
    seed: int


class HealthResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    ok: bool = True
    version: str


ADAPTERS = {
    "m1": m1.predict,
    "m2": m2.predict,
    "m3": m3.predict,
    "m4": m4.predict,
}


@app.get("/healthz", response_model=HealthResponse)
def healthz() -> HealthResponse:
    return HealthResponse(ok=True, version=VERSION)


@app.post("/v1/models/{model_id}/predict", response_model=PredictResponse)
def predict(model_id: str, body: PredictRequest) -> PredictResponse:
    if model_id not in ADAPTERS:
        raise HTTPException(status_code=404, detail=f"unknown model_id: {model_id}")
    seed = int(body.params.get("seed", 13))
    started = time.perf_counter()
    try:
        outputs = ADAPTERS[model_id](body.inputs, body.params)
    except m1.CandidateUnavailable as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    latency_ms = (time.perf_counter() - started) * 1000.0
    version = f"{outputs['candidate']}@local" if model_id == "m1" else f"{model_id}-stub@local"
    return PredictResponse(
        model_id=model_id,
        version=version,
        outputs=outputs,
        latency_ms=latency_ms,
        seed=seed,
    )
