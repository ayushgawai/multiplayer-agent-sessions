# Which judge can we use, and for what

Linear: DAT-38. Owner: Shriram Dundigalla. Reference labels throughout are the released
LLM annotations in `MAD_full_dataset.json`, not human annotations, so every "error" below
is really a disagreement between two LLM judges.

Regenerate every table here with:

```
R=models/baseline_mast/results
python -m models.baseline_mast.compare_judges \
    $R/pilot-2026-12-04/mast_llm40 \
    $R/gemini-pilot-2026-12-06/gemini_lite40 \
    $R/qwen1528-2026-12-07/qwen3_full \
    --out $R/judge_comparison.json
python -m models.baseline_mast.compare_judges \
    $R/qwen1528-2026-12-07/qwen3_full \
    --out $R/qwen1528-2026-12-07/per_code.json
```

## Head to head

The three runs cover different traces: the Claude and Gemini pilots judged 40, the
self-hosted Qwen run judged 1528. Putting their own summaries side by side would compare
the samples as much as the judges, so all three are scored below on the 40 records every
one of them judged and parsed.

| judge | run size | acc | prec | rec | F1 | kappa | flag rate |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `claude-opus-5-5` | 40 | 0.702 | 0.268 | 0.675 | 0.384 | 0.233 | 34.6% |
| `gemini-3.5-flash-lite` | 40 | 0.859 | 0.333 | 0.026 | 0.048 | 0.029 | 1.1% |
| `Qwen/Qwen3-30B-A3B-Instruct-2507` | 1527 | 0.863 | 0.500 | 0.247 | 0.330 | 0.264 | 6.8% |
| *reference labels* |  |  |  |  |  |  | *13.8%* |

Read the flag rate first; it explains the rest. Claude flags two and a half times more
often than the reference, which buys recall of 0.675 with 142 false positives against 52
true ones. Gemini flags eight times less often: 2 true positives out of 77, a judge that
has essentially learned to answer "no failure". Its 0.859 accuracy is an artifact of the
labels being roughly 80% negative, which is the reason accuracy is not the headline metric
for this task and kappa is.

Qwen is the only one of the three whose errors balance, 19 false positives against 19
false negatives, and it has the best kappa. It also parsed 1527 of 1528 replies, and
because it is self-hosted it was affordable to run over the whole corpus rather than a
40-trace pilot.

## Qwen per code, at full size

Pooled numbers hide the only thing that matters for failure analysis, which is that
reliability is wildly uneven across the fourteen codes.

| code | name | ref + | flagged | prec | rec | F1 |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1.1 | Disobey Task Specification | 518 | 98 | 0.79 | 0.15 | 0.25 |
| 1.2 | Disobey Role Specification | 54 | 47 | 0.17 | 0.15 | 0.16 |
| 1.3 | Step Repetition | 553 | 287 | 0.87 | 0.45 | 0.60 |
| 1.4 | Loss of Conversation History | 77 | 28 | 0.32 | 0.12 | 0.17 |
| 1.5 | Unaware of Termination Conditions | 325 | 34 | 0.82 | 0.09 | 0.16 |
| 2.1 | Conversation Reset | 36 | 24 | 0.25 | 0.17 | 0.20 |
| 2.2 | Fail to Ask for Clarification | 248 | 25 | 0.28 | 0.03 | 0.05 |
| 2.3 | Task Derailment | 283 | 306 | 0.40 | 0.43 | 0.41 |
| 2.4 | Information Withholding | 22 | 71 | 0.03 | 0.09 | 0.04 |
| 2.5 | Ignored Other Agent's Input | 308 | 56 | 0.59 | 0.11 | 0.18 |
| 2.6 | Action-Reasoning Mismatch | 525 | 101 | 0.56 | 0.11 | 0.18 |
| 3.1 | Premature Termination | 255 | 59 | 0.58 | 0.13 | 0.22 |
| 3.2 | Weak Verification | 524 | 1214 | 0.38 | 0.88 | 0.53 |
| 3.3 | No or Incorrect Verification | 592 | 82 | 0.51 | 0.07 | 0.12 |

Two patterns run through the table. Most codes are high precision and very low recall:
when the judge flags 1.5 it is right 82% of the time, but it catches 34 of 325 cases. And
3.2 runs the other way as a catch-all, flagged 1214 times against 524 in the reference,
producing 751 false positives, more than every other code put together.

## What the labels may be used for

**Case finding: yes.** "Show me traces exhibiting Step Repetition" is well served. A 1.3
flag is right 87% of the time, and a flag on 1.1, 1.5, 2.5, 2.6 or 3.1 is more likely
right than wrong. For pulling representative failures to read, this is a usable
instrument.

**Rate estimation: no.** "Step Repetition occurs in 19% of AG2 runs" is not supportable.
The judge flags 11.4% of code cells against the reference's 20.2%, so it finds roughly
half of what is there, and the miss rate swings by code from 0.45 recall on 1.3 to 0.07 on
3.3. Any prevalence figure computed from these labels is an undercount of unknown size.

**Exclude outright:** 2.4 (71 flags, 2 of them correct), 2.2 and 1.2. Never quote 3.2 as a
measured rate; treat it as "the judge noticed something unverified".

## Two limits worth stating before anyone quotes these numbers

The reference is itself LLM-produced, so some of the 751 false positives on 3.2 may be
real failures the original judge missed rather than mistakes by ours.

The judge reproduces its own fourteen-code verdict on only 48 of 100 traces when re-run at
the prompt's temperature of 1.0, measured when the 300-trace run re-judged the 100-trace
pilot's traces on different hardware. That caps how closely it could agree with any
reference, ours included, and a fair part of the disagreement above is the judge
disagreeing with itself. Dropping temperature to 0 is the cheapest available improvement
and costs nothing to test, though it departs from the prompt specification and would be a
documented variant rather than part of the reproduction.
