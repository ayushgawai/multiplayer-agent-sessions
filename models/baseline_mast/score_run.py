"""Score a MAST judge run against its reference labels (DAT-38 input).

Reads ``predictions.jsonl`` from a ``run_batch`` result directory. A record is scored when its
reply parsed (``parse_status == "ok"``) and its reference has all 14 codes. Records that failed
to parse are counted, never silently dropped. Metrics come from ``eval.metrics.classification``
(DAT-37): flattened trace-by-code accuracy, precision, recall, F1, Cohen's kappa, exact match.

    python -m models.baseline_mast.score_run RESULT_DIR [RESULT_DIR ...] --out summary.json
"""

from __future__ import annotations

import argparse
import json
from collections import Counter
from pathlib import Path
from typing import Any

from eval.metrics.classification import compute_multilabel_metrics
from models.baseline_mast.parse_judge import MAST_CODES
from models.baseline_mast.run_batch import read_jsonl


def latest_by_record(result_dir: Path) -> list[dict[str, Any]]:
    """Last prediction per trace (a retried record appears more than once)."""

    latest: dict[str, dict[str, Any]] = {}
    for row in read_jsonl(result_dir / "predictions.jsonl"):
        latest[f"{row['trace_key']}::{row['trace_index']}"] = row
    return list(latest.values())


def score(result_dir: Path) -> dict[str, Any]:
    rows = latest_by_record(result_dir)
    statuses = Counter(str(r.get("parse_status")) for r in rows)
    usable = [
        r
        for r in rows
        if r.get("parse_status") == "ok"
        and all(r.get("human_labels", {}).get(c) is not None for c in MAST_CODES)
    ]
    y_true = [[int(r["human_labels"][c]) for c in MAST_CODES] for r in usable]
    y_pred = [[int(r["labels_official"][c]) for c in MAST_CODES] for r in usable]
    metrics = compute_multilabel_metrics(y_true, y_pred, label_names=list(MAST_CODES)) if usable else {}
    first = rows[0] if rows else {}
    return {
        "result_dir": result_dir.name,
        "reference_source": first.get("reference_source"),
        "judge_model": first.get("model_id"),
        "prompt_version": first.get("prompt_version"),
        "records": len(rows),
        "scored": len(usable),
        "parse_status_counts": dict(statuses),
        "prompt_tokens": sum(int(r.get("prompt_tokens") or 0) for r in rows),
        "metrics": {
            k: metrics.get(k)
            for k in ("accuracy", "precision", "recall", "f1", "cohen_kappa", "exact_match_accuracy")
        },
        "positive_rate_reference": (sum(map(sum, y_true)) / (len(y_true) * len(MAST_CODES))) if usable else None,
        "positive_rate_judge": (sum(map(sum, y_pred)) / (len(y_pred) * len(MAST_CODES))) if usable else None,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("result_dirs", type=Path, nargs="+")
    parser.add_argument("--out", type=Path)
    args = parser.parse_args(argv)
    summaries = [score(d) for d in args.result_dirs]
    text = json.dumps(summaries, indent=2)
    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(text, encoding="utf-8")
    print(text)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
