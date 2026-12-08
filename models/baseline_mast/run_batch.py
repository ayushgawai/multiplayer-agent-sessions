"""Resumable batch execution of the frozen MAST evaluation set.

Linear: DAT-34 (MAST 10). Owner: Shriram Dundigalla.

The runner loads traces named by the frozen evaluation manifest, renders the
frozen judge prompt, sends it through a judge adapter, parses the reply with
the frozen parser, and appends one prediction record per trace. Every record
is flushed to disk before the next trace starts, so an interrupted run keeps
its partial output and a restart skips traces that are already recorded.

MAST 02 (DAT-26) owns the real judge adapter. The Judge protocol below states
only what this runner needs from it; StubJudge is a deterministic stand-in so
the runner and its tests need no credentials or network access.
"""

from __future__ import annotations

import argparse
import ast
import hashlib
import json
import os
import re
import sys
import time
from collections.abc import Iterable, Iterator, Sequence
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Protocol

from models.baseline_mast.parse_judge import (
    MAST_CODES,
    MAST_NAMES,
    PARSER_VERSION,
    parse_judge_response,
    to_record_fields,
)
from models.baseline_mast.prompt import (
    PROMPT_SHA256,
    PROMPT_VERSION,
    render_prompt,
    was_truncated,
)
from models.baseline_mast.provenance import (
    RUN_MANIFEST_FILE,
    build_run_manifest,
    missing_manifest_fields,
    redact,
    write_run_manifest,
)

PREDICTIONS_FILE = "predictions.jsonl"
FAILURES_FILE = "failures.jsonl"

# trace_id repeats across source runs in MAD_full_dataset.json, so the pair
# (trace.key, trace_id) is the only unique record key. See DAT-29 data
# dictionary, "trace_id -- Not a unique id".
RECORD_ID_SEP = "::"
HASH_CHUNK_SIZE = 1024 * 1024


def make_record_id(trace_key: str, trace_index: int) -> str:
    return f"{trace_key}{RECORD_ID_SEP}{trace_index}"


@dataclass(frozen=True)
class EvalRecord:
    """One trace selected for evaluation, with its reference labels."""

    record_id: str
    trace_key: str
    trace_index: int
    framework: str
    llm_name: str
    benchmark: str
    trajectory: str
    reference_labels: dict[str, bool | None]
    reference_source: str


@dataclass(frozen=True)
class JudgeCall:
    """What the runner needs back from one judge invocation."""

    raw_response: object
    latency_ms: float
    retry_count: int = 0
    error: str | None = None
    prompt_tokens: int | None = None
    completion_tokens: int | None = None


class Judge(Protocol):
    """Contract the runner needs from the MAST 02 adapter (DAT-26).

    Provisional until DAT-26 lands; that issue is authoritative on the real
    adapter's shape. A judge must never raise for a model-side failure, it
    returns a JudgeCall carrying `error` instead.
    """

    @property
    def model_id(self) -> str: ...

    @property
    def model_settings(self) -> dict[str, Any]: ...

    def judge(self, prompt: str) -> JudgeCall: ...


class StubJudge:
    """Deterministic judge stand-in. Never calls a network service.

    The reply is derived from a digest of the prompt, so the same trace always
    produces the same labels and a resumed run is byte-identical to an
    uninterrupted one.
    """

    def __init__(self, model_id: str = "stub-judge-v1", temperature: float = 1.0) -> None:
        self._model_id = model_id
        self._settings: dict[str, Any] = {"temperature": temperature, "stub": True}

    @property
    def model_id(self) -> str:
        return self._model_id

    @property
    def model_settings(self) -> dict[str, Any]:
        return dict(self._settings)

    def judge(self, prompt: str) -> JudgeCall:
        digest = hashlib.sha256(prompt.encode("utf-8")).digest()
        lines = [f"{code} {MAST_NAMES[code]}: {'yes' if digest[i] % 4 == 0 else 'no'}"
                 for i, code in enumerate(MAST_CODES)]
        body = "\n".join(lines)
        reply = (
            f"A. Deterministic stub verdict {digest[:4].hex()}.\n"
            f"B. {'yes' if digest[14] % 2 == 0 else 'no'}\n"
            f"C.\n{body}\n"
        )
        return JudgeCall(raw_response=reply, latency_ms=0.0)


