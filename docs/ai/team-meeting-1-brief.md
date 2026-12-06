# Team Meeting 1 answer sheet

Paste this whole file into ChatGPT before the meeting. Answer only from it. If a fact is not here, say it is not in the notes. Do not invent a score, a winner, a dollar amount, or a model we did not name.

Course: DATA 298A, Section 21, Team 4, Topic 4. Advisor Prof. Simon Shim. 8 October 2026.
Repo: https://github.com/ayushgawai/multiplayer-agent-sessions
Board: https://linear.app/data-298a-team-4/team/DAT
Workbook: docs/reports/T4.A4.docx
Design spec for the 20 candidates: docs/build-plan.html, section "Candidate matrix"
ISA screen: docs/meeting1/isa.html
Spoken walkthrough: docs/meeting1/isa-script.html

Two rooms. Professor: 10 slides, 17 minutes, then questions. ISA: the data pipeline, about 20 minutes, live code.

## The question he asked last time

He asked us to try a few models for each problem and then keep the one that works best for our case. That is the method. We have not finished the trials, so there is no final model yet.

Say it like this: "Each of the four problems is a bake-off of four candidates. One of the four is a simple floor, so we can see whether a bigger model is actually earning its place. They share the same data, the same three seeds, and the same training settings. We pick the winner on the validation split using that task's main metric. We touch the held-out test split once, after the winner is locked. A teammate who did not train it reruns that winner. None of those runs have happened yet. What is done is the list of candidates and, for Model 1 and Model 3, the config files."

Do not say we tried them and one won. Do not say we fine-tuned GPT-4. The candidates below are the ones we will run.

### How a winner gets picked

- Seeds are always 13, 29, and 47. Report the mean, the standard deviation, and each seed.
- Inside one task, every candidate uses the same epochs, sequence length, and batch. On the configs that exist, that is 3 epochs, 4096 tokens, batch 16.
- LoRA rank 16, alpha 32, dropout 0.05, target modules q_proj and v_proj, when the mode is LoRA.
- Primary metric decides. Ties and near-ties also look at latency and memory. For Model 3 the learned model also has to be safer than last-writer-wins, not only higher F1.
- Model 1's selection metric is validation ROUGE-L, with a check that the summary does not invent progress. We also report ROUGE-1, ROUGE-2, and BERTScore-F1.
- Model 4 does not get an accuracy score until the plan is a valid DAG.
- The test split is not used to choose. Session data is split by session_id, never by shuffling events from the same session into both sides.
- No full fine-tune of a model above 4B parameters. Adapters only. Checkpoints go through models/common/checkpointing.py.
- Serving is one route for whoever wins: POST /v1/models/{model_id}/predict. The handlers in serving/ are stubs until a winner exists.

### Model 1, catch-up summary. This semester. Owner Ayush. Configs are on main.

Input: a question plus a window of session events. Output: what happened, what is in progress, what is blocked. Supervised by QMSum (1,808 query-summary pairs, 232 meetings). Held-out target: mean ROUGE-L at least 28.2. That number is a floor from the QMSum literature, not a score we posted. Split path in the configs: data/splits/m1_v1/ (not created yet).

| id | What we will run | Why this one is in the four | File | Weights |
|---|---|---|---|---|
| m1-a | ModernBERT-base, extractive. It picks sentences and fills a fixed template. Not a generator. | Tells us whether we need a generative model at all. | eval/configs/m1-a.yaml | answerdotai/ModernBERT-base, revision 8949b909ec900327062f0ebf497f51aef5e6f0c8. Learning rate 2e-5. No LoRA. |
| m1-b | Qwen3-1.7B Instruct plus LoRA | The small generative model. Size effect, cheap end. | eval/configs/m1-b.yaml | Qwen/Qwen3-1.7B, revision 70d244cc86ccca08cf5af4e1e306ecf908b1ad5e. The build plan's name for this slot is Qwen3.5-1.7B. The file on disk pins Qwen3-1.7B, with a note that the matrix size matches that handle. Learning rate 2e-4. |
| m1-c | Qwen3.5-4B plus LoRA | Same family, larger. Size effect, big end. | eval/configs/m1-c.yaml | Qwen/Qwen3.5-4B, revision 851bf6e806efd8d0a36b00ddf55e13ccb7b8cd0a |
| m1-d | Gemma 4 E4B Instruct plus LoRA | A different family at about the same size as m1-c. | eval/configs/m1-d.yaml | google/gemma-4-E4B-it, revision ee0ef6023621cff504d758262d4e04895a5af4a2 |

