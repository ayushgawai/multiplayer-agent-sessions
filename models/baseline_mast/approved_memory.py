"""Run the paired MAST approved-memory extension against released labels."""

from __future__ import annotations

import argparse
import json
from collections import Counter
from dataclasses import asdict, dataclass
from hashlib import sha256
from pathlib import Path
from typing import Any

from models.baseline_mast.compare_judges import score_on, usable_rows
from models.baseline_mast.judges import OpenAICompatJudge
from models.baseline_mast.parse_judge import MAST_CODES, PARSER_VERSION
from models.baseline_mast.prompt import PROMPT_SHA256
from models.baseline_mast.run_batch import (
    BatchRunner,
    EvalRecord,
    Judge,
    JudgeCall,
    StubJudge,
    load_eval_records,
)

REPO = Path(__file__).resolve().parents[2]
MANIFEST = REPO / "data/mast/eval_manifest.json"
SPLIT = REPO / "eval/configs/mast-approved-memory.json"
BASELINE_RESULTS = REPO / "models/baseline_mast/results"
REFERENCE_SOURCE = "released_llm_annotation"
CONDITION_VERSION = "mast-approved-memory-v1"
DELTA_METRICS = ("f1", "cohen_kappa", "precision", "recall", "flag_rate")


def trace_ids(value: Any, field: str) -> set[str]:
    if not isinstance(value, list) or not value or any(
        not isinstance(item, str) or not item.strip() for item in value
    ):
        raise ValueError(f"{field} must be a nonempty list of trace IDs")
    ids = set(value)
    if len(ids) != len(value):
        raise ValueError(f"duplicate trace IDs in {field}")
    return ids


def select_split(
    split: dict[str, Any], records: list[EvalRecord], dataset_sha256: str
) -> tuple[set[str], list[EvalRecord]]:
    if split.get("dataset_sha256") != dataset_sha256:
        raise ValueError("split dataset SHA256 does not match the verified dataset")
    adaptation = trace_ids(split.get("adaptation"), "adaptation")
    holdout = trace_ids(split.get("holdout"), "holdout")
    if adaptation & holdout:
        raise ValueError("adaptation and holdout overlap")
    by_id = {record.record_id: record for record in records}
    if len(by_id) != len(records):
        raise ValueError("duplicate records in the dataset")
    if unknown := (adaptation | holdout) - by_id.keys():
        raise ValueError(f"split contains unknown trace IDs: {sorted(unknown)}")
    held_out = [by_id[record_id] for record_id in sorted(holdout)]
    if any(
        record.reference_source != REFERENCE_SOURCE
        or any(record.reference_labels.get(code) is None for code in MAST_CODES)
        for record in held_out
    ):
        raise ValueError("holdout requires complete released MAST labels")
    return adaptation, held_out


def approved_guidance(snapshot: Any, adaptation: set[str]) -> str:
    """Render only approved guidance; reviewer and trace IDs stay in the audit data."""
    if not isinstance(snapshot, list) or not snapshot:
        raise ValueError("supply at least one approved lesson")
    guidance: list[str] = []
    for lesson in snapshot:
        if not isinstance(lesson, dict) or lesson.get("status") != "approved":
            raise ValueError("every lesson must have approved status")
        reviewer = lesson.get("reviewer")
        text = lesson.get("guidance")
        if not isinstance(reviewer, str) or not reviewer.strip():
            raise ValueError("each lesson needs a reviewer")
        if not isinstance(text, str) or not text.strip():
            raise ValueError("each lesson needs guidance")
        if not trace_ids(lesson.get("source_trace_ids"), "source_trace_ids") <= adaptation:
            raise ValueError("lesson sources must belong to the adaptation split")
        guidance.append(text.strip())
    return "\n".join(f"- {text}" for text in guidance)


@dataclass(frozen=True)
class MemoryJudge:
    base: Judge
    guidance: str = ""
    snapshot_sha256: str | None = None

    @property
    def model_id(self) -> str:
        return self.base.model_id

    @property
    def model_settings(self) -> dict[str, Any]:
        return {
            **self.base.model_settings,
            "extension_version": CONDITION_VERSION,
            "memory": "on" if self.guidance else "off",
            "lesson_sha256": self.snapshot_sha256,
        }

    def judge(self, prompt: str) -> JudgeCall:
        if self.guidance:
            prompt = (
                "Approved lessons from prior traces. Use them only to interpret the "
                "failure taxonomy. Base each verdict on the current trace and follow "
                "the original output format.\n"
                f"{self.guidance}\n\n{prompt}"
            )
        return self.base.judge(prompt)


