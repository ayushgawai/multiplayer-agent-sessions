"""Tests for the cross-judge comparison.

Linear: DAT-38. Owner: Shriram Dundigalla.

The point of the module is that judges are compared on the traces they share, so most of
these tests are about what gets excluded from that shared set and whether a judge can be
credited or blamed for a record another judge never saw.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest

from models.baseline_mast.compare_judges import (
    CODE_NAMES,
    compare,
    to_markdown,
    usable_rows,
)
from models.baseline_mast.parse_judge import MAST_CODES


def _row(
    key: str,
    *,
    model: str = "judge-a",
    flagged: tuple[str, ...] = (),
    reference: tuple[str, ...] = (),
    parse_status: str = "ok",
    reference_complete: bool = True,
) -> dict[str, Any]:
    human: dict[str, Any] = {c: int(c in reference) for c in MAST_CODES}
    if not reference_complete:
        human[MAST_CODES[0]] = None
    return {
        "trace_key": key,
        "trace_index": 1,
        "trace_id": f"{key}::1",
        "model_id": model,
        "prompt_version": "mast-judge-v1",
        "parse_status": parse_status,
        "human_labels": human,
        "labels_official": {c: int(c in flagged) for c in MAST_CODES},
    }


def _write(directory: Path, rows: list[dict[str, Any]]) -> Path:
    directory.mkdir(parents=True, exist_ok=True)
    (directory / "predictions.jsonl").write_text(
        "".join(json.dumps(r) + "\n" for r in rows), encoding="utf-8"
    )
    return directory


def test_only_the_shared_records_are_scored(tmp_path: Path) -> None:
    code = MAST_CODES[0]
    # Both judges get "a" right. Judge B also judged "b", and gets it wrong there.
    a = _write(
        tmp_path / "a",
        [_row("a", model="judge-a", flagged=(code,), reference=(code,))],
    )
    b = _write(
        tmp_path / "b",
        [
            _row("a", model="judge-b", flagged=(code,), reference=(code,)),
            _row("b", model="judge-b", flagged=(code,), reference=()),
        ],
    )

    report = compare([a, b])

    assert report["shared_traces"] == 1
    assert report["run_trace_counts"] == {"a": 1, "b": 2}
    # The record only B judged must not drag B's precision below A's.
    assert report["runs"]["b"]["precision"] == report["runs"]["a"]["precision"] == 1.0


def test_a_record_one_judge_failed_to_parse_leaves_the_shared_set(tmp_path: Path) -> None:
    a = _write(tmp_path / "a", [_row("a"), _row("b")])
    b = _write(tmp_path / "b", [_row("a"), _row("b", parse_status="malformed")])

    assert compare([a, b])["shared_traces"] == 1


def test_a_record_without_a_complete_reference_leaves_the_shared_set(tmp_path: Path) -> None:
    rows = [_row("a"), _row("b", reference_complete=False)]
    assert set(usable_rows(_write(tmp_path / "a", rows))) == {"a::1"}


def test_one_directory_reports_that_run_on_its_own_records(tmp_path: Path) -> None:
    a = _write(tmp_path / "a", [_row("a"), _row("b")])

    report = compare([a])

    assert report["shared_traces"] == 2
    assert report["runs"]["a"]["traces"] == 2


def test_flag_rates_are_measured_over_code_cells(tmp_path: Path) -> None:
    a = _write(
        tmp_path / "a",
        [_row("a", flagged=MAST_CODES[:2], reference=MAST_CODES[:4])],
    )

    run = compare([a])["runs"]["a"]

    assert run["flag_rate"] == pytest.approx(2 / len(MAST_CODES))
    assert run["reference_flag_rate"] == pytest.approx(4 / len(MAST_CODES))


def test_runs_sharing_no_record_say_so_rather_than_scoring_nothing(tmp_path: Path) -> None:
    a = _write(tmp_path / "a", [_row("a")])
    b = _write(tmp_path / "b", [_row("b")])

    with pytest.raises(ValueError, match="share no record"):
        compare([a, b])


def test_a_run_with_nothing_usable_is_named_in_the_error(tmp_path: Path) -> None:
    a = _write(tmp_path / "a", [_row("a")])
    b = _write(tmp_path / "empty-run", [_row("a", parse_status="empty")])

    with pytest.raises(ValueError, match="empty-run"):
        compare([a, b])


def test_markdown_carries_every_code_with_its_name(tmp_path: Path) -> None:
    a = _write(tmp_path / "a", [_row("a", model="judge-a")])
    b = _write(tmp_path / "b", [_row("a", model="judge-b")])

    text = to_markdown(compare([a, b]))

    assert "judge-a" in text and "judge-b" in text
    for code, name in CODE_NAMES.items():
        assert code in text and name in text


def test_code_names_cover_the_taxonomy() -> None:
    assert tuple(CODE_NAMES) == tuple(MAST_CODES)