What this four-way comparison isolates: generation versus extractive (a vs the others), small versus 4B (b vs c), Qwen versus Gemma at matched size (c vs d).

Ablation written in the yaml: context_events of 0, 5, and 20. Failure tags in the yaml: missed_blocker, hallucinated_progress, dropped_query_focus. The build plan also lists a token-window ablation of 512, 1024, 2048. The committed config is the event-count ablation.

Rough lab time from the build plan, not a measurement: about 0.5, 1.5, 3, and 3 GPU-hours per seed. Times 3 seeds is on the order of 24 GPU-hours for M1, on the university GPU lab, $0.

### Model 2, who is the instruction for. Next semester. Owner Naman. Config files are not written yet.

Input: one instruction, the last few events, the roster. Output: which participant it serves, or shared. Target: macro-F1 at least 0.75. Specified in docs/build-plan.html. Not on disk as yaml.

| id | Candidate | What it isolates |
|---|---|---|
| m2-a | TF-IDF plus logistic regression. Classical. CPU. | Whether a transformer is needed at all. |
| m2-b | DeBERTa-v3-base cross-encoder. microsoft/deberta-v3-base, 184M, fine-tune. | Sample efficiency on a small corpus. |
| m2-c | ModernBERT-base cross-encoder. | Long context without chunking, and speed. |
| m2-d | Qwen3.5-1.7B plus LoRA, classification head. | A decoder backbone on a classification task. |

Ablation in the plan: 0, 5, or 20 previous events. DeBERTa and ModernBERT must be truncated the same way. If DeBERTa cannot fit 20 events in 512 tokens, the result file records the chunking. Planned seed set: data/seed/m2_seed.jsonl, 150 examples, 15 synthetic transcripts. That file is not in the repo yet. Final numbers use real sessions, split by session, not the seed file.

### Model 3, accept, merge, or escalate. Next semester. Owner Manav. Configs are on main.

Input: two instructions that landed close together, plus who sent them and the document around them. Output: accept_a, accept_b, merge_both, or escalate. Target: macro-F1 at least 0.70, and fewer harmful merges than last-writer-wins. Split path in the configs: data/splits/m3_v1/ (not created yet).

| id | What we will run | Why it is in the four | File |
|---|---|---|---|
| m3-a | Last writer wins. A rule. No neural net. | The bar. If a learned model cannot beat this, we keep the rule. | eval/configs/m3-a.yaml |
| m3-b | ModernBERT-base pairwise cross-encoder. Same revision as m1-a. Learning rate 2e-5. | Cheapest learned option. | eval/configs/m3-b.yaml |
| m3-c | Qwen3.5-4B plus LoRA, four-way classification head. Same revision as m1-c. | Whether a generative backbone helps. | eval/configs/m3-c.yaml |
| m3-d | Same Qwen3.5-4B, few-shot prompt, no training. Prompt file models/m3_arbitration/prompt_fewshot.txt. That prompt file is not written yet. | Whether we need to train at all. | eval/configs/m3-d.yaml |

Ablation in the yaml: with and without document context, with and without the participant's role. Extra metrics: escalation precision, escalation recall, harmful_merge_rate, latency p50. Failure tags: under_escalated, over_escalated, wrong_winner, invalid_merge. Planned seed set: data/seed/m3_seed.jsonl, 120 pairs, 30 per class. Not in the repo yet.

PR #11 renames a serving stub label from escalate_human to escalate so it matches these four class names. That PR is open.

### Model 4, split the task and route it. Next semester. Owner Shriram. Config files are not written yet.

Input: a goal plus the five tools. Output: a DAG of subtasks in JSON, and for each node whether a human or an agent should do it. A plan that is not a valid DAG is not scored. Specified in the build plan only.

| id | Candidate | What it isolates |
|---|---|---|
| m4-a | A fixed template, and send every step to an agent. | Two dumb floors in one candidate. |
| m4-b | Qwen3.5-4B writes the plan. LightGBM routes each step. | The reference setup. |
| m4-c | Gemma 4 E4B writes the plan. Same LightGBM router. | Swap only the planner. |
| m4-d | Qwen3.5-4B does planning and routing in one prompt. | Whether the separate router is worth it. |

