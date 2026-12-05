window.SHOW = [
  {
    title: "Several people, one session",
    notes: [
      "Do not read the title. Say: agent tools still assume one person and one agent. We are building the layer where a team and its agents share one live workspace.",
      "Name the team once, then say this talk follows Workbook 1. The last slide is the data pipeline we will run.",
      "If they ask what semester this is: DATA 298A, Team 4, Topic 4, Professor Shim."
    ],
    html: `
      <div class="frame enter">
        <p class="label">Workbook 1</p>
        <h1>Several people, one session</h1>
        <p class="lead">Humans and agents edit together, hand work off, interrupt, and roll back. Every action stays in the record.</p>
        <p class="foot">Team 4. Ayush Gawai, Naman Chheda, Manav Patel, Shriram Dundigalla, Pramod Dindukurthi. 7 October 2026.</p>
      </div>`
  },
  {
    title: "The product still assumes one author",
    notes: [
      "The need. Models got better. The interface did not. When a task runs for hours, a whole team is involved, and coordination falls into side chats.",
      "Three failures. A late joiner cannot cheaply learn the state. It is unclear which person an instruction is for. Two people redirect the same agent and nothing decides who wins.",
      "The question in the workbook: does a shared session improve task quality, and cut harmful conflicts and catch-up time, compared with working alone?"
    ],
    html: `
      <div class="frame enter">
        <p class="label">Background</p>
        <h1>Side chats are doing the product’s job</h1>
        <div class="split">
          <div>
            <h2>Late join</h2>
            <p>Someone arrives mid-session and cannot cheaply learn what happened.</p>
            <h2>Unclear address</h2>
            <p>It is not obvious which person an instruction is meant to serve.</p>
          </div>
          <div>
            <h2>Two steers</h2>
            <p>Two actors redirect one agent at once. Nothing arbitrates.</p>
            <h2>Why it matters</h2>
            <p>Multi-agent systems already fail with no humans in the loop. A team makes that harder.</p>
          </div>
        </div>
      </div>`
  },
  {
    title: "Three goals",
    notes: [
      "Methods. Platform: up to eight humans and agents, concurrent edit, hand-off, interrupt, rollback, a full audit. The document uses Yjs. Commands sit in an append-only Postgres log. Five fixed tools, so rollback is defined.",
      "Research: four components, each a four-candidate bake-off. Same data, same harness, seeds 13, 29, and 47. Winner locked on validation. A teammate who did not train it checks one run. Only that winner sees the held-out test.",
      "Reproducibility: we reproduce the published MAST judge before we claim an improvement. QMSum supervises Model 1 only. It is not a baseline."
    ],
    html: `
      <div class="frame enter">
        <p class="label">Method</p>
        <h1>Build the room, then measure</h1>
        <table>
          <tr><th>Goal</th><th>What done means</th></tr>
          <tr><td>Platform</td><td>Eight participants. Roles, ordered commands, interrupt, rollback, audit.</td></tr>
          <tr><td>Research</td><td>Four bake-offs. Winner chosen on validation, then one held-out test.</td></tr>
          <tr><td>Reproducibility</td><td>MAST, Table 2, row o1 few-shot, before any claim that we did better.</td></tr>
        </table>
      </div>`
  },
  {
    title: "Four models",
    notes: [
      "Contributions. These thresholds are targets, not scores we already have. M1 is this semester. The other three are next semester.",
      "M1 is a catch-up summary for someone who joined late. Held-out ROUGE-L at least 28.2, mean of three seeds, with a confidence interval. M2 asks which person an instruction is for. Macro-F1 at least 0.75.",
      "M3 decides accept A, accept B, merge, or escalate, and must be safer than last-writer-wins. M4 must produce a valid plan before we score accuracy, latency, and cost. Applications start with long engineering work."
    ],
    html: `
      <div class="frame enter">
        <p class="label">Contributions</p>
        <h1>One winner per task</h1>
        <table>
          <tr><th></th><th>Job</th><th>Target</th><th>When</th></tr>
          <tr><td>M1</td><td>Catch a late joiner up</td><td>ROUGE-L at least 28.2</td><td>This semester</td></tr>
          <tr><td>M2</td><td>Who is this for</td><td>Macro-F1 at least 0.75</td><td>Next semester</td></tr>
          <tr><td>M3</td><td>Merge or escalate</td><td>Macro-F1 at least 0.70, safer than last write</td><td>Next semester</td></tr>
          <tr><td>M4</td><td>Route the work</td><td>Valid plan, then accuracy and cost</td><td>Next semester</td></tr>
        </table>
      </div>`
  },
  {
    title: "Requirements",
    notes: [
      "Every requirement has a test. Functional: eight people converge, replay matches the log, interrupt within two seconds, rollback restores the prior state.",
      "AI: land near the published MAST numbers, then run the four bake-offs. Accuracy within 0.02 of 0.94, F1 within 0.03 of 0.80, kappa within 0.05 of 0.77.",
      "Data: splits are whole sessions. Test sets contain no synthetic rows. MAST is 1,642 checksummed traces. Every score names whether it used human labels or judge labels."
    ],
    html: `
      <div class="frame enter">
        <p class="label">Requirements</p>
        <h1>If we cannot test it, it is not in</h1>
        <table>
          <tr><th></th><th>Example</th><th>The test</th></tr>
          <tr><td>Functional</td><td>Order, interrupt, rollback</td><td>Replay matches. Halt within 2 seconds.</td></tr>
          <tr><td>AI</td><td>MAST, then M1 to M4</td><td>Within 0.02, 0.03, and 0.05 of the published row.</td></tr>
          <tr><td>Data</td><td>Session splits, MAST</td><td>No leakage. No synthetic test rows. 1,642 traces.</td></tr>
        </table>
      </div>`
  },
  {
    title: "What already exists",
    notes: [
      "Technology survey. Four families, and none of them is this product. Docs and Figma are concurrent, but humans only. ChatGPT, Copilot, and Cursor are one person. Sharing means pasting a transcript.",
      "AutoGen, LangGraph, and CrewAI coordinate agents under one supervisor. Notion and Slack add AI inside a shared place, still per user, with no session audit.",
      "We did not pick one mechanism. Yjs merges the document. The event log orders commands and makes interrupt and rollback possible. Convergence is not the same as intent."
    ],
    html: `
      <div class="frame enter">
        <p class="label">Technology survey</p>
        <h1>Four families, one missing room</h1>
        <table>
          <tr><th>Family</th><th>Examples</th><th>Missing</th></tr>
          <tr><td>Editors</td><td>Docs, Figma</td><td>Agent actors</td></tr>
          <tr><td>Assistants</td><td>ChatGPT, Copilot, Cursor</td><td>More than one person</td></tr>
          <tr><td>Multi-agent</td><td>AutoGen, LangGraph, CrewAI</td><td>Several humans in conflict</td></tr>
          <tr><td>AI in the doc</td><td>Notion, Slack, Gemini</td><td>A session audit</td></tr>
        </table>
      </div>`
  },
  {
    title: "Literature",
    notes: [
      "Each paper has one job. MAST is the baseline we reproduce: fourteen failure modes and a validated judge. QMSum is 1,808 summaries over 232 meetings. It trains Model 1. We are not reproducing its BART score.",
      "The CRDT papers and Yjs explain why the document can converge. AutoGen and MetaGPT are how people build agent teams today, with one human in charge.",
      "The gap: none of them treats several humans and several agents in one live session, with attribution and arbitration."
    ],
    html: `
      <div class="frame enter">
        <p class="label">Literature</p>
        <h1>One job for each paper</h1>
        <table>
          <tr><th>Work</th><th>Job here</th><th>What it leaves open</th></tr>
          <tr><td>MAST, 2025</td><td>The baseline</td><td>No multi-human conflicts</td></tr>
          <tr><td>QMSum, 2021</td><td>Supervision for Model 1</td><td>No live catch-up</td></tr>
          <tr><td>CRDTs and Yjs</td><td>Shared document</td><td>No agent commands</td></tr>
          <tr><td>AutoGen, MetaGPT</td><td>Runtime reference</td><td>One supervising user</td></tr>
        </table>
      </div>`
  },
  {
    title: "MAST numbers",
    notes: [
      "Stop on this slide. These are the published numbers, not ours. Cemri and colleagues, NeurIPS 2025, Table 2, row o1, few-shot. Accuracy 0.94, F1 0.80, kappa 0.77, on 1,642 traces.",
      "Our tolerance is accuracy within 0.02, F1 within 0.03, kappa within 0.05. The judge has to be o1 with the paper’s few-shot prompt. Another model is a different experiment.",
      "The file with 19 human labels is the agreement study. It is not the 1,642. Agreement against all judge labels is a consistency check, reported separately."
    ],
    html: `
      <div class="frame enter">
        <p class="label">Published baseline</p>
        <h1>The row we have to land near</h1>
        <div class="stats">
          <div><b>0.94</b><span>Accuracy</span></div>
          <div><b>0.80</b><span>F1</span></div>
          <div><b>0.77</b><span>Kappa</span></div>
          <div><b>1,642</b><span>Traces</span></div>
        </div>
        <p class="foot">Table 2, row o1, few-shot. Not a result we have posted yet.</p>
      </div>`
  },
  {
    title: "Data",
    notes: [
      "Three sources. MAST is the baseline, downloaded by a pinned script, stored outside git, checksums in STATS.md. Licence CC-BY-4.0. QMSum is MIT and only for Model 1.",
      "Later, about thirty of our own sessions. Event logs only, no audio or video, double annotated, names replaced with pseudonyms.",
      "Tests never use synthetic rows. Splits cut on the whole session. Metrics are computed only in the shared eval folder."
    ],
    html: `
      <div class="frame enter">
        <p class="label">Data plan</p>
        <h1>Three sources, one test rule</h1>
        <table>
          <tr><th></th><th>MAST</th><th>QMSum</th><th>Our sessions</th></tr>
          <tr><td>Role</td><td>Baseline</td><td>Model 1 only</td><td>Models 2, 3, and 4</td></tr>
          <tr><td>Licence</td><td>CC-BY-4.0</td><td>MIT</td><td>Team, pseudonymous</td></tr>
          <tr><td>Where</td><td>data/mast, not in git</td><td>data/qmsum</td><td>Event logs</td></tr>
        </table>
      </div>`
  },
  {
    title: "Owners",
    notes: [
      "Exclusive ownership. Ayush: session service, contracts, Model 1, infrastructure. Naman: the data, including the MAST download. Manav: the client, presence, and Model 3, plus the MAST prompt and parser.",
      "Shriram: the agent runtime and Model 4, plus the MAST batch runner. Pramod: the harness, the metrics, and the comparison to the published numbers.",
      "If two packages meet, they meet through an API or a committed file. A schema change needs an ADR first."
    ],
    html: `
      <div class="frame enter">
        <p class="label">Organization</p>
        <h1>One owner each</h1>
        <div class="people">
          <div><strong>Ayush</strong> builds the session service and Model 1.</div>
          <div><strong>Naman</strong> owns the data.</div>
          <div><strong>Manav</strong> owns the client and Model 3.</div>
          <div><strong>Shriram</strong> owns the runtime and Model 4.</div>
          <div><strong>Pramod</strong> owns evaluation and the MAST comparison.</div>
        </div>
      </div>`
  },
  {
    title: "Cost",
    notes: [
      "Training is the university GPU lab. About sixty GPU-hours across both semesters. Zero dollars. We train adapters, and checkpoints are written off the machine because a lab session can be wiped.",
      "The open-source stack is zero. The reachable prototype, a VM and Postgres, is about twenty to forty dollars a month. That is hosting, not training.",
      "The MAST judge calls OpenAI o1, pay as you go, because that is the model in the paper. Receipts are kept. Colab is only if the lab is unavailable."
    ],
    html: `
      <div class="frame enter">
        <p class="label">Resources</p>
        <h1>Training costs nothing</h1>
        <table>
          <tr><th>What</th><th>Cost</th><th>Why</th></tr>
          <tr><td>University GPU lab</td><td>$0</td><td>About 60 GPU-hours of adapter training</td></tr>
          <tr><td>Python, Yjs, LangGraph, Postgres</td><td>$0</td><td>The stack</td></tr>
          <tr><td>Cloud VM</td><td>$20 to $40 a month</td><td>A prototype people can open</td></tr>
          <tr><td>OpenAI o1</td><td>Pay as you go</td><td>The paper’s exact judge</td></tr>
        </table>
      </div>`
  },
  {
    title: "Gantt",
    notes: [
      "Do not read every bar. Green is done. Orange is in progress around this week. Slate is planned. The red line is today.",
      "Point at names on the labels. Naman on the data. Manav, Shriram, and Pramod on the MAST pipeline. Ayush on the Model 1 bake-off after this gate.",
      "Model 2, 3, and 4 are not on this chart. They start next semester."
    ],
    html: `
      <div class="frame enter">
        <p class="label">Schedule</p>
        <h1>Who, through December</h1>
        <div class="figwrap"><img src="figures/gantt.png" alt="Gantt chart. Green done, orange in progress, slate planned."></div>
      </div>`
  },
  {
    title: "Critical path",
    notes: [
      "Red boxes have no slack. Schema, then the integration gate, then sessions, then frozen splits, then the study, then the defence. You cannot record sessions before the system runs, and you cannot freeze splits before they are annotated.",
      "Blue boxes have slack. MAST and Model 1 sit beside that chain. A slip there delays a number. It does not move the defence.",
      "That is why the baseline is public data and an API call, not a training run on the critical path."
    ],
    html: `
      <div class="frame enter">
        <p class="label">Schedule</p>
        <h1>The chain that cannot slip</h1>
        <div class="figwrap"><img src="figures/pert.png" alt="PERT chart. Red critical path from schema to defence. MAST and Model 1 in blue, parallel."></div>
      </div>`
  },
  {
    title: "Demo",
    notes: [
      "Switch to the terminal. From the repo, with the environment on, run the download script, then the EDA script.",
      "Narrate four stages. Extract: pinned download and checksums. Clean: all 1,642 rows kept, labels are zero or one. Preprocess: fourteen codes rolled into three categories. Quality: the count matches the paper, then a short look at frameworks and failure modes.",
      "Stop when it prints QUALITY GATE all checks passed. If they ask why this dataset: it is the baseline, not Model 1’s training data."
    ],
    html: `
      <div class="frame enter">
        <p class="label">Pipeline demo</p>
        <h1>Extract, clean, then look</h1>
        <table>
          <tr><th>Extract</th><th>Clean</th><th>Preprocess</th><th>Quality</th></tr>
          <tr><td>Pinned files and checksums</td><td>1,642 rows kept</td><td>14 codes, 3 categories</td><td>Count matches the paper</td></tr>
        </table>
        <div class="cmd">python data/scripts/download_mast.py<br>python data/scripts/eda_mast.py</div>
      </div>`
  },
  {
    title: "Close",
    notes: [
      "Workbook file is T4.A4.docx. The reference list is IEEE, in the document. Do not read it.",
      "Next is Team Meeting 1, then finishing the MAST reproduction and running the Model 1 bake-off on the GPU lab.",
      "Stop and take questions. Do not invent a measured result. The briefing for hard questions is docs/presentation/agent-brief.md."
    ],
    html: `
      <div class="frame enter">
        <p class="label">T4.A4.docx</p>
        <h1>The baseline comes first</h1>
        <p class="lead">github.com/ayushgawai/multiplayer-agent-sessions</p>
        <p class="foot">Linear board: linear.app/data-298a-team-4</p>
      </div>`
  }
];

