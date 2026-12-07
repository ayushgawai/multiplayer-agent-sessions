"""Report contract failures in the saved QMSum test predictions without inference."""

from __future__ import annotations

import argparse
import json
from collections import defaultdict
from collections.abc import Collection, Iterator, Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from pydantic import ValidationError

from eval.contracts.m1 import M1Input, M1Output, qmsum_row_to_m1_input, validate_m1_pair
from eval.qmsum_aux_eval import REPO_ROOT, load_rows, verify_split

RESULTS_DIR = REPO_ROOT / "eval" / "results"
PREDICTIONS_DIR = RESULTS_DIR / "qmsum_aux" / "predictions"


@dataclass(frozen=True)
class RunBreakdown:
    candidate: str
    seed: int
    valid: int
    failures: dict[str, list[str]]


def failure_reason(output: object, model_input: M1Input) -> str | None:
    # The generator's parser stores unparseable generations under this sentinel.
    if isinstance(output, dict) and set(output) == {"_raw_text"}:
        return "unparseable_generation"
    try:
        validated = M1Output.model_validate(output)
    except ValidationError:
        return "invalid_schema"
    try:
        validate_m1_pair(model_input, validated)
    except ValueError as exc:
        # The pair validator exposes these reasons as ValueError messages.
        # Keep these prefixes in sync with validate_m1_pair. The reason tests
        # exercise that validator and fail if its wording changes these buckets.
        message = str(exc)
        if message.startswith("output references unknown source_event_ids:"):
            return "unknown_event_reference"
        if message.startswith("output contains duplicate claims:"):
            return "duplicate_claim"
        if message == "input and output example_id values must match":
            return "example_id_mismatch"
        return "other_pair_error"
    return None


def read_cache(path: Path, expected_ids: Collection[str]) -> Iterator[dict[str, Any]]:
    """Read saved predictions and require each expected example exactly once."""
    seen: set[str] = set()
    with path.open(encoding="utf-8") as handle:
        for line in handle:
            if not line.strip():
                continue
            row = json.loads(line)
            example_id = row["id"]
            if example_id not in expected_ids:
                raise ValueError(f"{path.name}: unexpected example ID {example_id!r}")
            if example_id in seen:
                raise ValueError(f"{path.name}: duplicate example ID {example_id!r}")
            seen.add(example_id)
            yield row
    missing = set(expected_ids) - seen
    if missing:
        raise ValueError(
            f"{path.name}: missing {len(missing)} examples, first: {min(missing)}"
        )


def analyze_cache(
    path: Path, inputs: Mapping[str, M1Input], candidate: str, seed: int
) -> RunBreakdown:
    failures: defaultdict[str, list[str]] = defaultdict(list)
    valid = 0
    for row in read_cache(path, inputs):
        example_id, output = row["id"], row["output"]
        reason = failure_reason(output, inputs[example_id])
        if reason is None:
            if output["candidate_id"] != candidate:
                raise ValueError(
                    f"{path.name}: {example_id} belongs to another candidate"
                )
            valid += 1
        else:
            failures[reason].append(example_id)
    return RunBreakdown(candidate, seed, valid, dict(failures))


def render_report(runs: Sequence[RunBreakdown], size: int, split_sha: str) -> str:
    reasons = sorted({reason for run in runs for reason in run.failures})
    columns = ["Candidate", "Seed", "Valid", "Invalid", *reasons]
    lines = [
        "# M1 contract failures on saved QMSum test predictions",
        "",
        f"Each run covers all {size} frozen QMSum test examples exactly once.",
        f"Split SHA-256 (LF-normalized): `{split_sha}`.",
        "Counts use the first contract failure per output, following the schema and pair "
        "validation order. The unparseable-generation bucket uses the generator's saved "
        "raw-text marker. The available caches cover one m1-b seed and all saved m1-c "
        "through m1-f seeds.",
        "",
        "Contract checks measure schema and reference integrity. They do not assess whether "
        "the cited text supports a claim. These auxiliary results do not select an M1 winner.",
        "",
        "Regenerate from the repository root with:",
        "",
        "```sh",
        "python -m eval.qmsum_contract_failures --out "
        "eval/results/qmsum_aux/qmsum_test_contract_failures.md",
        "```",
        "",
        "| " + " | ".join(columns) + " |",
        "| " + " | ".join(["---"] + ["---:"] * (len(columns) - 1)) + " |",
    ]
    for run in runs:
        values: list[str | int] = [run.candidate, run.seed, run.valid, size - run.valid]
        values += [len(run.failures.get(reason, [])) for reason in reasons]
        lines.append("| " + " | ".join(map(str, values)) + " |")
    lines += ["", "## Representative example IDs", ""]
    for run in runs:
        for reason, ids in sorted(run.failures.items()):
            examples = ", ".join(f"`{example_id}`" for example_id in sorted(ids)[:2])
            lines.append(f"- {run.candidate}, seed {run.seed}, {reason}: {examples}")
    return "\n".join(lines) + "\n"


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--out", type=Path, help="Write the Markdown report instead of printing it."
    )
    args = parser.parse_args(argv)
    split = verify_split("test")
    rows = load_rows("test")
    inputs = {row["id"]: qmsum_row_to_m1_input(row) for row in rows}
    if len(inputs) != len(rows) or len(inputs) != split["manifest_count"]:
        raise ValueError(
            "QMSum test IDs are not unique or do not match the manifest count"
        )
    caches = [("m1-b", 13, RESULTS_DIR / "demo" / "m1-b_seed13_test.jsonl")]
    for candidate, seeds in (
        ("m1-c", (13, 29, 47)),
        ("m1-d", (13, 29, 47)),
        ("m1-e", (0,)),
        ("m1-f", (0,)),
    ):
        caches.extend(
            (candidate, seed, PREDICTIONS_DIR / f"test_{candidate}_seed{seed}.jsonl")
            for seed in seeds
        )
    runs = [
        analyze_cache(path, inputs, candidate, seed) for candidate, seed, path in caches
    ]
    report = render_report(runs, len(inputs), split["split_sha256"])
    if args.out is None:
        print(report, end="")
    else:
        args.out.write_text(report, encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