Router features in the plan: verb class, whether the tool exists, estimated steps, text length, how often that verb class succeeded before. Ablation: planner temperature 0.0 and 0.3, DAG depth cap 3 and 5. Planned seed set: data/seed/m4_seed.jsonl, 60 goals. Not in the repo yet. The runtime that would execute a plan is PR #6, not merged.

### The MAST judge is a fifth bake-off, not a fifth product model

The product models are M1 through M4. Separately, the build plan has four ways to score MAST traces, owned by Pramod:

| id | Judge | Purpose |
|---|---|---|
| base-a | The paper's setup. For us that means o1, few-shot, temperature 1.0. | The reproduction. Target near 0.94 accuracy, 0.80 F1, 0.77 kappa. |
| base-b | A cheaper hosted model, same prompt. | First step down in cost. |
| base-c | Qwen3.5-4B locally, same prompt. | Can a small open model judge. |
| base-d | ModernBERT trained on the MAST labels. | Can a classifier replace the LLM judge. |

On disk today: the frozen prompt models/baseline_mast/judge_prompt.txt (mast-judge-v1), the parser parse_judge.py (mast-parser-v1.1), the batch runner run_batch.py, the viewer view_results.py, and the metric code eval/metrics/classification.py. The judge has not been called. No base-a through base-d yaml files are in eval/configs/. The prompt sha256 is 6a73fd53d0e559cd0ee131adec530cf11f687f008132ae8c29a3eedff81bca7c.

### If he asks a follow-up

Why not just use one big model for all four? They are different outputs. A summary, a name from a roster, a four-way decision, and a DAG. One model would hide which part is hard.

Why ModernBERT as the small one? It is an encoder that can read a long window. For M1 it tests "just pick the right sentences." For M2 and M3 it is the cheap learned arm.

Why Qwen and Gemma both? Same size band, different family. If only one family works, that is a finding.

Why a last-writer-wins rule in M3? That is what people do today when two edits collide. The learned model has to beat that, including on harmful merges, or we do not ship it.

Why not BART or Flan-T5? They are in the literature survey. They are not in the four. The four are an extractive encoder plus two LoRA families.

Have you trained anything? No. GPU lab is where training will run, about 60 GPU-hours across both semesters in the workbook, about 50 in the build-plan table. Cost of the lab is $0. API calls for the prompted arms are pay as you go. Do not quote a cloud GPU rental price.

Who decides the winner? The validation metric, written down before the run, in the yaml field primary_metric. Not a meeting vote after seeing the test set.

## What is actually on main right now

On main: session service with the event log, serving stubs, M1 configs, M3 configs, MAST download, dictionary, taxonomy, frozen manifest, judge prompt, parser, viewer, batch runner, provenance, classification metrics, workbook.

Open pull requests: #6 LangGraph runtime (Shriram), #11 stub label rename (Manav), #12 client scaffold, #13 Yjs, #14 presence (Manav).

Not started: QMSum download (DAT-11), M2 and M4 yaml files, eval/harness.py, any training, any posted MAST score, the seed jsonl files, ADR-003 (DAT-52, in progress).

## Product, in case he asks what this is for

Several humans and several agents share one workspace. They edit, hand work off, interrupt an agent, and roll an action back. The document merges with Yjs. Commands go in an append-only Postgres log so we can replay, interrupt, and roll back. LangGraph is only the agent loop. Five tools: web_search, doc_read, doc_write, table_build, calc.

This semester: the platform, this data pipeline, the MAST reproduction, the harness, and the Model 1 bake-off. Next semester: M2, M3, M4, about 30 recorded sessions, and a study of single-player versus rules-only versus the learned system.

Targets that are not results: 8 participants, replay matches state, interrupt under 2 seconds, rollback works, ROUGE-L 28.2, macro-F1 0.75 and 0.70, a valid DAG before M4 is scored, MAST within 0.02 / 0.03 / 0.05 of 0.94 / 0.80 / 0.77.

## Literature, short

MAST, Cemri et al., NeurIPS 2025, arXiv:2503.13657. 14 failure modes, LLM judge. Table 2, o1 few-shot: accuracy 0.94, recall 0.77, precision 0.833, F1 0.80, kappa 0.77, on 1,642 traces. This is the baseline we reproduce.

