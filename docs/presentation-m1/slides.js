/* Team 4 · Model 1 results and live demo deck. Same runtime as docs/presentation-wb2.
   Each slide: arc, num + kicker + title, rubric, speaker, secs, html (1920x1080 canvas), say (lines starting "CUE:"
   are stage directions), qa ([question, answer]). Numbers: eval/results/qmsum_aux/ and eval/results/m1-*-training/. */
(function () {
  /* ---------- icons (24px grid, stroked) ---------- */
  const P = {
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6.5 6.5-6.5s6.5 2.9 6.5 6.5"/><circle cx="17" cy="7" r="2.8"/><path d="M17 12.5c2.6 0 4.5 2.2 4.5 5"/>',
    bot: '<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 3.5V8M9 13h.01M15 13h.01M9.5 16.5h5"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>',
    filter: '<path d="M3 4h18l-7 9v6l-4 2v-8z"/>',
    shuffle: '<path d="M4 7h12l-3-3M20 17H8l3 3"/>',
    split: '<path d="M3 12h6M9 12l5-6h7M9 12l5 6h7"/>',
    chart: '<path d="M4 20V4M4 20h16M8.5 16v-5M13 16V8M17.5 16v-3"/>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
    db: '<ellipse cx="12" cy="5.5" rx="8" ry="3"/><path d="M4 5.5v13c0 1.7 3.6 3 8 3s8-1.3 8-3v-13M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7.5a4 4 0 018 0V11"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
    merge: '<circle cx="6" cy="5" r="2.2"/><circle cx="6" cy="19" r="2.2"/><circle cx="18" cy="12" r="2.2"/><path d="M6 7.2v9.6M6 8c0 3.5 4 4 9.8 4"/>',
    route: '<circle cx="5" cy="12" r="2.2"/><circle cx="19" cy="5" r="2.2"/><circle cx="19" cy="19" r="2.2"/><path d="M7.2 12H11l6-5.6M11 12l6 5.6"/>',
    terminal: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M7 9.5l3 2.5-3 2.5M12.5 15H17"/>',
    spark: '<path d="M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z"/>',
    link: '<path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1"/>',
    gauge: '<path d="M4 17a8 8 0 1116 0"/><path d="M12 17l4-5"/>',
    alert: '<path d="M12 3l9.5 17h-19z"/><path d="M12 10v4.5M12 17.5h.01"/>',
    play: '<path d="M8 5l11 7-11 7z"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    flag: '<path d="M5 21V4M5 4h12l-2.5 4L17 12H5"/>',
    doc: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>'
  };
  const I = (n, s = 28, w = 1.9) => `<svg class="ic" viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${P[n]}</svg>`;
  const arrow = (s = 34) => `<span class="arrow-r"><svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h15M13 6l6 6-6 6"/></svg></span>`;

  /* ---------- numbers (all from eval/results/qmsum_aux/*.json and eval/results/m1-*-training/) ---------- */
  const SEL = { // selection view: top-3 evidence vs human summary, 281 test queries
    "Lead-3": [21.87, 7.11, 14.85], "m1-a BM25": [24.66, 8.26, 16.88], "m1-b ModernBERT": [25.90, 9.25, 17.24]
  };
  const SEL_CI = [["ROUGE-1", 1.24, 0.43, 2.14], ["ROUGE-2", 1.00, 0.49, 1.58], ["ROUGE-L", 0.36, -0.21, 1.02]];
  const M1C = { // strict contract view (invalid output scores as empty)
    seeds: "mean of 3 seeds", bm25: [24.26, 8.25, 16.39], gen: [26.52, 9.72, 19.20], valid: 76,
    ci: [["ROUGE-1", 2.26, 0.53, 4.07], ["ROUGE-2", 1.47, 0.18, 2.74], ["ROUGE-L", 2.81, 1.34, 4.30]],
    vsub: { n: "~214", r1: [34.8, 24.7], rl: [25.2, 17.0], bs: [0.876, 0.830] } // per-seed valid subsets, averaged
  };
  const COL = { "Lead-3": "#b9b6ad", "m1-a BM25": "#15171d", "m1-b ModernBERT": "#2d4bf0", "m1-c Phi-4-mini": "#e3962b" };

  /* grouped bars: groups = metrics, bars = candidates */
  function barsSVG(data, w = 880, h = 520, max = 30) {
    const names = Object.keys(data), metrics = ["ROUGE-1", "ROUGE-2", "ROUGE-L"];
    const x0 = 70, x1 = w - 10, y0 = h - 70, y1 = 20, gw = (x1 - x0) / 3, bw = Math.min(64, (gw - 60) / names.length);
    const ys = (v) => y0 - (v / max) * (y0 - y1);
    const grid = [0, 10, 20, 30].filter((v) => v <= max).map((v) => `<line x1="${x0}" x2="${x1}" y1="${ys(v)}" y2="${ys(v)}" stroke="#ece9e2"/><text x="${x0 - 14}" y="${ys(v) + 7}" text-anchor="end">${v}</text>`).join("");
    const bars = metrics.map((m, g) => {
      const gx = x0 + g * gw + (gw - bw * names.length - 10 * (names.length - 1)) / 2;
      return names.map((n, k) => {
        const v = data[n][g], x = gx + k * (bw + 10), last = k === names.length - 1;
        return `<rect x="${x}" y="${ys(v)}" width="${bw}" height="${y0 - ys(v)}" rx="6" fill="${COL[n]}"/>
          <text x="${x + bw / 2}" y="${ys(v) - 10}" text-anchor="middle" fill="${last ? "#15171d" : "#767a85"}" font-weight="${last ? 750 : 550}" font-size="${last ? 21 : 18}">${v.toFixed(1)}</text>`;
      }).join("") + `<text x="${x0 + g * gw + gw / 2}" y="${y0 + 40}" text-anchor="middle" fill="#3a3e48" font-weight="650" font-size="21">${m}</text>`;
    }).join("");
    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="Instrument Sans" font-size="18" fill="#767a85">${grid}${bars}</svg>`;
  }
  const legend = (names) => `<div style="display:flex;gap:26px;flex-wrap:wrap">${names.map((n) =>
    `<span style="display:flex;align-items:center;gap:10px;font:600 20px var(--sans);color:var(--ink2)"><span style="width:18px;height:18px;border-radius:5px;background:${COL[n]}"></span>${n}</span>`).join("")}</div>`;

  /* forest plot of paired-bootstrap differences (95% CI) */
  function forestSVG(rows, lo = -1, hi = 5, w = 620, color = "#2d4bf0") {
    const lx = 130, rx = w - 20, rh = 92, h = rows.length * rh + 60, xs = (v) => lx + ((v - lo) / (hi - lo)) * (rx - lx);
    const ticks = []; for (let t = Math.ceil(lo); t <= hi; t++) ticks.push(t);
    const axis = ticks.map((t) => `<line x1="${xs(t)}" x2="${xs(t)}" y1="10" y2="${h - 50}" stroke="${t === 0 ? "#15171d" : "#ece9e2"}" stroke-width="${t === 0 ? 2 : 1}" ${t === 0 ? 'stroke-dasharray="6 5"' : ""}/>
      <text x="${xs(t)}" y="${h - 20}" text-anchor="middle">${t > 0 ? "+" : ""}${t}</text>`).join("");
    const body = rows.map(([m, d, a, b], i) => {
      const y = 50 + i * rh, sig = a > 0;
      return `<text x="0" y="${y + 7}" fill="#3a3e48" font-weight="650" font-size="21">${m}</text>
        <line x1="${xs(a)}" x2="${xs(b)}" y1="${y}" y2="${y}" stroke="${sig ? color : "#b9b6ad"}" stroke-width="6" stroke-linecap="round"/>
        <circle cx="${xs(d)}" cy="${y}" r="11" fill="${sig ? color : "#b9b6ad"}" stroke="#fff" stroke-width="3"/>
        <text x="${xs(d)}" y="${y - 22}" text-anchor="middle" fill="${sig ? "#15171d" : "#767a85"}" font-weight="750" font-size="21">${d > 0 ? "+" : ""}${d.toFixed(2)}</text>
        <text x="${xs(d)}" y="${y + 38}" text-anchor="middle" font-size="16">[${a.toFixed(2)}, ${b.toFixed(2)}]</text>`;
    }).join("");
    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="Instrument Sans" font-size="17" fill="#767a85">${axis}${body}</svg>`;
  }

  /* catch-up card: m1-b output on the team story (client/src/data/team-story.json), chips = event order */
  const CAT = [
    ["Completed", "#13936a", [["Test run finished: m1-c beats BM25 on ROUGE-L by 2.81 points.", 6], ["Routing done: 9 tasks, 4 sent to agents and 5 to people.", 7]]],
    ["Blocked", "#d6452a", [["Status labels are blocked on the two sessions with missing event logs.", 14]]],
    ["Decisions", "#6b3fd4", [["m1-b serves the live join path; m1-c stays offline.", 16], ["We keep the three status labels and drop the partial label.", 18]]],
    ["Pending", "#8a5208", [["Pramod, please add the m1-d numbers to the results table.", 22]]]
  ];
  const cite = (n) => `<span style="display:inline-block;margin-left:8px;padding:1px 10px;border-radius:999px;border:1.5px solid #c8d0ff;background:var(--blue-soft);color:var(--blue-ink);font:700 16px var(--mono)">#${n}</span>`;
  const catchCard = (top, left, width) => `<div class="card" style="position:absolute;left:${left}px;top:${top}px;width:${width}px;padding:26px 30px">
    <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px"><span class="label">While you were away</span><span class="chip blue" style="margin-left:auto;font-size:16px">m1-b · 0.3 s</span></div>
    ${CAT.map(([h, c, items]) => `<div style="margin-top:12px"><div style="font:700 21px var(--sans);color:${c}">${h}</div>
      ${items.map(([t, n]) => `<div style="font:500 19px/1.4 var(--sans);color:var(--ink2);margin-top:4px">${t}${cite(n)}</div>`).join("")}</div>`).join("")}
  </div>`;

  /* end-to-end flow */
  function flowSVG() {
    const box = (x, y, w, h, t, s, k = "b") => {
      const st = { b: ["#ffffff", "#d6d2c8", "#15171d", "#767a85"], blue: ["#e9edff", "#c8d0ff", "#1a2fb0", "#4a5bc4"], ink: ["#15171d", "#15171d", "#ffffff", "#b8bcc7"] }[k];
      return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="16" fill="${st[0]}" stroke="${st[1]}" stroke-width="2"/>
        <text x="${x + w / 2}" y="${y + h / 2 - 6}" text-anchor="middle" font-size="25" font-weight="650" fill="${st[2]}">${t}</text>
        <text x="${x + w / 2}" y="${y + h / 2 + 26}" text-anchor="middle" font-size="18" fill="${st[3]}">${s}</text>`;
    };
    const ln = (d) => `<path d="${d}" fill="none" stroke="#2d4bf0" stroke-width="3" marker-end="url(#ahb)"/>`;
    const tag = (x, y, t) => `<text x="${x}" y="${y}" text-anchor="middle" font-size="18" fill="#2d4bf0" font-weight="650">${t}</text>`;
    return `<svg viewBox="0 0 1680 200" width="1680" height="200" font-family="Instrument Sans">
      <defs><marker id="ahb" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#2d4bf0"/></marker></defs>
      ${box(0, 40, 300, 120, "Late joiner", "joins with a code")}
      ${box(420, 40, 340, 120, "Session service", "ordered event log", "b")}
      ${box(880, 40, 360, 120, "M1 serving", "m1-b · validated output", "ink")}
      ${box(1360, 40, 320, 120, "Client", "cited catch-up", "blue")}
      ${ln("M300,100 L412,100")}${ln("M760,100 L872,100")}${ln("M1240,100 L1352,100")}
      ${tag(356, 86, "join")}${tag(816, 86, "events")}${tag(1296, 86, "claims")}
    </svg>`;
  }

  const tile = (ic, h, p, cls = "", extra = "") => `<div class="card tile"><div style="display:flex;align-items:center;gap:14px"><div class="icwrap ${cls}">${I(ic, 30)}</div>${extra}</div><h3>${h}</h3><p>${p}</p></div>`;
  const stat = (v, l, c = "var(--ink)") => `<div><div class="mid" style="color:${c}">${v}</div><div style="font:500 21px/1.35 var(--sans);color:var(--ink2);margin-top:10px;max-width:330px">${l}</div></div>`;

  window.DECK = [
    /* ================= 0 · Title ================= */
    {
      arc: 0, bare: true, rubric: "Model 1 · opening", speaker: "Ayush", secs: 40,
      title: "Catch me up: Model 1 results and live demo",
      html: `
        <div class="t-title" style="width:1680px">
          <div class="kicker">DATA 298A · Team 4 · Model 1 · results and live demo</div>
          <div class="hero">Catch me <em>up</em></div>
          <p class="sub" style="max-width:1100px">Join a live session of people and agents late, and get a catch-up where every claim cites the event it came from. Trained, tested against baselines, and running in the platform.</p>
        </div>
        <div style="position:absolute;left:120px;right:120px;top:640px;display:grid;grid-template-columns:repeat(4,1fr);gap:40px">
          ${stat("+1.24", "ROUGE-1 over BM25 for the trained selector m1-b, 95% CI above zero", "var(--blue)")}
          ${stat(`+${M1C.ci[2][1].toFixed(2)}`, "ROUGE-L over BM25 for the generator m1-c, 95% CI above zero", "var(--amber-ink)")}
          ${stat("100%", "of m1-b catch-ups pass the output contract, every claim cited", "var(--green)")}
          ${stat("281", "held-out test meetings never seen in training, 3 seeds each")}
        </div>`,
      say: [
        "I'll show Model 1, the catch-up model, from training to the running product.",
        "The problem: you join a session where people and agents have been working for an hour. What did you miss? Model 1 answers that, and every claim it makes points to the exact event in the log that supports it.",
        "Four numbers to keep in mind: our trained selector beats the keyword baseline, our fine-tuned generator beats it by more, every selector output passes the contract, and all of it is measured on 281 held-out queries."
      ],
      qa: [
        ["Is this the ADR-005 winner?", "Not yet. These are results on QMSum, a public meeting-summarisation set. The formal winner is picked on our annotated product-session split with critical-fact recall, which is the next step."],
        ["Why QMSum?", "It has long multi-speaker transcripts with query-focused human summaries. That is the closest public match to 'what happened while I was away'."]
      ]
    },

    /* ================= 1 · The task ================= */
    {
      arc: 0, num: "1", kicker: "The task", rubric: "Model 1 · task and contract", speaker: "Ayush", secs: 50,
      title: "Four questions, and every answer cites its event",
      html: `
        <div style="position:absolute;left:0;top:0;width:760px;display:flex;flex-direction:column;gap:22px">
          ${[["check", "What was completed?", "results, finished steps", "green"],
             ["alert", "What is in progress or blocked?", "running work and what stops it", "amber"],
             ["flag", "What was decided?", "arbitrations, interrupts, decisions", ""],
             ["clock", "What is still pending?", "open instructions, hand-offs", "ink"]].map(([ic, h, p, c]) =>
            `<div style="display:flex;gap:20px;align-items:center"><div class="icwrap ${c}">${I(ic, 30)}</div><div><div style="font:650 30px var(--display)">${h}</div><div class="muted" style="font:500 20px var(--sans);margin-top:2px">${p}</div></div></div>`).join("")}
          <div class="strip blue" style="margin-top:14px">${I("shield", 30)}<span>Contract <span class="mono" style="font-size:21px">m1-output-v1</span>: a claim must cite an event that exists, or the output is rejected</span></div>
        </div>
        ${catchCard(0, 840, 840)}
        <div class="strip ink" style="position:absolute;left:0;right:0;bottom:0">${I("play", 28)}<span>Real m1-b output on our team's demo day: 5 people, 5 agents, 4 sessions, 22 events</span></div>`,
      say: [
        "The catch-up answers four questions: what was completed, what is in progress or blocked, what was decided, and what is still pending.",
        "On the right is real output from our running system, on our own team's demo day: five people and five agents across four sessions. Each chip is the sequence number of the event the claim comes from, so the late joiner can check it in one click.",
        "We froze this as a contract before training anything. A validator rejects any output that cites an event that does not exist, so every model is held to the same rule."
      ],
      qa: [
        ["Does the validator check that the cited event supports the claim?", "It checks that the event exists and that claims are not duplicated. Whether the event supports the claim is measured separately on the annotated split, as the unsupported-claim rate."],
        ["Where does this output come from?", "scripts/seed_demo_session.py creates the session through the real session-service API. On join, the service calls the M1 serving endpoint and m1-b produces this catch-up."]
      ]
    },

    /* ================= 2 · Candidates ================= */
    {
      arc: 1, num: "2", kicker: "Candidates", rubric: "Model 1 · candidates and training", speaker: "Ayush", secs: 50,
      title: "Two baselines, three trained models, one contract",
      html: `
        <div style="position:absolute;left:0;right:0;top:0;display:grid;grid-template-columns:repeat(5,1fr);gap:20px">
          ${tile("doc", "Lead-3", "First three events. The floor.", "ink", `<span class="chip">baseline</span>`)}
          ${tile("filter", "m1-a BM25", "Keyword ranking plus the fixed template. No training.", "ink", `<span class="chip">baseline</span>`)}
          ${tile("target", "m1-b ModernBERT", "Fine-tuned cross-encoder picks the events. Extractive: claims are event text.", "", `<span class="chip blue">ours</span>`)}
          ${tile("spark", "m1-c Phi-4-mini", "QLoRA generator writes the catch-up as JSON with citations.", "amber", `<span class="chip amber">ours</span>`)}
          ${tile("spark", "m1-d Qwen3.5-4B", "Same recipe, larger base. Ties BM25; m1-c wins.", "amber", `<span class="chip amber">ours</span>`)}
        </div>
        <div class="card" style="position:absolute;left:0;right:0;bottom:0;padding:26px 34px">
          <table class="mini"><thead><tr><th>Trained model</th><th>Data</th><th>Recipe</th><th>Per seed</th><th>Seeds</th></tr></thead><tbody>
            <tr><td>m1-b ModernBERT-base</td><td>QMSum train · 1,257 queries</td><td>3 epochs · weak relevance labels · 4 negatives per positive</td><td>~11 min</td><td>13 · 29 · 47</td></tr>
            <tr><td>m1-c Phi-4-mini</td><td>same split</td><td>QLoRA 4-bit, r 16 · 3 epochs · 1,024 tokens · 7.9 GB peak</td><td>~58 min</td><td>13 · 29 · 47</td></tr>
            <tr><td>m1-d Qwen3.5-4B</td><td>same split</td><td>QLoRA 4-bit, r 16 · 3 epochs · 1,024 tokens · 8.9 GB peak</td><td>~2.8 h</td><td>13 · 29 · 47</td></tr>
          </tbody></table>
          <div class="muted" style="font:500 18px var(--sans);margin-top:14px">All training on one RTX 5080 Laptop GPU, 16 GB. Configs in eval/configs/m1-*.yaml.</div>
        </div>`,
      say: [
        "We compare five systems under the same contract. Two baselines: Lead-3, just the first three events, and BM25, keyword ranking with no training. BM25 is the control any trained model has to beat.",
        "Then three trained models. m1-b is a fine-tuned ModernBERT that picks which events matter; its claims are the events' own text, so it cannot invent anything. m1-c and m1-d are small language models fine-tuned with QLoRA to write the catch-up themselves.",
        "Every model is trained with three seeds, all on one laptop GPU."
      ],
      qa: [
        ["Why three seeds?", "ADR-005 requires it, so a gain cannot come from one lucky run. m1-b's three seeds land within 0.3 points of each other."],
        ["What are the weak labels?", "A span counts as relevant if it is among the 3 spans sharing the most content words with the reference summary. Training only; never used as test labels."],
        ["Why 1,024 tokens for the generators?", "At 4,096 tokens the batches spilled out of the 16 GB card and a step took about 5 minutes. The cap was set before any test result and is part of the planned context-length ablation."]
      ]
    },

    /* ================= 3 · m1-b results ================= */
    {
      arc: 2, num: "3", kicker: "Result 1 · selector", rubric: "Model 1 · m1-b vs baselines", speaker: "Ayush", secs: 60,
      title: "The trained selector beats both baselines",
      html: `
        <div style="position:absolute;left:0;top:0;width:900px">
          ${legend(Object.keys(SEL))}
          <div style="margin-top:18px">${barsSVG(SEL, 900, 520, 30)}</div>
        </div>
        <div class="card" style="position:absolute;right:0;top:0;width:700px;padding:26px 34px 10px">
          <div class="label">m1-b minus BM25 · paired bootstrap · 95% CI</div>
          <div style="margin-top:16px">${forestSVG(SEL_CI, -1, 3, 630)}</div>
        </div>
        <div class="strip blue" style="position:absolute;right:0;bottom:0;width:700px">${I("check", 30)}<span>3 seeds within 0.3 points · 100% contract-valid</span></div>`,
      say: [
        "First result. On 281 held-out queries we take each model's top three events and compare them to the human summary.",
        "The trained selector, in blue, beats Lead-3 on every metric and beats BM25 on all three ROUGE scores. That is the mean of three seeds.",
        "On the right, the paired bootstrap. The gains on ROUGE-1 and ROUGE-2 have confidence intervals entirely above zero, so this is not noise. And every one of its outputs passes the contract."
      ],
      qa: [
        ["ROUGE-L and BERTScore?", "ROUGE-L is +0.36 with a CI that includes zero, and BERTScore is a tie (difference under 0.001). The significant gains are ROUGE-1 and ROUGE-2."],
        ["What does it cost?", "About 0.9 s per query at p95 on the GPU, against 11 ms for BM25. On a laptop CPU it answers a 12-event session in about 0.1 s once loaded. Re-ranking only BM25's top spans is the planned speed-up."],
        ["Where does it lose?", "Per query it is not a clean sweep: on ROUGE-1 it wins 128, ties 34 and loses 119. Its wins are larger than its losses. The explorer shows losses too."]
      ]
    },

    /* ================= 4 · m1-c results ================= */
    {
      arc: 2, num: "4", kicker: "Result 2 · generator", rubric: "Model 1 · m1-c vs BM25", speaker: "Ayush", secs: 60,
      title: "The generator beats BM25 on every ROUGE score",
      html: `
        <div style="position:absolute;left:0;top:0;width:760px">
          ${legend(["m1-a BM25", "m1-c Phi-4-mini"])}
          <div style="margin-top:18px">${barsSVG({ "m1-a BM25": M1C.bm25, "m1-c Phi-4-mini": M1C.gen }, 760, 470, 30)}</div>
          <div class="muted" style="font:500 18px/1.4 var(--sans);margin-top:4px">Full catch-up vs human summary · strict scoring: an output that fails the contract counts as empty · ${M1C.seeds}</div>
        </div>
        <div class="card" style="position:absolute;right:0;top:0;width:820px;padding:26px 34px 10px">
          <div class="label">m1-c minus BM25 · paired bootstrap · 95% CI</div>
          <div style="margin-top:16px">${forestSVG(M1C.ci, -1, 5, 750, "#e3962b")}</div>
        </div>
        <div class="card" style="position:absolute;right:0;bottom:0;width:820px;padding:22px 34px;display:flex;gap:36px;align-items:center">
          <div class="label" style="width:190px;line-height:1.4">On valid outputs, ${M1C.vsub.n} per seed</div>
          ${[["ROUGE-1", M1C.vsub.r1], ["ROUGE-L", M1C.vsub.rl], ["BERTScore", M1C.vsub.bs]].map(([m, [a, b]]) =>
            `<div><div style="font:700 36px var(--display);color:var(--amber-ink)">${a < 1 ? a.toFixed(3) : a.toFixed(1)}</div><div class="muted" style="font:500 18px/1.35 var(--sans)">${m}<br>BM25 ${b < 1 ? b.toFixed(3) : b.toFixed(1)}</div></div>`).join("")}
        </div>`,
      say: [
        "Second result: the generator. Here we score the whole catch-up the model writes, against the same human summary, and we score strictly: if an output breaks the contract, it counts as empty.",
        "Even with that penalty, m1-c beats BM25 on all three ROUGE scores, and all three confidence intervals are above zero, ROUGE-L included. That is the metric the selector could not move.",
        "Bottom right: on the outputs that pass the contract, the gap is much larger, ROUGE-L 25 against 17, and BERTScore 0.876 against 0.830. So the next lever is simple: make more outputs valid."
      ],
      qa: [
        ["How many outputs are invalid, and why?", `About ${100 - M1C.valid}% per seed. Mostly a repeated claim, or JSON cut off at the 768-token generation limit. A duplicate-claim filter and a larger generation budget are the next fixes.`],
        ["Can the generator hallucinate?", "It can cite a real event that does not support its claim; the contract checks that the event exists, not that it supports the claim. That is why the annotated split measures unsupported claims. m1-b cannot make that error, so the two are complementary: m1-c writes better summaries, m1-b gives the safest catch-up."],
        ["Why is BM25 different from the previous slide?", "Different view. The previous slide scored the top-3 evidence; this one scores the full structured catch-up, the same view for both models."],
        ["What about m1-d, the larger Qwen model?", "Seed 13 is scored: ROUGE-L 17.09 against BM25's 16.39, and that interval includes zero. On its valid outputs it is about as good as m1-c, but 31% of its outputs fail the contract, and it is slower. The larger model did not help at this budget, so m1-c is the generator we carry forward. Seeds 29 and 47 are still generating."],
        ["Latency?", "About 12.5 s per query at p95, amortised over batches of 8 on the GPU. Fine offline, too slow for join; m1-b serves the live path."]
      ]
    },

    /* ================= 5 · Live in the platform ================= */
    {
      arc: 3, num: "5", kicker: "In the platform", rubric: "Model 1 · system integration", speaker: "Ayush", secs: 45,
      title: "It runs inside the product, not only in a notebook",
      html: `
        <div style="position:absolute;left:0;right:0;top:0">${flowSVG()}</div>
        <div style="position:absolute;left:0;top:240px;width:1000px">
          <div class="win"><div class="bar"><i></i><i></i><i></i><b>Team workspace</b><span class="role">one branch per session · each event a commit</span></div><img src="figures/workspace_timeline.png" alt="Network graph: session branches forked from demo/team-day, commits by people and agents" style="height:410px;object-fit:contain;object-position:top left;background:#fff"></div>
        </div>
        <div style="position:absolute;left:1080px;right:0;top:250px;display:flex;flex-direction:column;gap:26px">
          ${[["users", "Catch-up on join", "The join call returns the catch-up. If the model is down, join still works."],
             ["shield", "Validated before it is shown", "Serving checks every output against the contract."],
             ["gauge", "Fast enough for join", "About 0.1 s per catch-up on a laptop CPU once the model is loaded."],
             ["terminal", "One command", "scripts/demo.sh starts all four services and seeds a session."]].map(([ic, h, p]) =>
            `<div style="display:flex;gap:18px"><div class="icwrap">${I(ic, 28)}</div><div><div style="font:650 26px var(--display)">${h}</div><div class="muted" style="font:500 19px/1.35 var(--sans);margin-top:3px">${p}</div></div></div>`).join("")}
        </div>`,
      say: [
        "The model is wired into the platform. When someone joins, the session service sends the event log to the M1 serving endpoint, the output is validated against the contract, and the client shows it as 'While you were away'.",
        "The late joiner can also press Catch me up at any time and switch models. Every chip links to the event.",
        "And it is fast: about a tenth of a second on a laptop CPU. One script starts the whole stack. Let me show it."
      ],
      qa: [
        ["Which model serves live?", "m1-b by default (M1_CANDIDATE env), with m1-a selectable. The generators are evaluated offline; at about 12 s per query they are not used on join."],
        ["What if serving is down?", "The join call catches the error and returns no catch-up; joining is never blocked by the model."]
      ]
    },

    /* ================= 6 · Demo ================= */
    {
      arc: 3, num: "6", kicker: "Live demo", rubric: "Model 1 · demo", speaker: "Ayush", secs: 120,
      title: "Demo: one team, one late joiner",
      html: `
        <div style="position:absolute;left:0;top:0;width:1060px">
          <div class="win"><div class="bar"><i></i><i></i><i></i><b>Pramod's new thread</b><span class="role">live answer from m1-b · each claim links its commit</span></div><img src="figures/workspace_catchup.png" alt="Catch-up for Pramod grouped into done, in progress, blocked and decided, each with its commit" style="height:640px;object-fit:cover;object-position:top left"></div>
        </div>
        <div style="position:absolute;left:1130px;right:0;top:0;display:flex;flex-direction:column;gap:24px">
          ${[["1", "Team workspace", "Six session branches replay as commits; Pramod joins, asks, and picks up a task"],
             ["2", "Live session", "The same story in the session service: the catch-up arrives with the join"],
             ["3", "Results", "The scoreboard from the last two slides, read from result files"],
             ["4", "Explorer", "281 held-out queries, models side by side, wins and losses"]].map(([n, h, p]) =>
            `<div style="display:flex;gap:18px;align-items:flex-start"><div class="callout">${n}</div><div><div style="font:650 27px var(--display)">${h}</div><div class="muted" style="font:500 19px/1.35 var(--sans);margin-top:4px">${p}</div></div></div>`).join("")}
          <div class="strip ink" style="margin-top:8px">${I("play", 26)}<span class="mono" style="font-size:21px">scripts/demo.sh</span></div>
        </div>`,
      say: [
        "CUE: browser at localhost:5173, Team workspace tab. It replays the day.",
        "This is our team's demo day, drawn like a GitHub network graph. Every session is a branch and every event is a commit, by a person or an agent: Ayush on the model, Manav on the editor, Shriram on the agent runtime, Naman on data. Dashed lines are hand-offs between sessions. Two branches are not active: Pramod's slide outline, paused when he left, and an agent retry loop that Shriram closed. The same history is a real branch on GitHub, demo/team-day.",
        "CUE: Join as Pramod. The question types itself. Press Catch me up.",
        "The model reads all 22 events across the four sessions. The glow shows how relevant it found each one. A third of a second later Pramod has his catch-up: done, in progress, blocked, decided, to do. Hover a claim and its commit lights up on the graph; click the hash to open that commit on GitHub.",
        "CUE: Pick up the m1-d task. Pramod's own event lands on the timeline: he has resumed work. Switch to Baseline and ask again to compare.",
        "CUE: Live session tab. The fields are prefilled; press Join session.",
        "Same story inside the real session service. The catch-up comes back with the join call itself.",
        "CUE: Explorer, which opens on qmsum_test_27_s0: a held-out meeting. m1-b finds the spans about colour and shape, evidence ROUGE-1 41.5 against 14.3 for BM25.",
        "CUE: Results tab, then back to slides."
      ],
      qa: [
        ["Browser fails?", "Terminal fallback: python scripts/demo_cli.py --live prints the results table, the showcase example and live m1-a vs m1-b catch-ups."],
        ["Pick a loss?", "Untick 'only where m1-b beats BM25' and pick a red badge. The list shows 128 wins, 34 ties and 119 losses on ROUGE-1."],
        ["Is the showcase cherry-picked?", "Yes, it is the largest gain among long meetings, chosen for clarity, and we say so. The aggregate numbers on slides 3 and 4 cover all 281 queries."]
      ]
    },

    /* ================= 7 · Next ================= */
    {
      arc: 4, num: "7", kicker: "Next", rubric: "Model 1 · conclusion and next steps", speaker: "Ayush", secs: 45,
      title: "Trained models beat the baselines on held-out data",
      html: `
        <div style="position:absolute;left:0;right:0;top:0;display:grid;grid-template-columns:repeat(3,1fr);gap:22px">
          ${tile("target", "m1-b: better evidence", "Significant ROUGE-1 and ROUGE-2 gains over BM25, 100% valid, live in the product.")}
          ${tile("spark", "m1-c: better summaries", `Significant gains on all three ROUGE scores over BM25, ROUGE-L +${M1C.ci[2][1].toFixed(2)}.`, "amber")}
          ${tile("play", "End to end", "Session, join, model, validated catch-up with citations, in one command.", "green")}
        </div>
        <div style="position:absolute;left:0;right:0;top:330px">
          <div class="label" style="margin-bottom:16px">Next steps</div>
          <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:22px">
            ${[["1", "ADR-005 selection", "Critical-fact recall and citation validity on the annotated session split"],
               ["2", "Claim support", "Measure unsupported claims for the generators"],
               ["3", "More valid outputs", "Duplicate-claim filter and a larger generation budget for m1-c"],
               ["4", "Faster m1-b", "Re-rank only BM25's top spans with the cross-encoder"]].map(([n, h, p]) =>
              `<div class="card" style="padding:24px 26px;display:flex;gap:16px"><div class="callout">${n}</div><div><div style="font:650 24px var(--display)">${h}</div><div class="muted" style="font:500 18px/1.35 var(--sans);margin-top:4px">${p}</div></div></div>`).join("")}
          </div>
        </div>`,
      say: [
        "To sum up. The trained selector finds better evidence than both baselines and is live in the product. The fine-tuned generator writes catch-ups closer to the human summary, with significant gains on every ROUGE score. And the whole loop runs end to end.",
        "Next, we pick the formal winner on our own annotated sessions, measured on critical-fact recall and citation validity, and we measure claim support for the generators. Thank you."
      ],
      qa: [
        ["Which model would you ship today?", "m1-b on the live path: it is fast, always valid and cannot write an unsupported claim. m1-c is the stronger summariser; once claim support is measured, a hybrid (m1-b evidence, m1-c wording) is the natural next candidate."],
        ["Where are the files?", "docs/reports/M1_first_model_results.md (report), docs/demo/DEMO_GUIDE.md (talk track), eval/results/qmsum_aux/ (numbers)."]
      ]
    }
  ];
})();
