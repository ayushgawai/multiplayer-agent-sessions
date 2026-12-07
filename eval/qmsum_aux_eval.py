"""Auxiliary QMSum test evaluation for M1 candidates (m1-a BM25, m1-b ModernBERT, Lead-3).

ADR-005 selects the M1 winner on the annotated session split (``session_test``). QMSum has no
critical facts, status labels or human edits, so it cannot run the full selection contract.
This script reports what QMSum *can* measure, on the frozen ``m1_v1`` test split:

* **Selection view.** Each candidate scores every transcript span for the query; the top
  ``TOP_K`` spans, in transcript order, form an extractive summary. ``TOP_K = 3`` was fixed
  before any test result (3 spans ~ 53 words; QMSum references average ~65 words).
* **Contract view.** The candidate's full ``m1-output-v1`` output, validated with
  ``validate_m1_pair`` and projected to scoring text per ADR-004 (category order, item text,
  newline separated).

Metrics: ROUGE-1/2/L (ADR-004, ``eval.metrics.summarization``), BERTScore-F1 with the pinned
ADR-005 settings, schema-valid rate, latency p50/p95, peak VRAM. m1-b reports each seed and the
mean; a paired bootstrap over test examples gives a 95% CI for m1-b minus m1-a ROUGE-L.

Usage (GPU host, after ``python -m models.m1_catchup.candidates train --candidate m1-b``):

    python -m eval.qmsum_aux_eval --out eval/results/qmsum_aux
"""

from __future__ import annotations

import argparse
import hashlib
import json
import random
import statistics
import subprocess
import time
from collections.abc import Callable, Sequence
from pathlib import Path
from typing import Any

import yaml

from eval.contracts.m1 import M1_CATEGORIES, M1Input, qmsum_row_to_m1_input
from eval.metrics.summarization import compute_rouge_metrics

REPO_ROOT = Path(__file__).resolve().parents[1]
SPLIT_DIR = REPO_ROOT / "data" / "splits" / "m1_v1"
TOP_K = 3
SEEDS = (13, 29, 47)
BOOTSTRAP_SAMPLES = 2000
GEN_BATCH = 8  # generator rows per generate() call
BERTSCORE_MODEL = "FacebookAI/roberta-large"
BERTSCORE = {
    "model_type": BERTSCORE_MODEL,
    # Contract revision. bert-score 0.3.13 has no revision argument; the run records the
    # snapshot it actually loaded (``loaded_bertscore_snapshot``) so the two can be compared.
    "contract_revision": "722cf37b1afa9454edce342e7895e588b6ff1d59",
    "num_layers": 17,
}

Scorer = Callable[[M1Input], list[float]]
Predictor = Callable[[M1Input], dict[str, Any]]


def load_rows(split: str) -> list[dict[str, Any]]:
    with (SPLIT_DIR / f"{split}.jsonl").open(encoding="utf-8") as handle:
        return [json.loads(line) for line in handle if line.strip()]


def top_k_summary(model_input: M1Input, scores: Sequence[float], k: int = TOP_K) -> str:
    """The k highest-scoring spans (ties: earlier span first), joined in transcript order."""

    ranked = sorted(range(len(scores)), key=lambda i: (-scores[i], i))[:k]
    return "\n".join(" ".join(model_input.events[i].text.split()) for i in sorted(ranked))


def project_output(output: dict[str, Any]) -> str:
    """ADR-004 item 10: fixed category order, item text only, newline separated."""

    return "\n".join(
        " ".join(item["text"].split()) for category in M1_CATEGORIES for item in output.get(category, [])
    )


def lead_scores(model_input: M1Input) -> list[float]:
    return [-float(i) for i in range(len(model_input.events))]


def bm25_scores(model_input: M1Input) -> list[float]:
    from models.m1_catchup import bm25

    index = bm25.BM25Index([bm25.tokenize(event.text) for event in model_input.events])
    return list(index.scores(bm25.tokenize(model_input.query)))


