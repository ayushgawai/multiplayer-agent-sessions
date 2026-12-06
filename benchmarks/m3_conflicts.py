"""M3 arbitration on real merge conflicts: accept A, accept B, merge, or escalate.

Data: 136,793 merge conflicts from GitHub projects (Java, JavaScript, C#, TypeScript), each with the
resolution the developer actually committed (MergeBERT, Svyatkovskiy et al., FSE 2022). The label is
how that resolution relates to the two sides; no annotator or generator is involved.

    resolution == side A (or A minus base lines)          -> accept_a
    resolution == side B (or B minus base lines)          -> accept_b
    resolution == A then B, or B then A                   -> merge
    anything else (new code, revert to base, delete all)  -> escalate   (a person had to write it)

Split: 80/20 by merge scenario (a scenario never appears in both). Systems: last-writer-wins (always
take B, the incoming side), majority class, and a gradient-boosted classifier on 20 structural
features of the three sides. "Safe" = never silently applies a wrong resolution: a prediction below
the confidence threshold is escalated to a person instead.

    python benchmarks/m3_conflicts.py
"""
import json
import re

import numpy as np
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score

from _util import DATA, bootstrap_diff, save, split_of

LABEL = {
    "A": "accept_a", "REM-BASE-A": "accept_a", "B": "accept_b", "REM-BASE-B": "accept_b",
    "AB": "merge", "BA": "merge", "REM-BASE-AB": "merge", "REM-BASE-BA": "merge",
    "OTHER": "escalate", "BASE": "escalate", "RES_EMPTY": "escalate", "RES_FILE_EMPTY": "escalate",
}
CLASSES = ["accept_a", "accept_b", "merge", "escalate"]
LANGS = ["Java", "JavaScript", "CSharp", "TypeScript"]
CONFLICT = re.compile(r"<<<<<<<\n?(.*?)\|\|\|\|\|\|\|\n?(.*?)=======\n?(.*?)>>>>>>>", re.S)


def lines(s: str) -> list[str]:
    return [x.strip() for x in s.splitlines() if x.strip()]


def jacc(a: set, b: set) -> float:
    return len(a & b) / len(a | b) if a | b else 1.0


def features(text: str, lang: str) -> list[float] | None:
    m = CONFLICT.search(text)
    if not m:
        return None
    a, base, b = (lines(x) for x in m.groups())
    sa, sb, sbase = set(a), set(b), set(base)
    add_a, add_b = sa - sbase, sb - sbase
    del_a, del_b = sbase - sa, sbase - sb
    return [
        len(a), len(base), len(b), float(not a), float(not b), float(not base),
        float(a == base), float(b == base), float(a == b),
        jacc(sa, sb), jacc(sa, sbase), jacc(sb, sbase),
        float(sa <= sb), float(sb <= sa),
        len(add_a), len(add_b), len(del_a), len(del_b), len(add_a & add_b),
        LANGS.index(lang) if lang in LANGS else -1,
    ]


def load():
    X, y, split = [], [], []
    with (DATA / "mergebert_meta.jsonl").open() as f:
        for line in f:
            r = json.loads(line)
            meta = r["metadata"]
            fname = meta["metadata_fname"].replace("\\", "/")
            feats = features(r["text"], fname.split("/")[-2])
            if feats is None:
                continue
            X.append(feats)
            y.append(LABEL[meta["merge_primitive"]])
            split.append(split_of(fname))
    return np.array(X), np.array(y), np.array(split)


def harmful(y, p) -> float:
    """Share of conflicts where a resolution was applied automatically and it was wrong."""
    return float(np.mean([(pi != "escalate") and (pi != yi) for yi, pi in zip(y, p)]))


def report(y, p) -> dict:
    return {
        "accuracy": accuracy_score(y, p),
        "macro_f1": f1_score(y, p, labels=CLASSES, average="macro", zero_division=0),
        "per_class_f1": dict(zip(CLASSES, f1_score(y, p, labels=CLASSES, average=None, zero_division=0).round(3).tolist())),
        "harmful_auto_resolution_rate": harmful(y, p),
        "escalation_rate": float(np.mean(np.array(p) == "escalate")),
    }


def main() -> None:
    X, y, split = load()
    tr, te = split == "train", split == "test"
    clf = HistGradientBoostingClassifier(max_iter=300, learning_rate=0.1, random_state=13).fit(X[tr], y[tr])
    proba = clf.predict_proba(X[te])
    pred = clf.classes_[proba.argmax(1)]
    conf = proba.max(1)
    yt = y[te]
    systems = {
        "last_writer_wins": np.array(["accept_b"] * len(yt)),
        "majority_class": np.array([max(set(y[tr]), key=list(y[tr]).count)] * len(yt)),
        "m3_gbdt": pred,
    }
    # Safe mode: auto-apply only confident predictions, escalate the rest to a person.
    thresholds = {}
    for t in (0.5, 0.6, 0.7, 0.8, 0.9):
        p = np.where(conf >= t, pred, "escalate")
        auto = p != "escalate"
        thresholds[str(t)] = {
            **report(yt, p),
            "auto_resolved_share": float(auto.mean()),
            "auto_resolved_accuracy": float((p[auto] == yt[auto]).mean()) if auto.any() else None,
        }
    systems["m3_gbdt_safe@0.7"] = np.where(conf >= 0.7, pred, "escalate")
    correct = {k: (v == yt).astype(float).tolist() for k, v in systems.items()}
    out = {
        "task": "M3 arbitration on real merge conflicts",
        "dataset": {"name": "MergeBERT (FSE 2022), developer-committed resolutions", "source": "huggingface.co/datasets/t-shonverch/mergebert",
                    "n_total": int(len(y)), "n_train": int(tr.sum()), "n_test": int(te.sum()),
                    "split": "80/20 by merge scenario (metadata file), no scenario in both",
                    "label_distribution_test": {c: int((yt == c).sum()) for c in CLASSES},
                    "languages": LANGS},
        "systems": {k: report(yt, v) for k, v in systems.items()},
        "confusion_m3_gbdt": {"labels": CLASSES, "matrix": confusion_matrix(yt, pred, labels=CLASSES).tolist()},
        "safe_mode_thresholds": thresholds,
        "accuracy_gain_vs_lww": bootstrap_diff(correct["last_writer_wins"], correct["m3_gbdt"]),
    }
    path = save("m3_conflicts", out)
    print(json.dumps({k: out[k] for k in ("dataset", "systems", "accuracy_gain_vs_lww")}, indent=2))
    print("safe mode:", json.dumps({t: {k: round(v, 3) for k, v in d.items() if k in ("auto_resolved_share", "auto_resolved_accuracy", "harmful_auto_resolution_rate")} for t, d in thresholds.items()}))
    print("wrote", path)


if __name__ == "__main__":
    main()
