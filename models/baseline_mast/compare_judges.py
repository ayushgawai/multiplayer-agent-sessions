"""Compare two or more MAST judge runs on the traces they all judged (DAT-38 input).

``score_run`` scores one run against its own records, which is the right thing when the
question is "how did this run do". It is the wrong thing for "which judge is better",
because our runs cover different traces: the Claude and Gemini pilots judged 40 traces and
the self-hosted Qwen run judged 1528. Comparing those summaries side by side compares the
samples as much as the judges.

This reads the same ``predictions.jsonl`` files, intersects them on the record key, and
scores every judge on that shared set so the only thing differing is the judge. Per-code
numbers come along because the pooled figure hides the spread: a judge can look mediocre
overall and still be trustworthy on two or three codes, which is what decides whether its
labels can be used for failure analysis.

Flag rate is reported next to precision and recall because it is the fastest way to read a
judge's failure mode. A judge flagging far above the reference rate buys recall with false
positives; one flagging far below scores well on accuracy while finding nothing.

Given a single directory there is nothing to intersect, so it reports that one run on its
own records. That is the per-code view of a run at full size, which the shared-set tables
cannot show when the runs differ in size by a factor of forty.

    python -m models.baseline_mast.compare_judges RESULT_DIR RESULT_DIR [...] \
        --out comparison.json --markdown comparison.md
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

from eval.metrics.classification import compute_multilabel_metrics
from models.baseline_mast.parse_judge import MAST_CODES
from models.baseline_mast.score_run import latest_by_record

# Display names for the codes, from data/mast/TAXONOMY.md. Keyed on the code because the
# display names differ between sources; see the taxonomy's "Name differences" section.
CODE_NAMES: dict[str, str] = {
    "1.1": "Disobey Task Specification",
    "1.2": "Disobey Role Specification",
    "1.3": "Step Repetition",
    "1.4": "Loss of Conversation History",
    "1.5": "Unaware of Termination Conditions",
    "2.1": "Conversation Reset",
    "2.2": "Fail to Ask for Clarification",
    "2.3": "Task Derailment",
    "2.4": "Information Withholding",
    "2.5": "Ignored Other Agent's Input",
    "2.6": "Action-Reasoning Mismatch",
    "3.1": "Premature Termination",
    "3.2": "Weak Verification",
    "3.3": "No or Incorrect Verification",
}


def _record_key(row: dict[str, Any]) -> str:
    return f"{row['trace_key']}::{row['trace_index']}"


def usable_rows(result_dir: Path) -> dict[str, dict[str, Any]]:
    """Parsed predictions with a complete reference, keyed the way score_run keys them."""

    return {
        _record_key(row): row
        for row in latest_by_record(result_dir)
        if row.get("parse_status") == "ok"
        and all(row.get("human_labels", {}).get(code) is not None for code in MAST_CODES)
    }


def score_on(rows: dict[str, dict[str, Any]], keys: list[str]) -> dict[str, Any]:
    """Score one judge over an explicit, ordered set of record keys."""

    y_true = [[int(rows[k]["human_labels"][c]) for c in MAST_CODES] for k in keys]
    y_pred = [[int(rows[k]["labels_official"][c]) for c in MAST_CODES] for k in keys]
    metrics = compute_multilabel_metrics(y_true, y_pred, label_names=list(MAST_CODES))
    cells = len(keys) * len(MAST_CODES)
    first = rows[keys[0]]
    return {
        "judge_model": first.get("model_id"),
        "prompt_version": first.get("prompt_version"),
        "traces": len(keys),
        "accuracy": metrics["accuracy"],
        "precision": metrics["precision"],
        "recall": metrics["recall"],
        "f1": metrics["f1"],
        "cohen_kappa": metrics["cohen_kappa"],
        "exact_match_accuracy": metrics["exact_match_accuracy"],
        "flag_rate": sum(map(sum, y_pred)) / cells,
        "reference_flag_rate": sum(map(sum, y_true)) / cells,
        "confusion": metrics["confusion"],
        "per_code": {
            code: {
                **metrics["per_label"][code],
                "name": CODE_NAMES.get(code, ""),
            }
            for code in MAST_CODES
        },
    }


def compare(result_dirs: list[Path]) -> dict[str, Any]:
    """Score every run on the records all of them judged and parsed."""

    runs = {d.name: usable_rows(d) for d in result_dirs}
    empty = [name for name, rows in runs.items() if not rows]
    if empty:
        raise ValueError(f"no usable predictions in: {', '.join(sorted(empty))}")

    shared = sorted(set.intersection(*(set(rows) for rows in runs.values())))
    if not shared:
        raise ValueError(
            "the runs share no record that all of them parsed, so there is nothing "
            "to compare them on"
        )

    return {
        "comparison_basis": "records judged and parsed by every run listed",
        "shared_traces": len(shared),
        "run_trace_counts": {name: len(rows) for name, rows in runs.items()},
        "runs": {name: score_on(rows, shared) for name, rows in runs.items()},
    }


def _row(cells: list[str]) -> str:
    return "| " + " | ".join(cells) + " |"


def _num(value: float | None, spec: str) -> str:
    """Kappa is undefined when a set holds one class only, and comes back as None."""

    return "n/a" if value is None else format(value, spec)


def to_markdown(report: dict[str, Any]) -> str:
    """Render the comparison as tables that can be read without rerunning anything."""

    shared = report["shared_traces"]
    sizes = report["run_trace_counts"]
    preamble = (
        f"Scored on all {shared} of its parsed records."
        if len(sizes) == 1
        else f"Every judge below is scored on the same {shared} traces: the records that "
        "all of the runs judged and parsed, so the judge is the only thing that differs. "
        "The run size column is each run's own total, for context."
    )
    lines = [
        preamble + " Reference labels are the released LLM annotations, not human "
        "annotations.",
        "",
        _row(["judge", "run size", "acc", "prec", "rec", "F1", "kappa", "flag rate"]),
        _row(["---", "---:", "---:", "---:", "---:", "---:", "---:", "---:"]),
    ]
    reference_rate = 0.0
    for name, run in report["runs"].items():
        reference_rate = run["reference_flag_rate"]
        lines.append(
            _row(
                [
                    f"`{run['judge_model']}`",
                    str(report["run_trace_counts"][name]),
                    _num(run["accuracy"], ".3f"),
                    _num(run["precision"], ".3f"),
                    _num(run["recall"], ".3f"),
                    _num(run["f1"], ".3f"),
                    _num(run["cohen_kappa"], ".3f"),
                    _num(run["flag_rate"], ".1%"),
                ]
            )
        )
    lines += [
        _row(["*reference labels*", "", "", "", "", "", "", f"*{_num(reference_rate, '.1%')}*"]),
        "",
    ]

    for name, run in report["runs"].items():
        lines += [
            f"### Per code: `{run['judge_model']}`",
            "",
            _row(["code", "name", "ref +", "flagged", "prec", "rec", "F1"]),
            _row(["---", "---", "---:", "---:", "---:", "---:", "---:"]),
        ]
        for code in MAST_CODES:
            stats = run["per_code"][code]
            lines.append(
                _row(
                    [
                        code,
                        stats["name"],
                        str(stats["support"]),
                        str(stats["predicted_positive"]),
                        _num(stats["precision"], ".2f"),
                        _num(stats["recall"], ".2f"),
                        _num(stats["f1"], ".2f"),
                    ]
                )
            )
        lines.append("")
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("result_dirs", type=Path, nargs="+")
    parser.add_argument("--out", type=Path, help="write the full report as JSON")
    parser.add_argument("--markdown", type=Path, help="write the tables as markdown")
    args = parser.parse_args(argv)

    report = compare(args.result_dirs)
    for path, text in (
        (args.out, json.dumps(report, indent=2)),
        (args.markdown, to_markdown(report)),
    ):
        if path:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(text + "\n", encoding="utf-8")
    print(to_markdown(report))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