def bertscore_f1(predictions: Sequence[str], references: Sequence[str]) -> tuple[float, list[float]]:
    from bert_score import BERTScorer  # type: ignore[import-untyped]

    scorer = BERTScorer(
        model_type=BERTSCORE["model_type"],
        num_layers=BERTSCORE["num_layers"],
        idf=False,
        rescale_with_baseline=False,
        lang="en",
    )
    # An empty candidate scores 0. bert-score 0.3.13 crashes on empty text under transformers 5.
    keep = [i for i, p in enumerate(predictions) if p.strip()]
    values = [0.0] * len(predictions)
    if keep:
        _, _, f1 = scorer.score([predictions[i] for i in keep], [references[i] for i in keep])
        for i, v in zip(keep, f1.tolist(), strict=True):
            values[i] = float(v)
    return statistics.fmean(values), values


def paired_bootstrap(a: Sequence[float], b: Sequence[float], seed: int = 13) -> dict[str, float]:
    """95% CI of mean(b - a) by resampling examples with replacement."""

    rng = random.Random(seed)
    diffs = [y - x for x, y in zip(a, b, strict=True)]
    n = len(diffs)
    means = sorted(statistics.fmean(diffs[rng.randrange(n)] for _ in range(n)) for _ in range(BOOTSTRAP_SAMPLES))
    return {
        "mean_diff": statistics.fmean(diffs),
        "ci95_low": means[int(0.025 * BOOTSTRAP_SAMPLES)],
        "ci95_high": means[int(0.975 * BOOTSTRAP_SAMPLES) - 1],
        "share_resamples_above_zero": sum(m > 0 for m in means) / BOOTSTRAP_SAMPLES,
    }


def evaluate(
    name: str,
    rows: Sequence[dict[str, Any]],
    scorer: Scorer,
    predictor: Predictor | None,
) -> dict[str, Any]:
    """Run one candidate (one seed) over the rows and score both views."""

    from models.m1_catchup.candidates import validation_error

    try:
        import torch

        cuda = torch.cuda.is_available()
        if cuda:
            torch.cuda.reset_peak_memory_stats()
    except ImportError:
        cuda = False
    selection, contract_texts, latencies, errors = [], [], [], []
    for row in rows:
        model_input = qmsum_row_to_m1_input(row)
        started = time.perf_counter()
        scores = scorer(model_input)
        latencies.append((time.perf_counter() - started) * 1000)
        selection.append(top_k_summary(model_input, scores))
        if predictor is not None:
            output = predictor(model_input)
            errors.append(validation_error(output, model_input))
            contract_texts.append(project_output(output))
    references = [row["reference_summary"] for row in rows]
    rouge = compute_rouge_metrics(selection, references)
    bs_mean, bs_values = bertscore_f1(selection, references)
    quantiles = statistics.quantiles(latencies, n=100)
    result: dict[str, Any] = {
        "candidate": name,
        "n_examples": len(rows),
        "selection": {
            "rouge_1": rouge["rouge_1"],
            "rouge_2": rouge["rouge_2"],
            "rouge_l": rouge["rouge_l"],
            "bertscore_f1": bs_mean,
            "per_example_rouge_1": [s["rouge_1"]["f1"] for s in rouge["per_sample"]],
            "per_example_rouge_2": [s["rouge_2"]["f1"] for s in rouge["per_sample"]],
            "per_example_rouge_l": [s["rouge_l"]["f1"] for s in rouge["per_sample"]],
            "per_example_bertscore_f1": bs_values,
        },
        "latency_p50_ms": quantiles[49],
        "latency_p95_ms": quantiles[94],
        "peak_vram_mb": (torch.cuda.max_memory_allocated() / 2**20) if cuda else 0.0,
    }
    if predictor is not None:
        contract_rouge = compute_rouge_metrics(contract_texts, references)
        result["contract"] = {
            "schema_valid_rate": sum(e is None for e in errors) / len(errors),
            "rouge_l": contract_rouge["rouge_l"],
            "first_errors": [e for e in errors if e][:3],
        }
    return result


