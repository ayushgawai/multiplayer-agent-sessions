# Live Q&A brief: Multiplayer Agent Sessions

Paste this file into a chat at the start of the presentation. Answer from it. If a fact is not here, say it is not in the workbook yet. Do not invent metrics, dates, or finished models.

**Course:** DATA 298A, Section 21, Team 4, Topic 4  
**Advisor:** Prof. Simon Shim  
**Date of this brief:** 7 October 2026  
**Submission:** Canvas file `T4.A4.docx` (Workbook 1, Assignment 4, 15 points)  
**Repo:** https://github.com/ayushgawai/multiplayer-agent-sessions  
**Board:** https://linear.app/data-298a-team-4/team/DAT  
**Workbook path:** `docs/reports/T4.A4.docx`  
**This deck:** `docs/presentation/presenter.html` (room window: `audience.html`)  
**Demo runbook:** `docs/demo1-data-pipeline.md`

## How to answer

- Lead with the result, then the file or table that backs it.
- Separate three clocks: **past** (on `main` now), **current** (this week, in review or in branches), **future** (rest of 298A, then 298B).
- MAST is the published baseline. It is not Model 1, 2, 3, or 4.
- QMSum supervises Model 1 only. It is not a baseline and we are not reproducing its BART score.
- Thresholds (ROUGE-L 28.2, macro-F1 0.75 and 0.70, MAST 0.94 / 0.80 / 0.77) are **targets**. No bake-off winner exists yet.
- Training compute is the university GPU lab at **$0**. Do not quote a cloud GPU budget.
- The cloud prototype VM is a separate line: about **$20 to $40 per month**.

## Product in one paragraph

Several humans and several agents share one live workspace. They edit together, hand work off, interrupt a running agent, and roll an action back. Every action is in an audit log. On that platform we train four learned components (catch-up, attribution, arbitration, routing), each as a four-candidate bake-off. Before claiming an improvement we reproduce one published system: the MAST LLM-as-a-judge failure pipeline.

## People

| Person | Owns | Does not own |
|---|---|---|
| Ayush Gawai | `session-service/`, `serving/`, `models/common/`, `models/m1_catchup/`, `infra/`, CI, ADRs, M1 configs | `client/`, `agent-runtime/`, `data/`, `eval/harness.py` |
| Naman Chheda | `data/`, annotator, M2, data section of the workbook | session service, client, runtime |
| Manav Patel | `client/`, CRDT, M3, MAST prompt / parser / viewer, tech survey | session-service internals, data download |
| Shriram Dundigalla | `agent-runtime/`, tests, M4, MAST batch and provenance | client, data download |
| Pramod Dindukurthi | `eval/` harness and metrics, MAST comparison, protocol, literature and requirements sections | training scripts of the other models |

Cross-owner work is a network call or a committed file. Schema, route, or metric changes need an ADR in `docs/decisions/` first.

## Rubric map (15 points)

| Points | Criterion | Where it lives | One-sentence answer |
|---|---|---|---|
| 1 | 1.1 Background, methods, contributions | Workbook §1.1, Table 1 | Single-user agent tools fail when a team shares one agent. We add a session layer plus four bake-offs, and we reproduce MAST first. |
| 1 | 1.2 Requirements (functional, AI, data), each testable | Tables 2, 3, 4 | Every requirement has an ID and a measure: convergence, replay, interrupt under 2s, MAST tolerances, session-level splits. |
| 0.5 | 1.3 Deliverables | Table 5 | Reports, cloud prototype, data pipeline, M1 this semester. M2–M4 and the controlled study next semester. |
| 1 | 1.4 Technology survey and comparison | Tables 6, 7, 8 | Editors, assistants, multi-agent frameworks, and AI-in-docs all miss shared human-agent sessions. We use Yjs plus an event log. |
| 1 | 1.5 Literature and paper comparison | Tables 9, 10, 11 | MAST is the baseline, QMSum is M1 supervision, CRDT/Yjs is shared state, AutoGen/MetaGPT is the runtime reference. |
| 1 | 2.1 Data management | §2.1 | Collect MAST, QMSum, and later ~30 sessions. Store public data outside git. Freeze manifests. Metrics only in `eval/`. |
| 1 | 2.2 Development methodology | §2.2.3, Table 13 | Eight-stage life cycle. Each stage has an exit check. Parallel work against frozen contracts. |
| 1 | 2.3 Organization / WBS | §2.2.4, Table 14 | Five exclusive owners. Work packages map to Linear issues. (The template numbers this under 2.2.4.) |
| 1 | 2.4 Resources and cost | §2.3, Table 16 | GPU lab $0. Open source $0. Cloud VM $20–40/month. o1 API pay-as-you-go. MAST CC-BY-4.0, QMSum MIT. |
| 1 | 2.5 Gantt and PERT | §2.4, Figures 1 and 2 | Gantt has owners and status. Critical path is schema, integration, sessions, frozen splits, study, defence. MAST is parallel. |
| 0.5 | IEEE references | End of workbook, [1]–[17] | Numbered IEEE list, including the MAST and QMSum papers. |
| 2 | Abstract presentation | This HTML deck | Spoken walk-through of the workbook for the professor. |
| 3 | Pipeline demo | `data/scripts/download_mast.py`, `data/scripts/eda_mast.py` | Extract, clean, preprocess, quality-check the 1,642 MAST traces, then a short EDA. |

