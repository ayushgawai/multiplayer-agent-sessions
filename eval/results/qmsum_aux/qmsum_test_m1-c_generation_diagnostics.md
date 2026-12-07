# DAT-132: Diagnose saved Phi-4-mini QLoRA generations

Each seed covers all 281 examples from the frozen QMSum test split.
Split SHA-256 (LF-normalized): `64d89302edbcbbe047d06932fde53108b4cea5c4e7a0df7dd1355e96174f2a71`.
The analysis includes only outputs saved with the raw-text failure marker.

| Seed | Unparseable | Incomplete JSON | No JSON object | Other malformed | Indeterminate |
| --- | ---: | ---: | ---: | ---: | ---: |
| 13 | 22 | 22 | 0 | 0 | 0 |
| 29 | 26 | 26 | 0 | 0 | 0 |
| 47 | 29 | 29 | 0 | 0 | 0 |
| Total | 77 | 77 | 0 | 0 | 0 |

## What the saved responses establish

- Ends inside a JSON string: 76
- Parser expected more JSON at end of response: 1

The labels describe where JSON decoding failed. Incomplete JSON can result from a token limit or an early end-of-sequence.
Observed prediction record fields: `batch`, `id`, `latency_ms`, `output`.
These caches lack per-example generated-token counts and finish reasons, so the number of confirmed token-limit stops is unknown. Batch size and latency cannot establish why an individual response ended.
The QLoRA runner sets a 768-token generation cap and decodes batched outputs with special tokens skipped. The decoded text therefore does not expose the EOS token.

**Next step:** On the validation split, record each example's generated-token count excluding batch padding, configured token limit, and whether generation ended on EOS or reached the limit. When those signals are inconclusive, record an unknown stop. Use those measurements to decide whether increasing the output budget is warranted.
Keep the published test results and scoring protocol frozen.

## Example IDs