QMSum, Zhong et al., NAACL 2021. 1,808 query-summary pairs. Trains Model 1 only. MIT. Not the baseline.

Yjs and CRDTs, Shapiro 2011 and Nicolaescu 2016. How the document converges. Ellis and Gibbs 1989 is operational transform, which we did not use.

AutoGen, Wu 2023, and MetaGPT, Hong, ICLR 2024. Agents under one supervisor. We use that as a reference for the runtime, not as the product. MetaGPT is also 430 of the MAST traces.

LoRA, Hu et al., ICLR 2022, is how the generator arms train. ModernBERT, Warner 2024. Qwen3, Yang 2025. DeBERTaV3, He, ICLR 2023, is the M2 encoder. MultiAgentBench, Zhu 2025, is the fallback baseline only if the MAST reproduction misses, and only for inference. BART and Flan-T5 were surveyed and are not in the bake-off.

## Related products

Docs and Figma share a canvas among humans and have no agent log. ChatGPT, Copilot, and Cursor are one person plus one agent. AutoGen, CrewAI, LangGraph, and MetaGPT coordinate agents under one supervisor. Notion AI and Gemini in Docs help whoever clicked. We add several humans and several agents in one audited session.

## People

Ayush: session service, serving, Model 1, infra, ADRs. Naman: data, this pipeline, Model 2. Manav: client, Yjs, Model 3, the MAST prompt, parser, and viewer. Shriram: runtime, Model 4, the MAST batch runner. Pramod: metrics and the comparison to the paper.

## Schedule and money

Critical path: schema (done), integration (this week), collect sessions, freeze splits, study, defence on 8 December 2026. MAST and Model 1 sit beside that path. Progress Report 2 is 22 October. Workbook 2 is 11 November.

GPU lab $0. Open source $0. A small cloud VM for the session service is about $20 to $40 a month. o1 for the MAST judge is pay as you go. The build plan's API column is on the order of tens of dollars across all prompted arms, not a GPU rental quote.

## ISA: walk the pipeline without skipping steps

Commands, from the repo root:

```bash
source .venv/bin/activate
python data/scripts/download_mast.py
python data/scripts/eda_mast.py
```

The second script should end with: QUALITY GATE: all checks passed.

### What a row is

One row is one published run of a multi-agent system. The file is data/mast/hf/MAD_full_dataset.json. 1,642 rows. About 190 MB. Six keys on every row: mas_name, llm_name, benchmark_name, trace_id, trace, mast_annotation.

mas_name is the framework. llm_name is the model inside that run. benchmark_name is the task family. trace_id is the index inside that source run. It always equals trace.index. It runs from 0 to 205. It is not unique across the file. There are 206 distinct values.

trace is an object with three fields: key, index, trajectory. trace.key is the name of the source run. There are 18 distinct keys. The pair (trace.key, trace_id) is unique for all 1,642 rows. That is the natural id in the data dictionary. The demo script instead assigns row_id from the order of the file, because trace_id alone repeats. The tuple (mas_name, benchmark_name, llm_name, trace_id) is only 1,552 unique, because some framework-model-task combinations come from two source runs. Example: Magentic on GAIA with GPT-4o is split across MagenticOne_GAIA_GPT4o (30 rows) and Magentic_One_GPT4o (165 rows).

trace.trajectory is the log as one string. Format depends on the framework. Lengths: minimum 1,262 characters, median 9,746, maximum 2,004,123.

mast_annotation is 14 keys, the same 14 on every row: 1.1 through 1.5, 2.1 through 2.6, 3.1 through 3.3. Values are the integer 1, the integer 0, or null. Nothing else. 22,932 integers and 56 nulls. A 1 means the paper's LLM judge marked that failure. These are not human labels. The dataset card says so, and data/mast/DATA_DICTIONARY.md repeats it.

### Where the 56 nulls are

They are not scattered. Four records are null on all 14 codes, 4 times 14 is 56. All four are ChatDev, ProgramDev-v2, CodeLlama, trace_id 4, 72, 73, and 81. Their trajectories are long: 564,931 to 837,072 characters. No other row has a null.

