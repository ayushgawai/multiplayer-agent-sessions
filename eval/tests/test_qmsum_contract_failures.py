import json
from pathlib import Path
from typing import Any

import pytest

from eval.contracts.m1 import M1Input, qmsum_row_to_m1_input
from eval.qmsum_contract_failures import analyze_cache, failure_reason, render_report
from models.m1_catchup.candidates import validation_error


def _input(index: int) -> M1Input:
    return qmsum_row_to_m1_input(
        {
            "id": f"qmsum_test_1_s{index}",
            "query": "What happened?",
            "context_spans": ["Done"],
        }
    )


@pytest.mark.parametrize(
    ("case", "expected"),
    [
        ("valid", None),
        ("raw", "unparseable_generation"),
        ("schema", "invalid_schema"),
        ("identity", "example_id_mismatch"),
        ("source", "unknown_event_reference"),
        ("duplicate", "duplicate_claim"),
        ("multiple", "unknown_event_reference"),
    ],
)
def test_failure_reason_matches_existing_validator(
    case: str, expected: str | None
) -> None:
    model_input = _input(0)
    claim = {"text": "Done", "source_event_ids": [model_input.events[0].event_id]}
    output: dict[str, Any] = {
        "example_id": model_input.example_id,
        "candidate_id": "m1-c",
        "completed": [claim],
    }
    if case == "raw":
        output = {"_raw_text": "not JSON"}
    elif case == "schema":
        output["completed"] = "Done"
    elif case == "identity":
        output["example_id"] = "wrong"
    if case in {"source", "multiple"}:
        claim["source_event_ids"] = ["missing"]
    if case in {"duplicate", "multiple"}:
        output["decisions"] = [{**claim, "text": " DONE "}]
    assert failure_reason(output, model_input) == expected
    assert (validation_error(output, model_input) is None) == (expected is None)


@pytest.mark.parametrize(
    ("indices", "error"),
    [
        ([1, 0], None),
        ([0, 0], "duplicate example"),
        ([0], "missing 1 example"),
        ([0, 2], "unexpected example"),
    ],
)
def test_cache_requires_exact_split_coverage(
    tmp_path: Path, indices: list[int], error: str | None
) -> None:
    inputs = {example.example_id: example for example in (_input(0), _input(1))}
    path = tmp_path / "predictions.jsonl"
    rows = [
        {
            "id": f"qmsum_test_1_s{index}",
            "output": {"_raw_text": "bad"}
            if index == 0
            else {"candidate_id": "m1-c", "example_id": f"qmsum_test_1_s{index}"},
        }
        for index in indices
    ]
    path.write_text("\n".join(map(json.dumps, rows)), encoding="utf-8")
    if error:
        with pytest.raises(ValueError, match=error):
            analyze_cache(path, inputs, "m1-c", 13)
    else:
        run = analyze_cache(path, inputs, "m1-c", 13)
        assert run.valid == 1
        assert run.failures == {"unparseable_generation": ["qmsum_test_1_s0"]}
        assert "| m1-c | 13 | 1 | 1 | 1 |" in render_report([run], 2, "test-sha")
