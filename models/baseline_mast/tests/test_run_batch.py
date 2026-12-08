"""Tests for the resumable MAST batch runner.

Linear: DAT-34 (MAST 10). Owner: Shriram Dundigalla.
"""

from __future__ import annotations

import hashlib
import json
import threading
import time
from pathlib import Path
from typing import Any

import pytest

from models.baseline_mast.parse_judge import MAST_CODES
from models.baseline_mast.run_batch import (
    FAILURES_FILE,
    PREDICTIONS_FILE,
    BatchRunner,
    EvalRecord,
    JudgeCall,
    StubJudge,
    completed_record_ids,
    existing_run_id,
    failed_record_ids,
    load_eval_records,
    make_record_id,
    read_jsonl,
    seal_partial_line,
)

DATASET_SHA = "a" * 64


def make_records(n: int, trace_key: str = "AG2_GSM_Plus_Claude") -> list[EvalRecord]:
    return [
        EvalRecord(
            record_id=make_record_id(trace_key, i),
            trace_key=trace_key,
            trace_index=i,
            framework="AG2",
            llm_name="Claude",
            benchmark="GSM",
            trajectory=f"trajectory text for trace {i}",
            reference_labels={code: False for code in MAST_CODES},
            reference_source="released_llm_annotation",
        )
        for i in range(n)
    ]


def make_runner(result_dir: Path, judge: Any = None, **kw: Any) -> BatchRunner:
    return BatchRunner(
        judge=judge or StubJudge(),
        result_dir=result_dir,
        eval_manifest_version=kw.pop("eval_manifest_version", "test-v1"),
        dataset_sha256=kw.pop("dataset_sha256", DATASET_SHA),
        run_id=kw.pop("run_id", "run-test-001"),
        log=lambda _msg: None,
        **kw,
    )


class FlakyJudge:
    """Fails the named records until their attempt budget is exhausted."""

    def __init__(self, fail_substrings: set[str], fail_times: int = 99) -> None:
        self.fail_substrings = fail_substrings
        self.fail_times = fail_times
        self.calls: list[str] = []
        self._seen: dict[str, int] = {}

    @property
    def model_id(self) -> str:
        return "flaky-judge"

    @property
    def model_settings(self) -> dict[str, Any]:
        return {"temperature": 0.0}

    def judge(self, prompt: str) -> JudgeCall:
        self.calls.append(prompt)
        for needle in self.fail_substrings:
            if needle in prompt:
                self._seen[needle] = self._seen.get(needle, 0) + 1
                if self._seen[needle] <= self.fail_times:
                    return JudgeCall(
                        raw_response=None, latency_ms=1.0, error="upstream 503"
                    )
        return StubJudge().judge(prompt)


class ExplodingJudge:
    """Raises instead of returning a structured error."""

    @property
    def model_id(self) -> str:
        return "exploding-judge"

    @property
    def model_settings(self) -> dict[str, Any]:
        return {}

    def judge(self, prompt: str) -> JudgeCall:
        raise RuntimeError("socket closed")


def test_sample_batch_completes_end_to_end(tmp_path: Path) -> None:
    summary = make_runner(tmp_path).run(make_records(5))

    assert summary.attempted == 5
    assert summary.succeeded == 5
    assert summary.failed == 0
    records = list(read_jsonl(tmp_path / PREDICTIONS_FILE))
    assert len(records) == 5
    assert sum(summary.parse_status_counts.values()) == 5


def test_every_result_carries_a_stable_unique_trace_id(tmp_path: Path) -> None:
    make_runner(tmp_path).run(make_records(5))
    ids = [r["trace_id"] for r in read_jsonl(tmp_path / PREDICTIONS_FILE)]

    assert ids == [make_record_id("AG2_GSM_Plus_Claude", i) for i in range(5)]
    assert len(set(ids)) == 5


def test_trace_id_is_unique_across_runs_that_share_a_trace_index(
    tmp_path: Path,
) -> None:
    """trace_index collides across source runs; the record id must not."""
    records = make_records(3, "AG2_GSM_Plus_Claude") + make_records(3, "ChatDev_MMLU_GPT4o")
    make_runner(tmp_path).run(records)

    ids = [r["trace_id"] for r in read_jsonl(tmp_path / PREDICTIONS_FILE)]
    indexes = [r["trace_index"] for r in read_jsonl(tmp_path / PREDICTIONS_FILE)]
    assert len(set(ids)) == 6
    assert len(set(indexes)) == 3


