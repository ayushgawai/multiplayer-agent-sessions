# DAT-39: MAST pilot error analysis

The December 4 pilot used Claude Opus 5.5 with the frozen `mast-judge-v1` few-shot
prompt. Claude served as a substitute for the paper's o1 judge. This pilot
measures a separate condition from MAST Table 2. All 44 responses parsed.
The two comparisons below use different reference sources.

| Reference | Traces | Accuracy | Precision | Recall | F1 | Cohen's κ | Exact label-set match |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Released o1 labels | 40 | 70.2% | 26.8% | 67.5% | 38.4% | 0.233 | 1/40 |
| Human consensus | 4 | 75.0% | 38.1% | 88.9% | 53.3% | 0.398 | 0/4 |

On the first 40 manifest traces (ChatDev and MetaGPT, all ProgramDev), the
judges agreed on 341 negatives and 52 positives. Claude added 142 flags and
missed 25 across 560 trace-by-code decisions. It flagged 34.6% of decisions,
versus 13.8% in the release. The most common extra flags were codes 3.2 (21),
1.1 (20), and 2.6 (19). Codes 2.6 and 3.3 had the most misses (5 each).
Counts use the saved `labels_official` and `human_labels` fields, keyed by
trace and code. In the 40-trace run, `human_labels` contains the released o1
annotations. Use numeric codes because display names differ between
taxonomy sources.

## Representative outcomes

| Trace | What the saved prediction shows |
| --- | --- |
| `ChatDev_ProgramDev_GPT4o::25` | Exact agreement. Both label sets are empty. Claude's summary describes working code that passed testing after review iterations. |
| `MetaGPT_ProgramDev_GPT4o::3` | Partial agreement. Claude matched all three released flags (2.5, 3.2, 3.3) and added 1.5. Its rationale cites superficial verification and the reviewer asking for a test case already supplied. |
| `ChatDev_ProgramDev_GPT4o::26` | Over-flagging relative to the release. Claude added nine codes while the release has none. Its rationale alleges missing game behavior and weak testing. Independent trace review would be needed to adjudicate those claims. |
| `ChatDev_ProgramDev_GPT4o::8` | Missed flags. Claude matched six released codes, missed 2.2, 2.3, 2.4, 2.5, and 3.1, and added none. |

The four human-consensus traces using the current taxonomy are a sanity
check. Claude added 13 flags and missed one across 56 decisions. Code 2.6 was flagged on
all four and appeared in none of the consensus labels. These small,
non-representative samples support a pilot finding about over-flagging.
The paper's Table 2 uses the original o1 judge and a different held-out
human comparison. The exact reproduction and full-corpus evaluation
remain separate from this error analysis. The AI-8 requirement to tag at
least 50 failures with the MAST taxonomy remains open.

## Evidence and verification

- [Pilot summary and setup](../models/baseline_mast/results/pilot-2026-12-04/README.md)
- [Released-label predictions](../models/baseline_mast/results/pilot-2026-12-04/mast_llm40/predictions.jsonl)
- [Human-consensus predictions](../models/baseline_mast/results/pilot-2026-12-04/mast_human/predictions.jsonl)
- [MAST taxonomy and naming notes](../data/mast/TAXONOMY.md)

Recompute the summary from the repository root:

```sh
python -m models.baseline_mast.score_run \
  models/baseline_mast/results/pilot-2026-12-04/mast_llm40 \
  models/baseline_mast/results/pilot-2026-12-04/mast_human
```