## Past: already on main

Landed in September and early October 2026.

| What | Where | When |
|---|---|---|
| Repo layout, build plan, README | repo root, `docs/build-plan.html` | 22 Sep |
| Pinned Python dependencies | `requirements.txt`, lock file, `.python-version` | 22 Sep |
| GitHub Actions CI (lint and tests) | `.github/workflows/` | 22 Sep |
| SessionEvent schema and OpenAPI, ADR-001 | `session-service/app/schemas.py`, `session-service/openapi.json`, `docs/decisions/ADR-001-freeze-session-event.md` | 22 Sep |
| Serving stubs for M1–M4, `POST /v1/models/{id}/predict` | `serving/` | 22 Sep |
| Four M1 candidate configs and checkpoint helper | `eval/configs/m1-*.yaml`, `models/common/checkpointing.py` | 22 Sep |
| Docker Compose for local services | `infra/` compose files, README | 22 Sep |
| Shared team context | `CONTEXT.md` | 22 Sep |
| Progress Report 1 | `docs/reports/T4.A3.docx` | 22 Sep |
| Durable event log (SQLite in CI, Postgres in Compose), gapless sequence, replay, Redis or in-process fan-out, ADR-002 | `session-service/`, `docs/decisions/ADR-002-persist-event-log.md`, commit `5c75bc0` | 6 Oct |
| MAST download, pinned revisions, SHA-256, 1,642 = paper count | `data/scripts/download_mast.py`, `data/mast/STATS.md`, PR #1 merged | 24 Sep–5 Oct |
| Demo 1 script (clean, preprocess, quality, EDA) | `data/scripts/eda_mast.py`, `docs/demo1-data-pipeline.md` | 7 Oct |
| Workbook 1 | `docs/reports/T4.A4.docx` | 7 Oct |

OpenAPI routes did not change when the event log was added. Regenerate with `cd session-service && PYTHONPATH=. python scripts/export_openapi.py` only after a schema change.

## Current: this week (7–8 Oct 2026)

- Workbook 1 is the Canvas upload. Gantt and PERT are embedded. Bake-offs are the method for M1–M4. GPU training is the lab at $0.
- Team Meeting 1 is 8 October.
- Integration gate on the schedule is this week: client, session service, and runtime should be able to share one session. The session service and the event contract are on main. Client and runtime are in review, not merged (see below).
- MAST files are downloaded locally when the script runs. They are gitignored. `STATS.md` is committed.
- Cleaned analysis table from the demo is `data/mast/processed/mast_clean_summary.csv` (also gitignored). It is produced by `eda_mast.py`.

### In review or on branches (built, not all merged)

Speak of these as in review, not as merged to main.

| Work | Evidence |
|---|---|
| LangGraph plan-act-observe loop | PR #6, Shriram |
| Resumable MAST batch and run provenance | PR #5, Shriram. A killed run was resumed. Two resume bugs were fixed and regression-tested. Notes in `docs/verification/`. |
| MAST dataset dictionary and taxonomy | PR #2, Naman |
| Frozen evaluation manifest | PR #4, Naman |
| MAST classification metrics | PR #3, Pramod (draft) |
| MAST judge prompt, parser, disagreement viewer | Manav, branches `dat-31`, `dat-32`, `dat-33` |
| M3 configs m3-a through m3-d | Manav, branch `dat-40-m3-configs` |

