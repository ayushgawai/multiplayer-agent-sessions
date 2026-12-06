"""Export m1-b (ModernBERT) outputs on the QMSum test split for the demo (GPU host).

One JSONL row per test query: the full m1-output-v1 catch-up and the relevance score of
every transcript span. The demo backend reads this file; it does not need a GPU.

    PYTHONPATH=. python scripts/export_m1b_outputs.py --seed 13 --out eval/results/demo/m1-b_seed13_test.jsonl
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import yaml

from eval.contracts.m1 import qmsum_row_to_m1_input
from eval.qmsum_aux_eval import REPO_ROOT, load_rows, verify_split


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seed", type=int, default=13)
    parser.add_argument("--split", default="test")
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()

    from models.m1_catchup.modernbert import Selector, fill_template

    verify_split(args.split)
    config = yaml.safe_load((REPO_ROOT / "eval" / "configs" / "m1-b.yaml").read_text(encoding="utf-8"))
    selector = Selector(config, args.seed)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    with args.out.open("w", encoding="utf-8") as handle:
        for row in load_rows(args.split):
            model_input = qmsum_row_to_m1_input(row)
            scores = selector.scores(model_input)
            output = fill_template(model_input, scores)
            handle.write(json.dumps({"id": row["id"], "output": output, "span_scores": [round(s, 4) for s in scores]}) + "\n")
    print(f"wrote {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