def _as_reference_labels(raw: object) -> dict[str, bool | None]:
    """Normalize a 14-code annotation map to bool/None, keyed by code."""
    out: dict[str, bool | None] = {code: None for code in MAST_CODES}
    if not isinstance(raw, dict):
        return out
    for key, value in raw.items():
        code = str(key).strip().split()[0] if str(key).strip() else ""
        if code not in MAST_CODES:
            continue
        if isinstance(value, bool):
            out[code] = value
        elif isinstance(value, (int, float)) and value in (0, 1):
            out[code] = bool(value)
        elif isinstance(value, str) and value.strip().lower() in ("0", "1"):
            out[code] = value.strip() == "1"
    return out


def sha256_file(path: Path) -> str:
    """Return a file digest without loading the full dataset into memory."""
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(HASH_CHUNK_SIZE), b""):
            digest.update(chunk)
    return digest.hexdigest()


def validate_dataset_file(
    manifest: dict[str, Any],
    dataset_path: Path,
    reference_type: str,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Verify that the selected reference uses this exact frozen dataset."""
    sources = {s["reference_type"]: s for s in manifest.get("reference_sources", [])}
    if reference_type not in sources:
        raise ValueError(
            f"reference_type {reference_type!r} not in manifest; "
            f"have {sorted(sources)}"
        )
    source = sources[reference_type]
    source_file = source.get("source_file")
    if not source_file:
        raise ValueError(f"reference_type {reference_type!r} has no source_file")
    if dataset_path.name != Path(str(source_file)).name:
        raise ValueError(
            f"reference_type {reference_type!r} requires {source_file!r}, "
            f"not {dataset_path.name!r}"
        )

    entries = manifest.get("dataset", {}).get("files", [])
    entry = next(
        (
            candidate
            for candidate in entries
            if candidate.get("filename") == dataset_path.name
            and candidate.get("relative_path", source_file) == source_file
        ),
        None,
    )
    if entry is None:
        raise ValueError(f"dataset {dataset_path.name!r} is not listed in the manifest")

    expected_sha256 = str(entry.get("sha256", ""))
    if not expected_sha256:
        raise ValueError(f"dataset {dataset_path.name!r} has no manifest SHA-256")
    actual_sha256 = sha256_file(dataset_path)
    if actual_sha256 != expected_sha256:
        raise ValueError(
            f"dataset SHA-256 mismatch for {dataset_path}: "
            f"expected {expected_sha256}, got {actual_sha256}"
        )
    return source, entry


def load_eval_records(
    manifest_path: Path,
    dataset_path: Path,
    reference_type: str = "released_llm_annotation",
) -> list[EvalRecord]:
    """Build the evaluation set named by the frozen manifest.

    Records listed under the reference source's `excluded_records` are dropped,
    matching the manifest's own inclusion rule rather than re-deriving it here.
    """
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    source, _ = validate_dataset_file(manifest, dataset_path, reference_type)
    label_field = source["label_field"]

    excluded = {
        make_record_id(str(e["trace_key"]), int(e["trace_id"]))
        for e in source.get("excluded_records", [])
    }

    raw = json.loads(dataset_path.read_text(encoding="utf-8"))
    if reference_type == "human_consensus":
        records = load_human_consensus_records(raw, source)
        _check_count(source, records)
        return records
    records: list[EvalRecord] = []
    for row in raw:
        trace = row.get("trace") or {}
        trace_key = str(trace.get("key", ""))
        trace_index = int(row.get("trace_id", trace.get("index", -1)))
        record_id = make_record_id(trace_key, trace_index)
        if record_id in excluded:
            continue
        records.append(
            EvalRecord(
                record_id=record_id,
                trace_key=trace_key,
                trace_index=trace_index,
                framework=str(row.get("mas_name", "")),
                llm_name=str(row.get("llm_name", "")),
                benchmark=str(row.get("benchmark_name", "")),
                trajectory=str(trace.get("trajectory", "")),
                reference_labels=_as_reference_labels(row.get(label_field)),
                reference_source=reference_type,
            )
        )

    _check_count(source, records)
    return records


def _check_count(source: dict[str, Any], records: list[EvalRecord]) -> None:
    expected = source.get("scorable_record_count")
    if expected is not None and len(records) != int(expected):
        raise ValueError(
            f"loaded {len(records)} records but manifest declares "
            f"scorable_record_count={expected}; refusing to run on a set that "
            f"does not match the frozen manifest"
        )


_CODE_RE = re.compile(r"^\s*(\d\.\d)\b")


def human_majority_labels(annotations: str) -> dict[str, bool | None]:
    """Manifest majority_vote_rule: 2 of 3 valid annotators decide; NaN is missing."""

    rows = ast.literal_eval(re.sub(r"\bnan\b", "None", annotations))
    labels: dict[str, bool | None] = {}
    for row in rows:
        match = _CODE_RE.match(str(row.get("failure mode", "")))
        if match is None:
            continue
        votes = [v for k, v in row.items() if k.startswith("annotator_") and isinstance(v, bool)]
        if sum(votes) >= 2:
            labels[match.group(1)] = True
        elif votes.count(False) >= 2:
            labels[match.group(1)] = False
        else:
            labels[match.group(1)] = None
    return labels


def load_human_consensus_records(raw: list[dict[str, Any]], source: dict[str, Any]) -> list[EvalRecord]:
    """The human-labelled file: only the manifest's annotation_round uses the current taxonomy."""

    records: list[EvalRecord] = []
    for row in raw:
        if row.get("round") != source["annotation_round"]:
            continue
        trace_key = f"human_{row.get('mas_name', '')}_{row.get('benchmark_name', '')}"
        trace_index = int(row["trace_id"])
        records.append(
            EvalRecord(
                record_id=make_record_id(trace_key, trace_index),
                trace_key=trace_key,
                trace_index=trace_index,
                framework=str(row.get("mas_name", "")),
                llm_name="",
                benchmark=str(row.get("benchmark_name", "")),
                trajectory=str(row.get("trace", "")),
                reference_labels=_as_reference_labels(human_majority_labels(str(row["annotations"]))),
                reference_source="human_consensus",
            )
        )
    return records


def read_jsonl(path: Path) -> Iterator[dict[str, Any]]:
    """Yield complete JSON objects, tolerating a truncated final line.

    A run killed mid-write can leave a partial last line. That line is skipped
    rather than treated as corruption, so resume still works.
    """
    if not path.exists():
        return
    with path.open(encoding="utf-8") as handle:
        for line in handle:
            if not line.endswith("\n"):
                continue
            stripped = line.strip()
            if not stripped:
                continue
            try:
                obj = json.loads(stripped)
            except json.JSONDecodeError:
                continue
            if isinstance(obj, dict):
                yield obj


def completed_record_ids(result_dir: Path) -> set[str]:
    return {
        str(rec["trace_id"])
        for rec in read_jsonl(result_dir / PREDICTIONS_FILE)
        if rec.get("trace_id")
    }


def existing_run_id(result_dir: Path) -> str | None:
    """Return the sole run id already present, rejecting mixed directories."""
    run_ids: set[str] = set()
    manifest_path = result_dir / RUN_MANIFEST_FILE
    if manifest_path.exists():
        try:
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            raise ValueError(f"invalid {RUN_MANIFEST_FILE}: {exc}") from exc
        if manifest.get("run_id"):
            run_ids.add(str(manifest["run_id"]))
    for filename in (PREDICTIONS_FILE, FAILURES_FILE):
        for record in read_jsonl(result_dir / filename):
            if record.get("run_id"):
                run_ids.add(str(record["run_id"]))
    if len(run_ids) > 1:
        raise ValueError(f"result directory contains multiple run_ids: {sorted(run_ids)}")
    return next(iter(run_ids), None)


def failed_record_ids(result_dir: Path) -> list[str]:
    """Failed ids in first-seen order, excluding any later succeeded."""
    done = completed_record_ids(result_dir)
    seen: list[str] = []
    for rec in read_jsonl(result_dir / FAILURES_FILE):
        rid = str(rec.get("trace_id", ""))
        if rid and rid not in done and rid not in seen:
            seen.append(rid)
    return seen


def seal_partial_line(path: Path) -> bool:
    """Terminate a partial final line left by a killed run.

    A hard kill can leave the last line without its newline. Appending
    straight onto that byte would glue the next record to the fragment and
    silently lose it, so the fragment is closed off first. It stays on its own
    line, where read_jsonl discards it. Returns True when a seal was needed.
    """
    if not path.exists() or path.stat().st_size == 0:
        return False
    with path.open("rb+") as handle:
        handle.seek(-1, os.SEEK_END)
        if handle.read(1) == b"\n":
            return False
        handle.write(b"\n")
        handle.flush()
        os.fsync(handle.fileno())
    return True


def _append_jsonl(path: Path, payload: dict[str, Any]) -> None:
    """Append one record and force it to disk before returning."""
    line = json.dumps(payload, ensure_ascii=False, default=str)
    with path.open("a", encoding="utf-8") as handle:
        handle.write(line + "\n")
        handle.flush()
        os.fsync(handle.fileno())


@dataclass
class RunSummary:
    run_id: str
    attempted: int = 0
    succeeded: int = 0
    failed: int = 0
    skipped: int = 0
    parse_status_counts: dict[str, int] = field(default_factory=dict)
    prompt_tokens: int = 0
    completion_tokens: int = 0
    started_at: str = ""
    ended_at: str = ""


class BatchRunner:
    """Execute traces through the judge and parser, one record at a time."""

    def __init__(
        self,
        judge: Judge,
        result_dir: Path,
        *,
        eval_manifest_version: str,
        dataset_sha256: str,
        run_id: str,
        max_retries: int = 2,
        log: Any = None,
    ) -> None:
        self.judge = judge
        self.result_dir = result_dir
        self.eval_manifest_version = eval_manifest_version
        self.dataset_sha256 = dataset_sha256
        self.run_id = run_id
        self.max_retries = max_retries
        self.log = log or (lambda msg: print(msg, file=sys.stderr))
        self.result_dir.mkdir(parents=True, exist_ok=True)

    def _prediction_identity(self) -> dict[str, Any]:
        return {
            "run_id": self.run_id,
            "eval_manifest_version": self.eval_manifest_version,
            "dataset_sha256": self.dataset_sha256,
            "prompt_version": PROMPT_VERSION,
            "prompt_sha256": PROMPT_SHA256,
            "parser_version": PARSER_VERSION,
            "model_id": self.judge.model_id,
            "model_settings": redact(self.judge.model_settings),
        }

    def _validate_existing_result_identity(self) -> None:
        """Refuse to append when existing artifacts belong to another run."""
        expected = self._prediction_identity()
        for record in read_jsonl(self.result_dir / PREDICTIONS_FILE):
            for identity_field, expected_value in expected.items():
                if record.get(identity_field) != expected_value:
                    raise ValueError(
                        f"existing prediction {record.get('trace_id')!r} has "
                        f"incompatible {identity_field}; use a new result directory"
                    )

        for record in read_jsonl(self.result_dir / FAILURES_FILE):
            if record.get("run_id") != self.run_id:
                raise ValueError(
                    "existing failure record has incompatible run_id; "
                    "use a new result directory"
                )

        manifest_path = self.result_dir / RUN_MANIFEST_FILE
        if not manifest_path.exists():
            return
        try:
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            raise ValueError(f"invalid {RUN_MANIFEST_FILE}: {exc}") from exc
        manifest_identity = {
            key: expected[key]
            for key in (
                "run_id",
                "dataset_sha256",
                "prompt_version",
                "prompt_sha256",
                "parser_version",
                "model_id",
                "model_settings",
            )
        }
        for identity_field, expected_value in manifest_identity.items():
            if manifest.get(identity_field) != expected_value:
                raise ValueError(
                    f"existing {RUN_MANIFEST_FILE} has incompatible {identity_field}; "
                    "use a new result directory"
                )

    def _call_judge(self, prompt: str) -> JudgeCall:
        """Invoke the judge, retrying only on a returned error."""
        attempts = 0
        last: JudgeCall | None = None
        while attempts <= self.max_retries:
            started = time.perf_counter()
            try:
                call = self.judge.judge(prompt)
            except Exception as exc:  # adapter contract breach, not a model error
                elapsed = (time.perf_counter() - started) * 1000.0
                call = JudgeCall(
                    raw_response=None,
                    latency_ms=elapsed,
                    error=f"{type(exc).__name__}: {exc}",
                )
            last = call
            if call.error is None:
                return JudgeCall(
                    raw_response=call.raw_response,
                    latency_ms=call.latency_ms,
                    retry_count=attempts,
                    error=None,
                    prompt_tokens=call.prompt_tokens,
                    completion_tokens=call.completion_tokens,
                )
            attempts += 1
        assert last is not None
        return JudgeCall(
            raw_response=last.raw_response,
            latency_ms=last.latency_ms,
            retry_count=attempts - 1,
            error=last.error,
            prompt_tokens=last.prompt_tokens,
            completion_tokens=last.completion_tokens,
        )

    def _record(self, rec: EvalRecord, call: JudgeCall) -> dict[str, Any]:
        parsed = parse_judge_response(call.raw_response, prompt_version=PROMPT_VERSION)
        payload: dict[str, Any] = {
            "run_id": self.run_id,
            "trace_id": rec.record_id,
            "trace_key": rec.trace_key,
            "trace_index": rec.trace_index,
            "framework": rec.framework,
            "llm_name": rec.llm_name,
            "benchmark": rec.benchmark,
            "eval_manifest_version": self.eval_manifest_version,
            "dataset_sha256": self.dataset_sha256,
            "prompt_version": PROMPT_VERSION,
            "prompt_sha256": PROMPT_SHA256,
            "parser_version": PARSER_VERSION,
            "model_id": self.judge.model_id,
            "model_settings": redact(self.judge.model_settings),
            "timestamp_utc": datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "latency_ms": round(call.latency_ms, 3),
            "retry_count": call.retry_count,
            "error": call.error,
            "truncated": was_truncated(rec.trajectory),
            "prompt_tokens": call.prompt_tokens,
            "completion_tokens": call.completion_tokens,
            "reference_source": rec.reference_source,
            "human_labels": rec.reference_labels,
        }
        payload.update(to_record_fields(parsed))
        return payload

    def _commit(
        self,
        summary: RunSummary,
        predictions: Path,
        failures: Path,
        done: set[str],
        rec: EvalRecord,
        call: JudgeCall,
        payload: dict[str, Any],
    ) -> None:
        """Write one judged record and account for it. Caller must be single-threaded."""
        if call.error is not None:
            summary.failed += 1
            _append_jsonl(
                failures,
                {
                    "run_id": self.run_id,
                    "trace_id": rec.record_id,
                    "error": call.error,
                    "retry_count": call.retry_count,
                    "timestamp_utc": payload["timestamp_utc"],
                },
            )
            self.log(f"FAIL {rec.record_id}: {call.error}")
            return

        _append_jsonl(predictions, payload)
        done.add(rec.record_id)
        summary.succeeded += 1
        status = str(payload.get("parse_status", "unknown"))
        summary.parse_status_counts[status] = (
            summary.parse_status_counts.get(status, 0) + 1
        )
        summary.prompt_tokens += call.prompt_tokens or 0
        summary.completion_tokens += call.completion_tokens or 0

    def _judge_one(
        self, rec: EvalRecord
    ) -> tuple[EvalRecord, JudgeCall, dict[str, Any]]:
        """The whole slow part for one record, and the only part run off-thread."""
        call = self._call_judge(render_prompt(rec.trajectory))
        return rec, call, self._record(rec, call)

    def run(
        self,
        records: Sequence[EvalRecord],
        *,
        only: Iterable[str] | None = None,
        concurrency: int = 1,
    ) -> RunSummary:
        """Judge every record not already recorded, appending as it goes."""
        summary = RunSummary(
            run_id=self.run_id,
            started_at=datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
        )
        predictions = self.result_dir / PREDICTIONS_FILE
        failures = self.result_dir / FAILURES_FILE
        for path in (predictions, failures):
            if seal_partial_line(path):
                self.log(f"sealed a partial final line in {path.name}")

        self._validate_existing_result_identity()
        done = completed_record_ids(self.result_dir)
        wanted = set(only) if only is not None else None

        todo: list[EvalRecord] = []
        for rec in records:
            if wanted is not None and rec.record_id not in wanted:
                continue
            if rec.record_id in done:
                summary.skipped += 1
                continue
            todo.append(rec)
        summary.attempted = len(todo)

        if concurrency <= 1:
            for rec in todo:
                self._commit(
                    summary, predictions, failures, done, *self._judge_one(rec)
                )
        else:
            # A self-hosted server is idle most of the time at one request in
            # flight, because a trace spends its decode waiting on a batch of one.
            # Results are committed as they land, not in record order, so a run
            # killed halfway keeps everything that finished.
            with ThreadPoolExecutor(max_workers=concurrency) as pool:
                futures = [pool.submit(self._judge_one, rec) for rec in todo]
                for future in as_completed(futures):
                    rec, call, payload = future.result()
                    self._commit(
                        summary, predictions, failures, done, rec, call, payload
                    )

        summary.ended_at = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
        return summary


def _default_run_id() -> str:
    return datetime.now(UTC).strftime("run-%Y%m%dT%H%M%SZ")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="run_batch",
        description="Resumable MAST baseline batch execution (DAT-34).",
    )
    parser.add_argument(
        "--manifest",
        type=Path,
        default=Path("data/mast/eval_manifest.json"),
        help="Frozen evaluation manifest (DAT-30).",
    )
    parser.add_argument(
        "--dataset",
        type=Path,
        default=Path("data/mast/hf/MAD_full_dataset.json"),
        help="Dataset file named by the manifest.",
    )
    parser.add_argument(
        "--reference",
        default="released_llm_annotation",
        help="reference_type from the manifest to use for reference labels.",
    )
    parser.add_argument("--result-dir", type=Path, required=True)
    parser.add_argument("--run-id", default=None)
    parser.add_argument("--limit", type=int, default=None, help="First N records only.")
    parser.add_argument(
        "--retry-failed",
        action="store_true",
        help="Run only records recorded in failures.jsonl and not yet succeeded.",
    )
    parser.add_argument("--max-retries", type=int, default=2)
    parser.add_argument(
        "--stub-judge",
        action="store_true",
        help="Use the deterministic stub judge instead of the MAST 02 adapter.",
    )
    parser.add_argument("--judge-model", help="MAST 02 adapter model id.")
    parser.add_argument(
        "--judge-provider",
        choices=("anthropic", "gemini", "openai"),
        default="anthropic",
        help="Which substitute-judge API the model id belongs to.",
    )
    parser.add_argument(
        "--judge-min-interval",
        type=float,
        default=0.0,
        help="Seconds between request starts, to stay inside a rate limit (gemini, openai).",
    )
    parser.add_argument(
        "--concurrency",
        type=int,
        default=1,
        help="Requests in flight. Worth raising only against a server you host, "
        "where one request at a time leaves the GPU idle; results are then "
        "written as they land rather than in record order.",
    )
    parser.add_argument(
        "--sample",
        type=Path,
        help="Sample file from make_sample.py, to judge a drawn subset of the manifest.",
    )
    parser.add_argument(
        "--shard",
        help="Which shard of --sample to run (omit to run the whole sample).",
    )
    parser.add_argument("--judge-key-env", default=None, help="Env var holding the key.")
    parser.add_argument("--judge-base-url-env", default=None, help="Env var holding the endpoint URL.")
    parser.add_argument(
        "--judge-max-tokens", type=int, default=16000, help="Reply budget, including any reasoning."
    )
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    args = build_parser().parse_args(argv)

    if not args.stub_judge and not args.judge_model:
        print(
            "Choose a judge: --judge-model MODEL for the MAST 02 adapter, or "
            "--stub-judge to exercise the runner without a model.",
            file=sys.stderr,
        )
        return 2

    manifest = json.loads(args.manifest.read_text(encoding="utf-8"))
    records = load_eval_records(args.manifest, args.dataset, args.reference)
    dataset_files = {f["filename"]: f for f in manifest["dataset"]["files"]}
    entry = dataset_files[args.dataset.name]

    sample_meta: dict[str, Any] | None = None
    if args.sample:
        sample = json.loads(args.sample.read_text(encoding="utf-8"))
        shards = sample["shards"]
        if args.shard and args.shard not in shards:
            print(
                f"unknown shard {args.shard!r}; {args.sample.name} has: "
                f"{', '.join(sorted(shards))}",
                file=sys.stderr,
            )
            return 2
        wanted = set(shards[args.shard] if args.shard else
                     [i for ids in shards.values() for i in ids])  # fmt: skip
        records = [r for r in records if r.record_id in wanted]
        # A shard that silently shrinks would be scored as if it were complete.
        if len(records) != len(wanted):
            found = {r.record_id for r in records}
            print(
                f"sample lists {len(wanted)} records but {len(wanted - found)} are not in "
                f"the manifest: {sorted(wanted - found)[:3]}",
                file=sys.stderr,
            )
            return 2
        sample_meta = {
            "sample_path": str(args.sample),
            "sample_version": sample.get("sample_version"),
            "sample_seed": sample.get("seed"),
            "sample_size": sample.get("size"),
            "sample_shard": args.shard,
            "sample_shard_size": len(records),
        }
    elif args.shard:
        print("--shard needs --sample", file=sys.stderr)
        return 2

    if args.limit is not None:
        records = records[: args.limit]

    run_id = args.run_id or existing_run_id(args.result_dir) or _default_run_id()

    judge: Judge
    if args.stub_judge:
        judge = StubJudge()
    elif args.judge_provider == "gemini":
        from models.baseline_mast.judges import GeminiJudge

        judge = GeminiJudge(
            args.judge_model,
            api_key_env=args.judge_key_env or "GEMINI_API_KEY",
            base_url_env=args.judge_base_url_env,
            max_tokens=args.judge_max_tokens,
            min_interval_s=args.judge_min_interval,
        )
    elif args.judge_provider == "openai":
        from models.baseline_mast.judges import OpenAICompatJudge

        judge = OpenAICompatJudge(
            args.judge_model,
            api_key_env=args.judge_key_env or "OPENAI_API_KEY",
            base_url_env=args.judge_base_url_env or "JUDGE_BASE_URL",
            max_tokens=args.judge_max_tokens,
            min_interval_s=args.judge_min_interval,
        )
    else:
        from models.baseline_mast.judges import AnthropicJudge

        judge = AnthropicJudge(
            args.judge_model,
            api_key_env=args.judge_key_env or "ANTHROPIC_API_KEY",
            base_url_env=args.judge_base_url_env,
            max_tokens=args.judge_max_tokens,
        )
    runner = BatchRunner(
        judge=judge,
        result_dir=args.result_dir,
        eval_manifest_version=str(manifest.get("manifest_version", "unknown")),
        dataset_sha256=str(entry.get("sha256", "")),
        run_id=run_id,
        max_retries=args.max_retries,
    )

    if args.concurrency > 1 and args.judge_min_interval > 0:
        raise ValueError(
            "--concurrency above 1 cannot hold --judge-min-interval: pacing counts "
            "the gap between request starts on one thread. Raise concurrency only "
            "against a server with no rate limit."
        )

    only = failed_record_ids(args.result_dir) if args.retry_failed else None
    summary = runner.run(records, only=only, concurrency=args.concurrency)

    run_manifest = build_run_manifest(
        run_id=runner.run_id,
        model_id=runner.judge.model_id,
        model_settings=runner.judge.model_settings,
        dataset_path=args.dataset,
        dataset_sha256=runner.dataset_sha256,
        dataset_revision=manifest.get("dataset", {}).get("pinned_revision"),
        eval_manifest_path=args.manifest,
        reference_source=args.reference,
        summary=summary,
        result_dir=args.result_dir,
    )
    if sample_meta:
        # Without this a shard's results look like a run of the whole manifest.
        run_manifest.update(sample_meta)
    write_run_manifest(args.result_dir, run_manifest)

    incomplete = missing_manifest_fields(run_manifest)
    if incomplete:
        print(
            f"run manifest is missing provenance fields: {incomplete}",
            file=sys.stderr,
        )

    print(json.dumps(summary.__dict__, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