def test_partial_results_survive_an_interrupted_run(tmp_path: Path) -> None:
    records = make_records(6)

    class StopAfterThree(StubJudge):
        def __init__(self) -> None:
            super().__init__()
            self.n = 0

        def judge(self, prompt: str) -> JudgeCall:
            if self.n >= 3:
                raise KeyboardInterrupt
            self.n += 1
            return super().judge(prompt)

    with pytest.raises(KeyboardInterrupt):
        make_runner(tmp_path, judge=StopAfterThree()).run(records)

    assert len(list(read_jsonl(tmp_path / PREDICTIONS_FILE))) == 3


def test_restart_resumes_without_duplicating_completed_predictions(
    tmp_path: Path,
) -> None:
    records = make_records(6)

    class StopAfterThree(StubJudge):
        def __init__(self) -> None:
            super().__init__()
            self.n = 0

        def judge(self, prompt: str) -> JudgeCall:
            if self.n >= 3:
                raise KeyboardInterrupt
            self.n += 1
            return super().judge(prompt)

    with pytest.raises(KeyboardInterrupt):
        make_runner(tmp_path, judge=StopAfterThree()).run(records)

    summary = make_runner(tmp_path).run(records)

    assert summary.skipped == 3
    assert summary.succeeded == 3
    ids = [r["trace_id"] for r in read_jsonl(tmp_path / PREDICTIONS_FILE)]
    assert len(ids) == 6
    assert len(set(ids)) == 6


def test_resume_is_byte_identical_to_an_uninterrupted_run(tmp_path: Path) -> None:
    records = make_records(6)

    class StopAfterThree(StubJudge):
        def __init__(self) -> None:
            super().__init__()
            self.n = 0

        def judge(self, prompt: str) -> JudgeCall:
            if self.n >= 3:
                raise KeyboardInterrupt
            self.n += 1
            return super().judge(prompt)

    split = tmp_path / "split"
    with pytest.raises(KeyboardInterrupt):
        make_runner(split, judge=StopAfterThree()).run(records)
    make_runner(split).run(records)

    whole = tmp_path / "whole"
    make_runner(whole).run(records)

    def labels(path: Path) -> list[Any]:
        return [(r["trace_id"], r["labels"]) for r in read_jsonl(path / PREDICTIONS_FILE)]

    assert labels(split) == labels(whole)


def test_truncated_final_line_is_tolerated_on_resume(tmp_path: Path) -> None:
    make_runner(tmp_path).run(make_records(3))
    path = tmp_path / PREDICTIONS_FILE
    with path.open("a", encoding="utf-8") as handle:
        handle.write('{"run_id": "run-test-001", "trace_id": "AG2_GSM_Plus_Cla')

    assert len(completed_record_ids(tmp_path)) == 3
    summary = make_runner(tmp_path).run(make_records(4))
    assert summary.skipped == 3
    assert summary.succeeded == 1


def test_resume_after_a_partial_line_loses_no_record(tmp_path: Path) -> None:
    """A fragment with no trailing newline must not swallow the next append."""
    make_runner(tmp_path).run(make_records(3))
    path = tmp_path / PREDICTIONS_FILE
    with path.open("a", encoding="utf-8") as handle:
        handle.write('{"run_id": "run-test-001", "trace_id": "AG2_GSM_Plus_Cla')

    make_runner(tmp_path).run(make_records(4))

    ids = [r["trace_id"] for r in read_jsonl(path)]
    expected = [make_record_id("AG2_GSM_Plus_Claude", i) for i in range(4)]
    assert sorted(ids) == sorted(expected)
    assert len(ids) == len(set(ids)) == 4


def test_seal_partial_line_only_acts_when_needed(tmp_path: Path) -> None:
    path = tmp_path / PREDICTIONS_FILE

    assert seal_partial_line(path) is False  # missing file

    path.write_text("", encoding="utf-8")
    assert seal_partial_line(path) is False  # empty file

    path.write_text('{"a": 1}\n', encoding="utf-8")
    assert seal_partial_line(path) is False  # already terminated

    path.write_text('{"a": 1}\n{"b": 2', encoding="utf-8")
    assert seal_partial_line(path) is True
    assert path.read_text(encoding="utf-8").endswith("\n")
    assert seal_partial_line(path) is False  # idempotent


