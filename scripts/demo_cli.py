"""Terminal demo (no browser, no server): measured results plus one held-out example side by side.

    python scripts/demo_cli.py                 # results table + the showcase example
    python scripts/demo_cli.py --example qmsum_test_27_s0
    python scripts/demo_cli.py --live          # also run m1-a and m1-b live on a team session
"""

from __future__ import annotations

import argparse
import sys
import textwrap
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT), str(ROOT / "serving")]

import demo  # noqa: E402  (serving/demo.py)

W = 100


def rule(title: str) -> None:
    print("\n" + f" {title} ".center(W, "="))


def wrap(text: str, indent: str = "    ") -> str:
    return textwrap.fill(" ".join(text.split()), W, initial_indent=indent, subsequent_indent=indent)


def show_results() -> None:
    r = demo.results()
    sel = r["selection"]
    rule(f"Model 1 on held-out meetings: QMSum test, {sel['n_examples']} queries (top-3 evidence vs human summary)")
    print(f"{'candidate':<40}{'R-1':>8}{'R-2':>8}{'R-L':>8}{'BERTSc':>9}{'valid':>8}{'p95':>10}")
    for row in sel["table"]:
        valid = row["schema_valid_rate"]
        valid = f"{valid:.0%}" if isinstance(valid, float) else "-"
        print(
            f"{row['candidate']:<40}{row['rouge_1']:>8.2f}{row['rouge_2']:>8.2f}{row['rouge_l']:>8.2f}"
            f"{row['bertscore_f1']:>9.4f}{valid:>8}{row['latency_p95_ms']:>8.0f}ms"
        )
    print("\nPaired bootstrap, m1-b minus BM25 (95% CI):")
    for metric, ci in sel["paired_bootstrap"].items():
        sig = "significant" if ci["ci95_low"] > 0 else "not significant"
        print(f"  {metric.split('m1-a_')[1]:<14} {ci['mean_diff']:+.3f}  [{ci['ci95_low']:+.3f}, {ci['ci95_high']:+.3f}]  {sig}")
    for g, info in r["generators"].items():
        if info["summary"]:
            rows = info["summary"]["table"]
            mean = rows[-1]
            print(f"\n{g} (strict contract view, mean of seeds): R-1 {mean['rouge_1']:.2f}  R-L {mean['rouge_l']:.2f}  valid {mean['schema_valid_rate']:.0%}")
        else:
            print(f"\n{g}: evaluation in progress {info['generated_per_seed']}")


def show_example(example_id: str | None) -> None:
    index = demo.example_index()
    if example_id is None:
        long = [e for e in index if e["n_spans"] >= 40 and "m1-b" in e["selection_rouge_1"]]
        example_id = max(long, key=lambda e: e["selection_rouge_1"]["m1-b"] - e["selection_rouge_1"]["m1-a"])["id"]
    ex = demo.example(example_id)
    pos = {e["event_id"]: i + 1 for i, e in enumerate(ex["events"])}
    text = {e["event_id"]: e["text"] for e in ex["events"]}
    rule(f"Held-out example {example_id} ({len(ex['events'])} transcript spans)")
    print(f"Late joiner asks: {ex['query']}\n")
    print("Human reference (scoring only):")
    print(wrap(ex["reference"]))
    for view in ex["candidates"]:
        if view["id"] not in ("m1-a", "m1-b", "m1-c"):
            continue
        sr = view.get("selection_rouge", {})
        print(f"\n--- {view['id']}  evidence R-1 {sr.get('rouge_1', 0):.1f}  R-L {sr.get('rouge_l', 0):.1f}  valid={view.get('valid')}")
        for eid in view.get("selection", []):
            print(wrap(f"#{pos[eid]}: {text[eid]}"))


def show_live() -> None:
    from adapters import m1

    lines = [
        ("instruction", "Priya (author): Goal: launch checklist for the payments page."),
        ("arbitration", "Marco (reviewer): We decided to keep the annual discount at 15 percent."),
        ("tool_result", "QA agent: Regression suite finished: 212 passed, 3 failed, all in the refund flow."),
        ("agent_step", "QA agent: The refund flow is blocked until the payments API fixes the rounding bug."),
        ("instruction", "Priya (author): Marco will sign off on the final copy tomorrow."),
    ]
    events = [{"event_id": f"e{i}", "event_type": t, "text": x} for i, (t, x) in enumerate(lines)]
    for candidate in ("m1-a", "m1-b"):
        rule(f"Live catch-up, {candidate}")
        try:
            out = m1.predict({"events": events, "query": "What was decided and what is blocked?"}, {"candidate": candidate})
        except m1.CandidateUnavailable as exc:
            print(f"  unavailable here: {exc}")
            continue
        print(out["summary"])


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--example")
    parser.add_argument("--live", action="store_true")
    args = parser.parse_args()
    show_results()
    show_example(args.example)
    if args.live:
        show_live()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
