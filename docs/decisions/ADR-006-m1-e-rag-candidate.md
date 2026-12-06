# ADR-006: Add m1-e and m1-f (retrieval-augmented generation) as auxiliary M1 candidates

- Status: Accepted
- Date: 2026-12-05
- Owner: M1 contract owner

## Context

Course feedback asked for RAG in the M1 model list. m1-c sees only the transcript prefix that fits
its 1,024-token training length (about 192 tokens of context after the answer budget), so most of a
long meeting never reaches the generator. Retrieval addresses exactly that.

## Decision

* `m1-e` = m1-b (ModernBERT selector, seed 13) retrieves the highest-scoring spans until 1,024
  context tokens are full, in transcript order; Phi-4-mini-instruct (the m1-c base, same pinned
  revision, no fine-tuning) writes the `m1-output-v1` JSON with the m1-c system prompt. Greedy
  decoding: one deterministic run, recorded as seed 0. Config: `eval/configs/m1-e.yaml`; runner:
  `benchmarks/m1_rag.py`.
* `m1-f` = the same retrieval, budget and prompt, with GPT-4.1 (temperature 0, OpenAI API) as the
  writer: the ceiling of RAG with a strong generator. Config: `eval/configs/m1-f.yaml`; runner:
  `benchmarks/m1_rag.py --api`.
* `M1Output.candidate_id` accepts `m1-e` and `m1-f`. Nothing else in the contract changes.
* m1-e and m1-f are scored with the same strict contract view on the frozen QMSum `m1_v1` test split
  (`python -m eval.qmsum_aux_eval --generator m1-e --seeds 0`, likewise m1-f). They are auxiliary evidence like the
  other QMSum runs and does not change the ADR-005 four-candidate selection matrix.