def test_failed_items_are_recorded_and_identifiable(tmp_path: Path) -> None:
    judge = FlakyJudge({"trace 2"})
    summary = make_runner(tmp_path, judge=judge).run(make_records(4))

    assert summary.succeeded == 3
    assert summary.failed == 1
    assert failed_record_ids(tmp_path) == [make_record_id("AG2_GSM_Plus_Claude", 2)]
    failures = list(read_jsonl(tmp_path / FAILURES_FILE))
    assert failures[0]["error"] == "upstream 503"


def test_failed_items_are_retryable_without_redoing_successes(tmp_path: Path) -> None:
    judge = FlakyJudge({"trace 2"}, fail_times=3)
    make_runner(tmp_path, judge=judge).run(make_records(4))
    assert failed_record_ids(tmp_path) == [make_record_id("AG2_GSM_Plus_Claude", 2)]

    healthy = make_runner(tmp_path, judge=FlakyJudge(set()))
    summary = healthy.run(make_records(4), only=failed_record_ids(tmp_path))

    assert summary.attempted == 1
    assert summary.succeeded == 1
    assert failed_record_ids(tmp_path) == []
    ids = [r["trace_id"] for r in read_jsonl(tmp_path / PREDICTIONS_FILE)]
    assert len(ids) == len(set(ids)) == 4


def test_retries_are_counted_and_exhausted(tmp_path: Path) -> None:
    judge = FlakyJudge({"trace 0"}, fail_times=1)
    make_runner(tmp_path, judge=judge, max_retries=2).run(make_records(1))

    record = next(iter(read_jsonl(tmp_path / PREDICTIONS_FILE)))
    assert record["retry_count"] == 1


def test_adapter_exception_becomes_a_structured_failure(tmp_path: Path) -> None:
    summary = make_runner(tmp_path, judge=ExplodingJudge()).run(make_records(2))

    assert summary.failed == 2
    assert summary.succeeded == 0
    failures = list(read_jsonl(tmp_path / FAILURES_FILE))
    assert all("socket closed" in f["error"] for f in failures)


def test_raw_and_parsed_outputs_stay_linked(tmp_path: Path) -> None:
    make_runner(tmp_path).run(make_records(1))
    record = next(iter(read_jsonl(tmp_path / PREDICTIONS_FILE)))

    assert record["raw_response"].startswith("A. Deterministic stub verdict")
    assert record["parse_status"] == "ok"
    assert set(record["labels"]) == set(MAST_CODES)
    assert record["raw_type"] == "str"


def test_record_carries_full_version_provenance(tmp_path: Path) -> None:
    make_runner(tmp_path).run(make_records(1))
    record = next(iter(read_jsonl(tmp_path / PREDICTIONS_FILE)))

    assert record["prompt_version"] == "mast-judge-v1"
    assert record["parser_version"] == "mast-parser-v1.2"
    assert record["dataset_sha256"] == DATASET_SHA
    assert record["model_id"] == "stub-judge-v1"
    assert record["run_id"] == "run-test-001"


def test_reference_source_is_recorded_on_every_prediction(tmp_path: Path) -> None:
    """Prevents LLM-judge labels being read as human ground truth (DAT-30)."""
    make_runner(tmp_path).run(make_records(1))
    record = next(iter(read_jsonl(tmp_path / PREDICTIONS_FILE)))

    assert record["reference_source"] == "released_llm_annotation"
    assert set(record["human_labels"]) == set(MAST_CODES)


def test_prediction_model_settings_are_redacted(tmp_path: Path) -> None:
    class LeakyJudge(StubJudge):
        @property
        def model_settings(self) -> dict[str, Any]:
            return {
                "api_key": "secret-value-that-must-not-leak",
                "temperature": 1.0,
                "nested": {"max_tokens": 4096},
            }

    make_runner(tmp_path, judge=LeakyJudge()).run(make_records(1))
    serialized = (tmp_path / PREDICTIONS_FILE).read_text(encoding="utf-8")
    record = next(read_jsonl(tmp_path / PREDICTIONS_FILE))

    assert "secret-value-that-must-not-leak" not in serialized
    assert record["model_settings"]["api_key"] == "[REDACTED]"
    assert record["model_settings"]["nested"]["max_tokens"] == 4096


def test_resume_rejects_a_different_run_id(tmp_path: Path) -> None:
    make_runner(tmp_path, run_id="run-original").run(make_records(1))

    with pytest.raises(ValueError, match="run_id"):
        make_runner(tmp_path, run_id="run-different").run(make_records(1))