The React client under `client/` on main is still the owned package scaffold. The live Yjs app is Manav’s track and is not the thing to demo today. Today’s live demo is the data pipeline.

## Future

### Rest of DATA 298A

| When | What |
|---|---|
| 8 Oct | Team Meeting 1 |
| Through Oct | Finish MAST reproduction: pinned env (Ayush, DAT-25–27), prompt and parser (Manav), batch and provenance (Shriram), metrics and comparison to the published row (Pramod) |
| Oct–Nov | QMSum download and frozen split. M1 four-candidate bake-off on the GPU lab. Independent teammate reproduces the winner. |
| 22 Oct | Progress Report 2 |
| Nov | Session collection starts after the integration gate. Workbook 2 on 11 Nov. Team Meeting 2 on 12 Nov. |
| 7–8 Dec | Final report, slides, project presentation |

M1 bake-off shape (candidates, not a chosen winner): an extractive ModernBERT control, and Qwen and Gemma LoRA generators. Selection metric is validation ROUGE-L with a factual-state guardrail. Also report ROUGE-1, ROUGE-2, and BERTScore-F1. Held-out target is mean ROUGE-L at least 28.2 over seeds 13, 29, 47, with a 95% CI. That 28.2 figure is a QMSum reference floor, not a result we have posted.

### DATA 298B

- M2 intent attribution. Control is TF-IDF. Learned arms include DeBERTa and ModernBERT cross-encoders and a Qwen classification head. Target macro-F1 at least 0.75.
- M3 merge arbitration: accept A, accept B, merge, or escalate. Control is last-writer-wins. Target macro-F1 at least 0.70 and fewer harmful outcomes than last-writer-wins.
- M4 decompose and route. Control is rules-only. A candidate must emit a valid DAG before it is scored on accuracy, latency, and cost.
- About 30 double-annotated pilot sessions for M2–M4. Synthetic replays may augment training only.
- Controlled study: single-player vs rules-only vs learned multiplayer, on blinded task quality, catch-up accuracy, harmful-conflict rate, and cost.
- At least 50 failures categorized with the MAST taxonomy.
- M2–M4 execution is not on the 298A Gantt.

## Models and methods (do not collapse these)

| ID | Task | Bake-off idea | Success target | Semester |
|---|---|---|---|---|
| M1 | Catch-up summary for a late joiner | Extractive control plus LoRA generators | ROUGE-L ≥ 28.2 | 298A |
| M2 | Which participant an instruction addresses | Classical control plus encoders | macro-F1 ≥ 0.75 | 298B |
| M3 | Accept A, accept B, merge, or escalate | Last-writer-wins control plus learned and prompted arms | macro-F1 ≥ 0.70 and safer than the control | 298B |
| M4 | Decompose and route | Rules-only control plus planner/router arms | Valid DAG, then accuracy, latency, cost | 298B |
| MAST | Published judge | o1 few-shot, not one of the four | 0.94 / 0.80 / 0.77 within tolerance | 298A |

Shared rules: seeds 13, 29, 47. Mean, standard deviation, and per-seed values. Pin model repo and revision. LoRA and encoders only. No full fine-tune above 4B parameters. Same epochs, max sequence length, and effective batch size inside one task. Prompted arms read prompts from committed files. Result JSON records split, git SHA, model revision, hardware, peak VRAM, and wall clock.

## MAST facts for the demo

