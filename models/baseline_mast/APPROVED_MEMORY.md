# MAST approved-memory experiment

In 298A, we documented a lesson from disagreements between Qwen and the
released MAST annotations. In 298B, we will refine lessons and compare the same
judge with approved memory off and on. The frozen baseline runner, prompt,
and parser provide the starting point for that experiment, which writes its
results to a new directory.

## Lesson from the 298A pilot

The adaptation split contains the 100 traces in the [committed Qwen pilot](results/qwen-pilot-2026-12-07/qwen3_30b_a3b/predictions.jsonl).
Among fully parsed pilot rows, Qwen added 50 code 3.2 flags and missed four relative to
the release. The [proposed lesson](../../eval/configs/mast-approved-memory-proposed-lessons.json)
asks the judge to cite a performed but inadequate check for code 3.2 and specific
evidence of a missed or incorrect check for code 3.3. Compare the pilot predictions
and original trajectories for its three source IDs. For example, the headless-GUI
trace `ChatDev_ProgramDev2_GPT4o::99` has an observed `TclError`. Qwen assigned both
codes but the release assigned 3.2 alone. This is a disagreement to review against
trace evidence and the taxonomy definitions. The released labels serve as the
experiment reference.

For a 298B model run, a teammate reviews and edits the proposed guidance
before looking at the holdout results. If they agree, save a separate snapshot
with `status` set to `approved` and `reviewer` set to their name. Keep the
approved text and source IDs with the result. The CLI rejects proposals,
rejected lessons, and source IDs outside the adaptation split. The experiment reads approval snapshots. DAT-56 owns the
application's learning-event and approval store.

## 298B paired evaluation

The [split manifest](../../eval/configs/mast-approved-memory.json) freezes 20 holdout
traces with complete released annotations. They were selected by sorting eligible
composite IDs by SHA-256 of `2026:<id>` and taking the first 20. Eligibility excludes
predictions in the saved runs named in the split manifest. The holdout has 19 ChatDev
traces and one HyperAgent trace, all roughly 595,000 to 885,000 characters. Preflight
the server's token budget on the longest prompts with the configured response reserve.
Results characterize this long-trace sample.

Run from the repository root after downloading the pinned MAST file. Use the same
self-hosted Qwen build and settings across both arms. Record the served weight revision.

```sh
python -m models.baseline_mast.approved_memory \
  --dataset data/mast/hf/MAD_full_dataset.json \
  --lessons /path/to/reviewed-lessons.json \
  --judge-model Qwen/Qwen3-30B-A3B-Instruct-2507 \
  --model-revision "$MAST_WEIGHT_REVISION" \
  --endpoint http://localhost:8001 \
  --out tmp/mast-approved-memory-qwen
```

Use `--stub-judge` in place of the model, revision, and endpoint arguments for a
CPU-only smoke run with a synthetic lesson snapshot. A stub run verifies the
pipeline. Use a real Qwen run for model scores.

`summary.json` records scored coverage for each arm, exact paired IDs, overall
micro-F1 and Cohen's kappa against the release, and per-code results. Interpret
micro-F1 alongside coverage, precision, recall, and positive flag rates. Incomplete
runs exit nonzero and report scores only for traces that parsed in both arms. If
both arms score no common traces, the paired metrics are null. Draw any conclusion
about improvement after checking full holdout coverage and the per-code evidence.