def test_resume_rejects_a_different_dataset(tmp_path: Path) -> None:
    make_runner(tmp_path).run(make_records(1))

    with pytest.raises(ValueError, match="dataset_sha256"):
        make_runner(tmp_path, dataset_sha256="b" * 64).run(make_records(1))


def test_resume_rejects_a_different_model(tmp_path: Path) -> None:
    make_runner(tmp_path).run(make_records(1))

    with pytest.raises(ValueError, match="model_id"):
        make_runner(tmp_path, judge=StubJudge(model_id="different-model")).run(
            make_records(1)
        )


@pytest.mark.parametrize("field", ["prompt_version", "prompt_sha256", "parser_version"])
def test_resume_rejects_changed_prompt_or_parser_identity(
    tmp_path: Path, field: str
) -> None:
    make_runner(tmp_path).run(make_records(1))
    path = tmp_path / PREDICTIONS_FILE
    record = next(read_jsonl(path))
    record[field] = "different"
    path.write_text(json.dumps(record) + "\n", encoding="utf-8")

    with pytest.raises(ValueError, match=field):
        make_runner(tmp_path).run(make_records(1))


def test_existing_run_id_rejects_a_mixed_result_directory(tmp_path: Path) -> None:
    (tmp_path / PREDICTIONS_FILE).write_text(
        json.dumps({"run_id": "run-a", "trace_id": "a"}) + "\n",
        encoding="utf-8",
    )
    (tmp_path / FAILURES_FILE).write_text(
        json.dumps({"run_id": "run-b", "trace_id": "b"}) + "\n",
        encoding="utf-8",
    )

    with pytest.raises(ValueError, match="multiple run_ids"):
        existing_run_id(tmp_path)


def _write_manifest(tmp_path: Path, scorable: int, excluded: list[dict[str, Any]]) -> Path:
    dataset_path = tmp_path / "ds.json"
    dataset_sha256 = hashlib.sha256(dataset_path.read_bytes()).hexdigest()
    manifest = {
        "manifest_version": "1.0.0",
        "dataset": {
            "files": [
                {
                    "filename": "ds.json",
                    "relative_path": "ds.json",
                    "sha256": dataset_sha256,
                }
            ]
        },
        "reference_sources": [
            {
                "reference_type": "released_llm_annotation",
                "source_file": "ds.json",
                "label_field": "mast_annotation",
                "excluded_records": excluded,
                "scorable_record_count": scorable,
            }
        ],
    }
    path = tmp_path / "eval_manifest.json"
    path.write_text(json.dumps(manifest), encoding="utf-8")
    return path


def _write_dataset(tmp_path: Path, rows: list[dict[str, Any]]) -> Path:
    path = tmp_path / "ds.json"
    path.write_text(json.dumps(rows), encoding="utf-8")
    return path


def _row(key: str, idx: int) -> dict[str, Any]:
    return {
        "mas_name": "ChatDev",
        "llm_name": "CodeLlama",
        "benchmark_name": "ProgramDev-v2",
        "trace_id": idx,
        "trace": {"key": key, "index": idx, "trajectory": f"log {key} {idx}"},
        "mast_annotation": {code: 0 for code in MAST_CODES},
    }


def test_loader_applies_the_manifest_exclusion_list(tmp_path: Path) -> None:
    rows = [_row("ChatDev_ProgramDev-v2_CodeLlama", i) for i in range(5)]
    dataset = _write_dataset(tmp_path, rows)
    manifest = _write_manifest(
        tmp_path,
        scorable=3,
        excluded=[
            {"trace_key": "ChatDev_ProgramDev-v2_CodeLlama", "trace_id": 1},
            {"trace_key": "ChatDev_ProgramDev-v2_CodeLlama", "trace_id": 4},
        ],
    )

    records = load_eval_records(manifest, dataset)

    assert [r.trace_index for r in records] == [0, 2, 3]


def test_loader_refuses_a_set_that_contradicts_the_frozen_manifest(
    tmp_path: Path,
) -> None:
    dataset = _write_dataset(tmp_path, [_row("k", i) for i in range(5)])
    manifest = _write_manifest(tmp_path, scorable=99, excluded=[])

    with pytest.raises(ValueError, match="scorable_record_count"):
        load_eval_records(manifest, dataset)