- Paper: M. Cemri et al., “Why do multi-agent LLM systems fail?”, NeurIPS 2025 Datasets and Benchmarks. arXiv:2503.13657.
- Table 2, row **o1 (few shot)**: accuracy 0.94, recall 0.77, precision 0.833, F1 0.80, Cohen’s kappa 0.77.
- Hugging Face dataset `mcemri/MAD`, pinned commit `95118ac951421753cf1deb87ddea3b01e693c41b`.
- Taxonomy from the official MAST GitHub repo, pinned commit `a70542e541b2104ef8fcd785778179e173fb8d70`.
- `MAD_full_dataset.json`: **1,642** records. Matches the paper.
- `MAD_human_labelled_dataset.json`: **19** records. Inter-annotator sample. Not the 1,642.
- Fields: `mas_name`, `llm_name`, `benchmark_name`, `trace_id`, `trace.trajectory`, `mast_annotation` with 14 codes (`1.1`–`1.5`, `2.1`–`2.6`, `3.1`–`3.3`).
- `trace_id` repeats across frameworks. The demo assigns `row_id` from source order.
- A few annotation cells are null. The cleaner sets those to 0. All 1,642 rows are kept.
- Categories: 1.x specification, 2.x inter-agent misalignment, 3.x verification and termination.
- EDA already observed: 7 frameworks, 5 LLMs, 8 benchmarks. Top frameworks include AG2, MetaGPT, ChatDev. About 75% of traces have at least one failure label. Top codes include 1.3, 3.3, 2.6.
- Licence: CC-BY-4.0.

Commands, from the repo root:

```bash
source .venv/bin/activate
python data/scripts/download_mast.py
python data/scripts/eda_mast.py
```

Success line: `QUALITY GATE: all checks passed`.

Show these files if asked: `data/mast/STATS.md`, `data/mast/taxonomy/definitions.txt`, `data/mast/hf/MAD_full_dataset.json`, `data/mast/processed/mast_clean_summary.csv`.

## Schedule facts

Critical path (slack 0), in order:

1. Freeze the event schema
2. Integration gate (client, session service, runtime, one end-to-end session)
3. Session collection
4. Annotation and frozen splits
5. Controlled study
6. Defence

MAST reproduction and the M1 bake-off are parallel. They have slack. A slip there delays a reported number. It does not move the defence.

Milestone dates in the workbook:

| Date | Milestone |
|---|---|
| 24 Sep 2026 | Progress Report 1 |
| 7 Oct 2026 | Workbook 1 and integration gate |
| 8 Oct 2026 | Team Meeting 1 |
| 22 Oct 2026 | Progress Report 2 |
| 11 Nov 2026 | Workbook 2 |
| 12 Nov 2026 | Team Meeting 2 |
| 7 Dec 2026 | Final report and slides |
| 8 Dec 2026 | Project presentation |

Gantt colors: green done, orange in progress, slate planned. The red line is Workbook 1 day. Figures are produced with the workbook (`docs/reports/` figure script named in the captions).

## Money

| Item | Cost | Justification |
|---|---|---|
| University GPU lab, about 60 GPU-hours over both semesters | $0 | Adapter fine-tunes. Free lab access. |
| Laptops | $0 | Already owned |
| Python, PyTorch, Transformers, PEFT, Yjs, React, LangGraph, Postgres, GitHub, Linear, Zoom | $0 | Open source or university plans |
| Cloud VM and managed Postgres | $20 to $40 per month | Reachable prototype (FR-8) |
| OpenAI o1 for the MAST few-shot judge | Pay as you go, receipts kept | Must match the paper’s model |
| Colab | $0 to $50 per month only if used | Fallback if the GPU lab is down |
| MAST data, QMSum | $0 | CC-BY-4.0 and MIT |

Do not say training costs $150 or $250. Do not name a specific lab GPU model unless the workbook in front of the professor does. The safe sentence is “university GPU lab, $0”.

## Architecture, if they go deep

- **Document state:** Yjs CRDT. Replicas converge without a central transform server. Convergence does not decide whose instruction was intended.
- **Command state:** append-only event log. SQLAlchemy. SQLite in CI, Postgres in Compose. Gapless sequence. Replay rebuilds state. Rejected actions are logged. ADR-002.
- **Fan-out:** Redis pub/sub when Redis is up, in-process bus otherwise. WebSocket stream to subscribers. OpenAPI for the HTTP API is unchanged.
- **Serving:** one predict route for all four models. Stubs until a bake-off winner exists.
- **Runtime (in review):** LangGraph plan, act, observe.
- **Client (owned by Manav):** Vite + React, Yjs, presence. Not the demo today.
- **Eval:** only `eval/` computes ROUGE, F1, and latency. Result records name the label source so human labels and judge labels stay separate.
- **Five fixed tools** on purpose. Rollback is defined for those tools, not for an open-ended agent.

ADRs:

- ADR-001 freezes SessionEvent and the HTTP API.
- ADR-002 persists the event log and adds stream fan-out.