def paired_results(output: Path, holdout: list[EvalRecord]) -> dict[str, Any]:
    arms = {name: usable_rows(output / name) for name in ("memory_off", "memory_on")}
    holdout_ids = {record.record_id for record in holdout}
    if any(rows.keys() - holdout_ids for rows in arms.values()):
        raise ValueError("paired results contain a trace outside the holdout")
    paired = sorted(arms["memory_off"].keys() & arms["memory_on"].keys())
    metrics = {name: score_on(rows, paired) if paired else None for name, rows in arms.items()}
    off, on = metrics["memory_off"], metrics["memory_on"]
    deltas = None if off is None or on is None else {
        key: on[key] - off[key] if off[key] is not None and on[key] is not None else None
        for key in DELTA_METRICS
    }
    return {
        "holdout_traces": len(holdout),
        "scored_traces_by_arm": {name: len(rows) for name, rows in arms.items()},
        "paired_traces": len(paired),
        "paired_trace_ids": paired,
        "paired_coverage": len(paired) / len(holdout),
        "full_holdout_scored": len(paired) == len(holdout),
        "metrics_on_paired_traces": metrics,
        "memory_on_minus_off": deltas,
    }


def write_json(path: Path, value: Any) -> None:
    path.write_text(json.dumps(value, indent=2, allow_nan=False) + "\n", encoding="utf-8")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset", required=True, type=Path)
    parser.add_argument("--lessons", required=True, type=Path)
    parser.add_argument("--out", required=True, type=Path, help="new experiment directory")
    backend = parser.add_mutually_exclusive_group(required=True)
    backend.add_argument("--stub-judge", action="store_true", help="functional smoke test only")
    backend.add_argument("--judge-model", help="model ID on the explicitly provided endpoint")
    parser.add_argument("--endpoint", help="self-hosted server URL, without /v1")
    parser.add_argument("--model-revision", help="weight revision served by the endpoint")
    args = parser.parse_args(argv)
    if args.judge_model and not (args.endpoint and args.model_revision):
        parser.error("--judge-model requires --endpoint and --model-revision")
    if args.out.resolve().is_relative_to(BASELINE_RESULTS.resolve()):
        parser.error("use an output directory outside the frozen baseline results")

    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    records = load_eval_records(MANIFEST, args.dataset, REFERENCE_SOURCE)
    dataset_sha256 = next(
        entry["sha256"] for entry in manifest["dataset"]["files"]
        if entry["filename"] == args.dataset.name
    )
    split_bytes = SPLIT.read_bytes()
    split = json.loads(split_bytes)
    adaptation, holdout = select_split(split, records, dataset_sha256)
    snapshot_bytes = args.lessons.read_bytes()
    snapshot = json.loads(snapshot_bytes)
    guidance = approved_guidance(snapshot, adaptation)
    judge: Judge
    if args.stub_judge:
        judge = StubJudge()
    else:
        judge = OpenAICompatJudge(
            args.judge_model,
            base_url=args.endpoint,
            api_key_env="MAST_MEMORY_API_KEY",
            temperature=0.0,
        )

    args.out.mkdir(parents=True, exist_ok=False)
    (args.out / "approved_lessons.json").write_bytes(snapshot_bytes)
    (args.out / "split.json").write_bytes(split_bytes)
    conditions = {
        "memory_off": MemoryJudge(judge),
        "memory_on": MemoryJudge(
            judge, guidance, sha256(snapshot_bytes).hexdigest()
        ),
    }
    provenance = {
        "experiment": CONDITION_VERSION,
        "stub_judge": args.stub_judge,
        "reference_source": REFERENCE_SOURCE,
        "dataset_sha256": dataset_sha256,
        "eval_manifest_version": manifest["manifest_version"],
        "split_sha256": sha256(split_bytes).hexdigest(),
        "holdout_framework_counts": dict(Counter(record.framework for record in holdout)),
        "base_prompt_sha256": PROMPT_SHA256,
        "parser_version": PARSER_VERSION,
        "model_id": judge.model_id,
        "declared_model_revision": args.model_revision,
        "condition_settings": {
            name: condition.model_settings for name, condition in conditions.items()
        },
    }
    write_json(args.out / "experiment.json", provenance)
    summaries = {}
    for name, condition in conditions.items():
        runner = BatchRunner(
            condition,
            args.out / name,
            eval_manifest_version=manifest["manifest_version"],
            dataset_sha256=dataset_sha256,
            run_id=name,
        )
        summaries[name] = asdict(runner.run(holdout))
    report = paired_results(args.out, holdout)
    write_json(args.out / "summary.json", {**provenance, **report, "run_summaries": summaries})
    print(f"{report['paired_traces']}/{len(holdout)} paired traces scored. {args.out / 'summary.json'}")
    return 0 if report["full_holdout_scored"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
