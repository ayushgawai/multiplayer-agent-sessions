/* Shared deck. Audience and presenter both load this file. */
window.DECK = [
  {
    rubric: "Title",
    title: "One workspace, several hands",
    notes: [
      "Start here. Do not read the title. Say: most agent tools still assume one person and one agent. We are building the layer where several people and several agents share one live workspace.",
      "Point at the page on the right. The colored marks are people and an agent in the same document. The line at the bottom is the audit trail: edit, hand off, interrupt, rollback.",
      "Then: this walk-through follows Workbook 1. At the end we will run the data pipeline live."
    ],
    html: `
      <div class="title-stage">
        <p class="kicker">Team 4 · DATA 298A · Workbook 1</p>
        <h1>Several people.<br>One live session.</h1>
        <p class="lede">A shared workspace where humans and agents edit, hand off, interrupt, and roll back, with a complete record of who did what.</p>
        <div class="page-art" aria-hidden="true">
          <div class="ghost-line"></div>
          <div class="ghost-line short"></div>
          <div class="ghost-line"></div>
          <div class="ghost-line short"></div>
          <div class="live-line">catch me up on this session<span class="caret"></span></div>
          <div class="cursor c1"><svg viewBox="0 0 16 16"><path d="M1 1 L1 14 L5 10 L8 15 L10 14 L7 9 L12 9 Z" fill="#ff4b3e"/></svg><i>Ayush</i></div>
          <div class="cursor c2"><svg viewBox="0 0 16 16"><path d="M1 1 L1 14 L5 10 L8 15 L10 14 L7 9 L12 9 Z" fill="#2a4fff"/></svg><i>Naman</i></div>
          <div class="cursor c3"><svg viewBox="0 0 16 16"><path d="M1 1 L1 14 L5 10 L8 15 L10 14 L7 9 L12 9 Z" fill="#0c9a6a"/></svg><i>Agent</i></div>
        </div>
        <div class="tape"><b>edit</b> hand-off <b>interrupt</b> rollback <b>audit</b></div>
      </div>`
  },
  {
    rubric: "1.1 Background",
    title: "The product still assumes one author",
    notes: [
      "Background and the target problem. Agent models got much better. The interface did not. Y Combinator’s Fall 2026 request for startups calls this multiplayer AI: tasks that run for hours and involve a whole team.",
      "Three concrete failures. Someone joins late and cannot cheaply learn the state. It is unclear which person an instruction is for. Two people redirect the same agent at once and nothing arbitrates.",
      "MAST already shows multi-agent systems fail with no humans in the loop. Adding several humans makes that worse, not better. Our question is whether a shared session layer improves task quality and cuts harmful conflicts and catch-up time."
    ],
    html: `
      <p class="kicker">1.1 Background, need, and target problem</p>
      <div class="sheet reveal">
        <h2>Coordination leaked into side chats</h2>
        <div class="row three" style="margin-top:1rem">
          <div class="fail"><h3>Late join</h3><p>A person who arrives mid-session cannot cheaply learn what already happened.</p></div>
          <div class="fail"><h3>Unclear address</h3><p>It is not obvious which participant an instruction is meant to serve.</p></div>
          <div class="fail"><h3>Two steers</h3><p>Two actors redirect one agent at once. Nothing decides whose intent wins.</p></div>
        </div>
        <p class="muted" style="margin-top:auto">Goal of the study: better task quality, fewer harmful conflicts, less catch-up time, versus a single-player baseline.</p>
      </div>`
  },
  {
    rubric: "1.1 Methods",
    title: "Three goals, one rule for models",
    notes: [
      "Methods. Three goals. Platform: up to eight humans and agents, concurrent edit, hand-off, interrupt, rollback, full audit. Research: four learned components, M1 through M4. Reproducibility: reproduce the published MAST judge before we claim we improved anything.",
      "The document uses Yjs so replicas converge. Commands go through an event-sourced Postgres log so we can order them, stop them, and undo them. Five fixed tools, not a general agent framework.",
      "Each model is a four-candidate bake-off. Same data, same harness, seeds 13, 29, and 47. Winner locked on validation. A teammate who did not train it reproduces one run. Only that winner sees the held-out test. QMSum supervises Model 1 only. It is not a baseline."
    ],
    html: `
      <p class="kicker">1.1 Approaches and methods</p>
      <div class="sheet reveal">
        <h2>Platform, research, then a reproduced baseline</h2>
        <table>
          <tr><th>Goal</th><th>What “done” means</th></tr>
          <tr><td>Platform</td><td>Eight participants, roles, ordered commands, interrupt, rollback, audit trail.</td></tr>
          <tr><td>Research</td><td>M1 catch-up, M2 attribution, M3 arbitration, M4 routing. Each is a bake-off.</td></tr>
          <tr><td>Reproducibility</td><td>MAST LLM-as-judge, Table 2, row o1 few-shot, before any claim of improvement.</td></tr>
        </table>
        <p style="margin-top:1rem">Yjs merges the document. The Postgres log orders agent commands. QMSum is supervision for M1 only.</p>
      </div>`
  },
  {
    rubric: "1.1 Contributions",
    title: "What we will have contributed",
    notes: [
      "Contributions and applications. The system contribution is an open session platform with roles, an audit trail, interruption, and rollback. The research contribution is four measured models, one reproduced published baseline, and a controlled study: single-player, rules-only, and learned multiplayer.",
      "Read the thresholds as targets, not as results we already have. M1 is this semester. M2, M3, and M4 are next semester. Applications are long engineering workflows first, then incident response, support escalations, and collaborative research.",
      "298A delivers the data pipeline, the cloud prototype, the MAST baseline, the evaluation harness, and Model 1. 298B delivers the other three models and the study."
    ],
    html: `
      <p class="kicker">1.1 Expected contributions</p>
      <div class="sheet reveal">
        <h2>Four bake-offs. One winner each.</h2>
        <div class="row four" style="margin-top:0.6rem">
          <div class="lane"><b>M1</b><h3>Catch-up</h3><p>Held-out ROUGE-L at least 28.2. This semester.</p></div>
          <div class="lane"><b>M2</b><h3>Who is it for</h3><p>Macro-F1 at least 0.75. Next semester.</p></div>
          <div class="lane"><b>M3</b><h3>Merge or escalate</h3><p>Macro-F1 at least 0.70, and safer than last-writer-wins.</p></div>
          <div class="lane"><b>M4</b><h3>Route the work</h3><p>Valid plan first, then accuracy, latency, and cost.</p></div>
        </div>
        <p class="muted" style="margin-top:auto">Every reported number is the mean of three seeds with a 95% confidence interval.</p>
      </div>`
  },
  {
    rubric: "1.2 Requirements",
    title: "Each requirement names its test",
    notes: [
      "Requirements. Three families, all measurable. Functional: eight participants converge, replay matches state, every scripted action is in the log, interrupt within two seconds, rollback restores the prior state.",
      "AI: reproduce MAST within tolerance of accuracy 0.94, F1 0.80, kappa 0.77. Then the four bake-offs with the thresholds on the previous slide. At least fifty categorized failures later.",
      "Data: QMSum counts must match the paper. Splits are whole sessions, never single events. Test sets contain zero synthetic rows. MAST is 1,642 traces with checksums. Every prediction records which label source it was scored against, so human labels and judge labels never get mixed."
    ],
    html: `
      <p class="kicker">1.2 Functional, AI, and data requirements</p>
      <div class="sheet reveal">
        <h2>If we cannot test it, it is not a requirement</h2>
        <table>
          <tr><th>Family</th><th>Example</th><th>How we will know</th></tr>
          <tr><td>Functional</td><td>FR-3 ordered commands, FR-6 interrupt, FR-7 rollback</td><td>Replay matches. Halt within 2 seconds. Prior state restored.</td></tr>
          <tr><td>AI</td><td>AI-1 MAST o1 few-shot, then M1 through M4 bake-offs</td><td>Within 0.02 / 0.03 / 0.05 of 0.94, 0.80, 0.77. Then the model thresholds.</td></tr>
          <tr><td>Data</td><td>DR-4 session splits, DR-5 no synthetic test, DR-7 MAST</td><td>No session in two splits. Zero synthetic test rows. 1,642 checksummed traces.</td></tr>
        </table>
      </div>`
  },
  {
    rubric: "1.3 Deliverables",
    title: "Reports, a prototype, data, models",
    notes: [
      "Deliverables. Reports: abstract, progress reports, both workbooks, the MAST reproduction report, and the final report. Prototype: cloud session service led by Ayush, React client with presence led by Manav, LangGraph runtime led by Shriram.",
      "Data is Naman: pipeline, frozen manifests, the pilot corpus. Models: Ayush runs the M1 bake-off this semester. Naman, Manav, and Shriram run M2, M3, and M4 next semester. Pramod owns the shared harness and the published comparison.",
      "The controlled study, single-player versus rules-only versus learned multiplayer, is a 298B deliverable. Do not say it is done."
    ],
    html: `
      <p class="kicker">1.3 Deliverables</p>
      <div class="sheet reveal">
        <h2>This semester builds what next semester measures</h2>
        <table>
          <tr><th></th><th>298A</th><th>298B</th></tr>
          <tr><td>Reports</td><td>Abstract, progress reports, workbooks, MAST report</td><td>Final comparative analysis</td></tr>
          <tr><td>Prototype</td><td>Session service, client, runtime</td><td>Production-style deployment</td></tr>
          <tr><td>Data</td><td>MAST pipeline and manifest</td><td>Pilot corpus, frozen splits</td></tr>
          <tr><td>Models</td><td>M1 bake-off</td><td>M2, M3, M4 bake-offs</td></tr>
          <tr><td>Study</td><td>Harness and baseline</td><td>Single-player vs rules vs learned</td></tr>
        </table>
      </div>`
  },
  {
    rubric: "1.4 Technology",
    title: "Four families, none of them do this",
    notes: [
      "Technology survey. Four families. Collaborative editors like Docs and Figma give concurrent editing and presence, but only for humans. Assistants like ChatGPT, Copilot, and Cursor are one person. Sharing means pasting a transcript.",
      "Multi-agent frameworks, AutoGen, LangGraph, CrewAI, MetaGPT, coordinate agents with each other under one supervising user. AI inside Notion, Slack, or Docs is still per user. No session audit, no interrupt policy, no rollback.",
      "Our comparison of mechanisms: operational transform is mature but brittle. Yjs converges without a central transform server, but convergence is not intent. The event log gives order, audit, interrupt, and rollback. We use both. Yjs for the document, the log for commands."
    ],
    html: `
      <p class="kicker">1.4 Survey and comparison</p>
      <div class="sheet reveal">
        <h2>What exists, and the hole in it</h2>
        <table>
          <tr><th>Family</th><th>Examples</th><th>What it does not do</th></tr>
          <tr><td>Editors</td><td>Google Docs, Figma</td><td>No agent actors, no command order</td></tr>
          <tr><td>Assistants</td><td>ChatGPT, Copilot, Cursor</td><td>One person. Sharing is a transcript</td></tr>
          <tr><td>Multi-agent</td><td>AutoGen, LangGraph, CrewAI</td><td>Agents talk. One supervisor</td></tr>
          <tr><td>AI in the doc</td><td>Notion, Slack, Gemini</td><td>Per-user help. No session audit</td></tr>
        </table>
        <p style="margin-top:0.8rem">Chosen pair: Yjs for the document, an append-only Postgres log for commands.</p>
      </div>`
  },
  {
    rubric: "1.5 Literature",
    title: "Each paper has one job",
    notes: [
      "Literature. We classified papers by the job they do for this project, not by a reading list. MAST is the one baseline we reproduce: fourteen failure modes, a validated judge, 1,642 traces. QMSum is 1,808 query-summary pairs over 232 meetings. It supervises Model 1. We do not reproduce its BART number.",
      "Shapiro’s CRDTs and the Yjs paper justify convergent shared state. AutoGen and MetaGPT are runtime references, and evidence that coordination today is agent-to-agent with one human supervisor.",
      "The comparison: MAST has no multi-human conflicts. QMSum has no live catch-up. CRDTs have no agent intent. AutoGen has no attribution or arbitration. That combination is the gap."
    ],
    html: `
      <p class="kicker">1.5 Literature survey and comparison</p>
      <div class="sheet reveal">
        <h2>One job per paper</h2>
        <table>
          <tr><th>Work</th><th>Job here</th><th>Gap</th></tr>
          <tr><td>MAST, Cemri 2025</td><td>The baseline we reproduce</td><td>No multi-human conflicts</td></tr>
          <tr><td>QMSum, Zhong 2021</td><td>Supervision for Model 1 only</td><td>No live session catch-up</td></tr>
          <tr><td>CRDTs and Yjs</td><td>Why the document converges</td><td>No agent commands</td></tr>
          <tr><td>AutoGen, MetaGPT</td><td>Runtime reference</td><td>One supervising user</td></tr>
        </table>
      </div>`
  },
  {
    rubric: "1.5 Baseline",
    title: "The number we have to hit",
    notes: [
      "Stay on this slide. These are the published numbers, not ours yet. Cemri and colleagues, NeurIPS 2025 Datasets and Benchmarks, Table 2, row o1, few-shot. Accuracy 0.94, F1 0.80, Cohen’s kappa 0.77, against expert human annotation, on 1,642 traces.",
      "Our tolerance is tight on purpose: accuracy within 0.02, F1 within 0.03, kappa within 0.05. The judge is the paper’s o1 model with the released few-shot prompt. A different model can be reported only as a separate experiment.",
      "Agreement on all 1,642 judge labels is a consistency check. It is not the human-agreement result. The human-labelled file has 19 traces. That is the agreement study, not the 1,642."
    ],
    html: `
      <p class="kicker">1.5 Published baseline to reproduce</p>
      <div class="sheet reveal">
        <h2>MAST, Table 2, row o1 few-shot</h2>
        <div class="nums">
          <div class="num">0.94<span>Accuracy</span></div>
          <div class="num">0.80<span>F1</span></div>
          <div class="num">0.77<span>Kappa</span></div>
          <div class="num">1,642<span>Traces</span></div>
        </div>
        <p>Tolerances: within 0.02, 0.03, and 0.05. Code and data are pinned by commit. Full-scale judge agreement is reported separately and is not this result.</p>
      </div>`
  },
  {
    rubric: "2.1 Data",
    title: "Where data comes from and where it lives",
    notes: [
      "Data management, four verbs. Collect: MAST by a pinned download script, QMSum the same way, and later about thirty of our own sessions. Those sessions are event logs only, no audio or video, double annotated, identifiers replaced with pseudonyms.",
      "Store: the big files are not in git. MAST is reconstructed into data/mast/hf. Taxonomy sits beside it. Checksums and the 1,642 match are in data/mast/STATS.md. Manage: manifests and splits are versioned, and final comparisons use only frozen versions. Splits cut on session id.",
      "Use: QMSum trains and evaluates M1. The pilot corpus trains M2 through M4. MAST scores the baseline. All metrics are computed in eval/, nowhere else. Synthetic replays may augment training and are forbidden in test."
    ],
    html: `
      <p class="kicker">2.1 Collection, storage, management, use</p>
      <div class="sheet reveal">
        <h2>Three sources, one rule for tests</h2>
        <table>
          <tr><th></th><th>MAST</th><th>QMSum</th><th>Our sessions</th></tr>
          <tr><td>Role</td><td>Baseline</td><td>M1 supervision</td><td>M2, M3, M4</td></tr>
          <tr><td>Licence</td><td>CC-BY-4.0</td><td>MIT</td><td>Team, pseudonymous</td></tr>
          <tr><td>Lives</td><td>data/mast/hf</td><td>data/qmsum</td><td>event logs, not in git raw</td></tr>
          <tr><td>Test rule</td><td>Pinned manifest</td><td>Frozen split</td><td>No synthetic rows in test</td></tr>
        </table>
      </div>`
  },
  {
    rubric: "2.2 Method",
    title: "Eight stages, each with an exit",
    notes: [
      "Development methodology. This is an intelligent-system life cycle, not a feature checklist. Each stage has an exit check. Problem definition exits when the abstract is accepted. Literature exits when the baseline numbers are fixed to that MAST row. Data exits when the manifest and splits are frozen. Baseline exits inside the tolerances. Models exit when targets are met or the shortfall is written down. Integration exits on an end-to-end smoke test.",
      "We build in parallel against frozen contracts. SessionEvent is ADR-001. A change to a schema, route, or metric needs an ADR first. If one owner is late, the others build against a stub of the same interface.",
      "Tracking is the Linear team DAT. Cycles are two weeks. The instructor and the ISA are admins on that board."
    ],
    html: `
      <p class="kicker">2.2 Intelligent system life cycle</p>
      <div class="sheet reveal">
        <h2>You do not skip an exit check</h2>
        <div class="row" style="grid-template-columns: repeat(8, 1fr); gap: 0.45rem; margin-top: 0.8rem">
          ${["Problem","Papers","Data","Baseline","Models","Integrate","Evaluate","Report"].map((s,i)=>`<div class="lane"><b>${i+1}</b><p>${s}</p></div>`).join("")}
        </div>
        <p style="margin-top:auto">Contracts are frozen early so client, session service, and runtime move together. Interface changes go through an ADR.</p>
      </div>`
  },
  {
    rubric: "2.3 Organization",
    title: "One owner for each package",
    notes: [
      "Organization and the work breakdown. Exclusive ownership so two people are not editing the same package. Ayush is tech lead: repository, contracts, session service, serving, Model 1, infrastructure. Naman is data lead: MAST download, taxonomy, manifest, and later the pilot corpus. Manav is client lead: React and Yjs, presence, the MAST prompt and parser and viewer, and Model 3.",
      "Shriram is runtime lead: the LangGraph loop, tools, MAST batch and provenance, and Model 4. Pramod is evaluation lead: the harness, metrics, the published comparison, and the protocol.",
      "Cross-boundary work is a network call or a committed file. Table 14 in the workbook maps each package to Linear issues."
    ],
    html: `
      <p class="kicker">2.3 Work breakdown</p>
      <div class="sheet reveal">
        <h2>Five packages, five owners</h2>
        <div class="own"><strong>Ayush</strong><p>Session service, contracts, serving, Model 1, infrastructure</p></div>
        <div class="own"><strong>Naman</strong><p>MAST data, taxonomy, manifest, pilot corpus</p></div>
        <div class="own"><strong>Manav</strong><p>Client, presence, MAST prompt and parser, Model 3</p></div>
        <div class="own"><strong>Shriram</strong><p>Agent runtime, MAST batch and provenance, Model 4</p></div>
        <div class="own"><strong>Pramod</strong><p>Harness, metrics, published comparison, protocol</p></div>
      </div>`
  },
  {
    rubric: "2.4 Resources",
    title: "Training runs in the GPU lab",
    notes: [
      "Resources, with cost and why. Training is the university GPU lab, about sixty GPU-hours across both semesters, zero dollars. We train adapters, not full models above four billion parameters, and checkpoints are written off the local disk because a lab machine can be wiped.",
      "The open-source stack is zero: Python, PyTorch, Hugging Face, Yjs, React, LangGraph, Postgres, GitHub, Linear. The cloud VM and managed Postgres for the reachable prototype are about twenty to forty dollars a month. That is the deployment requirement, not the training budget.",
      "The MAST reproduction calls OpenAI’s o1, pay as you go, because that is the exact model in the paper. Receipts are kept. Colab is only a fallback if the GPU lab is unavailable. Licences: MAST is CC-BY-4.0, QMSum is MIT."
    ],
    html: `
      <p class="kicker">2.4 Hardware, software, tools, licences</p>
      <div class="sheet reveal">
        <h2>What we pay for, and what we do not</h2>
        <table>
          <tr><th>Resource</th><th>Cost</th><th>Why</th></tr>
          <tr><td>University GPU lab, about 60 GPU-hours</td><td>$0</td><td>Adapter training for the bake-offs</td></tr>
          <tr><td>Python, PyTorch, Yjs, LangGraph, Postgres</td><td>$0</td><td>Models, client, runtime, log</td></tr>
          <tr><td>Cloud VM and managed Postgres</td><td>$20 to $40 / month</td><td>A reachable prototype</td></tr>
          <tr><td>OpenAI o1 for the MAST judge</td><td>Pay as you go</td><td>The paper’s exact configuration</td></tr>
          <tr><td>MAST CC-BY-4.0, QMSum MIT</td><td>$0</td><td>Baseline and Model 1 supervision</td></tr>
        </table>
      </div>`
  },
  {
    rubric: "2.5 Gantt",
    title: "Who is doing what, through December",
    notes: [
      "Schedule, Gantt. Do not narrate every bar. Say the colors: green is done, orange is in progress around this week, slate is planned. The red line is today, Workbook 1.",
      "Point at owners on the labels. Naman on MAST data. Manav, Shriram, and Pramod on the judge pipeline. Ayush on the Model 1 bake-off after this gate. Model 2, 3, and 4 execution is not on this chart. It starts in 298B.",
      "If they ask where the picture came from: it is generated with the workbook, figure 1."
    ],
    html: `
      <p class="kicker">2.5 Gantt chart, owners and status</p>
      <div class="sheet reveal" style="padding:0.6rem">
        <img class="fig" src="figures/gantt.png" alt="Gantt chart for DATA 298A. Green done, orange in progress, slate planned. Red line is Workbook 1.">
      </div>`
  },
  {
    rubric: "2.5 PERT",
    title: "The chain that cannot slip",
    notes: [
      "PERT. Red boxes have zero slack. That chain is schema, integration gate, session collection, frozen splits, study, defence. You cannot record sessions before the system runs end to end, and you cannot freeze splits before annotation exists.",
      "Blue boxes have slack. MAST and the Model 1 bake-off are parallel. A slip there delays a number. It does not move the defence. That is why the baseline is inference on public data, not on the critical path.",
      "Read one duration if asked. Integration is about seven days of work on the chart with earliest finish at day 19 and slack zero."
    ],
    html: `
      <p class="kicker">2.5 PERT chart and critical path</p>
      <div class="sheet reveal" style="padding:0.6rem">
        <img class="fig" src="figures/pert.png" alt="PERT chart. Red critical path from schema to defence. Blue MAST and Model 1 in parallel.">
      </div>`
  },
  {
    rubric: "Pipeline demo",
    title: "Extract, clean, then look",
    notes: [
      "This is the pipeline demo. Switch to the terminal. From the repo root, with the virtualenv on: python data/scripts/download_mast.py then python data/scripts/eda_mast.py.",
      "Narrate the four stages as they print. Extract: pinned Hugging Face release plus the taxonomy, checksums in STATS.md. Clean: keep all 1,642 rows, labels coerced to zero or one. Preprocess: fourteen binary columns and three category rollups, written to a CSV. Quality: count matches the paper, schema complete, taxonomy present, nineteen-row human sample present. Then the short EDA: seven frameworks, top failure modes, trace lengths.",
      "End on the line QUALITY GATE all checks passed. If they ask why MAST: it is the baseline corpus, not Model 1 training data. The runbook is docs/demo1-data-pipeline.md."
    ],
    html: `
      <p class="kicker">Pipeline demo with the ISA</p>
      <div class="sheet reveal">
        <h2>Same four moves, on MAST</h2>
        <div class="row four">
          <div class="lane"><b>1</b><h3>Extract</h3><p>Pinned download. SHA-256 in STATS.md.</p></div>
          <div class="lane"><b>2</b><h3>Clean</h3><p>1,642 rows kept. Labels are 0 or 1.</p></div>
          <div class="lane"><b>3</b><h3>Preprocess</h3><p>14 codes, 3 categories, one CSV.</p></div>
          <div class="lane"><b>4</b><h3>Quality</h3><p>Count, schema, taxonomy, then EDA.</p></div>
        </div>
        <div class="cmd">python data/scripts/download_mast.py<br>python data/scripts/eda_mast.py</div>
      </div>`
  },
  {
    rubric: "Close",
    title: "Workbook is in. The gate is this week.",
    notes: [
      "Close. Workbook file is T4.A4.docx. References are IEEE, numbered 1 through 17, in the document. Do not read them. Offer the three links: the repo, the Linear board, and the demo runbook.",
      "Next on the calendar is Team Meeting 1, then finishing the MAST reproduction and running the Model 1 bake-off on the GPU lab.",
      "Stop talking and take questions. If a question is about a number, a file, or who owns something, use the briefing in docs/presentation/agent-brief.md. Do not invent a result we have not measured."
    ],
    html: `
      <div class="title-stage">
        <p class="kicker">References in the workbook, IEEE [1] through [17]</p>
        <h1>The session is the product.<br>The baseline comes first.</h1>
        <p class="lede">T4.A4.docx is the submission. The repository, the Linear board, and the demo runbook are the evidence behind it.</p>
        <div class="tape"><b>github.com/ayushgawai/multiplayer-agent-sessions</b></div>
      </div>`
  }
];
