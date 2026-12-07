# Draft M2-M4 product-session evaluation contracts

These validated records are a starting point for 298B. The model and data owners
should review the open scoring decisions before freezing a test manifest or
using these contracts for candidate selection.

## Records

For each example, store the model input and the human reference separately.
Supply only the input to a candidate. Validate the reference at dataset build
time and validate the candidate output against the corresponding input at
evaluation time. Every input carries an example ID and a session ID. Outputs
and references carry the example ID. Their version strings describe evaluation
records and do not change the serving API.

| Task | Model input | Prediction | Human reference |
| --- | --- | --- | --- |
| M2 instruction attribution | An instruction event, up to 20 prior events, participant roster | A roster ID or `shared`, with confidence | Gold addressee ID or `shared` |
| M3 conflict arbitration | Two instruction events with actors and optional roles, time gap, optional document context | `accept_a`, `accept_b`, `merge_both`, or `escalate`, with confidence | Gold resolution and optional annotations of harmful automatic actions |
| M4 decomposition and routing | A goal, human/agent roster, and available tools | Task nodes with dependency edges and one assignee per node, with confidence | Gold plan and assignments |

Use each module's `validate_m*_reference` and `validate_m*_pair` to check
relationships that schema validation alone cannot check. M4 edges point from
prerequisite to dependent. Independent parallel tasks are valid. Plan node IDs
are local to a plan.

## Cycle 7 review

| Issue | Verified against the build plan | Decision for the model owner |
| --- | --- | --- |
| DAT-140 | Predictions and references accept a roster ID or `shared`. Context must precede the instruction in ascending order. Confidence is finite and bounded. | Naman: confirm whether labels mean the addressed participant or the participant whose objective the instruction serves when they differ. Define how to annotate ambiguous cases in DAT-141 and aggregate session-local IDs in DAT-142. |
| DAT-144 | Both predictions and references accept all four canonical resolutions. Conflict event IDs must differ. Optional harm annotations are confined to the reference. | Manav: define how the dataset orders and tiebreaks the conflicting events so last-writer-wins is reproducible. Define harm annotations and the comparison denominator in DAT-145 and DAT-146. |
| DAT-148 | Parallel plans are valid. Cycles and unknown dependencies fail validation. Each node must have one roster assignee and can require only available session tools. | Shriram: define when two plans are equivalent and whether assignees need individual tool-eligibility metadata in DAT-149. Set the metric denominator in DAT-150. |

The existing serving stubs use their own payload shapes. Candidate runners
will need explicit evaluation adapters. Owner feedback is pending before
the records and scoring protocol can be frozen.

## Scoring protocol to freeze in 298B

- Freeze real, annotated product-session examples by `session_id` before
  candidate selection. Sessions cannot cross train, validation, and test.
  Use synthetic fixtures for contract tests and use validation data for tuning.
- Use the same examples and system inputs for all candidates in each condition.
  Record the split checksum, code revision, candidate/configuration, and seed.
  Include invalid predictions in coverage and report their counts.
- **M2:** Report macro-F1, per-class F1, and the confusion matrix. The existing
  target is 0.75 macro-F1. Compare the last 0, 5, and 20 preceding events,
  using the available history when it is shorter. Freeze the
  aggregation policy for participant IDs that vary across sessions and the
  treatment of invalid outputs before computing a reportable score.
- **M3:** Report macro-F1 over the four resolutions, escalation precision and
  recall, and harmful-action rate relative to last-writer-wins. Harm requires
  explicit annotations for automatic actions. A wrong label alone establishes
  a classification disagreement. The existing
  macro-F1 target is 0.70. Compare the same harm-annotated cases for both
  systems, reporting annotation coverage. A missing harm annotation is
  unknown. Freeze the harm denominator and the treatment of invalid outputs
  before the bake-off.
- **M4:** Report structural DAG validity and routing validation separately
  over all attempted plans. Report assignment accuracy on eligible plans
  with its denominator. Track execution completion, elapsed time, and tokens
  separately when instrumentation is available. Freeze a gold-node alignment rubric first. Directly
  matching generated node IDs to gold IDs would give misleading results.
  Per-assignee tool eligibility requires additional roster annotations. The
  draft checks session-level tool availability.

Ubuntu IRC, MergeBERT, RouterBench, and Who&When remain auxiliary benchmarks.
They test related capabilities and have separate datasets and metrics. These
contracts do not wire those benchmarks into the M1 harness, launch training,
or emit product-session scores.