def lf_sha256(path: Path) -> str:
    """SHA-256 of the file with CRLF normalized to LF (Windows checkouts convert line endings)."""

    return hashlib.sha256(path.read_bytes().replace(b"\r\n", b"\n")).hexdigest()


def verify_split(split: str) -> dict[str, Any]:
    """Fail closed unless the split file matches its MANIFEST.json entry."""

    entry = json.loads((SPLIT_DIR / "MANIFEST.json").read_text(encoding="utf-8"))["splits"][split]
    actual = lf_sha256(SPLIT_DIR / f"{split}.jsonl")
    if actual != entry["sha256"]:
        raise SystemExit(f"{split}.jsonl sha256 {actual} does not match MANIFEST.json {entry['sha256']}")
    return {"split_sha256": actual, "manifest_count": entry["count"]}


def provenance() -> dict[str, Any]:
    manifest = SPLIT_DIR / "MANIFEST.json"
    sha = subprocess.run(["git", "rev-parse", "HEAD"], cwd=REPO_ROOT, capture_output=True, text=True).stdout.strip()
    dirty = subprocess.run(
        ["git", "status", "--porcelain", "--untracked-files=no"], cwd=REPO_ROOT, capture_output=True, text=True
    ).stdout.strip()
    return {
        "git_sha": sha,
        "git_tracked_changes": bool(dirty),
        "dataset": "data/splits/m1_v1/test.jsonl",
        "dataset_manifest_sha256": lf_sha256(manifest),
        "top_k": TOP_K,
        "bertscore": BERTSCORE,
        "loaded_bertscore_snapshot": loaded_snapshot(BERTSCORE_MODEL),
        "rouge": "ADR-004 m1_rouge_macro_v1",
        "protocol": "qmsum_auxiliary (not the ADR-005 session_test selection run)",
    }


def loaded_snapshot(repo: str) -> str | None:
    """Commit hash of the locally cached Hugging Face snapshot of ``repo``, if any."""

    try:
        from huggingface_hub import scan_cache_dir

        for cached in scan_cache_dir().repos:
            if cached.repo_id == repo:
                return ",".join(sorted(rev.commit_hash for rev in cached.revisions))
    except Exception:  # noqa: BLE001 - provenance is best effort
        return None
    return None


def strip_per_example(result: dict[str, Any]) -> dict[str, Any]:
    out = json.loads(json.dumps(result))
    for key in [k for k in out["selection"] if k.startswith("per_example_")]:
        out["selection"].pop(key)
    return out


def markdown_table(summary: dict[str, Any]) -> str:
    lines = [
        "| Candidate | ROUGE-1 | ROUGE-2 | ROUGE-L | BERTScore-F1 | Contract valid | Latency p95 (ms) |",
        "|---|---|---|---|---|---|---|",
    ]
    for row in summary["table"]:
        lines.append(
            f"| {row['candidate']} | {row['rouge_1']:.2f} | {row['rouge_2']:.2f} | {row['rouge_l']:.2f} | "
            f"{row['bertscore_f1']:.4f} | {row['schema_valid_rate']} | {row['latency_p95_ms']:.1f} |"
        )
    return "\n".join(lines) + "\n"


def safe_projection(output: dict[str, Any]) -> str:
    """ADR-004 projection that tolerates malformed generator items (they contribute no text)."""

    lines: list[str] = []
    for category in M1_CATEGORIES:
        items = output.get(category)
        if isinstance(items, list):
            lines.extend(
                " ".join(item["text"].split())
                for item in items
                if isinstance(item, dict) and isinstance(item.get("text"), str)
            )
    return "\n".join(lines)


