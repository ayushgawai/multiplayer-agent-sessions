# M1 contract failures on saved QMSum test predictions

Each run covers all 281 frozen QMSum test examples exactly once.
Split SHA-256 (LF-normalized): `64d89302edbcbbe047d06932fde53108b4cea5c4e7a0df7dd1355e96174f2a71`.
Counts use the first contract failure per output, following the schema and pair validation order. The unparseable-generation bucket uses the generator's saved raw-text marker. The available caches cover one m1-b seed and all saved m1-c through m1-f seeds.

Contract checks measure schema and reference integrity. They do not assess whether the cited text supports a claim. These auxiliary results do not select an M1 winner.

Regenerate from the repository root with:

```sh
python -m eval.qmsum_contract_failures --out eval/results/qmsum_aux/qmsum_test_contract_failures.md
```

| Candidate | Seed | Valid | Invalid | duplicate_claim | invalid_schema | unknown_event_reference | unparseable_generation |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| m1-b | 13 | 281 | 0 | 0 | 0 | 0 | 0 |
| m1-c | 13 | 217 | 64 | 42 | 0 | 0 | 22 |
| m1-c | 29 | 214 | 67 | 39 | 1 | 1 | 26 |
| m1-c | 47 | 212 | 69 | 40 | 0 | 0 | 29 |
| m1-d | 13 | 195 | 86 | 47 | 0 | 0 | 39 |
| m1-d | 29 | 163 | 118 | 17 | 0 | 0 | 101 |
| m1-d | 47 | 220 | 61 | 25 | 0 | 0 | 36 |
| m1-e | 0 | 199 | 82 | 17 | 5 | 6 | 54 |
| m1-f | 0 | 276 | 5 | 1 | 0 | 0 | 4 |

## Representative example IDs

- m1-c, seed 13, duplicate_claim: `qmsum_test_0_s0`, `qmsum_test_0_s1`
- m1-c, seed 13, unparseable_generation: `qmsum_test_11_g0`, `qmsum_test_14_g0`
- m1-c, seed 29, duplicate_claim: `qmsum_test_0_s6`, `qmsum_test_10_s2`
- m1-c, seed 29, invalid_schema: `qmsum_test_14_s7`
- m1-c, seed 29, unknown_event_reference: `qmsum_test_33_s10`
- m1-c, seed 29, unparseable_generation: `qmsum_test_0_g0`, `qmsum_test_12_g0`
- m1-c, seed 47, duplicate_claim: `qmsum_test_0_s9`, `qmsum_test_10_s3`
- m1-c, seed 47, unparseable_generation: `qmsum_test_10_g0`, `qmsum_test_10_s0`
- m1-d, seed 13, duplicate_claim: `qmsum_test_0_s2`, `qmsum_test_0_s3`
- m1-d, seed 13, unparseable_generation: `qmsum_test_0_g0`, `qmsum_test_0_s0`
- m1-d, seed 29, duplicate_claim: `qmsum_test_0_s3`, `qmsum_test_12_s1`
- m1-d, seed 29, unparseable_generation: `qmsum_test_0_g0`, `qmsum_test_0_s0`
- m1-d, seed 47, duplicate_claim: `qmsum_test_0_s3`, `qmsum_test_0_s6`
- m1-d, seed 47, unparseable_generation: `qmsum_test_0_s0`, `qmsum_test_11_g0`
- m1-e, seed 0, duplicate_claim: `qmsum_test_10_s3`, `qmsum_test_12_g1`
- m1-e, seed 0, invalid_schema: `qmsum_test_0_s11`, `qmsum_test_0_s3`
- m1-e, seed 0, unknown_event_reference: `qmsum_test_13_s11`, `qmsum_test_13_s4`
- m1-e, seed 0, unparseable_generation: `qmsum_test_0_s0`, `qmsum_test_11_g0`
- m1-f, seed 0, duplicate_claim: `qmsum_test_33_g1`
- m1-f, seed 0, unparseable_generation: `qmsum_test_1_g0`, `qmsum_test_25_s3`
