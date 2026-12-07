"""M2 attribution on real multi-party chat: who is this message for?

Data: Ubuntu IRC (#ubuntu), reply-to links annotated by people (Kummerfeld et al., ACL 2019, CC BY 4.0).
Official splits: train (single annotation) and test (triple-annotated, adjudicated). A message's
addressee is the speaker of the earlier message it replies to; we score messages that reply to
someone else (a thread start has no addressee). Candidates are everyone who spoke in the previous
50 lines.

Systems: previous speaker (the usual default), name mention then previous speaker, and a learned
ranker (logistic regression on 12 conversation features) trained on the train split.

    python benchmarks/m2_addressee.py
"""
import json
import re

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression

from _util import DATA, bootstrap_diff, save

LINE = re.compile(r"^\[(\d\d):(\d\d)\] (?:<([^>]+)>|\* (\S+)) ?(.*)$")
WINDOW = 50


def parse(df: pd.DataFrame) -> list[dict]:
    msgs = []
    for r in df.itertuples():
        m = LINE.match(r.raw)
        if m:
            h, mi, nick, act, text = m.groups()
            msgs.append({"id": int(r.id), "t": int(h) * 60 + int(mi), "nick": nick or act, "text": text,
                         "conn": [int(c) for c in r.connections]})
    return msgs


def mentions(text: str, nick: str) -> bool:
    return re.search(r"(?<![\w-])" + re.escape(nick.lower()) + r"(?![\w-])", text.lower()) is not None


def examples(msgs: list[dict]):
    """Yield (candidates, features, gold index, previous-speaker index, mention index, has_mention)."""
    pos = {m["id"]: k for k, m in enumerate(msgs)}
    for k, m in enumerate(msgs):
        parents = [c for c in m["conn"] if c < m["id"] and c in pos]
        if not parents:
            continue
        gold = msgs[pos[max(parents)]]["nick"]
        if gold == m["nick"]:
            continue
        window = msgs[max(0, k - WINDOW):k]
        last = {}  # nick -> index in window of their last line
        for j, w in enumerate(window):
            last[w["nick"]] = j
        cands = [n for n in last if n != m["nick"]]
        if gold not in cands:
            continue
        recency = sorted(cands, key=lambda n: -last[n])
        my_prev = next((w for w in reversed(window) if w["nick"] == m["nick"]), None)
        words = set(m["text"].lower().split())
        feats = []
        for n in cands:
            w = window[last[n]]
            feats.append([
                len(window) - last[n], recency.index(n), float(recency.index(n) == 0),
                float(mentions(m["text"], n)), float(m["text"].lower().startswith(n.lower())),
                float(mentions(w["text"], m["nick"])),
                float(my_prev is not None and mentions(my_prev["text"], n)),
                m["t"] - w["t"], float(w["text"].rstrip().endswith("?")),
                sum(x["nick"] == n for x in window),
                len(words & set(w["text"].lower().split())) / (len(words | set(w["text"].lower().split())) or 1),
                float("?" in m["text"]),
            ])
        mention = [i for i, n in enumerate(cands) if feats[i][3]]
        prev = cands.index(recency[0])
        yield cands, np.array(feats, dtype=float), cands.index(gold), prev, (max(mention, key=lambda i: -feats[i][0]) if mention else prev), bool(mention)


def build(name: str):
    return list(examples(parse(pd.read_parquet(DATA / f"irc_{name}.parquet"))))


def main() -> None:
    train, test = build("train"), build("test")
    X = np.vstack([f for _, f, *_ in train])
    y = np.concatenate([[float(i == g) for i in range(len(c))] for c, _, g, *_ in train])
    mu, sd = X.mean(0), X.std(0) + 1e-9
    ranker = LogisticRegression(max_iter=2000, C=1.0).fit((X - mu) / sd, y)
    right = {"previous_speaker": [], "name_mention": [], "m2_ranker": []}
    has_mention = []
    for cands, f, gold, prev, ment, hm in test:
        pick = int(np.argmax(ranker.decision_function((f - mu) / sd)))
        right["previous_speaker"].append(float(prev == gold))
        right["name_mention"].append(float(ment == gold))
        right["m2_ranker"].append(float(pick == gold))
        has_mention.append(hm)
    hm = np.array(has_mention)
    acc = {k: float(np.mean(v)) for k, v in right.items()}
    no_mention = {k: float(np.mean(np.array(v)[~hm])) for k, v in right.items()}
    out = {
        "task": "M2 addressee attribution on real multi-party chat",
        "dataset": {"name": "Ubuntu IRC disentanglement (Kummerfeld et al., ACL 2019), human reply-to links",
                    "source": "huggingface.co/datasets/jkkummerfeld/irc_disentangle (ubuntu)",
                    "split": "official: train single-annotated, test triple-annotated and adjudicated",
                    "n_train_examples": len(train), "n_test_examples": len(test),
                    "test_share_with_name_mention": float(hm.mean()),
                    "mean_candidates_test": float(np.mean([len(c) for c, *_ in test]))},
        "accuracy": acc,
        "accuracy_without_name_mention": no_mention,
        "ranker_minus_previous_speaker": bootstrap_diff(right["previous_speaker"], right["m2_ranker"]),
        "ranker_minus_name_mention": bootstrap_diff(right["name_mention"], right["m2_ranker"]),
        "ranker_weights": dict(zip(["distance", "recency_rank", "most_recent", "mentioned", "starts_with_nick",
                                    "they_mentioned_me", "i_mentioned_them_before", "minutes_since", "they_asked",
                                    "their_lines", "word_overlap", "i_ask"], ranker.coef_[0].round(3).tolist())),
    }
    path = save("m2_addressee", out)
    print(json.dumps(out, indent=2))
    print("wrote", path)


if __name__ == "__main__":
    main()
