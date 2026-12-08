"""Draw the shared 100-trace judge sample and split it into one shard per teammate.

Why a sample at all: the frozen manifest is 1,638 traces and no judge we can reach will
run it. `--limit N` is not an answer, because it takes the first N in dataset order, and
dataset order is sorted by framework: the first hundred records are all ChatDev.

Why stratified: trace length is confounded with almost everything that matters. Traces
under 32k tokens have a 16.4% positive-label rate and are AG2 and MetaGPT; traces over
32k have a 34.9% rate and are ChatDev and Magentic. Any sample that is not drawn by
framework measures the frameworks it happened to catch, not the taxonomy.

Why shards: five people with five separate free-tier quotas (or five cheap pods) can
cover the sample in parallel, then the per-shard result directories are scored together.
Shards are disjoint and each is dealt round-robin from the stratified draw, so a single
shard is itself a reasonable mini-sample rather than one framework each.

    python -m models.baseline_mast.make_sample --out models/baseline_mast/samples/judge100.json
"""

from __future__ import annotations

import argparse
import hashlib
import json
import random
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

from models.baseline_mast.run_batch import load_eval_records

REPO = Path(__file__).resolve().parents[2]

# Keyed by the short name used on the command line; the value is how the person is
# named in Linear, so a shard can be traced back to who agreed to run it.
OWNERS: dict[str, str] = {
    "shriram": "Shriram Dundigalla",
    "ayush": "Ayush Gawai",
    "naman": "Naman Vipul Chheda",
    "manav": "Manav Patel",
    "pramod": "Pramod Satya Dindukurthi",
}

# Edges in approximate prompt tokens at 3.6 chars per token. The bands are the
# context sizes a judge is actually bought at, not equal-width quantiles, and
# the reference positive rate climbs across them (0.156, 0.335, 0.250, 0.448),
# so which band a trace lands in is itself predictive.
LENGTH_BANDS: tuple[tuple[int, str], ...] = (
    (8_000, "<8k"),
    (32_000, "8-32k"),
    (128_000, "32-128k"),
    (2**62, ">128k"),
)
CHARS_PER_TOKEN: float = 3.6


def length_band(trajectory: str) -> str:
    tokens = len(trajectory) / CHARS_PER_TOKEN
    return next(name for edge, name in LENGTH_BANDS if tokens < edge)


def largest_remainder(counts: dict[str, int], total: int) -> dict[str, int]:
    """Apportion `total` across strata in proportion to `counts`.

    Plain rounding does not sum to the target. Largest remainder does, and it is the
    standard apportionment rule, so the draw size is exactly what was asked for.
    """
    population = sum(counts.values())
    exact = {k: total * n / population for k, n in counts.items()}
    floors = {k: int(v) for k, v in exact.items()}
    short = total - sum(floors.values())
    # Ties broken by stratum name so the result does not depend on dict ordering.
    order = sorted(exact, key=lambda k: (-(exact[k] - floors[k]), k))
    for k in order[:short]:
        floors[k] += 1
    return floors


def apportion_with_minimums(
    counts: dict, total: int, minimums: dict
) -> dict:
    """Apportion `total` in proportion to `counts`, never below `minimums`.

    Extending an existing sample can leave a stratum holding more than its share
    of the larger draw: a cell of 3 traces that got one at n=100 is owed none at
    n=300. Dropping it would throw away a judged trace and break the superset, so
    the cell is pinned at what it already holds and the rest is re-apportioned
    around it, which keeps the draw at exactly `total`.
    """
    pinned: dict = {}
    while True:
        free = {k: v for k, v in counts.items() if k not in pinned}
        budget = total - sum(pinned.values())
        shares = largest_remainder(free, budget) if free and budget > 0 else dict.fromkeys(free, 0)
        over = {k: minimums[k] for k in free if minimums.get(k, 0) > shares.get(k, 0)}
        if not over:
            return {**pinned, **shares}
        pinned.update(over)