## Functional requirements worth quoting

| ID | Requirement | Test |
|---|---|---|
| FR-1 | Up to 8 concurrent participants, one document | Load test. Replicas converge. |
| FR-2 | Roles enforced | Disallowed actions rejected. |
| FR-3 | Agent commands totally ordered | Replay matches state. |
| FR-4 | Audit trail: actor, time, target, cause | 100% of scripted actions present. |
| FR-5 | Hand-off | New owner recorded. |
| FR-6 | Interrupt | Agent halts within 2 seconds in tests. |
| FR-7 | Rollback across five tools | Prior state restored. |
| FR-8 | Cloud deployment | Clean deploy, smoke test. |
| FR-9 | Two actors redirecting one agent | Conflict event. Target recall at least 95%. |

## Likely questions

**Why not just use LangGraph or AutoGen?**  
Those coordinate agents under one supervisor. They do not model several humans giving conflicting instructions, and they do not give a session audit with interrupt and rollback. We use LangGraph as the runtime, not as the whole product.

**Why Yjs and a database?**  
Yjs merges the document. The log orders commands, records who acted, and makes interrupt and rollback possible. A CRDT alone cannot arbitrate intent.

**Is MAST one of your models?**  
No. It is the external baseline. The four models are M1–M4.

**Is QMSum the baseline?**  
No. QMSum supervises the catch-up summarizer. The baseline we reproduce is MAST.

**Have you beaten 0.94?**  
Not yet. 0.94 is the number we have to land near. The reproduction is in progress: data is downloaded and checked, prompt, parser, batch, and metrics are in review.

**What will you demo today?**  
Data extraction, cleaning, preprocessing, and quality assessment on MAST. Not a trained model.

**Who writes which section of the workbook?**  
Ayush: 1.1, business framing, resources. Naman: data plan and risks. Manav: technology survey and communication plan. Shriram: methodology, organization, applied examples. Pramod: requirements, deliverables, literature, schedule.

**What if the lab machine is wiped mid-training?**  
Adapters only, checkpoints off the machine, so the loss is the work since the last checkpoint. Colab is the fallback, not the plan.

**What if MAST does not reproduce?**  
Check the prompt and the scoring code before blaming the model. Confirm the judge is o1 few-shot, not zero-shot. The workbook states that zero-shot is weaker in the paper. If it still misses, MultiAgentBench is the documented fallback baseline, inference only.

**What about IRB and outside participants?**  
No recruitment outside the team until that question is settled. Internal sessions and synthetic training replays cover the gap. Test sets stay real and non-synthetic.

**Where is the critical path?**  
Schema, integration, sessions, frozen splits, study, defence. MAST is beside that chain, not on it.

## References to name if asked (full IEEE list is in the workbook)

1. Y Combinator, Requests for Startups, Fall 2026, Multiplayer AI.
2. Zhong et al., QMSum, NAACL-HLT 2021.
3. Cemri et al., Why do multi-agent LLM systems fail?, NeurIPS 2025 Datasets and Benchmarks.
4. Ellis and Gibbs, concurrency control in groupware, SIGMOD 1989.
5. Shapiro et al., conflict-free replicated data types, SSS 2011.
6. Nicolaescu et al., Yjs shared editing, GROUP 2016.
7. Wu et al., AutoGen, 2023.
8. Lewis et al., BART, ACL 2020. Surveyed, not the M1 plan.
9. Chung et al., Flan-T5 / instruction-tuned models, JMLR 2024. Surveyed, not the M1 plan.
10. Hu et al., LoRA, ICLR 2022.
11. He et al., DeBERTaV3, ICLR 2023.
12. Hong et al., MetaGPT, ICLR 2024.
13. LangGraph documentation.
14. CrewAI documentation.
15. Warner et al., ModernBERT, 2024.
16. Yang et al., Qwen3 technical report, 2025.
17. Zhu et al., MultiAgentBench, 2025. Fallback baseline only.

## Do not claim

- That M1–M4 are trained, scored, or have winners.
- That the MAST judge has been reproduced to 0.94.
- That the React client on main is a finished multiplayer app.
- That all MAST issues are merged. Data download is merged. Prompt, parser, batch, manifest, and metrics are in review or on branches.
- A paid cloud GPU price.
- That synthetic data is used in any test split.