def test_loader_rejects_an_unknown_reference_type(tmp_path: Path) -> None:
    dataset = _write_dataset(tmp_path, [_row("k", 0)])
    manifest = _write_manifest(tmp_path, scorable=1, excluded=[])

    with pytest.raises(ValueError, match="reference_type"):
        load_eval_records(manifest, dataset, reference_type="human_consensus")


def test_loader_rejects_a_dataset_checksum_mismatch(tmp_path: Path) -> None:
    dataset = _write_dataset(tmp_path, [_row("k", 0)])
    manifest = _write_manifest(tmp_path, scorable=1, excluded=[])
    dataset.write_text(json.dumps([_row("changed", 0)]), encoding="utf-8")

    with pytest.raises(ValueError, match="SHA-256 mismatch"):
        load_eval_records(manifest, dataset)


def test_loader_rejects_a_dataset_not_listed_in_the_manifest(tmp_path: Path) -> None:
    dataset = _write_dataset(tmp_path, [_row("k", 0)])
    manifest = _write_manifest(tmp_path, scorable=1, excluded=[])
    manifest_data = json.loads(manifest.read_text(encoding="utf-8"))
    manifest_data["dataset"]["files"] = []
    manifest.write_text(json.dumps(manifest_data), encoding="utf-8")

    with pytest.raises(ValueError, match="not listed"):
        load_eval_records(manifest, dataset)


class SlowCountingJudge:
    """Blocks long enough that a sequential run cannot finish in the time allowed."""

    def __init__(self, delay_s: float = 0.05) -> None:
        self.delay_s = delay_s
        self.lock = threading.Lock()
        self.calls: list[str] = []
        self.peak_in_flight = 0
        self._in_flight = 0
        self._inner = StubJudge()

    @property
    def model_id(self) -> str:
        return self._inner.model_id

    @property
    def model_settings(self) -> dict[str, Any]:
        return self._inner.model_settings

    def judge(self, prompt: str) -> JudgeCall:
        with self.lock:
            self._in_flight += 1
            self.peak_in_flight = max(self.peak_in_flight, self._in_flight)
            self.calls.append(prompt)
        time.sleep(self.delay_s)
        with self.lock:
            self._in_flight -= 1
        return self._inner.judge(prompt)


def test_concurrency_judges_every_record_exactly_once(tmp_path: Path) -> None:
    judge = SlowCountingJudge()
    runner = make_runner(tmp_path, judge=judge)

    summary = runner.run(make_records(12), concurrency=4)

    written = [r["trace_id"] for r in read_jsonl(tmp_path / PREDICTIONS_FILE)]
    assert summary.succeeded == 12
    assert len(judge.calls) == 12
    assert sorted(written) == sorted({r.record_id for r in make_records(12)})
    assert len(written) == len(set(written)), "a record was written twice"


def test_concurrency_actually_overlaps_requests(tmp_path: Path) -> None:
    judge = SlowCountingJudge()

    make_runner(tmp_path, judge=judge).run(make_records(12), concurrency=4)

    assert judge.peak_in_flight > 1


def test_one_worker_keeps_requests_strictly_sequential(tmp_path: Path) -> None:
    """The default must behave exactly as it did before concurrency existed."""
    judge = SlowCountingJudge()

    make_runner(tmp_path, judge=judge).run(make_records(6), concurrency=1)

    assert judge.peak_in_flight == 1


def test_concurrency_and_sequential_agree_on_the_same_records(tmp_path: Path) -> None:
    seq, conc = tmp_path / "seq", tmp_path / "conc"
    records = make_records(10)

    make_runner(seq).run(records, concurrency=1)
    make_runner(conc).run(records, concurrency=5)

    def labels(d: Path) -> dict[str, Any]:
        return {r["trace_id"]: r["labels"] for r in read_jsonl(d / PREDICTIONS_FILE)}

    assert labels(seq) == labels(conc)


def test_concurrency_resumes_without_redoing_finished_records(tmp_path: Path) -> None:
    records = make_records(10)
    make_runner(tmp_path).run(records[:4], concurrency=1)

    judge = SlowCountingJudge()
    summary = make_runner(tmp_path, judge=judge).run(records, concurrency=4)

    assert summary.skipped == 4
    assert len(judge.calls) == 6
    assert len(list(read_jsonl(tmp_path / PREDICTIONS_FILE))) == 10