| Seed | QMSum example | Category | Evidence |
| --- | --- | --- | --- |
| 13 | `qmsum_test_11_g0` | `incomplete_json` | Ends inside a JSON string |
| 13 | `qmsum_test_14_g0` | `incomplete_json` | Ends inside a JSON string |
| 13 | `qmsum_test_17_g0` | `incomplete_json` | Ends inside a JSON string |
| 13 | `qmsum_test_17_s0` | `incomplete_json` | Ends inside a JSON string |
| 13 | `qmsum_test_18_s0` | `incomplete_json` | Ends inside a JSON string |
| 13 | `qmsum_test_1_s0` | `incomplete_json` | Ends inside a JSON string |
| 13 | `qmsum_test_20_g0` | `incomplete_json` | Ends inside a JSON string |
| 13 | `qmsum_test_20_s3` | `incomplete_json` | Ends inside a JSON string |
| 13 | `qmsum_test_22_g0` | `incomplete_json` | Ends inside a JSON string |
| 13 | `qmsum_test_25_g0` | `incomplete_json` | Ends inside a JSON string |
| 13 | `qmsum_test_26_s2` | `incomplete_json` | Ends inside a JSON string |
| 13 | `qmsum_test_26_s5` | `incomplete_json` | Ends inside a JSON string |
| 13 | `qmsum_test_27_g0` | `incomplete_json` | Ends inside a JSON string |
| 13 | `qmsum_test_2_g0` | `incomplete_json` | Ends inside a JSON string |
| 13 | `qmsum_test_30_s1` | `incomplete_json` | Ends inside a JSON string |
| 13 | `qmsum_test_33_g0` | `incomplete_json` | Ends inside a JSON string |
| 13 | `qmsum_test_33_s1` | `incomplete_json` | Ends inside a JSON string |
| 13 | `qmsum_test_5_g0` | `incomplete_json` | Ends inside a JSON string |
| 13 | `qmsum_test_6_s0` | `incomplete_json` | Ends inside a JSON string |
| 13 | `qmsum_test_7_g0` | `incomplete_json` | Ends inside a JSON string |
| 13 | `qmsum_test_8_g0` | `incomplete_json` | Ends inside a JSON string |
| 13 | `qmsum_test_9_s4` | `incomplete_json` | Ends inside a JSON string |
| 29 | `qmsum_test_0_g0` | `incomplete_json` | Ends inside a JSON string |
| 29 | `qmsum_test_12_g0` | `incomplete_json` | Ends inside a JSON string |
| 29 | `qmsum_test_17_g0` | `incomplete_json` | Ends inside a JSON string |
| 29 | `qmsum_test_17_s0` | `incomplete_json` | Ends inside a JSON string |
| 29 | `qmsum_test_18_s3` | `incomplete_json` | Ends inside a JSON string |
| 29 | `qmsum_test_1_g0` | `incomplete_json` | Ends inside a JSON string |
| 29 | `qmsum_test_1_s0` | `incomplete_json` | Ends inside a JSON string |
| 29 | `qmsum_test_25_g0` | `incomplete_json` | Ends inside a JSON string |
| 29 | `qmsum_test_25_s0` | `incomplete_json` | Ends inside a JSON string |
| 29 | `qmsum_test_25_s3` | `incomplete_json` | Ends inside a JSON string |
| 29 | `qmsum_test_26_g0` | `incomplete_json` | Ends inside a JSON string |
| 29 | `qmsum_test_26_s2` | `incomplete_json` | Ends inside a JSON string |
| 29 | `qmsum_test_26_s5` | `incomplete_json` | Ends inside a JSON string |
| 29 | `qmsum_test_27_g0` | `incomplete_json` | Ends inside a JSON string |
| 29 | `qmsum_test_27_s6` | `incomplete_json` | Ends inside a JSON string |
| 29 | `qmsum_test_29_s2` | `incomplete_json` | Ends inside a JSON string |
| 29 | `qmsum_test_2_s0` | `incomplete_json` | Ends inside a JSON string |
| 29 | `qmsum_test_30_g0` | `incomplete_json` | Ends inside a JSON string |
| 29 | `qmsum_test_32_g0` | `incomplete_json` | Ends inside a JSON string |
| 29 | `qmsum_test_32_s2` | `incomplete_json` | Ends inside a JSON string |
| 29 | `qmsum_test_4_g0` | `incomplete_json` | Ends inside a JSON string |
| 29 | `qmsum_test_6_g0` | `incomplete_json` | Ends inside a JSON string |
| 29 | `qmsum_test_6_s2` | `incomplete_json` | Ends inside a JSON string |
| 29 | `qmsum_test_7_g0` | `incomplete_json` | Ends inside a JSON string |
| 29 | `qmsum_test_8_g0` | `incomplete_json` | Ends inside a JSON string |
| 29 | `qmsum_test_8_s0` | `incomplete_json` | Ends inside a JSON string |
| 47 | `qmsum_test_10_g0` | `incomplete_json` | Ends inside a JSON string |
| 47 | `qmsum_test_10_s0` | `incomplete_json` | Ends inside a JSON string |
| 47 | `qmsum_test_12_g0` | `incomplete_json` | Ends inside a JSON string |
| 47 | `qmsum_test_14_g0` | `incomplete_json` | Ends inside a JSON string |
| 47 | `qmsum_test_15_g0` | `incomplete_json` | Ends inside a JSON string |
| 47 | `qmsum_test_17_g0` | `incomplete_json` | Ends inside a JSON string |
| 47 | `qmsum_test_17_s0` | `incomplete_json` | Ends inside a JSON string |
| 47 | `qmsum_test_17_s3` | `incomplete_json` | Parser expected more JSON at end of response |
| 47 | `qmsum_test_19_s3` | `incomplete_json` | Ends inside a JSON string |
| 47 | `qmsum_test_1_g0` | `incomplete_json` | Ends inside a JSON string |
| 47 | `qmsum_test_1_s0` | `incomplete_json` | Ends inside a JSON string |
| 47 | `qmsum_test_20_g0` | `incomplete_json` | Ends inside a JSON string |
| 47 | `qmsum_test_21_g0` | `incomplete_json` | Ends inside a JSON string |
| 47 | `qmsum_test_22_g0` | `incomplete_json` | Ends inside a JSON string |
| 47 | `qmsum_test_23_g0` | `incomplete_json` | Ends inside a JSON string |
| 47 | `qmsum_test_24_g0` | `incomplete_json` | Ends inside a JSON string |
| 47 | `qmsum_test_25_s0` | `incomplete_json` | Ends inside a JSON string |
| 47 | `qmsum_test_25_s3` | `incomplete_json` | Ends inside a JSON string |
| 47 | `qmsum_test_26_s0` | `incomplete_json` | Ends inside a JSON string |
| 47 | `qmsum_test_26_s5` | `incomplete_json` | Ends inside a JSON string |
| 47 | `qmsum_test_26_s9` | `incomplete_json` | Ends inside a JSON string |
| 47 | `qmsum_test_28_g0` | `incomplete_json` | Ends inside a JSON string |
| 47 | `qmsum_test_29_s2` | `incomplete_json` | Ends inside a JSON string |
| 47 | `qmsum_test_2_g0` | `incomplete_json` | Ends inside a JSON string |
| 47 | `qmsum_test_32_s2` | `incomplete_json` | Ends inside a JSON string |
| 47 | `qmsum_test_33_g0` | `incomplete_json` | Ends inside a JSON string |
| 47 | `qmsum_test_34_g0` | `incomplete_json` | Ends inside a JSON string |
| 47 | `qmsum_test_8_g0` | `incomplete_json` | Ends inside a JSON string |
| 47 | `qmsum_test_9_g0` | `incomplete_json` | Ends inside a JSON string |

Regenerate from the repository root:

```sh
python -m eval.qmsum_generation_diagnostics --out eval/results/qmsum_aux/qmsum_test_m1-c_generation_diagnostics.md
```