The dictionary says to drop or mask those four, and not to treat null as 0. The demo function stage2_clean does the other thing: it stores 0 and keeps the row, so the cleaned count stays 1,642 and matches the paper. If she asks which to trust for a paper reproduction, the dictionary is the careful reading. The demo keeps them so the quality gate can check "we still have the paper's 1,642." Both facts are true. Say which file you are pointing at.

### The 15 combinations that actually exist

Not every framework used every model on every benchmark. 15 combinations:

| Framework | Model | Benchmark | Rows |
|---|---|---|---|
| AG2 | GPT-4o | Olympiad | 206 |
| AG2 | GPT-4o | GSM | 30 |
| AG2 | Claude | GSM | 193 |
| AG2 | GPT-4o-mini | MMLU | 168 |
| MetaGPT | GPT-4o | ProgramDev | 130 |
| MetaGPT | Claude | ProgramDev | 100 |
| MetaGPT | Qwen | ProgramDev-v2 | 100 |
| MetaGPT | CodeLlama | ProgramDev-v2 | 100 |
| ChatDev | GPT-4o | ProgramDev | 130 |
| ChatDev | Qwen | ProgramDev-v2 | 100 |
| ChatDev | CodeLlama | ProgramDev-v2 | 100 |
| Magentic | GPT-4o | GAIA | 195 |
| OpenManus | GPT-4o | ProgramDev | 30 |
| AppWorld | GPT-4o | Test-C | 30 |
| HyperAgent | Claude | SWE-Bench-Lite | 30 |

Framework totals: AG2 597, MetaGPT 430, ChatDev 330, Magentic 195, OpenManus 30, AppWorld 30, HyperAgent 30.

Model totals: GPT-4o 751, Claude 323, Qwen 200, CodeLlama 200, GPT-4o-mini 168. The file has no version string past those names.

Benchmark totals: ProgramDev-v2 400, ProgramDev 390, GSM 223, Olympiad 206, GAIA 195, MMLU 168, Test-C 30, SWE-Bench-Lite 30. The human file calls the GSM benchmark GSM-Plus. The full file says GSM. Use the field you are looking at.

### Counts for each failure code

A trace can have many codes on at once, so these add up to more than 1,642. The null column is those same four records.

| Code | Name in definitions.txt | Family | Marked 1 | Marked 0 | Null |
|---|---|---|---|---|---|
| 1.1 | Disobey Task Specification | Specification | 591 | 1047 | 4 |
| 1.2 | Disobey Role Specification | Specification | 91 | 1547 | 4 |
| 1.3 | Step Repetition | Specification | 664 | 974 | 4 |
| 1.4 | Loss of Conversation History | Specification | 117 | 1521 | 4 |
| 1.5 | Unaware of Termination Conditions | Specification | 436 | 1202 | 4 |
| 2.1 | Conversation Reset | Misalignment | 80 | 1558 | 4 |
| 2.2 | Fail to Ask for Clarification | Misalignment | 265 | 1373 | 4 |
| 2.3 | Task Derailment | Misalignment | 353 | 1285 | 4 |
| 2.4 | Information Withholding | Misalignment | 24 | 1614 | 4 |
| 2.5 | Ignored Other Agent's Input | Misalignment | 370 | 1268 | 4 |
| 2.6 | Action-Reasoning Mismatch | Misalignment | 610 | 1028 | 4 |
| 3.1 | Premature Termination | Verification | 274 | 1364 | 4 |
| 3.2 | Weak Verification | Verification | 608 | 1030 | 4 |
| 3.3 | No or Incorrect Verification | Verification | 658 | 980 | 4 |

After the demo script turns null into 0, the "at least one failure" count is 1,237 of 1,642, which is 75.3 percent. The script's top five printed modes are 1.3, 3.3, 2.6, 3.2, 1.1.

Plain version: the common story in this corpus is an agent repeating a step, not really checking the answer, or doing something that does not match what it said it was doing. Information withholding is rare, 24 traces. Role violations are uncommon, 91.

Names live in data/mast/TAXONOMY.md, copied from data/mast/taxonomy/definitions.txt. examples.txt has no example for code 2.2. The judge prompt's answer template swaps the display names of 3.2 and 3.3 relative to definitions.txt. The dataset key 3.3 still means "No or Incorrect Verification" in TAXONOMY.md. Mention the swap only if she opens judge_prompt.txt.

