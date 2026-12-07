import json
from pathlib import Path

import pytest

from eval.qmsum_generation_diagnostics import (
    diagnose_cache,
    diagnose_text,
    render_report,
)


@pytest.mark.parametrize(
    ("raw", "category"),
    [
        ('{"completed": [{"text": "partial', "incomplete_json"),
        ('{"completed": []  \n', "incomplete_json"),
        ("<think>{}</think>Nothing to summarize", "no_json_object"),
        ('{"completed": [}', "other_malformed_json"),
        ('{"completed": []}', "indeterminate"),
        (None, "indeterminate"),
    ],
)
def test_visible_json_failure(raw: object, category: str) -> None:
    assert diagnose_text(raw)[0] == category


def test_report_counts_marker_rows_only_and_preserves_ids(tmp_path: Path) -> None:
    path = tmp_path / "predictions.jsonl"
    rows = [
        {"id": "b", "output": {"_raw_text": 'prefix {"x": "'}, "batch": 2},
        {"id": "a", "output": {"_raw_text": "plain text"}, "batch": 2},
        {"id": "c", "output": {"completed": []}, "batch": 2},
    ]
    path.write_text("\n".join(map(json.dumps, rows)), encoding="utf-8")
    run = diagnose_cache(path, {"a", "b", "c"}, 13)
    assert [f.example_id for f in run.failures] == ["a", "b"]
    assert run.cache_fields == {"id", "output", "batch"}
    report = render_report([run], 3, "test-sha")
    assert "| 13 | 2 | 1 | 1 | 0 | 0 |" in report
    assert "| Total | 2 | 1 | 1 | 0 | 0 |" in report
    assert "number of confirmed token-limit stops is unknown" in report


def test_report_rejects_missing_predictions(tmp_path: Path) -> None:
    path = tmp_path / "predictions.jsonl"
    path.write_text('{"id": "a", "output": {}}\n', encoding="utf-8")
    with pytest.raises(ValueError, match="missing 1 examples"):
        diagnose_cache(path, {"a", "b"}, 13)
