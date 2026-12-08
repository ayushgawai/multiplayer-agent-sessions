/* Team 4 · Final demo deck (DATA 298A). Runtime, layout and fonts: ../presentation-m1 (sync.js, deck.css);
   motion: final.css. Open presenter.html, press "Open the room window", F there.
   PPTX: python docs/presentation-m1/build.py docs/presentation-final docs/slides/T4-Final-Demo.pptx
   Numbers: eval/results/qmsum_aux/, docs/reports/M1_first_model_results.md, the warehouse run (pipeline.py --report). */
window.DECK_ID = "t4-final";
window.ARC = ["Feedback", "Problem", "System", "Data", "Models", "Accuracy", "Demo", "Next"];
(function () {
  /* ---------- icons (24px grid, stroked) ---------- */
  const P = {
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/>',
    bot: '<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 3.5V8M9 13h.01M15 13h.01M9.5 16.5h5"/>',
    db: '<ellipse cx="12" cy="5.5" rx="8" ry="3"/><path d="M4 5.5v13c0 1.7 3.6 3 8 3s8-1.3 8-3v-13M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
    cloud: '<path d="M7 18h10.5a4 4 0 00.6-7.95A6 6 0 006.3 9.2 4.4 4.4 0 007 18z"/>',
    play: '<path d="M8 5l11 7-11 7z"/>',
    gpu: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h4v4H7zM15 10h2M15 13h2M6 18v2M10 18v2M14 18v2M18 18v2"/>',
    merge: '<circle cx="6" cy="5" r="2.2"/><circle cx="6" cy="19" r="2.2"/><circle cx="18" cy="12" r="2.2"/><path d="M6 7.2v9.6M6 8c0 3.5 4 4 9.8 4"/>',
    route: '<circle cx="5" cy="12" r="2.2"/><circle cx="19" cy="5" r="2.2"/><circle cx="19" cy="19" r="2.2"/><path d="M7.2 12H11l6-5.6M11 12l6 5.6"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6.5 6.5-6.5s6.5 2.9 6.5 6.5"/><circle cx="17" cy="7" r="2.8"/><path d="M17 12.5c2.6 0 4.5 2.2 4.5 5"/>',
    spark: '<path d="M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z"/>'
  };
  const I = (n, s = 28, w = 1.9) => `<svg class="ic" viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${P[n]}</svg>`;
  const d = (s) => `style="--d:${s}s"`;

  /* RAG results (eval/results/qmsum_aux/qmsum_test_m1-e|m1-f_summary.json); null = still running */
  const NUM = { "m1-e": { rl: 15.81, valid: 71, note: "no training: on par with BM25" }, "m1-f": { rl: 22.32, valid: 98, note: "+5.93, CI [4.82, 6.99]" } };
  const RAG = [["m1-e", "m1-e RAG (Phi-4-mini)", "#0c8599"], ["m1-f", "m1-f RAG (GPT-4.1)", "#6b3fd4"]];

  /* routing: accuracy vs relative cost (benchmarks/results/m4_routing.json, test split) */
  function routeSVG() {
    const W = 900, H = 470, x0 = 80, x1 = W - 30, y0 = H - 60, y1 = 20;
    const X = (c) => x0 + c * (x1 - x0), Y = (a) => y0 - ((a - 0.25) / 0.75) * (y0 - y1);
    const curve = [[0.842, 0.819], [0.793, 0.813], [0.681, 0.8], [0.46, 0.778], [0.176, 0.737], [0.096, 0.717], [0.066, 0.707], [0.064, 0.705]];
    const pts = [["GPT-4 always", 0.993, 0.843, "#15171d", "end", -20], ["cheapest", 0.014, 0.301, "#9a968c", "start"], ["random", 0.257, 0.548, "#b9b6ad", "start"], ["oracle (upper bound)", 0.059, 0.962, "#13936a", "start"]];
    const grid = [0.3, 0.5, 0.7, 0.9].map((a) => `<line x1="${x0}" x2="${x1}" y1="${Y(a)}" y2="${Y(a)}" stroke="#ece9e2"/><text x="${x0 - 12}" y="${Y(a) + 6}" text-anchor="end">${Math.round(a * 100)}%</text>`).join("") +
      [0, 0.25, 0.5, 0.75, 1].map((c) => `<text x="${X(c)}" y="${y0 + 30}" text-anchor="middle">${Math.round(c * 100)}%</text>`).join("");
    const path = "M" + curve.map(([c, a]) => `${X(c).toFixed(1)},${Y(a).toFixed(1)}`).join(" L");
    return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Instrument Sans" font-size="17" fill="#767a85">${grid}
      <text x="${(x0 + x1) / 2}" y="${H - 2}" text-anchor="middle" font-weight="600">cost relative to always using GPT-4</text>
      <path d="${path}" fill="none" stroke="#2d4bf0" stroke-width="4" pathLength="1" class="draw" ${d(0.4)}/>
      ${curve.map(([c, a], i) => `<circle cx="${X(c)}" cy="${Y(a)}" r="6" fill="#2d4bf0" class="a pop" ${d(0.5 + i * 0.08)}/>`).join("")}
      <g class="a pop" ${d(1.2)}><circle cx="${X(0.46)}" cy="${Y(0.778)}" r="13" fill="none" stroke="#2d4bf0" stroke-width="3"/><text x="${X(0.46) + 20}" y="${Y(0.778) + 34}" font-weight="750" fill="#1a2fb0" font-size="20">our router: 77.8% at 46%</text></g>
      ${pts.map(([n, c, a, col, anc, dy = 6], i) => `<g class="a pop" ${d(0.9 + i * 0.1)}><circle cx="${X(c)}" cy="${Y(a)}" r="9" fill="${col}"/><text x="${X(c) + (anc === "end" ? -16 : 16)}" y="${Y(a) + dy}" text-anchor="${anc}" fill="#3a3e48" font-weight="650">${n} ${Math.round(a * 1000) / 10}%</text></g>`).join("")}
    </svg>`;
  }

  /* ---------- the demo day (client/src/data/team-story.json): active events only ---------- */
  const PEOPLE = { ayush: ["Ayush", "#3B5BDB"], manav: ["Manav", "#0C8599"], naman: ["Naman", "#E8590C"], shriram: ["Shriram", "#9C36B5"], pramod: ["Pramod", "#C2255C"] };
  const LANES = [["model", "Catch-up model"], ["editor", "Shared editor"], ["runtime", "Agent runtime"], ["eval", "Data and evaluation"]];
  const EV = [ // [session, time, actor]; agents in grey
    ["eval", "09:10", "pramod"], ["model", "09:30", "ayush"], ["editor", "09:45", "manav"], ["runtime", "10:00", "shriram"],
    ["eval", "10:05", "a"], ["model", "10:20", "a"], ["runtime", "10:30", "a"], ["editor", "10:40", "a"], ["model", "11:00", "a"],
    ["eval", "11:30", "naman"], ["model", "12:15", "a"], ["runtime", "12:40", "shriram"], ["editor", "13:00", "manav"],
    ["eval", "13:40", "a"], ["runtime", "14:00", "a"], ["model", "14:30", "ayush"], ["editor", "14:50", "a"],
    ["eval", "15:10", "naman"], ["editor", "15:30", "manav"], ["runtime", "15:45", "shriram"], ["model", "15:50", "a"], ["model", "16:10", "ayush"]
  ];
  const mins = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };

  function daySVG() {
    const W = 1060, L = 210, R = W - 40, top = 40, lane = 92, T0 = mins("08:30"), T1 = mins("17:00");
    const x = (t) => L + ((mins(t) - T0) / (T1 - T0)) * (R - L);
    const away = `<rect x="${x("09:20")}" y="${top - 26}" width="${x("16:30") - x("09:20")}" height="${lane * 4 + 20}" rx="12" fill="#fdf1de" class="a fi" ${d(0.1)}/>
      <text x="${(x("09:20") + x("16:30")) / 2}" y="${top - 4}" text-anchor="middle" font-size="18" font-weight="700" fill="#8a5208" class="a fi" ${d(0.3)}>Pramod away, 09:20 to 16:30</text>`;
    const lanes = LANES.map(([id, name], i) => {
      const y = top + 30 + i * lane;
      return `<text x="0" y="${y + 6}" font-size="20" font-weight="650" fill="#3a3e48">${name}</text>
        <line x1="${L}" x2="${R}" y1="${y}" y2="${y}" stroke="#d9d5cb" stroke-width="3" pathLength="1" class="draw" ${d(0.2 + i * 0.1)}/>`;
    }).join("");
    const dots = EV.map(([s, t, a], k) => {
      const y = top + 30 + LANES.findIndex(([id]) => id === s) * lane;
      const c = a === "a" ? "#8b909b" : PEOPLE[a][1];
      return `<circle cx="${x(t)}" cy="${y}" r="${a === "a" ? 9 : 12}" fill="${c}" stroke="#fff" stroke-width="3" class="a pop" ${d(0.7 + k * 0.09)}/>`;
    }).join("");
    const ticks = ["09:00", "11:00", "13:00", "15:00", "17:00"].map((t) => `<text x="${x(t)}" y="${top + 30 + 4 * lane - 22}" text-anchor="middle" font-size="16" fill="#767a85" font-family="JetBrains Mono">${t}</text>`).join("");
    const join = `<g class="a pop" ${d(3)}><circle cx="${x("16:30")}" cy="${top + 30 + 1.5 * lane}" r="26" fill="#C2255C"/><text x="${x("16:30")}" y="${top + 30 + 1.5 * lane + 8}" text-anchor="middle" font-size="24" font-weight="800" fill="#fff">?</text></g>`;
    return `<svg viewBox="0 0 ${W} 420" width="${W}" height="420" font-family="Instrument Sans">${away}${lanes}${ticks}${dots}${join}</svg>`;
  }

  /* ---------- real m1-b output on the demo day; chips = event order ---------- */
  const CAT = [
    ["Completed", "#13936a", [["Test run finished: m1-c beats BM25 on ROUGE-L by 2.81 points.", 6], ["Routing done: 9 tasks, 4 sent to agents and 5 to people.", 7]]],
    ["Blocked", "#d6452a", [["Status labels are blocked on the two sessions with missing event logs.", 14]]],
    ["Decisions", "#6b3fd4", [["m1-b serves the live join path; m1-c stays offline.", 16], ["We keep the three status labels and drop the partial label.", 18]]],
    ["Pending", "#8a5208", [["Pramod, please add the m1-d numbers to the results table.", 22]]]
  ];
  const cite = (n) => `<span style="display:inline-block;margin-left:8px;padding:1px 10px;border-radius:999px;border:1.5px solid #c8d0ff;background:var(--blue-soft);color:var(--blue-ink);font:700 15px var(--mono)">#${n}</span>`;
  const catchCard = (style, delay = 0) => `<div class="card" style="position:absolute;${style};padding:24px 28px">
    <div style="display:flex;align-items:center;gap:12px;margin-bottom:6px"><span class="label">While you were away</span><span class="chip blue" style="margin-left:auto;font-size:16px">m1-b · 0.3 s</span></div>
    ${CAT.map(([h, c, items], g) => `<div class="a" ${d(delay + 0.25 * g)} style="margin-top:12px"><div style="font:700 20px var(--sans);color:${c}">${h}</div>
      ${items.map(([t, n]) => `<div style="font:500 18px/1.4 var(--sans);color:var(--ink2);margin-top:3px">${t}${cite(n)}</div>`).join("")}</div>`).join("")}
  </div>`;

  /* ---------- model architecture: four models off one event log ---------- */
  function modelSVG() {
    const LANES = [
      ["M1 catch-up", "on join", "#2d4bf0", "#e9edff", ["Question and", "all events"], ["m1-b scores", "every event"], ["Best events: quoted", "or LLM-written (RAG)"], ["Validator: every claim", "cites a real event"], ["Catch-up card", "with citations"], "ROUGE-L 19.20"],
      ["M2 addressee", "on each message", "#0c8599", "#e3f6f8", ["New message and", "last 50 lines"], ["Candidates: everyone", "who spoke recently"], ["Ranker scores", "each candidate"], ["Top score is", "the addressee"], ["Delivered to that", "person or agent"], "85.6% correct"],
      ["M3 arbitration", "on two edits colliding", "#e3962b", "#fdf1de", ["Edit A, edit B", "and their base"], ["Structural", "features"], ["Accept A, accept B,", "merge or escalate"], ["Confident? Apply.", "Unsure? Escalate."], ["Owner sees both", "versions side by side"], "6% silent errors"],
      ["M4 routing", "on a new task", "#6b3fd4", "#efe9fb", ["Task text"], ["p(correct) for", "each agent"], ["Pick the best", "accuracy for the cost"], ["Agent runs;", "every step logged"], ["If it fails: judge", "names agent and step"], "78% at 46% cost"]
    ];
    const X0 = 250, BW = 214, GAP = 32, LH = 150, Y0 = 18, BH = 104;
    const bx = (k) => X0 + k * (BW + GAP);
    const log = `<g class="a pop" ${d(0)}><rect x="0" y="${Y0}" width="190" height="${LH * 4 - 46}" rx="22" fill="#15171d"/>
      <g transform="translate(78,${Y0 + 230})" color="#fff">${I("db", 34)}</g>
      <text x="95" y="${Y0 + 300}" text-anchor="middle" font-size="24" font-weight="750" fill="#fff">Event log</text>
      <text x="95" y="${Y0 + 330}" text-anchor="middle" font-size="16" fill="#b9b6ad">people and agents</text>
      <text x="95" y="${Y0 + 352}" text-anchor="middle" font-size="16" fill="#b9b6ad">one ordered stream</text></g>`;
    const lanes = LANES.map(([name, when, c, bg, ...rest], li) => {
      const res = rest.pop(), y = Y0 + li * LH, cy = y + BH / 2 + 22, t0 = 0.3 + li * 0.35;
      const feed = `M190,${cy} L${X0},${cy}`;
      const boxes = rest.map((lines, k) => `<g class="a pop" ${d(t0 + 0.12 * k)}>
          <rect x="${bx(k)}" y="${y + 22}" width="${BW}" height="${BH}" rx="16" fill="${k === 2 ? c : bg}" stroke="${c}" stroke-width="2"/>
          ${lines.map((t, j) => `<text x="${bx(k) + BW / 2}" y="${y + 22 + BH / 2 + 7 + (j - (lines.length - 1) / 2) * 24}" text-anchor="middle" font-size="17" font-weight="${k === 2 ? 700 : 600}" fill="${k === 2 ? "#fff" : "#2a2d35"}">${t}</text>`).join("")}</g>`).join("");
      const arrows = [0, 1, 2, 3].map((k) => `<path d="M${bx(k) + BW + 4},${cy} L${bx(k + 1) - 6},${cy}" stroke="${c}" stroke-width="3" marker-end="url(#ah${li})" pathLength="1" class="draw" ${d(t0 + 0.5 + 0.08 * k)}/>`).join("");
      const path = `M190,${cy} L${bx(4) + BW},${cy}`;
      return `<marker id="ah${li}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="${c}"/></marker>
        <text x="${X0}" y="${y + 12}" font-size="19" font-weight="750" fill="${c}" class="a fi" ${d(t0)}>${name}<tspan font-weight="550" fill="#767a85">  ·  ${when}</tspan></text>
        <path d="${feed}" stroke="${c}" stroke-width="3" pathLength="1" class="draw" ${d(t0 + 0.1)}/>
        ${boxes}${arrows}
        <circle r="7" fill="${c}" class="pkt" ${d(2.2 + li * 0.2)}><animateMotion dur="${3.2 + li * 0.3}s" repeatCount="indefinite" path="${path}"/></circle>
        <g class="a pop" ${d(t0 + 0.9)}><rect x="${bx(5) - 4}" y="${y + 44}" width="170" height="60" rx="30" fill="#fff" stroke="${c}" stroke-width="2.5"/>
          <text x="${bx(5) + 81}" y="${y + 81}" text-anchor="middle" font-size="18" font-weight="750" fill="${c}">${res}</text></g>`;
    }).join("");
    return `<svg viewBox="0 0 1680 600" width="1680" height="600" font-family="Instrument Sans">${log}${lanes}
      <text x="${bx(5) + 81}" y="${Y0 + 4 * LH - 6}" text-anchor="middle" font-size="15" fill="#767a85" class="a fi" ${d(2)}>result on real held-out data</text></svg>`;
  }

  /* ---------- architecture ---------- */
  function archSVG() {
    const box = (x, y, w, h, title, sub, port, delay, tone = "#fff", stroke = "#e2ded5", ic = "") => `<g class="a pop" ${d(delay)}>
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="20" fill="${tone}" stroke="${stroke}" stroke-width="2"/>
      ${ic ? `<g transform="translate(${x + 22},${y + 22})" color="${stroke === "#e2ded5" ? "#2d4bf0" : stroke}">${ic}</g>` : ""}
      <text x="${x + (ic ? 64 : 22)}" y="${y + 44}" class="node-t">${title}</text>
      ${sub.map((s, i) => `<text x="${x + 22}" y="${y + 80 + i * 26}" class="node-s">${s}</text>`).join("")}
      ${port ? `<text x="${x + w - 18}" y="${y + h - 16}" text-anchor="end" class="node-m">${port}</text>` : ""}</g>`;
    const edge = (id, path, color, label, lx, ly, delay, anchor = "middle") => `<path id="${id}" d="${path}" fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round" pathLength="1" class="draw" ${d(delay)}/>
      ${label ? `<text x="${lx}" y="${ly}" text-anchor="${anchor}" class="edge-l a fi" ${d(delay + 0.4)}>${label}</text>` : ""}`;
    const pkt = (path, color, dur, delay) => `<circle r="9" fill="${color}" class="pkt" ${d(delay)}><animateMotion dur="${dur}s" repeatCount="indefinite" path="${path}"/></circle>`;
    const B = "#2d4bf0", G = "#13936a", A = "#e3962b", K = "#9a968c";
    const p = {
      users: "M150,365 L230,365", crdt: "M370,290 L370,165", join: "M510,365 L640,365",
      serve: "M970,300 C1035,300 1035,125 1100,125", agents: "M805,555 L805,475", export: "M970,425 C1035,425 1035,535 1100,535",
      ckpt: "M1480,125 L1390,125", scores: "M1480,535 L1390,535"
    };
    const avatars = Object.values(PEOPLE).map(([n, c], i) => `<circle cx="${40 + (i % 3) * 38}" cy="${300 + Math.floor(i / 3) * 44}" r="17" fill="${c}" stroke="#fff" stroke-width="3"/>`).join("") +
      [0, 1, 2, 3, 4].map((i) => `<rect x="${24 + (i % 3) * 38}" y="${380 + Math.floor(i / 3) * 40}" width="30" height="30" rx="8" fill="#8b909b" stroke="#fff" stroke-width="3"/>`).join("");
    return `<svg viewBox="0 0 1680 718" width="1680" height="718" font-family="Instrument Sans">
      <g class="a fi" ${d(0)}>${avatars}<text x="0" y="490" font-size="18" font-weight="650" fill="#3a3e48">5 people</text><text x="0" y="514" font-size="18" font-weight="650" fill="#3a3e48">5 agents</text></g>
      ${box(230, 40, 280, 125, "CRDT server", ["Yjs shared document"], ":1234", 0.15, "#fff", "#e2ded5", I("merge", 30))}
      ${box(230, 290, 280, 150, "Web client", ["React, Yjs, presence", "6 demo tabs"], ":5173", 0.25, "#fff", "#e2ded5", I("users", 30))}
      ${box(640, 250, 330, 225, "Session service", ["Append-only event log", "Join, hand-off, rollback", "WebSocket fan-out"], ":8000", 0.4, "#e9edff", B, I("db", 30))}
      ${box(640, 555, 330, 140, "Agent runtime", ["LangGraph: plan, act, observe", "tool registry"], "", 0.55, "#fdf1de", A, I("bot", 30))}
      ${box(1100, 40, 290, 175, "Model serving", ["M1 catch-up: m1-b live", "BM25 fallback", "M2 to M4: routes ready"], ":8001", 0.7, "#e9edff", B, I("spark", 30))}
      ${box(1100, 450, 290, 175, "Warehouse", ["DuckDB, star schema", "raw, staging, marts", "24 quality gates"], "", 0.85, "#e1f4ec", G, I("db", 30))}
      ${box(1480, 40, 200, 175, "Training", ["RTX 5080 Laptop", "16 GB GPU", "QLoRA, fine-tune"], "", 1.0, "#fff", "#e2ded5", I("gpu", 30))}
      ${box(1480, 450, 200, 175, "Evaluation", ["281 held-out", "queries, 3 seeds", "paired bootstrap"], "", 1.1, "#fff", "#e2ded5", I("target", 30))}
      ${edge("e-users", p.users, K, "", 0, 0, 1.3)}
      ${edge("e-crdt", p.crdt, K, "doc edits", 382, 232, 1.4, "start")}
      ${edge("e-join", p.join, B, "HTTP + WS", 575, 350, 1.5)}
      ${edge("e-serve", p.serve, B, "join → catch-up", 1020, 200, 1.7, "end")}
      ${edge("e-agents", p.agents, A, "agent steps", 817, 522, 1.8, "start")}
      ${edge("e-export", p.export, G, "event export", 1020, 505, 1.9, "end")}
      ${edge("e-ckpt", p.ckpt, K, "weights", 1435, 110, 2.0)}
      ${edge("e-scores", p.scores, K, "scores", 1435, 520, 2.1)}
      ${pkt(p.join, B, 1.4, 2.4)}${pkt(p.serve, B, 1.6, 2.6)}${pkt(p.agents, A, 1.2, 2.5)}${pkt(p.export, G, 1.8, 2.8)}${pkt(p.users, K, 1.2, 2.3)}
      <g class="a fi" ${d(2.4)} font-size="17" font-weight="600" fill="#3a3e48">
        <rect x="1100" y="668" width="580" height="44" rx="12" fill="#fff" stroke="#e2ded5"/>
        <circle cx="1124" cy="690" r="8" fill="${B}"/><text x="1140" y="696">live join path</text>
        <circle cx="1290" cy="690" r="8" fill="${G}"/><text x="1306" y="696">data path</text>
        <circle cx="1430" cy="690" r="8" fill="${A}"/><text x="1446" y="696">agents</text>
      </g>
    </svg>`;
  }

  /* ---------- join sequence ---------- */
  function seqSVG() {
    const cols = [["Pramod", "browser", 80], ["Session service", ":8000", 360], ["Event log", "SQLite / Postgres", 620], ["Model serving", "m1-b", 880]];
    const heads = cols.map(([h, s, x], i) => `<g class="a" ${d(0.1 * i)}><rect x="${x - 110}" y="0" width="220" height="70" rx="16" fill="${i === 3 ? "#e9edff" : "#fff"}" stroke="${i === 3 ? "#2d4bf0" : "#e2ded5"}" stroke-width="2"/>
      <text x="${x}" y="32" text-anchor="middle" class="ll-h">${h}</text><text x="${x}" y="56" text-anchor="middle" class="ll-s">${s}</text>
      <line x1="${x}" x2="${x}" y1="70" y2="700" stroke="#d9d5cb" stroke-width="2.5" stroke-dasharray="6 8"/></g>`).join("");
    const M = [ // from, to, label, mono
      [0, 1, "Join as reviewer", "POST /join"],
      [1, 2, "Read the session so far", "events since seq 0"],
      [2, 1, "Every event, in order", "22 events"],
      [1, 3, "Ask for a catch-up", "POST /v1/models/m1/predict"],
      [3, 3, "Score each event, keep the evidence", "ModernBERT cross-encoder"],
      [3, 1, "Claims, each with its event id", "5 categories"],
      [1, 0, "While you were away", "≈ 0.3 s end to end"]
    ];
    const msgs = M.map(([a, b, label, mono], k) => {
      const y = 120 + k * 82, xa = cols[a][2], xb = cols[b][2], t = 0.6 + k * 0.42;
      const c = k === 6 ? "#13936a" : "#2d4bf0";
      if (a === b) return `<g class="a fi" ${d(t)}><path d="M${xa},${y} h70 v38 h-62" fill="none" stroke="${c}" stroke-width="3" marker-end="url(#ah)"/>
        <text x="${xa + 86}" y="${y + 14}" class="msg">${label}</text><text x="${xa + 86}" y="${y + 38}" class="msg-m">${mono}</text></g>`;
      const dir = xb > xa ? 1 : -1, mid = (xa + xb) / 2;
      return `<path d="M${xa + dir * 6},${y + 30} L${xb - dir * 14},${y + 30}" stroke="${c}" stroke-width="3" fill="none" pathLength="1" class="draw" ${d(t)} marker-end="url(#ah)"/>
        <text x="${mid}" y="${y + 6}" text-anchor="middle" class="msg a fi" ${d(t + 0.15)}>${label}</text>
        <text x="${mid}" y="${y + 56}" text-anchor="middle" class="msg-m a fi" ${d(t + 0.15)}>${mono}</text>`;
    }).join("");
    return `<svg viewBox="0 0 1040 718" width="1040" height="718" font-family="Instrument Sans" overflow="visible">
      <defs><marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#2d4bf0"/></marker></defs>
      ${heads}${msgs}</svg>`;
  }

  /* ---------- data pipeline ---------- */
  function pipeSVG() {
    const src = [["Session events", "32", "session service API"], ["M1 eval scores", "23,604", "per example, per seed"], ["QMSum splits", "1,810", "sha256 pinned"], ["MAST traces", "1,642", "sha256 pinned"]];
    const st = [["raw", "27,088 rows", "#bf8700", "#fdf1de"], ["staging", "27,084 rows", "#2d4bf0", "#e9edff"], ["marts", "11 tables", "#13936a", "#e1f4ec"]];
    const S = src.map(([n, c, s], i) => `<g class="a left" ${d(0.1 + 0.12 * i)}><rect x="0" y="${i * 100}" width="300" height="84" rx="16" fill="#fff" stroke="#e2ded5" stroke-width="2"/>
      <text x="22" y="${i * 100 + 36}" font-size="22" font-weight="700" fill="#15171d">${n}</text><text x="22" y="${i * 100 + 64}" font-size="16" fill="#767a85">${s}</text>
      <text x="282" y="${i * 100 + 36}" text-anchor="end" font-size="20" font-weight="700" fill="#2d4bf0" font-family="JetBrains Mono">${c}</text>
      <path d="M300,${i * 100 + 42} C360,${i * 100 + 42} 360,192 420,192" fill="none" stroke="#c9c4b8" stroke-width="3" pathLength="1" class="draw" ${d(0.6 + 0.1 * i)}/></g>`).join("");
    const T = st.map(([n, r, c, bg], i) => {
      const x = 420 + i * 270;
      return `<g class="a pop" ${d(1.0 + 0.35 * i)}><rect x="${x}" y="122" width="200" height="140" rx="20" fill="${bg}" stroke="${c}" stroke-width="2.5"/>
        <text x="${x + 100}" y="182" text-anchor="middle" font-size="30" font-weight="750" fill="#15171d" font-family="Bricolage Grotesque">${n}</text>
        <text x="${x + 100}" y="218" text-anchor="middle" font-size="18" fill="#3a3e48" font-family="JetBrains Mono">${r}</text></g>
        ${i < 2 ? `<path d="M${x + 200},192 L${x + 270},192" stroke="#c9c4b8" stroke-width="3" pathLength="1" class="draw" ${d(1.25 + 0.35 * i)}/>` : ""}`;
    }).join("");
    const pk = [0, 1, 2, 3].map((i) => `<circle r="7" fill="#2d4bf0" class="pkt" ${d(1.8 + i * 0.2)}><animateMotion dur="2.6s" begin="${i * 0.65}s" repeatCount="indefinite" path="M300,${i * 100 + 42} C360,${i * 100 + 42} 360,192 420,192 L1160,192"/></circle>`).join("");
    const stages = [["ingest", 4.82], ["clean", 4.58], ["transform", 0.03], ["quality", 0.02]]; // run of 6 Dec, commit ab805a3
    const bars = stages.map(([n, s], i) => `<text x="420" y="${330 + i * 40}" font-size="18" font-weight="600" fill="#3a3e48">${n}</text>
      <rect x="540" y="${314 + i * 40}" width="${Math.max(6, s * 110)}" height="22" rx="6" fill="#13936a" class="growx" ${d(1.9 + i * 0.25)}/>
      <text x="${552 + Math.max(6, s * 110)}" y="${331 + i * 40}" font-size="17" fill="#767a85" font-family="JetBrains Mono" class="a fi" ${d(2.2 + i * 0.25)}>${s.toFixed(2)} s</text>`).join("");
    return `<svg viewBox="0 0 1160 480" width="1160" height="480" font-family="Instrument Sans">${S}${T}${pk}${bars}</svg>`;
  }

  /* ---------- results bars (start at zero, honest) ---------- */
  function hbars(rows, max, unit, d0) {
    return rows.map(([name, v, color, note], i) => `<div class="a" ${d(d0 + i * 0.15)} style="display:grid;grid-template-columns:230px 1fr;align-items:center;gap:18px;margin-top:18px">
      <div style="font:650 21px var(--sans);color:var(--ink2)">${name}</div>
      <div style="position:relative;height:46px">
        <div class="growx" ${d(d0 + 0.3 + i * 0.15)} style="position:absolute;left:0;top:0;bottom:0;width:${(v / max) * 100}%;background:${color};border-radius:10px"></div>
        <div style="position:absolute;left:calc(${(v / max) * 100}% + 14px);top:6px;white-space:nowrap;font:750 28px var(--display);color:var(--ink)"><span data-count="${v}">${v.toFixed(2)}</span>${note ? `<span style="margin-left:12px;font:600 17px var(--sans);color:var(--mute);white-space:nowrap">${note}</span>` : ""}</div>
      </div></div>`).join("");
  }
  const ring = (pct, color, label, sub, delay) => `<div class="a" ${d(delay)} style="display:flex;align-items:center;gap:20px">
    <svg width="120" height="120" viewBox="0 0 120 120"><circle cx="60" cy="60" r="48" fill="none" stroke="#ece9e2" stroke-width="14"/>
      <circle cx="60" cy="60" r="48" fill="none" stroke="${color}" stroke-width="14" stroke-linecap="round" pathLength="1" stroke-dasharray="${pct / 100} 1" transform="rotate(-90 60 60)" class="ring" ${d(delay + 0.3)}/>
      <text x="60" y="70" text-anchor="middle" font-family="Bricolage Grotesque" font-weight="750" font-size="26" fill="#15171d">${pct}%</text></svg>
    <div><div style="font:700 24px var(--display)">${label}</div><div style="font:500 18px var(--sans);color:var(--mute);margin-top:4px">${sub}</div></div></div>`;

  /* count-up for [data-count] once a slide is painted (skipped in render mode and reduced motion) */
  window.onSlide = (stage) => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    stage.querySelectorAll("[data-count]").forEach((el) => {
      const end = Number(el.dataset.count), dec = (el.textContent.split(".")[1] || "").length, t0 = performance.now() + 500;
      const fmt = (v) => (dec ? v.toFixed(dec) : Math.round(v).toLocaleString("en-US")); // keep the static text's decimals
      const tick = (now) => { const k = Math.min(1, Math.max(0, (now - t0) / 1100)); el.textContent = fmt(end * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(tick); };
      el.textContent = fmt(0); requestAnimationFrame(tick);
    });
  };

  const win = (src, title, style, delay) => `<div class="win a" ${d(delay)} style="position:absolute;${style}"><div class="bar"><i></i><i></i><i></i><b>${title}</b></div><img src="${src}" alt=""></div>`;
  const step = (n, h, t, delay) => `<div class="a" ${d(delay)} style="display:flex;gap:18px;align-items:flex-start"><div class="callout">${n}</div><div><div style="font:700 26px var(--display)">${h}</div><div style="font:500 20px/1.4 var(--sans);color:var(--mute);margin-top:4px">${t}</div></div></div>`;
  const stat = (big, label, delay, color = "var(--ink)") => `<div class="a" ${d(delay)}><div class="mid" style="color:${color}">${big}</div><div style="font:600 19px var(--sans);color:var(--mute);margin-top:8px">${label}</div></div>`;

  window.DECK = [
    /* 0 ---------------------------------------------------------------- */
    {
      arc: 0, bare: true, kicker: "", title: "Multiplayer Agent Sessions", rubric: "Title", speaker: "Ayush", secs: 20,
      html: `<div class="t-title"><div class="kicker a" ${d(0)}><span class="kicker-text">DATA 298A · Team 4 · Final demo</span></div>
        <div class="hero a" ${d(0.15)}>Multiplayer<br>agent <em>sessions</em></div>
        <div class="sub a" ${d(0.4)}>People and AI agents work in one live session. Join late and get caught up in under a second, with every claim linked to the event it came from.</div>
        <div class="names a" ${d(0.6)}>${Object.values(PEOPLE).map(([n, c]) => `<span class="chip"><span class="dot" style="background:${c}"></span>${n}</span>`).join("")}</div></div>
        <svg class="t-art" viewBox="0 0 600 560" width="600" height="560" style="top:150px;height:560px" font-family="Instrument Sans">
          ${[...Object.values(PEOPLE).map(([n, c]) => [n, c, "h"]), ...["Coder", "Eval", "Merge", "Router", "Annotator"].map((n) => [n, "#8b909b", "a"])].map(([n, c, k], i) => {
            const ang = (i / 10) * Math.PI * 2 - Math.PI / 2, x = 300 + Math.cos(ang) * 230, y = 280 + Math.sin(ang) * 230;
            const path = `M${x.toFixed(1)},${y.toFixed(1)} L300,280`;
            return `<path d="${path}" stroke="${c}" stroke-opacity="0.35" stroke-width="3" pathLength="1" class="draw" ${d(0.6 + i * 0.08)}/>
              <circle r="6" fill="${c}" class="pkt" ${d(1.6 + i * 0.1)}><animateMotion dur="${1.6 + (i % 4) * 0.35}s" begin="${(i * 0.37).toFixed(2)}s" repeatCount="indefinite" path="${path}"/></circle>
              <g class="a pop" ${d(0.3 + i * 0.08)}>${k === "h" ? `<circle cx="${x}" cy="${y}" r="30" fill="${c}"/>` : `<rect x="${x - 26}" y="${y - 26}" width="52" height="52" rx="14" fill="${c}"/>`}
              <text x="${x}" y="${y + 7}" text-anchor="middle" font-size="19" font-weight="750" fill="#fff">${n[0]}</text></g>`;
          }).join("")}
          <g class="a pop" ${d(0.2)}><circle cx="300" cy="280" r="78" fill="#15171d"/><circle cx="300" cy="280" r="92" fill="none" stroke="#2d4bf0" stroke-width="3" class="pulse"/>
            <text x="300" y="274" text-anchor="middle" font-size="22" font-weight="700" fill="#fff">one</text><text x="300" y="302" text-anchor="middle" font-size="22" font-weight="700" fill="#fff">session</text></g>
        </svg>
        <div class="strip ink a" ${d(1.2)} style="position:absolute;left:120px;right:120px;bottom:120px">${I("play", 28)}<span>Live today: the product, a trained catch-up model, a data warehouse, and a scripted team day on GitHub</span></div>`,
      say: [
        "Good afternoon. We are Team 4: Ayush, Naman, Shriram, Manav and Pramod.",
        "Multiplayer Agent Sessions is one live workspace where people and AI agents work together. Step away, come back, and you are caught up in under a second, every line cited.",
        "First, what we changed since your feedback."],
      qa: [["Chat app?", "No. Shared session: log, document, hand-off, rollback."], ["Which agents?", "Coder, eval, merge, router, annotator."]]
    },
    /* feedback ----------------------------------------------------------- */
    {
      arc: 0, num: "01", kicker: "Since your last review", title: "We acted on every point you raised",
      rubric: "Response to feedback", speaker: "Ayush", secs: 110,
      html: `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:18px 22px">${[
          ["db", "Use real data, not synthetic", "5", "public datasets with human or real-world labels", "#2d4bf0"],
          ["shield", "Real train / test split", "0", "meetings, merges or prompts in both train and test", "#2d4bf0"],
          ["check", "How do you measure the dataset?", "24 / 24", "warehouse quality gates, every file checksummed", "#13936a"],
          ["spark", "Add RAG", "+5.93", "ROUGE-L over BM25 with RAG (GPT-4.1)", "#6b3fd4"],
          ["target", "Right flow vs wrong flow", "4 / 4", "models with right and wrong fixed before testing", "#13936a"],
          ["merge", "Measure conflict resolution", "81% → 6%", "silent wrong merges, real GitHub conflicts", "#e3962b"],
          ["route", "Good routing and arbitration", "46%", "of GPT-4's cost for 92% of its accuracy", "#2d4bf0"],
          ["users", "Agent-to-agent communication", "65%", "failing agent found in real agent logs (chance 33%)", "#0c8599"],
          ["check", "How well does each model work?", "6", "results against baselines, each with a 95% CI", "#13936a"]
        ].map(([ic, ask, big, cap, c], i) => `<div class="card a" ${d(0.15 + i * 0.1)} style="height:222px;padding:20px 24px;display:flex;flex-direction:column;gap:6px">
          <div style="display:flex;align-items:center;gap:12px"><div style="flex:none;width:38px;height:38px;border-radius:12px;background:${c};color:#fff;display:grid;place-items:center">${I(ic, 22, 2.2)}</div>
            <div style="font:600 18px/1.25 var(--sans);color:var(--mute)">“${ask}”</div></div>
          <div style="margin-top:auto;font:750 54px/1 var(--display);letter-spacing:-0.02em;color:${c}">${big}</div>
          <div style="font:550 18px/1.3 var(--sans);color:var(--ink2)">${cap}</div></div>`).join("")}</div>`,
      say: [
        "At our last review you gave us nine suggestions. We followed every one of them. Each tile shows your words on top and what we did below.",
        "One. You said synthetic data will not convince a business. We now use five public datasets, all labelled by people or by real outcomes.",
        "Two. You asked for a real train and test split. In every dataset, no meeting, merge or prompt appears in both train and test.",
        "Three. You asked how we measure the dataset itself. Every file is checksummed, and our warehouse runs 24 quality gates on every load. All 24 pass.",
        "Four. You asked us to add RAG. We built two RAG models, and RAG with GPT-4.1 is now our best catch-up model, 5.93 ROUGE-L points above the baseline.",
        "Five. You asked what a right flow and a wrong flow are. For all four tasks, we wrote that definition down before running a single test.",
        "Six. You asked how we measure conflict resolution, and how it gets resolved. On real GitHub conflicts, silent wrong merges drop from 81% to 6%, because our model asks a person whenever it is unsure.",
        "Seven. You asked what good routing looks like. Our router keeps 92% of GPT-4's accuracy at 46% of its cost.",
        "Eight. You suggested agent-to-agent communication. On real logs where agents talk to each other and fail, we find the agent responsible 65% of the time, against 33% by chance.",
        "And nine. You asked how well each model does its job. Every task now has a baseline, a held-out test set and a 95% confidence interval. Each of these comes back in detail in the slides that follow."],
      qa: [["Weakest result?", "M3 F1 0.695 vs 0.70 target."], ["Code?", "Public repo: benchmarks/, eval/."]]
    },
    /* 1 ---------------------------------------------------------------- */
    {
      arc: 1, num: "02", kicker: "The problem", title: "Step away for a few hours and you come back lost",
      rubric: "Problem statement", speaker: "Ayush", secs: 55,
      html: `<div style="position:absolute;left:0;top:0">${daySVG()}</div>
        <div class="col" style="position:absolute;right:0;top:10px;width:520px;gap:34px">
          ${stat('<span data-count="22">22</span>', "events while Pramod was away", 3.2, "var(--blue)")}
          ${stat("5 + 5", "people and agents, across 4 sessions", 3.4)}
          ${stat("1 question", "What got done, what is blocked, what do I pick up?", 3.6, "#C2255C")}
        </div>
        <div class="strip amber a" ${d(3.9)} style="position:absolute;left:0;right:0;bottom:0">${I("clock", 28)}<span>Reading the raw log takes minutes and misses the hand-offs. A catch-up has to be fast, short and never invent a fact.</span></div>`,
      say: [
        "Now the problem. This timeline is one day of our team, as a demo story. There are four sessions running in parallel: the catch-up model, the shared editor, the agent runtime, and data and evaluation. Coloured dots are people, grey dots are agents.",
        "Pramod steps away at 9:20, the shaded area, and comes back at 4:30. In that time 22 events happened, by five people and five agents, across four sessions.",
        "Work was finished, one task got blocked, two decisions were made, and one task is now waiting for him.",
        "So when he comes back he has one question: what got done, what is blocked, and what do I pick up?",
        "Reading the raw log takes minutes and misses the hand-offs. A good catch-up has to be fast, short, and never invent a fact. That is the requirement we built for."],
      qa: [["Why not scroll?", "22 events, 10 actors. Catch-up: 0.3 s."]]
    },
    /* 2 ---------------------------------------------------------------- */
    {
      arc: 2, num: "03", kicker: "Architecture", title: "Five services, one event log at the centre",
      rubric: "System architecture", speaker: "Ayush", secs: 85,
      html: archSVG(),
      say: [
        "Here is the system. On the left are the people and the agents. People work in the web client, built in React, which shows who is present and has six tabs you will see in the demo.",
        "Text editing goes to the CRDT server at the top, built on Yjs, so two people typing at once always end up with the same document.",
        "Everything else goes to the session service in the centre, the heart of the system. Every action, by a person or an agent, becomes an event in one append-only log. That log gives us ordering, an audit trail, hand-off and rollback, and it is streamed to everyone over WebSockets.",
        "Below it, the agent runtime runs agents in a LangGraph loop of plan, act and observe, with a tool registry, and writes into the same log as the people do.",
        "The blue path is live: when someone joins, the session service calls model serving, where m1-b is live, BM25 is the fallback, and routes for Models 2 to 4 are ready.",
        "The green path is data: events are exported into our DuckDB warehouse with its 24 quality gates.",
        "On the right, training runs on one 16 GB laptop GPU, and evaluation uses 281 held-out queries, three seeds and paired bootstrap confidence intervals."],
      qa: [["Why CRDT and log?", "CRDT merges text; log orders, rolls back."], ["Live LLM agents?", "No. Scripted events; catch-up live."], ["M2–M4 live?", "Offline tested. Wiring in 298B."]]
    },
    /* 3 ---------------------------------------------------------------- */
    {
      arc: 2, num: "04", kicker: "One join, end to end", title: "The catch-up arrives with the join itself",
      rubric: "System architecture", speaker: "Ayush", secs: 55,
      html: `<div style="position:absolute;left:0;top:0">${seqSVG()}</div>${catchCard("right:0;top:20px;width:610px", 3.6)}`,
      say: [
        "Let me zoom into a single join, step by step, on the left.",
        "Pramod clicks join. The session service reads every event so far from the log, 22 of them, in order.",
        "It sends them, with his question, to model serving. There m1-b, a fine-tuned ModernBERT model, scores every event against the question and keeps the evidence.",
        "It returns claims in five categories, each with its event id. The answer comes back inside the join response itself, in about 0.3 seconds end to end.",
        "On the right is the real output from our demo day: completed work, the blocked task, the two decisions, and the task pending for Pramod. Every line is an event's own text with its event number, so nothing is paraphrased and nothing can be invented.",
        "Naman will now take you through our data: the pipeline, the warehouse and the datasets."],
      qa: [["Serving down?", "Join works; BM25 fallback."], ["Why extractive?", "Cannot invent. Every claim cited."]]
    },
    /* 4 ---------------------------------------------------------------- */
    {
      arc: 3, num: "05", kicker: "Data pipeline", title: "Every number goes through one warehouse and 24 checks",
      rubric: "Data pipeline and warehouse", speaker: "Naman", secs: 60,
      html: `<div style="position:absolute;left:0;top:0">${pipeSVG()}</div>
        <div class="card a" ${d(2.6)} style="position:absolute;right:0;top:0;width:460px;padding:24px 26px">
          <div style="display:flex;align-items:baseline;justify-content:space-between"><span class="label">Quality gates</span><span style="font:750 30px var(--display);color:var(--green)">24 / 24</span></div>
          <div class="gates" style="margin-top:16px">${Array.from({ length: 24 }, (_, i) => `<i class="lit" ${d(2.9 + i * 0.07)}></i>`).join("")}</div>
          <div style="font:500 17px/1.45 var(--sans);color:var(--mute);margin-top:16px">Layer reconciliations, key integrity, no event without a participant, no gaps in sequence numbers, one score per test query. Any failure stops the run.</div>
        </div>
        <div class="strip blue a" ${d(4.8)} style="position:absolute;left:0;right:0;bottom:0">${I("db", 28)}<span>The whole run takes about 9 s. The catch-up (M1) results table is recomputed in the warehouse and matches the report.</span></div>`,
      say: [
        "Thank you, Ayush. I am Naman, and I own our data. Every number in this presentation passes through one warehouse, built in DuckDB.",
        "Four sources come in on the left: the product's own session events, 23,604 catch-up evaluation scores, the QMSum splits, and the MAST traces. The two public datasets are pinned by SHA-256 checksum.",
        "They flow through three layers: raw, with about 27,000 rows; staging, after validation and removing duplicates; and marts, 11 tables in a star schema.",
        "The green bars show each stage's time. Ingest and clean take a few seconds; transform and the quality checks are almost instant.",
        "On the right are the 24 quality gates: the layers reconcile, keys match, no event is missing a participant, sequence numbers have no gaps, and there is exactly one score per test query. If any gate fails, the run stops.",
        "The whole run takes about nine seconds, and the catch-up results table recomputed here matches our report exactly."],
      qa: [["Why DuckDB?", "Fits one machine. SQL, no server."], ["Monitored?", "Every run and gate logged."], ["Bad file?", "Checksum mismatch: refused."]]
    },
    /* datasets ----------------------------------------------------------- */
    {
      arc: 3, num: "06", kicker: "Real data, no synthetic data", title: "Every model is tested on real data with real labels",
      rubric: "Datasets", speaker: "Naman", secs: 85,
      html: `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:20px">${[
          ["M1", "QMSum meetings", "1,810", "queries on real meetings", "human-written summaries", "1,257 train / 281 test · by meeting", 1810, "#2d4bf0"],
          ["M2", "Ubuntu IRC · ACL 2019", "39,087", "messages", "people linked every reply", "36,450 / 2,637 · official", 39087, "#0c8599"],
          ["M3", "MergeBERT · FSE 2022", "136,793", "merge conflicts", "what the developer committed", "109,898 / 26,895 · by merge", 136793, "#e3962b"],
          ["M4", "RouterBench · 2024", "36,497", "prompts × 11 LLMs", "answers graded against the key", "29,097 / 7,400 · by prompt", 36497, "#6b3fd4"],
          ["M4", "Who&When · ICML 2025", "184", "failed agent runs", "people marked the failing agent", "held-out test", 184, "#6b3fd4"],
          ["All", "MAST · NeurIPS 2025", "1,642", "multi-agent traces", "14 failure modes for wrong flows", "pinned · judge pipeline", 1642, "#15171d"]
        ].map(([m, name, big, unit, lab, split, n, c], i) => `<div class="card a" ${d(0.15 + i * 0.13)} style="height:292px;padding:22px 26px;display:flex;flex-direction:column;gap:6px">
          <div style="display:flex;justify-content:space-between;align-items:center"><span class="pill" style="background:${c};color:#fff;font-family:var(--mono)">${m}</span><span style="font:650 19px var(--sans);color:var(--ink2)">${name}</span></div>
          <div style="margin-top:14px;font:750 58px/1 var(--display);letter-spacing:-0.02em"><span data-count="${n}">${big}</span></div>
          <div style="font:600 19px var(--sans);color:var(--mute)">${unit}</div>
          <div style="height:10px;border-radius:5px;background:#ece9e2;margin-top:10px;overflow:hidden"><div class="growx" ${d(0.5 + i * 0.13)} style="height:100%;width:${Math.max(3, (Math.log10(n) / Math.log10(136793)) * 100).toFixed(1)}%;background:${c};border-radius:5px"></div></div>
          <div style="margin-top:auto;display:flex;align-items:center;gap:8px;font:600 18px var(--sans);color:#0b6b4c">${I("check", 20, 2.4)}${lab}</div>
          <div style="font:600 16px var(--mono);color:var(--mute)">${split}</div></div>`).join("")}</div>
        <div class="row a" ${d(1.3)} style="position:absolute;left:0;right:0;bottom:0;gap:16px">${["Pinned by SHA-256", "Label distribution reported", "No group in both train and test", "24 warehouse quality gates", "Synthetic data only for the demo story"].map((t) => `<span class="chip green">${I("check", 20)}${t}</span>`).join("")}</div>`,
      say: [
        "You told us synthetic data does not prove a business solution. So every model is now tested on real data with real labels. Here are the six datasets.",
        "For task M1, catch-up, we use QMSum: 1,810 queries on real meetings, with summaries written by people. We train on 1,257 and test on 281, split by meeting.",
        "For task M2, addressee, we use Ubuntu chat logs from ACL 2019: 39,000 messages where people linked every reply to the message it answers. We use the official split.",
        "For task M3, conflicts, we use MergeBERT from FSE 2022: almost 137,000 real merge conflicts, labelled with what the developer actually committed. We split by merge.",
        "For task M4, routing, we use RouterBench: 36,000 prompts answered by 11 real language models, each answer graded against the key, split by prompt. And Who&When from ICML 2025: 184 failed agent runs where people marked which agent caused the failure.",
        "Finally MAST, from NeurIPS 2025: 1,642 multi-agent traces and 14 failure modes. It is our vocabulary for what a wrong flow looks like, and our judge pipeline runs on it end to end.",
        "Along the bottom: every file is pinned by checksum, we report the label distribution, no group is in both train and test, and synthetic data appears only in the demo story, never in a result.",
        "Shriram will now take you through our models."],
      qa: [["Why not own users?", "None yet. 298B study."], ["Test set for tuning?", "Never."], ["MAST pilot?", "44 of 44 judged; 70% agreement."], ["Class balance?", "Uneven, so macro-F1."]]
    },
    /* 5 models ---------------------------------------------------------- */
    {
      arc: 4, num: "07", kicker: "Task M1: catch-up", title: "Six models for catch-up: search, fine-tuned, RAG",
      rubric: "Models", speaker: "Shriram", secs: 65,
      html: `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:20px">${[
        ["m1-a", "BM25", "Keyword search. The baseline.", "CPU · 11 ms p95", "#15171d", "#fff", "baseline"],
        ["m1-b", "ModernBERT-base", "Picks the events that matter. Live in the product.", "about 11 min per seed", "#2d4bf0", "#e9edff", "extractive"],
        ["m1-c", "Phi-4-mini + QLoRA", "Writes the catch-up as cited JSON.", "about 58 min per seed · 7.9 GB", "#e3962b", "#fdf1de", "generative"],
        ["m1-d", "Qwen3.5-4B + QLoRA", "Same recipe, larger base model.", "about 2.8 h per seed · 8.9 GB", "#9a968c", "#fff", "generative"],
        ["m1-e", "RAG: m1-b + Phi-4-mini", "m1-b retrieves from the whole meeting; Phi-4-mini writes.", "no extra training · local GPU", "#0c8599", "#e3f6f8", "RAG"],
        ["m1-f", "RAG: m1-b + GPT-4.1", "Same retrieval; GPT-4.1 writes. Our best catch-up.", "API · temperature 0", "#6b3fd4", "#efe9fb", "RAG"]
      ].map(([id, name, what, cost, c, bg, kind], i) => `<div class="card tile a" ${d(0.15 + i * 0.13)} style="height:250px;padding:22px 26px;gap:8px;background:${bg};border-color:${c === "#9a968c" ? "#e2ded5" : c}">
          <div style="display:flex;justify-content:space-between;align-items:center"><span class="pill" style="background:${c};color:#fff;font-family:var(--mono)">${id}</span><span class="label">${kind}</span></div>
          <h3 style="margin-top:6px;font-size:28px">${name}</h3><p style="font-size:19px;color:var(--ink2)">${what}</p>
          <div style="margin-top:auto;font:600 16px var(--mono);color:var(--mute)">${cost}</div></div>`).join("")}</div>
        <div class="strip ink a" ${d(1.2)} style="position:absolute;left:0;right:0;bottom:0">${I("gpu", 28)}<span>QMSum: 1,257 training queries, 281 held-out test queries. Fine-tuned on one RTX 5080 Laptop GPU, 16 GB; 3 seeds each.</span></div>`,
      say: [
        "Thank you, Naman. For task M1, the catch-up, we compare six models, from the simplest to the strongest.",
        "m1-a is BM25, keyword search with no training. It is our baseline, at 11 milliseconds.",
        "m1-b fine-tunes ModernBERT to pick the events that matter. It trains in about 11 minutes per seed, and it is the model live in our product.",
        "m1-c fine-tunes Phi-4-mini with QLoRA to write the catch-up as cited JSON, about an hour per seed. m1-d applies the same recipe to a larger model, Qwen 3.5 with 4 billion parameters.",
        "And, as you suggested, we added RAG. m1-e uses m1-b to retrieve the right passages from anywhere in the meeting, and Phi-4-mini writes from them on our own GPU. m1-f uses the same retrieval with GPT-4.1 as the writer, and it is our best catch-up model.",
        "All six use the same QMSum split. Training runs on one RTX 5080 laptop GPU with 16 GB, with three seeds for each trained model."],
      qa: [["Why QMSum?", "Real meetings, human summaries."], ["RAG trained?", "No. Writer zero-shot."], ["Why not m1-d?", "Level with BM25, slower."]]
    },
    /* model architecture ------------------------------------------------- */
    {
      arc: 4, num: "08", kicker: "Four ML tasks: M1 to M4", title: "Four tasks, each triggered by a moment in the session",
      rubric: "Model architecture", speaker: "Shriram", secs: 75,
      html: `${modelSVG()}<div class="strip blue a" ${d(3)} style="position:absolute;left:0;right:0;bottom:0">${I("check", 28)}<span>M1 to M4 are tasks, not models. Each task has its own models and baseline; M1 compares six.</span></div>`,
      say: [
        "A quick word on names: M1 to M4 are not models. They are the four tasks the product solves, and each task has its own models and its own baseline. This slide shows how the four tasks plug into the product. On the left is the event log. Each lane is one task, triggered by a different moment.",
        "M1, catch-up, runs on join. It takes the question and all events; m1-b scores every event and keeps the best ones, quoted or written by a language model; then a validator checks that every claim cites a real event. Result: ROUGE-L 19.20.",
        "M2, addressee, runs on each message. It takes the message and the last 50 lines, considers everyone who spoke recently, and a ranker picks the addressee. Result: 85.6% correct.",
        "M3, conflict resolution, runs when two edits collide. It reads both edits and their base, computes structural features, and decides: accept A, accept B, merge, or escalate. When it is not confident, it escalates to a person. Result: only 6% silent errors.",
        "M4, routing, runs when a new task arrives. It predicts each agent's chance of success and picks the best accuracy for the cost. If the run fails, a judge names the agent and the step. Result: 78% correct at 46% of the cost."],
      qa: [["Is M1 a model?", "No, a task. Six models compete; m1-b ships."], ["M2–M4 live?", "Offline tested. Routes ready."], ["Why validator?", "Blocks wrong citations."]]
    },
    /* 6 results --------------------------------------------------------- */
    {
      arc: 4, num: "09", kicker: "Task M1: catch-up results", title: "On unseen meetings, our models beat the baselines",
      rubric: "Evaluation", speaker: "Shriram", secs: 60,
      html: `<div class="row" style="gap:60px">
          <div style="flex:1"><div class="label a" ${d(0)}>Finding the evidence · ROUGE-1</div>
            ${hbars([["Lead-3", 21.87, "#b9b6ad"], ["BM25", 24.66, "#15171d"], ["m1-b", 25.90, "#2d4bf0", "+1.24, CI [0.43, 2.14]"]], 46, "", 0.2)}</div>
          <div style="flex:1"><div class="label a" ${d(0.5)}>Writing the catch-up · ROUGE-L</div>
            ${hbars([["BM25", 16.39, "#15171d"], ["m1-d", 16.84, "#9a968c", "on par with BM25"], ["m1-c", 19.20, "#e3962b", "+2.81, CI [1.34, 4.30]"],
              ...RAG.map(([id, label, color]) => [label, NUM[id] ? NUM[id].rl : 0, color, NUM[id] ? NUM[id].note : "running"])], 34, "", 0.7)}</div>
        </div>
        <div class="row" style="position:absolute;left:0;right:0;top:420px;gap:50px">
          ${ring(100, "#2d4bf0", "m1-b valid", "every claim cites a real event", 1.6)}
          ${ring(76, "#e3962b", "m1-c valid", "invalid counts as empty", 1.8)}
          ${RAG.map(([id, label, color], i) => NUM[id] ? ring(NUM[id].valid, color, `${id} valid`, label, 2.0 + 0.2 * i) : "").join("")}
        </div>
        <div class="strip blue a" ${d(2.4)} style="position:absolute;left:0;right:0;bottom:0">${I("shield", 28)}<span>281 held-out queries, strict scoring, paired bootstrap 95% CIs. m1-b serves live: every output is valid.</span></div>`,
      say: [
        "Here are the results for task M1, catch-up, on 281 meetings the models never saw in training.",
        "On the left, finding the evidence, measured with ROUGE-1. Lead-3 scores 21.87, BM25 24.66, and our m1-b 25.90. The gain is 1.24 points, and its confidence interval stays above zero, so the gain is real.",
        "On the right, writing the catch-up, measured with ROUGE-L. BM25 scores 16.39. m1-d is on par at 16.84. m1-c reaches 19.20, 2.81 points higher. RAG with Phi-4-mini matches BM25 with no training at all, and RAG with GPT-4.1 is our best at 22.32, 5.93 points above BM25.",
        "Below is validity, the share of outputs that pass our contract. m1-b is valid 100% of the time, because every claim is a real event. m1-c is 76%, m1-e 71%, and m1-f 98%.",
        "That 100% is why m1-b serves the live product.",
        "Manav will now explain how we define right and wrong, and how our other three models perform."],
      qa: [["Precision?", "ROUGE is F1. m1-b: 100% cited."], ["Gain in %?", "m1-b +5%, m1-c +17%, m1-f +36%."], ["m1-b speed?", "863 ms p95; demo 0.3 s."], ["m1-c invalid?", "Repeats, truncated JSON."], ["Significance?", "Paired bootstrap, 95% CI."]]
    },
    /* accuracy: right flow vs wrong flow --------------------------------- */
    {
      arc: 5, num: "10", kicker: "How we measure accuracy", title: "What a right answer is, and what a wrong one costs",
      rubric: "Evaluation method", speaker: "Manav", secs: 65,
      html: `<div style="display:grid;grid-template-columns:200px 1fr 1fr 230px;gap:0;font-family:var(--sans)">
        <div class="label a" ${d(0)} style="padding:0 0 12px">Model</div><div class="label a" ${d(0)} style="padding:0 0 12px;color:var(--green)">Right flow</div><div class="label a" ${d(0)} style="padding:0 0 12px;color:var(--red)">Wrong flow</div><div class="label a" ${d(0)} style="padding:0 0 12px">Metric</div>
        ${[
          ["M1 catch-up", "Every claim backed by the event it cites", "An invented claim or a missed blocker", "ROUGE, valid rate"],
          ["M2 addressee", "Reaches the person a human chose", "Lands with the wrong teammate", "Top-1 accuracy"],
          ["M3 conflicts", "Same action the developer took", "A wrong merge applied silently", "Macro-F1, silent errors"],
          ["M4 routing", "A correct answer at the lowest cost", "Wrong agent: find who failed", "Accuracy, cost"]
        ].map(([m, ok, bad, met], i) => `<div class="a" ${d(0.3 + i * 0.25)} style="display:contents">
          <div style="border-top:1.5px solid var(--line);padding:22px 0;font:700 24px var(--display)">${m}</div>
          <div style="border-top:1.5px solid var(--line);padding:18px 18px 18px 0"><div style="display:flex;gap:10px;align-items:flex-start;background:var(--green-soft);border-radius:14px;padding:14px 16px;font:600 22px/1.35 var(--sans);color:#0b6b4c">${I("check", 22)}<span>${ok}</span></div></div>
          <div style="border-top:1.5px solid var(--line);padding:18px 18px 18px 0"><div style="display:flex;gap:10px;align-items:flex-start;background:var(--red-soft);border-radius:14px;padding:14px 16px;font:600 22px/1.35 var(--sans);color:#9c2a14"><span style="font-weight:800">✗</span><span>${bad}</span></div></div>
          <div style="border-top:1.5px solid var(--line);padding:22px 0;font:600 18px var(--mono);color:var(--blue-ink)">${met}</div></div>`).join("")}
        </div>
        <div class="strip ink a" ${d(1.6)} style="position:absolute;left:0;right:0;bottom:0">${I("target", 28)}<span>Labels from people or real outcomes, held-out test sets, every gain with a 95% CI against a baseline.</span></div>`,
      say: [
        "Thank you, Shriram. You asked us what a right flow and a wrong flow are. For each task, we fixed that before testing, as this table shows.",
        "For the catch-up, right means every claim is backed by the event it cites. Wrong is an invented claim or a missed blocker. We measure ROUGE and the valid rate.",
        "For the addressee, right means the message reaches the person a human annotator chose. Wrong means it lands with the wrong teammate. We measure top-1 accuracy.",
        "For conflicts, right means the same action the developer actually took. The costliest wrong flow is a bad merge applied silently, so we measure macro-F1 and the silent-error rate.",
        "For routing, right means a correct answer at the lowest cost. When the wrong agent fails, we find out who failed. We measure accuracy and cost.",
        "And as the strip says: labels come from people or real outcomes, test sets are held out, and every gain has a 95% confidence interval against a baseline."],
      qa: [["Ground truth?", "People or real outcomes."], ["MAST labels?", "Vocabulary, not ground truth."]]
    },
    /* M3 conflicts ------------------------------------------------------- */
    {
      arc: 5, num: "11", kicker: "Conflict resolution · M3", title: "M3 cuts silent wrong merges from 81% to 6%",
      rubric: "Evaluation", speaker: "Manav", secs: 75,
      html: `<div class="row" style="gap:50px">
          <div style="flex:1.1"><div class="label a" ${d(0)}>Accuracy against what the developer did</div>
            ${hbars([["Last writer wins", 19.18, "#15171d"], ["Majority class", 35.42, "#b9b6ad"], ["M3 classifier", 70.54, "#2d4bf0", "macro-F1 0.695"]], 100, "", 0.2)}
            <div class="label a" ${d(1.0)} style="margin-top:40px">Wrong resolution applied without asking (lower is better)</div>
            ${hbars([["Last writer wins", 80.82, "#d6452a"], ["M3 classifier", 17.17, "#e3962b"], ["M3, safe mode", 6.19, "#13936a", "asks a person when unsure"]], 100, "", 1.2)}</div>
          <div class="card a" ${d(1.8)} style="flex:0.9;padding:26px 30px">
            <div class="label">How it gets resolved: safe mode</div>
            <div style="font:500 19px/1.45 var(--sans);color:var(--ink2);margin:10px 0 18px">M3 applies a resolution only when it is confident; everything else goes to the session owner with both versions side by side.</div>
            <table class="mini"><tr><th>Confidence</th><th>Auto-resolved</th><th>Correct</th><th>Silent errors</th></tr>
            ${[["0.5", 54.6, 76.8, 12.7], ["0.7", 38.0, 83.7, 6.2], ["0.9", 8.6, 93.2, 0.6]].map(([t, a, c, h]) => `<tr${t === "0.7" ? ' style="background:var(--green-soft)"' : ""}><td>≥ ${t}</td><td>${a}%</td><td>${c}%</td><td>${h}%</td></tr>`).join("")}</table>
            <div style="font:500 17px var(--sans);color:var(--mute);margin-top:14px">Test labels: accept A 5,345 · accept B 5,158 · merge 6,867 · needs a person 9,525</div>
          </div></div>
        <div class="strip blue a" ${d(2.4)} style="position:absolute;left:0;right:0;bottom:0">${I("merge", 28)}<span>MergeBERT (FSE 2022): 136,793 real GitHub conflicts, split by merge. Gain over last-writer-wins: +51.4 pts, CI [50.6, 52.1].</span></div>`,
      say: [
        "So how do we measure conflict resolution? With real merge conflicts from GitHub, where we know exactly what the developer did: kept one side, kept the other, merged both, or needed a person.",
        "Top left is accuracy. Last writer wins, which most editors do, matches the developer only 19% of the time. Always picking the most common answer gets 35%. Our conflict model gets 70.5%, with a macro-F1 of 0.695.",
        "Bottom left is the costly mistake: a wrong resolution applied without asking. Last writer wins does that 81% of the time, our model 17%, and our model in safe mode only 6%.",
        "And how does it get resolved? On the right is safe mode. The model applies a resolution only when it is confident; everything else goes to the session owner with both versions side by side. At a confidence of 0.7, the highlighted row, it resolves 38% of conflicts on its own, is right 84% of the time on those, and silent errors fall to 6%.",
        "The test set has about 27,000 conflicts across the four outcomes, and the gain over last writer wins is 51 points."],
      qa: [["Code vs documents?", "Same shape: two edits, one base."], ["Why not LLM?", "Fast, explainable first. LLM in 298B."], ["Leakage?", "Split by merge."], ["Precision?", "70.5% macro; 83.7% safe mode."], ["Model?", "Boosted trees, 20 features."]]
    },
    /* M4 routing + attribution ------------------------------------------- */
    {
      arc: 5, num: "12", kicker: "Routing and agent-to-agent · M4", title: "Routing: 92% of GPT-4 accuracy at 46% of its cost",
      rubric: "Evaluation", speaker: "Manav", secs: 60,
      html: `<div class="row" style="gap:40px">
          <div style="flex:1.15"><div class="label a" ${d(0)}>7,400 held-out prompts, 11 LLMs · accuracy vs cost</div>${routeSVG()}</div>
          <div style="flex:0.85"><div class="label a" ${d(1.2)}>A run failed: which agent caused it? 184 real logs</div>
            ${hbars([["Random agent", 33.23, "#b9b6ad"], ["Most active", 39.13, "#9a968c"], ["Last agent", 43.48, "#15171d"], ["LLM judge", 65.22, "#2d4bf0", "+26 pts, CI [16, 36]"]], 100, "", 1.4)}
            <div class="a" ${d(2.2)} style="font:500 18px/1.45 var(--sans);color:var(--ink2);margin-top:22px">The judge also finds the exact step in 41% of runs. Logs from Who&When (ICML 2025), responsible agent labelled by people.</div></div>
        </div>
        <div class="strip blue a" ${d(2.6)} style="position:absolute;left:0;right:0;bottom:0">${I("route", 28)}<span>RouterBench: 36,497 graded prompts (MMLU, GSM8K, ARC, MBPP …). Cost weight tuned on validation only.</span></div>`,
      say: [
        "What does good routing look like? The task goes to the agent that answers it correctly, at the lowest cost.",
        "The chart shows accuracy against cost on 7,400 held-out prompts, each answered by 11 real language models. Always using GPT-4 gets 84% at full cost. Always using the cheapest model gets 30%, and picking at random 55%.",
        "The blue curve is our router at different cost settings. At our chosen point it gets 77.8% right at 46% of GPT-4's cost. The green oracle, at 96%, shows how much room is left.",
        "On the right is agent-to-agent communication. When agents talk to each other and the run fails, which agent caused it? On 184 real failed runs, a random guess is right 33% of the time, blaming the most active agent 39%, the last agent 43%, and our LLM judge 65%. It also finds the exact failing step in 41% of runs."],
      qa: [["Below GPT-4?", "−6.6 pts for −54% cost."], ["Router model?", "Logistic regression per LLM."], ["Vs paper?", "Not comparable; judge sees answer."], ["Real prices?", "Relative to GPT-4."]]
    },
    /* scoreboard --------------------------------------------------------- */
    {
      arc: 5, num: "13", kicker: "Each task: our model vs its baseline", title: "Each task against its baseline, on real held-out data",
      rubric: "Evaluation", speaker: "Manav", secs: 40,
      html: `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:20px">${[
          ["M1", "Find the evidence", "QMSum · 281 queries", "BM25", 24.66, "25.90", 46, "ROUGE-1", "+1.24", "#2d4bf0"],
          ["M1", "Write the catch-up", "QMSum · 281 queries", "BM25", 16.39, 22.32, 30, "ROUGE-L, RAG", "+5.93", "#6b3fd4"],
          ["M2", "Who is it for", "Ubuntu IRC · 2,637", "previous speaker", 43.7, 85.6, 100, "% correct", "+41.9", "#0c8599"],
          ["M3", "Resolve a conflict", "GitHub · 26,895", "last writer wins", 19.2, 70.5, 100, "% correct", "+51.4", "#e3962b"],
          ["M4", "Route the task", "RouterBench · 7,400", "GPT-4 cost", 100, 46, 100, "% of cost", "−54%", "#2d4bf0"],
          ["M4", "Find the failing agent", "Who&When · 184", "most active", 39.1, 65.2, 100, "% correct", "+26.1", "#6b3fd4"]
        ].map(([m, task, data, base, b, o, max, unit, gain, c], i) => `<div class="card a" ${d(0.15 + i * 0.14)} style="height:300px;padding:22px 26px;display:flex;flex-direction:column;gap:6px">
          <div style="display:flex;justify-content:space-between;align-items:center"><span class="pill" style="background:${c};color:#fff;font-family:var(--mono)">${m}</span><span style="font:600 16px var(--mono);color:var(--mute)">${data}</span></div>
          <div style="font:700 26px var(--display);margin-top:6px">${task}</div>
          <div style="display:flex;align-items:baseline;gap:14px;margin-top:6px"><span style="font:750 60px/1 var(--display);letter-spacing:-0.02em;color:${c}"><span data-count="${o}">${o}</span></span><span style="font:600 18px var(--sans);color:var(--mute)">${unit}</span><span class="chip green" style="margin-left:auto;font:750 20px var(--display)">${gain}</span></div>
          <div style="margin-top:auto;display:grid;grid-template-columns:150px 1fr;gap:8px 12px;align-items:center;font:600 16px var(--sans);color:var(--mute)">
            <span>${base}</span><div style="height:14px;border-radius:7px;background:#ece9e2"><div class="growx" ${d(0.6 + i * 0.14)} style="height:100%;width:${(b / max) * 100}%;background:#9a968c;border-radius:7px"></div></div>
            <span style="color:${c}">ours</span><div style="height:14px;border-radius:7px;background:#ece9e2"><div class="growx" ${d(0.8 + i * 0.14)} style="height:100%;width:${(o / max) * 100}%;background:${c};border-radius:7px"></div></div></div></div>`).join("")}</div>
        <div class="strip blue a" ${d(1.4)} style="position:absolute;left:0;right:0;bottom:0">${I("target", 28)}<span>Every gain is outside its 95% confidence interval. The router keeps 92% of GPT-4's accuracy at less than half the cost.</span></div>`,
      say: [
        "To bring it together, here is each task, our model against its baseline, on real held-out data.",
        "Finding the evidence: 25.90 against BM25, plus 1.24. Writing the catch-up with RAG: 22.32, plus 5.93.",
        "Who a message is for: 85.6% against 43.7% for the previous speaker, plus 42 points.",
        "Resolving a conflict: 70.5% against 19% for last writer wins, plus 51 points.",
        "Routing: 46% of GPT-4's cost, 54% cheaper, while keeping 92% of its accuracy.",
        "And finding the failing agent: 65% against 39% for the most active agent, plus 26 points.",
        "Every gain is outside its 95% confidence interval. Last, the published baseline for wrong multi-agent flows."],
      qa: [["Final models?", "First versions. Transformers in 298B."], ["Not significant?", "m1-d, m1-e: level with BM25."]]
    },
    /* MAST baseline ------------------------------------------------------ */
    {
      arc: 5, num: "14", kicker: "Published baseline · MAST, NeurIPS 2025", title: "The MAST judge runs end to end on 1,528 real traces",
      rubric: "Baseline", speaker: "Manav", secs: 75,
      html: `<div style="display:grid;grid-template-columns:1fr 1fr 1.25fr;gap:20px;align-items:stretch;height:470px">
        <div class="card a" ${d(0.2)} style="padding:24px 26px;display:flex;flex-direction:column;gap:10px">
          <span class="label">What MAST is</span>
          <div style="font:750 96px/1 var(--display);color:var(--blue);margin-top:10px"><span data-count="14">14</span></div>
          <div style="font:600 22px/1.45 var(--sans);color:var(--ink2)">failure modes in 3 groups: specification, misalignment between agents, verification</div>
          <div style="margin-top:auto;font:600 16px var(--mono);color:var(--mute)">1,642 traces · 7 agent frameworks</div></div>
        <div class="card a" ${d(0.5)} style="padding:24px 26px;display:flex;flex-direction:column;gap:12px">
          <span class="label">Our pipeline</span>
          ${["Frozen prompt mast-judge-v1", "LLM judge reads the trace", "Parser: 14 yes / no labels", "Scorer vs released labels"].map((t, k) => `<div class="a" ${d(0.7 + k * 0.2)} style="display:flex;gap:14px;align-items:center;font:600 20px var(--sans);margin-top:10px"><span class="pill" style="background:var(--blue);color:#fff;font-family:var(--mono)">${k + 1}</span>${t}</div>`).join("")}
          <div style="margin-top:auto;font:750 22px var(--display);color:var(--green)">1,527 of 1,528 replies parsed</div></div>
        <div class="card a" ${d(0.8)} style="padding:24px 26px;display:flex;flex-direction:column;gap:12px">
          <div style="display:flex;justify-content:space-between;align-items:baseline"><span class="label">Three judges, same 40 traces</span><span style="font:600 15px var(--mono);color:var(--mute)">Cohen's kappa</span></div>
          ${[["Qwen3-30B, self-hosted", 0.264, "6.8%", "#0c8599"], ["Claude Opus", 0.233, "34.6%", "#6b3fd4"], ["Gemini Flash-Lite", 0.029, "1.1%", "#9a968c"]].map(([n, k, f, c], q) => `<div style="display:grid;grid-template-columns:1fr 60px;gap:6px 12px;align-items:center;margin-top:18px">
            <span style="font:650 18px var(--sans)">${n}</span><span style="font:750 22px var(--display);color:${c};text-align:right">${k.toFixed(2)}</span>
            <div style="height:14px;border-radius:7px;background:#ece9e2"><div class="growx" ${d(1.1 + q * 0.15)} style="height:100%;width:${(k / 0.3) * 100}%;background:${c};border-radius:7px"></div></div><span style="font:600 14px var(--mono);color:var(--mute);text-align:right">${f}</span></div>`).join("")}
          <div style="margin-top:auto;font:600 16px/1.4 var(--sans);color:var(--mute)">Right column: how often each judge flags a failure. The reference flags 13.8%.</div></div></div>
        <div class="strip blue a" ${d(1.8)} style="position:absolute;left:0;right:0;bottom:0">${I("target", 28)}<span>Best judge: Qwen. Errors balance, and a Step Repetition flag is right 87% of the time.</span></div>`,
      say: [
        "Our published baseline is MAST, from NeurIPS 2025. It is a taxonomy of 14 ways a multi-agent system fails, in three groups: bad specification, agents misaligned with each other, and weak verification. It comes with 1,642 labelled traces from seven agent frameworks.",
        "In the middle is our pipeline: a frozen prompt, an LLM judge that reads the whole trace, a parser that turns its answer into 14 yes or no labels, and a scorer against the released labels. A self-hosted open-weight judge ran it on 1,528 traces, and 1,527 replies parsed.",
        "On the right we compare three judges on the same 40 traces, using Cohen's kappa, because most labels are no and accuracy rewards a judge that never flags anything. Gemini shows that: it flags only 1% and its kappa is near zero.",
        "Qwen, self-hosted, has the best kappa at 0.26, its errors balance, and when it flags Step Repetition it is right 87% of the time. Claude is close at 0.23 but flags failures two and a half times too often.",
        "In 298B we rerun this baseline with an o1-class judge. Pramod will now show you the product live."],
      qa: [["Paper's 0.94 reproduced?", "No o1 access. Substitute judges; o1-class in 298B."], ["Why kappa?", "Mostly negatives; accuracy rewards silence."], ["Labels human?", "Released labels are o1 output."]]
    },
    /* product tour ------------------------------------------------------ */
    {
      arc: 6, num: "15", kicker: "The product", title: "Six screens, all running live on our models",
      rubric: "Product", speaker: "Pramod", secs: 50,
      html: `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:28px 30px">${[
          ["ui_graph.jpg", "Team workspace", "a day as a commit graph"],
          ["ui_catchup.jpg", "Catch me up", "m1-b, 276 ms, 14 citations"],
          ["ui_playground.jpg", "Playground", "paste any session: BM25 vs ours"],
          ["ui_results.jpg", "Results", "held-out scores with 95% CIs"],
          ["ui_explorer.jpg", "Explorer", "all 281 test meetings, side by side"],
          ["ui_pipeline.jpg", "Data pipeline", "4 stages, 24 gates, about 9 s"]
        ].map(([src, t, sub], i) => `<div class="win a pop" ${d(0.2 + i * 0.18)} style="height:330px;display:flex;flex-direction:column">
            <div class="bar"><i></i><i></i><i></i><b>${t}</b><span class="role" style="margin-left:auto;font-size:16px">${sub}</span></div>
            <img src="figures/${src}" alt="${t} screen" class="${i === 1 || i === 4 ? "pan" : ""}" style="flex:1;min-height:0;width:100%;object-fit:${i === 3 ? "contain" : "cover"};object-position:left top;background:#f6f7f9"></div>`).join("")}</div>`,
      say: [
        "Thank you, Manav. Before I go live, here is the whole product in six screens, all real and all running on the models you just saw.",
        "Top left, the team workspace: the whole day as a GitHub-style graph, each session a branch and each event a commit.",
        "Top middle, catch me up: m1-b answers in 276 milliseconds with 14 citations.",
        "Top right, the playground: paste any session and compare the baseline with our model side by side.",
        "Bottom left, results: held-out scores with confidence intervals. Bottom middle, the explorer: all 281 test meetings, model by model. And bottom right, the data pipeline: four stages and 24 gates in about nine seconds.",
        "Now let me show you the most important flow live."],
      qa: [["Stack?", "React, Yjs, FastAPI, PyTorch, LangGraph, DuckDB."], ["Event types?", "Twelve."], ["Playground live?", "Yes, calls serving API."]]
    },
    /* 7 ---------------------------------------------------------------- */
    {
      arc: 6, num: "16", kicker: "Live demo", title: "One team, one late joiner, one button for the pipeline",
      rubric: "Live demo", speaker: "Pramod", secs: 130, flag: "switch to the browser",
      html: `${win("figures/ui_graph.jpg", "Team workspace", "left:0;top:0;width:900px", 0.2)}
        ${win("figures/ui_catchup.jpg", "Catch me up · m1-b", "left:700px;top:150px;width:470px;height:560px", 0.5)}
        <div class="col" style="position:absolute;right:0;top:0;width:440px;gap:22px">
          ${step(1, "Join as Pramod", "His question types itself. Catch me up: m1-b reads the 22 events and answers in about 0.3 s.", 0.8)}
          ${step(2, "Follow a claim", "Hover: its commit lights up. Click: the commit opens on GitHub, branch demo/team-day.", 1.0)}
          ${step(3, "Pick up a task", "Pramod resumes the work; his commit lands on the graph.", 1.2)}
          ${step(4, "Run the pipeline", "Stages and 24 gates turn green from the real log in about 9 s.", 1.4)}
        </div>`,
      say: [
        "CUE: Switch to the browser, Team workspace tab.",
        "This is our demo day as a GitHub-style graph. Each lane is a session branch, each dot is a commit by a person or an agent, and the yellow area is the time I was away.",
        "CUE: Press Join as Pramod.",
        "I join as Pramod. My question is filled in: what got done, what is blocked, and what do I pick up?",
        "CUE: Press Catch me up.",
        "The live m1-b model reads the 22 commits on the active branches and answers in about a third of a second. The answer is grouped into done, in progress, blocked, decided and to do. Every line shows its branch and its commit hash.",
        "CUE: Hover over a claim, then click its hash.",
        "When I hover over a claim, its commit lights up on the graph. Clicking the hash opens that exact commit on GitHub, so every line can be checked.",
        "CUE: Press Pick up on the to-do addressed to Pramod.",
        "I pick up the task that was waiting for me, and my own commit lands on the graph.",
        "CUE: Open the Data pipeline tab, press Run pipeline.",
        "Finally, the data pipeline. The session we just used is exported, the four stages run, and all 24 quality gates turn green, in about nine seconds.",
        "CUE: Switch back to the slides."],
      qa: [["Real commits?", "Yes. Demo branch, scripted story."], ["Precomputed?", "No. Live per click."], ["Browser fails?", "scripts/demo_cli.py --live"]]
    },
    /* 9 ---------------------------------------------------------------- */
    {
      arc: 7, num: "17", kicker: "Next", title: "298B: stronger models and a real study",
      rubric: "Future work", speaker: "Pramod", secs: 45,
      html: `<div class="row" style="gap:22px">${[
        ["Built in 298A", "#13936a", "var(--green-soft)", ["Live sessions: people and agents, one event log", "Catch-up trained, served, with RAG", "All four tasks tested on real data"]],
        ["M2 attribution", "#2d4bf0", "#fff", ["85.6% on human-linked chat", "Next: a transformer ranker on our own sessions"]],
        ["M3 arbitration", "#2d4bf0", "#fff", ["70.5%, silent errors down to 6%", "Next: ModernBERT and Qwen LoRA that read the text"]],
        ["M4 routing", "#2d4bf0", "#fff", ["92% of GPT-4 accuracy at 46% cost", "Next: close the gap to the oracle, live failure attribution"]],
        ["Study and scale", "#e3962b", "var(--amber-soft)", ["Controlled study with real teams", "MAST with an o1-class judge", "Cloud deployment"]]
      ].map(([h, c, bg, items], i) => `<div class="card tile a" ${d(0.2 + i * 0.16)} style="flex:1;height:400px;background:${bg};border-color:${c}">
          <div style="width:44px;height:6px;border-radius:3px;background:${c}"></div><h3>${h}</h3>
          ${items.map((t) => `<p style="color:var(--ink2);font-size:20px">${t}</p>`).join("")}</div>`).join("")}</div>
        <div class="a" ${d(1.2)} style="position:absolute;left:0;right:0;bottom:0;display:flex;align-items:center;justify-content:space-between">
          <div style="font:750 64px var(--display);letter-spacing:-0.02em">Thank you. Questions?</div>
          <div style="font:600 20px var(--mono);color:var(--mute)">github.com/ayushgawai/multiplayer-agent-sessions</div></div>`,
      say: [
        "To summarise. On the left is what we built in 298A: live sessions where people and agents share one event log, a catch-up model that is trained, served and extended with RAG, and all four tasks tested on real data.",
        "In 298B, the addressee task, M2, moves to a transformer ranker trained on our own sessions. The conflict task, M3, moves to ModernBERT and Qwen LoRA models that read the text itself. The routing task, M4, closes the gap to the oracle and attributes failures live.",
        "We will also run a controlled study with real teams, rerun the MAST baseline with an o1-class judge, and deploy to the cloud.",
        "Thank you. We would be happy to take your questions."],
      qa: [["Biggest risk?", "Annotation volume for the study."], ["MAST full run?", "1,528 traces done, self-hosted. o1-class in 298B."], ["Who did what?", "Ayush M1+platform; Manav client+M3; Shriram runtime+M4; Pramod eval+MAST; Naman data+M2."]]
    },
  ];
  /* crib sheet shown under every slide in the presenter view (sources: benchmarks/results/*.json, eval/results/qmsum_aux/, CONTEXT.md) */
  window.FAQ = [["Models?", "4 tasks (M1–M4); 6 catch-up models; 9 ours vs 13 baselines."], ["Which?", "BM25, ModernBERT, Phi-4-mini, Qwen3.5-4B, 2 RAG; LR ranker; boosted trees; LR router; GPT-4.1 judge."], ["Gains?", "M1 +1.24 R-1, +5.93 R-L; M2 +41.9; M3 +51.4; M4 −54% cost; judge +26.1."], ["Precision?", "M3 70.5% (safe 83.7%); M2 85.6% top-1; m1-b 100% cited."], ["Papers?", "32 cited, 26 research papers."], ["Data?", "QMSum 1,810; IRC 39K; MergeBERT 137K; RouterBench 36K; Who&When 184; MAST 1,642."], ["Training?", "One 16 GB laptop GPU, 3 seeds."], ["Stats?", "Paired bootstrap, 95% CI."], ["Latency?", "BM25 11 ms; m1-b 0.3 s."], ["Novel?", "People + agents, one log, cited catch-up."], ["Live?", "Platform + M1. M2–M4 offline."], ["Cost?", "No cloud spend."]];
  // d() writes style="--d:…"; merge it with an element's own style attribute (a second one is ignored)
  window.DECK.forEach((sl) => { sl.html = sl.html.replace(/style="--d:([\d.]+)s"\s+style="/g, 'style="--d:$1s;'); });
})();