### The 19-row human file

data/mast/hf/MAD_human_labelled_dataset.json. Different shape. Keys: round, mas_name, benchmark_name, trace_id, trace, annotations. trace here is a string, not an object. There is no llm_name and no mast_annotation. Three annotators, fields annotator_1, annotator_2, annotator_3.

Rounds: Round 1 has 5 records and 18 old codes. Round 2 has 5 records and 17 old codes. Round 3 has 5 records and 17 old codes, same titles as round 2, definition text not identical. The fourth group is spelled Generlazability in the file, 4 records, and those are the current 14 codes. Do not compare a Round 1 code 1.2 with a full-file code 1.2. They were different taxonomies. Do not join this file to the big file on trace_id. The ids are unrelated. Two of the Generlazability rows have mas_name and benchmark_name swapped in the source (GAIA written in the framework field). The file was not edited. Two ChatDev traces are byte-identical across Round 1 and Round 2, so 18 distinct texts in 19 rows. Two annotator_3 cells on trace_id 18 are NaN.

### Download script, function by function

File: data/scripts/download_mast.py. Linear DAT-28. Owner Naman.

HF_REPO_ID is mcemri/MAD. HF_REVISION is 95118ac951421753cf1deb87ddea3b01e693c41b. MAST_GITHUB_REVISION is a70542e541b2104ef8fcd785778179e173fb8d70. EXPECTED_TRACE_COUNT is 1642. EXPECTED_HUMAN_LABELLED_COUNT is 19.

HF_FILENAMES: MAD_full_dataset.json, MAD_human_labelled_dataset.json, README.md. They land in data/mast/hf/. Taxonomy files definitions.txt and examples.txt land in data/mast/taxonomy/. The JSON is gitignored. STATS.md is committed.

main parses --force, calls download_hf_release, download_github_taxonomy, inspect_dataset, write_stats_md.

download_hf_release uses hf_hub_download at that exact revision. If the file is already there and --force is off, it does not download again. It still hashes the file.

verify_checksum compares to EXPECTED_HF_CHECKSUMS. A mismatch raises ChecksumMismatchError. verify_taxonomy_checksum does the same for the two text files.

inspect_dataset calls verify_record_count. Wrong count raises RecordCountMismatchError.

write_stats_md rewrites data/mast/STATS.md. Do not hand-edit it. The copy on disk was generated 2026-10-07. Full file sha256 d636ac63dfc1c6af2d312e862f4b7d383b62d3898d431ccd0e7a79d21d85406f, size 199,574,367 bytes. Human file sha256 30a0c4075078e9a1b8c39bc608d2b5156cc64c6bda1f6fd262786eb81ff4a286, size 2,662,908 bytes. README sha256 1fd0504053da469b0af9f8b2e17180ee1a517be7e68f7e48f3a0756a3e5fe115. definitions.txt sha256 bfefa4f2c788fa1658f6879afa8a2b4577a027f224ce3e3b6ba0927dfd82f9ce. examples.txt sha256 3cf84f024eccecbb1f51deddae889bd8d14d55b539002665210555f00fe60964.

Licence CC-BY-4.0.

The frozen manifest is data/mast/eval_manifest.json, status FROZEN, DAT-30. It records the same pins. data/scripts/verify_eval_manifest.py checks it. The manifest freezes the download. It does not create a train and test split.

### EDA script, function by function

File: data/scripts/eda_mast.py. main calls stage1_extract, stage2_clean, stage3_preprocess, stage4_quality.

EXPECTED_CODES is the 14 strings. CATEGORY maps the first digit to "Specification issues", "Inter-agent misalignment", or "Task verification / termination".

stage1_extract loads the full JSON, the human JSON, and definitions.txt. It prints the path, the count, and the first 16 hex characters of the sha256. If a file is missing it tells you to run the download script.

stage2_clean walks every row:

1. Skip if the row is not an object.
2. Skip if trace_id is missing.
3. Skip if mast_annotation is not an object.
4. Skip if trace.trajectory is empty.
5. For each of the 14 codes, read the value. None becomes 0 and increments null_cells. 0, 1, true, or false becomes 0 or 1. Any other value drops the row.
6. Strip the three name fields. A missing name would become the string unknown. That does not happen in this release.
7. row_id is the index in the file. n_failures is the sum of the 14 binaries. trace_chars is the length of the trajectory string.

