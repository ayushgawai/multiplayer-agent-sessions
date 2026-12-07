"""make_sample: the drawn judge sample has to be reproducible and fairly dealt.

Linear: DAT-36. Five people run five shards on five separate quotas and the results
are pooled, so the draw is the one artifact everybody depends on. If it is not
reproducible the pooled score cannot be defended, and if the shards overlap the
pooled score is silently wrong.
"""

from __future__ import annotations

from pathlib import Path

import pytest

from models.baseline_mast.make_sample import OWNERS, build, largest_remainder
from models.baseline_mast.run_batch import load_eval_records

REPO = Path(__file__).resolve().parents[3]
MANIFEST = REPO / "data/mast/eval_manifest.json"
DATASET = REPO / "data/mast/hf/MAD_full_dataset.json"

pytestmark = pytest.mark.skipif(
    not DATASET.exists(), reason="pinned MAST dataset not downloaded"
)


@pytest.fixture(scope="module")
def sample() -> dict:
    return build(2026, 100, MANIFEST, DATASET, "released_llm_annotation")


def test_apportionment_sums_to_the_requested_total() -> None:
    """Rounding each stratum independently does not: largest remainder does."""
    counts = {"a": 597, "b": 428, "c": 326, "d": 195, "e": 51, "f": 27, "g": 14}

    got = largest_remainder(counts, 100)

    assert sum(got.values()) == 100


def test_apportionment_does_not_depend_on_dict_order() -> None:
    counts = {"a": 10, "b": 10, "c": 10, "d": 10}

    forward = largest_remainder(counts, 6)
    backward = largest_remainder(dict(reversed(counts.items())), 6)

    assert forward == backward


def test_the_draw_is_reproducible(sample: dict) -> None:
    again = build(2026, 100, MANIFEST, DATASET, "released_llm_annotation")

    assert again["shards"] == sample["shards"]


def test_a_different_seed_draws_a_different_sample(sample: dict) -> None:
    other = build(7, 100, MANIFEST, DATASET, "released_llm_annotation")

    assert other["shards"] != sample["shards"]


def test_the_shards_are_disjoint_and_cover_the_sample(sample: dict) -> None:
    ids = [i for shard in sample["shards"].values() for i in shard]

    assert len(ids) == sample["size"] == 100
    assert len(set(ids)) == len(ids)


def test_every_teammate_gets_an_equal_share(sample: dict) -> None:
    sizes = {name: len(ids) for name, ids in sample["shards"].items()}

    assert set(sizes) == set(OWNERS)
    assert set(sizes.values()) == {100 // len(OWNERS)}


def test_every_drawn_record_exists_in_the_manifest(sample: dict) -> None:
    """A shard id the runner cannot resolve would silently shrink that shard."""
    known = {
        r.record_id
        for r in load_eval_records(MANIFEST, DATASET, "released_llm_annotation")
    }
    ids = {i for shard in sample["shards"].values() for i in shard}

    assert ids <= known


def test_the_draw_is_spread_across_frameworks(sample: dict) -> None:
    """Dataset order is sorted by framework, so an unstratified 100 is one framework."""
    assert len(sample["sample_by_framework"]) >= 4
    assert max(sample["sample_by_framework"].values()) < sample["size"] // 2


def test_each_shard_covers_the_common_frameworks(sample: dict) -> None:
    """A shard is meant to be a usable mini-sample, not one framework each."""
    common = {"AG2", "ChatDev", "MetaGPT", "Magentic"}

    for name in sample["shards"]:
        assert common <= set(sample["shard_by_framework"][name]), name


def test_the_sample_records_what_it_was_drawn_from(sample: dict) -> None:
    """Results from a sample must never be mistaken for a full-manifest run."""
    assert sample["seed"] == 2026
    assert sample["population"] > sample["size"]
    assert sample["reference_source"] == "released_llm_annotation"
    assert len(sample["dataset_sha256"]) == 64