(function () {
  const KEY = "t4-show-index";
  const deck = window.SHOW;
  let index = Number(localStorage.getItem(KEY) || 0);
  if (!Number.isFinite(index) || index < 0 || index >= deck.length) index = 0;
  const channel = ("BroadcastChannel" in window) ? new BroadcastChannel("t4-show") : null;
  const speaker = document.body.classList.contains("speaker");

  function paint(i, send) {
    index = (i + deck.length) % deck.length;
    localStorage.setItem(KEY, String(index));
    const slide = deck[index];
    if (speaker) {
      document.getElementById("said").innerHTML = slide.notes.map((p) => "<p>" + p + "</p>").join("");
      document.getElementById("count").textContent = (index + 1) + " / " + deck.length;
      document.getElementById("upcoming").textContent = deck[(index + 1) % deck.length].title;
      document.getElementById("mini").innerHTML = slide.html;
    } else {
      document.getElementById("deck").innerHTML = slide.html;
    }
    if (send && channel) channel.postMessage({ index });
  }

  if (channel) channel.onmessage = (e) => { if (e.data && typeof e.data.index === "number") paint(e.data.index, false); };
  window.addEventListener("storage", (e) => { if (e.key === KEY && e.newValue != null) paint(Number(e.newValue), false); });
  document.addEventListener("keydown", (e) => {
    if (["ArrowRight", "ArrowDown", "PageDown", " "].includes(e.key)) { e.preventDefault(); paint(index + 1, true); }
    else if (["ArrowLeft", "ArrowUp", "PageUp"].includes(e.key)) { e.preventDefault(); paint(index - 1, true); }
  });
  const open = document.getElementById("open-room");
  if (open) open.addEventListener("click", () => { window.open("index.html", "t4-room"); paint(index, true); });
  const timer = document.getElementById("timer");
  if (timer) {
    const t0 = Date.now();
    setInterval(() => {
      const s = Math.floor((Date.now() - t0) / 1000);
      timer.textContent = String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
    }, 1000);
  }
  paint(index, false);
})();