def evaluate_contract(
    name: str, rows: Sequence[dict[str, Any]], predictor: Predictor | None, cache: Path | None = None
) -> dict[str, Any]:
    """Contract view only, for generators. Strict: an invalid output scores as empty text.

    Each output is appended to ``cache`` (JSONL) as it is generated; a rerun reuses cached rows,
    so a crash during scoring never costs the generation again. ``predictor`` may be None only
    when the cache already covers every row.
    """

    from models.m1_catchup.candidates import validation_error

    import torch

    cuda = torch.cuda.is_available()  # scoring from a full cache also runs on a CPU-only machine
    if cuda:
        torch.cuda.reset_peak_memory_stats()
    cached: dict[str, dict[str, Any]] = {}
    if cache is not None and cache.exists():
        for line in cache.read_text(encoding="utf-8").splitlines():
            if line.strip():
                record = json.loads(line)
                cached[record["id"]] = record
    batch = getattr(getattr(predictor, "__self__", None), "predict_batch", None)
    if batch is not None and cache is not None:
        # Generate the uncached rows in batches; latency is the batch time divided by its size.
        pending = [r for r in rows if r["id"] not in cached]
        for start in range(0, len(pending), GEN_BATCH):
            chunk = pending[start : start + GEN_BATCH]
            started = time.perf_counter()
            outputs = batch([qmsum_row_to_m1_input(r) for r in chunk])
            latency = (time.perf_counter() - started) * 1000 / len(chunk)
            with cache.open("a", encoding="utf-8") as handle:
                for r, output in zip(chunk, outputs, strict=True):
                    record = {"id": r["id"], "output": output, "latency_ms": latency, "batch": len(chunk)}
                    cached[r["id"]] = record
                    handle.write(json.dumps(record) + "\n")
    strict, lenient, latencies, errors = [], [], [], []
    for row in rows:
        model_input = qmsum_row_to_m1_input(row)
        if row["id"] in cached:
            output, latency = cached[row["id"]]["output"], cached[row["id"]]["latency_ms"]
        else:
            if predictor is None:
                raise RuntimeError(f"{name}: no cached output for {row['id']} and no predictor")
            started = time.perf_counter()
            output = predictor(model_input)
            latency = (time.perf_counter() - started) * 1000
            if cache is not None:
                with cache.open("a", encoding="utf-8") as handle:
                    handle.write(json.dumps({"id": row["id"], "output": output, "latency_ms": latency}) + "\n")
        latencies.append(latency)
        error = validation_error(output, model_input)
        errors.append(error)
        lenient.append(safe_projection(output))
        strict.append("" if error else lenient[-1])
    references = [row["reference_summary"] for row in rows]
    rouge = compute_rouge_metrics(strict, references)
    bs_mean, bs_values = bertscore_f1(strict, references)
    quantiles = statistics.quantiles(latencies, n=100)
    return {
        "candidate": name,
        "n_examples": len(rows),
        "contract": {
            "rouge_1": rouge["rouge_1"],
            "rouge_2": rouge["rouge_2"],
            "rouge_l": rouge["rouge_l"],
            "bertscore_f1": bs_mean,
            "rouge_l_lenient": compute_rouge_metrics(lenient, references)["rouge_l"],
            "schema_valid_rate": sum(e is None for e in errors) / len(errors),
            "first_errors": [e[:200] for e in errors if e][:5],
            "per_example_rouge_1": [x["rouge_1"]["f1"] for x in rouge["per_sample"]],
            "per_example_rouge_2": [x["rouge_2"]["f1"] for x in rouge["per_sample"]],
            "per_example_rouge_l": [x["rouge_l"]["f1"] for x in rouge["per_sample"]],
            "per_example_bertscore_f1": bs_values,
            "per_example_valid": [e is None for e in errors],
            "per_example_rouge_1_lenient": [x["rouge_1"]["f1"] for x in compute_rouge_metrics(lenient, references)["per_sample"]],
        },
        "latency_p50_ms": quantiles[49],
        "latency_p95_ms": quantiles[94],
        "peak_vram_mb": torch.cuda.max_memory_allocated() / 2**20 if cuda else None,
    }


