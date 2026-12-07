"""Diagnose saved, unparseable Phi-4-mini outputs on the frozen QMSum test split."""

from __future__ import annotations

import argparse
import json
from collections import Counter
from collections.abc import Collection, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Literal

from eval.qmsum_aux_eval import SEEDS, load_rows, verify_split
from eval.qmsum_contract_failures import PREDICTIONS_DIR, read_cache

Category = Literal[
    "incomplete_json", "no_json_object", "other_malformed_json", "indeterminate"
]
CATEGORIES: tuple[Category, ...] = (
    "incomplete_json",
    "no_json_object",
    "other_malformed_json",
    "indeterminate",
)


@dataclass(frozen=True)
class Failure:
    example_id: str
    category: Category
    evidence: str


@dataclass(frozen=True)
class SeedDiagnosis:
    seed: int
    failures: list[Failure]
    cache_fields: set[str]


def diagnose_text(value: object) -> tuple[Category, str]:
    """Classify the visible text without inferring how decoding stopped."""
    if not isinstance(value, str):
        return "indeterminate", "Saved raw response is not text"
    # Match parse_generation's response boundary and first-object policy.
    body = value.rsplit("</think>", 1)[-1].rstrip()
    start = body.find("{")
    if start == -1:
        return "no_json_object", "No opening brace in the response body"
    try:
        json.JSONDecoder().raw_decode(body, start)
    except json.JSONDecodeError as exc:
        if exc.msg == "Unterminated string starting at":
            return "incomplete_json", "Ends inside a JSON string"
        if exc.pos == len(body):
            return "incomplete_json", "Parser expected more JSON at end of response"
        return "other_malformed_json", exc.msg
    return "indeterminate", "First JSON object parses despite the saved failure marker"


def diagnose_cache(
    path: Path, expected_ids: Collection[str], seed: int
) -> SeedDiagnosis:
    failures = []
    cache_fields: set[str] = set()
    for row in read_cache(path, expected_ids):
        cache_fields.update(row)
        output = row["output"]
        if isinstance(output, dict) and set(output) == {"_raw_text"}:
            category, evidence = diagnose_text(output["_raw_text"])
            failures.append(Failure(row["id"], category, evidence))
    return SeedDiagnosis(
        seed, sorted(failures, key=lambda failure: failure.example_id), cache_fields
    )


def render_report(runs: Sequence[SeedDiagnosis], size: int, split_sha: str) -> str:
    counts = [Counter(failure.category for failure in run.failures) for run in runs]
    totals = sum(counts, Counter())
    fields = sorted({field for run in runs for field in run.cache_fields})
    lines = [
        "# DAT-132: Diagnose saved Phi-4-mini QLoRA generations",
        "",
        f"Each seed covers all {size} examples from the frozen QMSum test split.",
        f"Split SHA-256 (LF-normalized): `{split_sha}`.",
        "The analysis includes only outputs saved with the raw-text failure marker.",
        "",
        "| Seed | Unparseable | Incomplete JSON | No JSON object | Other malformed | Indeterminate |",
        "| --- | ---: | ---: | ---: | ---: | ---: |",
    ]
    for run, count in zip(runs, counts, strict=True):
        lines.append(
            "| "
            + " | ".join(
                map(str, [run.seed, len(run.failures), *(count[c] for c in CATEGORIES)])
            )
            + " |"
        )
    lines.append(
        "| Total | "
        + " | ".join(map(str, [totals.total(), *(totals[c] for c in CATEGORIES)]))
        + " |"
    )
    lines += ["", "## What the saved responses establish", ""]
    evidence = Counter(failure.evidence for run in runs for failure in run.failures)
    lines += [f"- {reason}: {count}" for reason, count in sorted(evidence.items())]
    lines.extend(
        [
            "",
            "The labels describe where JSON decoding failed. Incomplete JSON can result from a "
            "token limit or an early end-of-sequence.",
            "Observed prediction record fields: "
            + ", ".join(f"`{field}`" for field in fields)
            + ".",
            "These caches lack per-example generated-token counts and finish reasons, so the number "
            "of confirmed token-limit stops is unknown. Batch size and latency cannot establish "
            "why an individual response ended.",
            "The QLoRA runner sets a 768-token generation cap and decodes batched outputs with "
            "special tokens skipped. The decoded text therefore does not expose the EOS token.",
            "",
            "**Next step:** On the validation split, record each example's generated-token count "
            "excluding batch padding, configured token limit, and whether generation ended on EOS "
            "or reached the limit. When those signals are inconclusive, record an unknown stop. "
            "Use those measurements to decide whether increasing the output budget is warranted.",
            "Keep the published test results and scoring protocol frozen.",
            "",
            "## Example IDs",
            "",
            "| Seed | QMSum example | Category | Evidence |",
            "| --- | --- | --- | --- |",
        ]
    )
    for run in runs:
        lines.extend(
            f"| {run.seed} | `{f.example_id}` | `{f.category}` | {f.evidence} |"
            for f in run.failures
        )
    lines += [
        "",
        "Regenerate from the repository root:",
        "",
        "```sh",
        "python -m eval.qmsum_generation_diagnostics "
        "--out eval/results/qmsum_aux/qmsum_test_m1-c_generation_diagnostics.md",
        "```",
        "",
    ]
    return "\n".join(lines)


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, help="Write Markdown to this path.")
    args = parser.parse_args(argv)
    split = verify_split("test")
    rows = load_rows("test")
    ids = {row["id"] for row in rows}
    if len(ids) != len(rows) or len(ids) != split["manifest_count"]:
        raise ValueError(
            "QMSum test IDs are not unique or do not match the manifest count"
        )
    runs = [
        diagnose_cache(PREDICTIONS_DIR / f"test_m1-c_seed{seed}.jsonl", ids, seed)
        for seed in SEEDS
    ]
    report = render_report(runs, len(ids), split["split_sha256"])
    if args.out is None:
        print(report, end="")
    else:
        args.out.write_text(report, encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
