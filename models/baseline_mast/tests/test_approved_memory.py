from __future__ import annotations

import json
from dataclasses import replace

import pytest

from models.baseline_mast import approved_memory as memory
from models.baseline_mast.parse_judge import MAST_CODES
from models.baseline_mast.prompt import render_prompt
from models.baseline_mast.run_batch import EvalRecord, StubJudge, read_jsonl


@pytest.fixture
def records() -> list[EvalRecord]:
    return [
        EvalRecord(
            record_id=f"trace::{index}", trace_key="trace", trace_index=index,
            framework="ChatDev", llm_name="model", benchmark="bench",
            trajectory=f"Synthetic trajectory {index}",
            reference_labels={code: code == "3.2" for code in MAST_CODES},
            reference_source=memory.REFERENCE_SOURCE,
        )
        for index in (1, 2)
    ]


SPLIT = {"dataset_sha256": "digest", "adaptation": ["trace::1"], "holdout": ["trace::2"]}
LESSON = {
    "status": "approved", "reviewer": "test reviewer", "source_trace_ids": ["trace::1"],
    "guidance": "Cite the specific check the verifier performed.",
}


@pytest.mark.parametrize(
    ("change", "error"),
    [
        ({"holdout": ["trace::1"]}, "overlap"),
        ({"holdout": ["trace::2", "trace::2"]}, "duplicate"),
        ({"holdout": ["trace::3"]}, "unknown"),
        ({"dataset_sha256": "another digest"}, "SHA256"),
    ],
)
def test_split_rejects_unsafe_inputs(records, change, error):
    with pytest.raises(ValueError, match=error):
        memory.select_split({**SPLIT, **change}, records, "digest")


def test_split_rejects_incomplete_references(records):
    records[1] = replace(records[1], reference_labels={"3.2": True})
    with pytest.raises(ValueError, match="complete released"):
        memory.select_split(SPLIT, records, "digest")


@pytest.mark.parametrize(
    ("change", "error"),
    [
        ({"status": "proposed"}, "approved status"),
        ({"status": "rejected"}, "approved status"),
        ({"source_trace_ids": ["trace::2"]}, "adaptation split"),
        ({"reviewer": " "}, "needs a reviewer"),
    ],
)
def test_approval_and_adaptation_are_required(change, error):
    with pytest.raises(ValueError, match=error):
        memory.approved_guidance([{**LESSON, **change}], {"trace::1"})


def test_memory_only_changes_treatment_prompt():
    class RecordingJudge(StubJudge):
        def judge(self, prompt):
            prompts.append(prompt)
            return super().judge(prompt)

    prompts: list[str] = []
    judge = RecordingJudge()
    guidance = memory.approved_guidance([LESSON], {"trace::1"})
    base_prompt = render_prompt("test trace")
    memory.MemoryJudge(judge).judge(base_prompt)
    memory.MemoryJudge(judge, guidance, "digest").judge(base_prompt)
    assert prompts[0] == base_prompt
    assert prompts[1].endswith(base_prompt)
    assert LESSON["guidance"] in prompts[1][: -len(base_prompt)]
    assert "trace::1" not in prompts[1]
    assert "test reviewer" not in prompts[1]


def test_stub_end_to_end(tmp_path, monkeypatch, records):
    dataset = tmp_path / "dataset.json"
    manifest = tmp_path / "manifest.json"
    manifest.write_text(json.dumps({
        "manifest_version": "test", "dataset": {"files": [
            {"filename": dataset.name, "sha256": "digest"},
        ]},
    }))
    split = tmp_path / "split.json"
    split.write_text(json.dumps(SPLIT))
    lessons = tmp_path / "lessons.json"
    lessons.write_text(json.dumps([LESSON]))
    monkeypatch.setattr(memory, "MANIFEST", manifest)
    monkeypatch.setattr(memory, "SPLIT", split)
    monkeypatch.setattr(memory, "load_eval_records", lambda *args: records)
    output = tmp_path / "experiment"
    args = [
        "--dataset", str(dataset), "--lessons", str(lessons), "--out", str(output), "--stub-judge",
    ]
    assert memory.main(args) == 0
    summary = json.loads((output / "summary.json").read_text())
    assert summary["stub_judge"]
    assert summary["paired_trace_ids"] == ["trace::2"]
    assert summary["paired_coverage"] == 1.0
    assert summary["scored_traces_by_arm"] == {"memory_off": 1, "memory_on": 1}
    assert summary["condition_settings"]["memory_on"]["lesson_sha256"]
    assert (output / "approved_lessons.json").read_bytes() == lessons.read_bytes()
    with pytest.raises(FileExistsError):
        memory.main(args)
    (output / "memory_on/predictions.jsonl").unlink()
    report = memory.paired_results(output, records[1:])
    assert report["paired_coverage"] == 0
    assert report["memory_on_minus_off"] is None
    assert report["scored_traces_by_arm"] == {"memory_off": 1, "memory_on": 0}


def test_committed_split_uses_unseen_holdout_and_qwen_pilot():
    split = json.loads(memory.SPLIT.read_text())
    pilot = memory.BASELINE_RESULTS / "qwen-pilot-2026-12-07/qwen3_30b_a3b/predictions.jsonl"
    assert set(split["adaptation"]) == {row["trace_id"] for row in read_jsonl(pilot)}
    paths = [memory.BASELINE_RESULTS / name for name in split["prior_prediction_files"]]
    observed = {row["trace_id"] for path in paths for row in read_jsonl(path)}
    assert not set(split["holdout"]) & observed