def build(
    seed: int,
    size: int,
    manifest: Path,
    dataset: Path,
    reference: str,
    stratify: str = "framework",
    base: dict | None = None,
) -> dict:
    records = load_eval_records(manifest, dataset, reference)
    by_length = stratify == "framework+length"
    band_of = {r.record_id: length_band(r.trajectory) for r in records}

    def stratum(record) -> tuple[str, ...]:
        return (
            (record.framework, band_of[record.record_id])
            if by_length
            else (record.framework,)
        )

    by_stratum: dict[tuple[str, ...], list] = defaultdict(list)
    for r in records:
        by_stratum[stratum(r)].append(r)
    # Sort inside each stratum so the draw depends on the seed alone, never on the
    # order the dataset happened to be written in.
    for rs in by_stratum.values():
        rs.sort(key=lambda r: r.record_id)

    # Traces already judged under the base sample are kept, so the larger draw is a
    # strict superset and only its new traces cost judge time.
    carried: set[str] = (
        {i for ids in base["shards"].values() for i in ids} if base else set()
    )
    population = {k: len(v) for k, v in by_stratum.items()}
    held = {
        k: sum(1 for r in v if r.record_id in carried) for k, v in by_stratum.items()
    }
    targets = (
        apportion_with_minimums(population, size, held)
        if carried
        else largest_remainder(population, size)
    )

    rng = random.Random(seed)
    drawn: list = []
    for key in sorted(by_stratum):
        pool = by_stratum[key]
        keep = [r for r in pool if r.record_id in carried]
        rest = [r for r in pool if r.record_id not in carried]
        k = min(targets[key], len(pool)) - len(keep)
        drawn += keep + (rng.sample(rest, k) if k > 0 else [])

    # Deal round-robin with a cursor that carries across strata, so the rare
    # strata do not all land on whoever happens to be first. Traces carried over
    # from the base sample keep the owner they were already dealt to.
    names = list(OWNERS)
    shards: dict[str, list[str]] = {n: [] for n in names}
    owner_of = (
        {i: n for n, ids in base["shards"].items() for i in ids} if base else {}
    )
    fresh = [r for r in drawn if r.record_id not in owner_of]
    for r in drawn:
        if r.record_id in owner_of:
            shards[owner_of[r.record_id]].append(r.record_id)
    for i, record in enumerate(fresh):
        shards[names[i % len(names)]].append(record.record_id)
    for ids in shards.values():
        ids.sort()

    framework_of = {r.record_id: r.framework for r in drawn}
    extra = (
        {
            "stratified_by": "framework+length_band",
            "length_bands": [n for _, n in LENGTH_BANDS],
            "length_band_chars_per_token": CHARS_PER_TOKEN,
            "sample_by_length_band": dict(
                sorted(Counter(band_of[r.record_id] for r in drawn).items())
            ),
            "population_by_length_band": dict(
                sorted(Counter(band_of[r.record_id] for r in records).items())
            ),
        }
        if by_length
        else {}
    )
    if base:
        extra |= {
            "extends": base.get("out_path", "models/baseline_mast/samples/judge100.json"),
            "extends_seed": base["seed"],
            "carried_from_base": sorted(carried),
            "new_this_draw": sorted(
                r.record_id for r in drawn if r.record_id not in carried
            ),
        }
    return {
        "sample_version": "1.0.0",
        "created_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "purpose": (
            "Shared judge sample for the MAST baseline. Stratified by "
            + ("framework and trace length" if by_length else "framework")
            + ", and split into one disjoint shard per teammate so five quotas cover "
            "it in parallel. Not the frozen manifest: results from it are a sample "
            "estimate."
        ),
        "seed": seed,
        "size": len(drawn),
        "population": len(records),
        "stratified_by": "framework",
        "eval_manifest": str(manifest.relative_to(REPO)),
        "dataset": str(dataset.relative_to(REPO)),
        "dataset_sha256": hashlib.sha256(dataset.read_bytes()).hexdigest(),
        "reference_source": reference,
        "owners": OWNERS,
        "population_by_framework": dict(
            sorted(Counter(r.framework for r in records).items())
        ),
        "sample_by_framework": dict(sorted(Counter(framework_of.values()).items())),
        "shard_by_framework": {
            name: dict(sorted(Counter(framework_of[i] for i in ids).items()))
            for name, ids in shards.items()
        },
        **extra,
        "shards": shards,
    }


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--seed", type=int, default=2026)
    p.add_argument("--size", type=int, default=100)
    p.add_argument(
        "--manifest", type=Path, default=REPO / "data/mast/eval_manifest.json"
    )
    p.add_argument(
        "--dataset", type=Path, default=REPO / "data/mast/hf/MAD_full_dataset.json"
    )
    p.add_argument("--reference", default="released_llm_annotation")
    p.add_argument(
        "--stratify", choices=("framework", "framework+length"), default="framework"
    )
    p.add_argument(
        "--extend",
        type=Path,
        help="An existing sample to grow. Its traces are all kept, so only the new "
        "ones cost judge time and earlier results stay valid.",
    )
    p.add_argument("--out", type=Path, required=True)
    a = p.parse_args(argv)

    base = None
    if a.extend:
        base = json.loads(a.extend.read_text(encoding="utf-8"))
        base["out_path"] = str(
            a.extend.resolve().relative_to(REPO)
            if a.extend.resolve().is_relative_to(REPO)
            else a.extend
        )

    sample = build(
        a.seed, a.size, a.manifest, a.dataset, a.reference, a.stratify, base
    )
    out = a.out.resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(sample, indent=2) + "\n", encoding="utf-8")

    shown = out.relative_to(REPO) if out.is_relative_to(REPO) else out
    print(f"{shown}: {sample['size']} traces, seed {sample['seed']}")
    for name, ids in sample["shards"].items():
        mix = ", ".join(
            f"{k} {v}" for k, v in sample["shard_by_framework"][name].items()
        )
        print(f"  {name:9s} {len(ids):>3}  ({mix})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