def generator_main(args: argparse.Namespace, rows: list[dict[str, Any]], split_check: dict[str, Any]) -> int:
    """Contract-view run: m1-a BM25 against a QLoRA generator (m1-c or m1-d), every seed."""

    from models.m1_catchup import bm25
    from models.m1_catchup.qlora import Generator

    config = yaml.safe_load((REPO_ROOT / "eval" / "configs" / f"{args.generator}.yaml").read_text(encoding="utf-8"))
    cache_dir = args.out / "predictions"
    cache_dir.mkdir(parents=True, exist_ok=True)
    runs = [evaluate_contract("m1-a (BM25)", rows, bm25.predict)]
    for seed in (int(s) for s in args.seeds.split(",")):
        cache = cache_dir / f"{args.split}_{args.generator}_seed{seed}.jsonl"
        done = len(cache.read_text(encoding="utf-8").splitlines()) if cache.exists() else 0
        generator = Generator(config, seed) if done < len(rows) else None
        result = evaluate_contract(f"{args.generator} seed {seed}", rows, generator.predict if generator else None, cache)
        result["checkpoint"] = f"checkpoints/{args.generator}/seed-{seed}"
        runs.append(result)
        del generator
    metrics = ("rouge_1", "rouge_2", "rouge_l", "bertscore_f1")
    gen = runs[1:]
    seed_mean = {
        m: [statistics.fmean(v) for v in zip(*(r["contract"][f"per_example_{m}"] for r in gen))] for m in metrics
    }
    comparisons = {
        f"{args.generator}_minus_m1-a_{m}": paired_bootstrap(runs[0]["contract"][f"per_example_{m}"], seed_mean[m])
        for m in metrics
    }
    # Same queries, valid generator outputs only: separates "is the text good" from "is it valid".
    for run in gen:
        ok = [i for i, v in enumerate(run["contract"]["per_example_valid"]) if v]
        run["valid_subset"] = {
            "n": len(ok),
            **{
                who: {m: statistics.fmean(r["contract"][f"per_example_{m}"][i] for i in ok) for m in metrics}
                for who, r in ((args.generator, run), ("m1-a", runs[0]))
            },
        } if ok else None
    table = [
        {"candidate": r["candidate"], **{m: r["contract"][m] for m in metrics},
         "schema_valid_rate": r["contract"]["schema_valid_rate"], "latency_p95_ms": r["latency_p95_ms"]}
        for r in runs
    ]
    table.append(
        {"candidate": f"{args.generator} mean of {len(gen)} seeds",
         **{m: statistics.fmean(r["contract"][m] for r in gen) for m in metrics},
         "schema_valid_rate": statistics.fmean(r["contract"]["schema_valid_rate"] for r in gen),
         "latency_p95_ms": statistics.fmean(r["latency_p95_ms"] for r in gen)}
    )
    for run in runs:
        for key in [k for k in run["contract"] if k.startswith("per_example_")]:
            run.setdefault("per_example", {})[key] = run["contract"].pop(key)
    summary = {
        "provenance": provenance(),
        "view": "contract (strict: invalid output scores as empty text)",
        "split": args.split,
        "split_verified_against_manifest": split_check,
        "n_examples": len(rows),
        "table": table,
        "paired_bootstrap": comparisons,
        "runs": [{k: v for k, v in r.items() if k != "per_example"} for r in runs],
    }
    stem = args.out / f"qmsum_{args.split}_{args.generator}"
    Path(f"{stem}_summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    Path(f"{stem}_per_example.json").write_text(
        json.dumps({"example_ids": [row["id"] for row in rows], "runs": {r["candidate"]: r["per_example"] for r in runs}}),
        encoding="utf-8",
    )
    Path(f"{stem}_table.md").write_text(markdown_table(summary), encoding="utf-8")
    print(markdown_table(summary))
    print(json.dumps(comparisons, indent=2))
    return 0


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--split", default="test", choices=["val", "test"])
    parser.add_argument("--seeds", default=",".join(map(str, SEEDS)))
    parser.add_argument("--max-examples", type=int, help="debug only; omit for the reported run")
    parser.add_argument("--skip-m1b", action="store_true")
    parser.add_argument("--generator", choices=["m1-c", "m1-d", "m1-e", "m1-f"], help="contract-view run for a generator (m1-e/m1-f: generate first with benchmarks/m1_rag.py)")
    parser.add_argument("--out", type=Path, default=REPO_ROOT / "eval" / "results" / "qmsum_aux")
    args = parser.parse_args(argv)

    split_check = verify_split(args.split)
    rows = load_rows(args.split)[: args.max_examples]
    args.out.mkdir(parents=True, exist_ok=True)
    if args.generator:
        return generator_main(args, rows, split_check)
    from models.m1_catchup import bm25

    runs = [
        evaluate("lead-3", rows, lead_scores, None),
        evaluate("m1-a (BM25)", rows, bm25_scores, bm25.predict),
    ]
    if not args.skip_m1b:
        from models.m1_catchup.modernbert import Selector

        config = yaml.safe_load((REPO_ROOT / "eval" / "configs" / "m1-b.yaml").read_text(encoding="utf-8"))
        for seed in (int(s) for s in args.seeds.split(",")):
            selector = Selector(config, seed)
            result = evaluate(f"m1-b (ModernBERT) seed {seed}", rows, selector.scores, selector.predict)
            result["checkpoint"] = selector.step_dir.as_posix()
            runs.append(result)
            del selector

    table = []
    for run in runs:
        table.append(
            {
                "candidate": run["candidate"],
                **{k: run["selection"][k] for k in ("rouge_1", "rouge_2", "rouge_l", "bertscore_f1")},
                "schema_valid_rate": run.get("contract", {}).get("schema_valid_rate", "n/a"),
                "latency_p95_ms": run["latency_p95_ms"],
            }
        )
    m1b = [r for r in runs if r["candidate"].startswith("m1-b")]
    comparisons: dict[str, Any] = {}
    if m1b:
        mean_row: dict[str, Any] = {"candidate": f"m1-b (ModernBERT) mean of {len(m1b)} seeds"}
        for key in ("rouge_1", "rouge_2", "rouge_l", "bertscore_f1"):
            values = [r["selection"][key] for r in m1b]
            mean_row[key] = statistics.fmean(values)
            mean_row[f"{key}_seed_sd"] = statistics.pstdev(values)
        mean_row["schema_valid_rate"] = statistics.fmean(r["contract"]["schema_valid_rate"] for r in m1b)
        mean_row["latency_p95_ms"] = statistics.fmean(r["latency_p95_ms"] for r in m1b)
        table.append(mean_row)
        bm25_run = runs[1]["selection"]
        for metric in ("rouge_1", "rouge_2", "rouge_l", "bertscore_f1"):
            key = f"per_example_{metric}"
            seed_mean = [statistics.fmean(vals) for vals in zip(*(r["selection"][key] for r in m1b))]
            comparisons[f"m1-b_minus_m1-a_{metric}"] = paired_bootstrap(bm25_run[key], seed_mean)

    summary = {
        "provenance": provenance(),
        "split": args.split,
        "split_verified_against_manifest": split_check,
        "n_examples": len(rows),
        "table": table,
        "paired_bootstrap": comparisons,
        "runs": [strip_per_example(r) for r in runs],
    }
    (args.out / f"qmsum_{args.split}_summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    (args.out / f"qmsum_{args.split}_per_example.json").write_text(
        json.dumps(
            {
                "example_ids": [row["id"] for row in rows],
                "runs": {
                    r["candidate"]: {k: v for k, v in r["selection"].items() if k.startswith("per_example_")}
                    for r in runs
                },
            }
        ),
        encoding="utf-8",
    )
    (args.out / f"qmsum_{args.split}_table.md").write_text(markdown_table(summary), encoding="utf-8")
    print(markdown_table(summary))
    print(json.dumps(comparisons, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