On this file: 0 rows dropped, 0 non-binary cells, 56 null cells set to 0, 1,642 rows kept.

stage3_preprocess builds the CSV columns: row_id, trace_id, mas_name, llm_name, benchmark_name, trace_chars, n_failures, failure_codes (active codes joined by a pipe), cat_specification, cat_misalignment, cat_verification, and fail_1_1 through fail_3_3. The dot in the code becomes an underscore in the column name. It writes data/mast/processed/mast_clean_summary.csv with csv.DictWriter. Header plus 1,642 data rows. The CSV is gitignored. There is no augmentation and no train/validation/test split in this step.

stage4_quality runs check, which prints PASS or FAIL:

- Record count vs paper: length is 1642.
- Unique row_id.
- Schema completeness: the fail_ columns exist, and names are present.
- Label domain: every label cell is 0 or 1.
- Taxonomy file present and non-empty.
- Human file is a list of 19 rows.

It also prints the composite-key count, 1,552 of 1,642, and does not fail on it. Then it prints framework, model, and benchmark counts, the top failure modes, the share of traces with at least one failure, and min, median, and max of trace_chars. The median in the script is chars[len // 2], which is 9,746. If any check fails, it raises SystemExit(1).

### Questions she can ask in a 20 minute demo

What is MAST? A public dataset from Cemri et al. of 1,642 multi-agent runs, each tagged with up to 14 failure modes, used by us as the baseline we reproduce.

Is this our training set? No. Model 1 trains on QMSum, which we have not downloaded yet. Models 2 to 4 will train on our own session logs. This file is the judge corpus.

Show me the code that downloads it. data/scripts/download_mast.py, function download_hf_release.

How do you know it is the right file? The commit is pinned, verify_checksum compares the sha256, inspect_dataset requires 1,642 rows, and STATS.md records the match.

What does cleaning change? Types. Tags become 0 or 1. Empty tags become 0. Names are stripped. A row_id is added. No row is removed on this file.

Why row_id? trace_id repeats. Point at stage2_clean. If she wants the id the dictionary prefers, it is trace.key plus trace_id, and that pair is unique.

What are the three groups? 1.x is the agent not following the task or the role. 2.x is agents getting out of sync with each other. 3.x is stopping too early or not checking the result.

What did you find? Three quarters of the runs have at least one failure. The big ones are repeating a step, not checking the answer, and an action that does not match the reasoning. AG2, MetaGPT, and ChatDev are most of the data.

Why are some groups only 30 rows? OpenManus, AppWorld, and HyperAgent are small slices of the release. The paper's set is unbalanced across frameworks. We did not rebalance it in this demo.

What is the CSV? The flat table from stage3_preprocess. One column per failure code.

What does the quality gate prove? The table still has the paper's 1,642 rows, ids are unique, labels are binary, and the taxonomy file is the one we downloaded.

Can I see a definition? data/mast/TAXONOMY.md.

## Architecture if the professor goes there

Document state is Yjs, PR #13, not merged. Command state is on main: SQLAlchemy, SQLite in CI, Postgres 16 in Compose, ADR-002. Sequence numbers are gapless. Rollback deletes events with seq greater than to_seq. session-service/app/replay.py rebuilds state from the log. Redis if REDIS_URL is set, otherwise in-process.

Routes in session-service/app/routes/sessions.py: POST /v1/sessions, POST /v1/sessions/{id}/join, GET and POST /v1/sessions/{id}/events, POST /v1/sessions/{id}/rollback, WebSocket /v1/sessions/{id}/stream. Health is GET /healthz.

Event types in session-service/app/schemas.py: doc_update, instruction, agent_step, tool_call, tool_result, interrupt, handoff, rollback, join, leave, arbitration, rejected. Roles: author, reviewer, observer. An observer write is stored as rejected.

ADR-001 freezes the HTTP API. ADR-002 adds storage without changing routes. ADR-003, the MAST prediction record, is proposed, not accepted.

## Do not claim

No model has been trained. No bake-off has a winner. We have not reproduced 0.94. The 1,642 labels are from the paper's judge, not from our annotators. The client and the LangGraph runtime are open pull requests. Do not quote a cloud GPU price. Synthetic seed rows are for pipeline development and are never mixed into a test table.
