"""M4 routing on real model outputs: which agent (LLM) should get this task?

Data: RouterBench (Hu et al., 2024): 36,497 prompts from real benchmarks (MMLU, GSM8K, HellaSwag,
ARC, Winogrande, MBPP, ...) answered by 11 LLMs, each answer graded correct or not, with its cost.
Good routing = the answer is correct, at the lowest cost. Split: 80/20 by prompt id.

Router: one logistic regression per model predicts "this model answers correctly" from the prompt
(TF-IDF words and characters). Route to argmax  p(correct) - lambda * relative cost; lambda is chosen
on a validation slice of train that the classifiers never see. Baselines: always the strongest model, always the cheapest, random, and the oracle
(cheapest correct model; an upper bound). Costs are reported relative to the strongest model.

The pickle is read with an allow-list unpickler: only pandas/numpy reconstruction classes load.

    python benchmarks/m4_routing.py
"""
import json
import pickle

import numpy as np
from scipy.sparse import hstack
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression

from _util import DATA, bootstrap_diff, save, split_of

ALLOWED = {
    ("pandas.core.frame", "DataFrame"), ("pandas.core.internals.managers", "BlockManager"),
    ("pandas._libs.internals", "_unpickle_block"), ("pandas.core.indexes.base", "_new_Index"),
    ("pandas.core.indexes.base", "Index"), ("pandas.core.indexes.range", "RangeIndex"),
    ("numpy.core.multiarray", "_reconstruct"), ("numpy.core.numeric", "_frombuffer"),
    ("numpy", "ndarray"), ("numpy", "dtype"), ("builtins", "slice"),
}


class SafeUnpickler(pickle.Unpickler):
    def find_class(self, module, name):
        if (module, name) not in ALLOWED:
            raise pickle.UnpicklingError(f"blocked {module}.{name}")
        return super().find_class(module, name)


def main() -> None:
    with (DATA / "routerbench_0shot.pkl").open("rb") as f:
        df = SafeUnpickler(f).load()
    models = [c for c in df.columns if "|" not in c and c not in ("sample_id", "prompt", "eval_name", "oracle_model_to_route_to")]
    correct = (df[models].astype(float).values >= 0.5).astype(float)
    cost = df[[f"{m}|total_cost" for m in models]].astype(float).fillna(0).values
    split = np.array([split_of(s) for s in df["sample_id"]])
    tr, te = split == "train", split == "test"
    # lambda is tuned on a validation slice of train that the per-model classifiers never see
    val = tr & np.array([split_of("val:" + s, 15) == "test" for s in df["sample_id"]])
    fit = tr & ~val
    strongest = int(np.argmax(correct[tr].mean(0)))
    cheapest = int(np.argmin(cost[tr].mean(0)))
    rel = cost / cost[tr][:, strongest].mean()  # cost relative to the strongest model's mean cost

    text = df["prompt"].astype(str).str[:4000].values
    words = TfidfVectorizer(max_features=50000, ngram_range=(1, 2), sublinear_tf=True, min_df=2)
    chars = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), max_features=50000, sublinear_tf=True, min_df=3)
    Xtr = hstack([words.fit_transform(text[fit]), chars.fit_transform(text[fit])]).tocsr()
    Xva = hstack([words.transform(text[val]), chars.transform(text[val])]).tocsr()
    Xte = hstack([words.transform(text[te]), chars.transform(text[te])]).tocsr()
    p_va = np.zeros((val.sum(), len(models)))
    p_te = np.zeros((te.sum(), len(models)))
    for j in range(len(models)):
        clf = LogisticRegression(max_iter=1000, C=2.0).fit(Xtr, correct[fit][:, j])
        p_va[:, j], p_te[:, j] = clf.predict_proba(Xva)[:, 1], clf.predict_proba(Xte)[:, 1]

    def route(p, lam):
        return np.argmax(p - lam * rel_mean, axis=1)

    rel_mean = rel[tr].mean(0)  # expected relative cost per model (known before answering)
    lams = [0.0, 0.02, 0.05, 0.1, 0.2, 0.3, 0.5, 1.0]
    yt, ct = correct[te], rel[te]

    def evaluate(choice):
        idx = np.arange(len(choice))
        return {"accuracy": float(yt[idx, choice].mean()), "relative_cost": float(ct[idx, choice].mean())}

    curve = {str(l): evaluate(route(p_te, l)) for l in lams}
    # lambda chosen on validation: the cheapest point that keeps at least 90% of the strongest model's accuracy
    yv = correct[val]
    target = 0.9 * yv[:, strongest].mean()
    chosen = max((l for l in lams if yv[np.arange(len(yv)), route(p_va, l)].mean() >= target), default=0.0)
    router = route(p_te, chosen)
    oracle = np.where(yt.any(1), np.argmin(np.where(yt > 0, ct, np.inf), axis=1), cheapest)
    rng = np.random.default_rng(13)
    systems = {
        "always_strongest": evaluate(np.full(len(yt), strongest)),
        "always_cheapest": evaluate(np.full(len(yt), cheapest)),
        "random": evaluate(rng.integers(0, len(models), len(yt))),
        "m4_router": evaluate(router),
        "oracle_upper_bound": evaluate(oracle),
    }
    out = {
        "task": "M4 routing on real LLM outputs",
        "dataset": {"name": "RouterBench 0-shot (Hu et al., 2024)", "source": "huggingface.co/datasets/withmartian/routerbench",
                    "n_total": int(len(df)), "n_train": int(tr.sum()), "n_test": int(te.sum()), "split": "80/20 by prompt id",
                    "models": models, "benchmarks": int(df["eval_name"].nunique())},
        "strongest_model": models[strongest], "cheapest_model": models[cheapest],
        "lambda_chosen_on_validation": chosen, "operating_rule": "cheapest lambda keeping >= 90% of the strongest model accuracy on validation",
        "systems": systems,
        "router_curve_test": curve,
        "router_minus_strongest_accuracy": bootstrap_diff(yt[:, strongest].tolist(), yt[np.arange(len(yt)), router].tolist()),
        "route_share": {models[j]: float((router == j).mean()) for j in range(len(models)) if (router == j).any()},
    }
    path = save("m4_routing", out)
    print(json.dumps({k: out[k] for k in ("dataset", "strongest_model", "lambda_chosen_on_validation", "systems", "router_curve_test", "router_minus_strongest_accuracy", "route_share")}, indent=2))
    print("wrote", path)


if __name__ == "__main__":
    main()
