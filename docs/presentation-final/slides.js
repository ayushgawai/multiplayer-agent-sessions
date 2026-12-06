/* Team 4 · Final demo deck (DATA 298A). Runtime, layout and fonts: ../presentation-m1 (sync.js, deck.css);
   motion: final.css. Open presenter.html, press "Open the room window", F there.
   PPTX: python docs/presentation-m1/build.py docs/presentation-final docs/slides/T4-Final-Demo.pptx
   Numbers: eval/results/qmsum_aux/, docs/reports/M1_first_model_results.md, the warehouse run (pipeline.py --report). */
window.DECK_ID = "t4-final";
window.ARC = ["Problem", "System", "Data", "Models", "Accuracy", "Demo", "Next"];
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
  const NUM = { "m1-e": null, "m1-f": null };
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
      ${box(640, 555, 330, 140, "Agent runtime", ["LangGraph: plan, act, observe", "5 tools"], "", 0.55, "#fdf1de", A, I("bot", 30))}
      ${box(1100, 40, 290, 175, "Model serving", ["M1 catch-up: m1-b live", "BM25 fallback", "M2 to M4 next (298B)"], ":8001", 0.7, "#e9edff", B, I("spark", 30))}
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
    const src = [["Session events", "32", "session service API"], ["M1 eval scores", "15,736", "per example, per seed"], ["QMSum splits", "1,810", "sha256 pinned"], ["MAST traces", "1,642", "sha256 pinned"]];
    const st = [["raw", "19,220 rows", "#bf8700", "#fdf1de"], ["staging", "19,216 rows", "#2d4bf0", "#e9edff"], ["marts", "11 tables", "#13936a", "#e1f4ec"]];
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
    const stages = [["ingest", 3.51], ["clean", 4.75], ["transform", 0.02], ["quality", 0.01]];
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
      const end = Number(el.dataset.count), dec = (el.dataset.count.split(".")[1] || "").length || 0, t0 = performance.now() + 500;
      const fmt = (v) => (dec ? v.toFixed(Math.max(dec, 2)) : Math.round(v).toLocaleString("en-US"));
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
      arc: 0, bare: true, kicker: "", title: "Multiplayer Agent Sessions", rubric: "Title", speaker: "Ayush", secs: 30,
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
      say: ["We are Team 4. Our project is multiplayer agent sessions: one live workspace where several people and several AI agents work together.",
        "Today you will see the whole system running: the product, the catch-up model we trained, and the data warehouse behind our numbers."],
      qa: [["Is this a chat app?", "No. It is a shared session with an ordered event log, a shared document, hand-off, interrupt and rollback. Chat is one event type among twelve."]]
    },
    /* 1 ---------------------------------------------------------------- */
    {
      arc: 0, num: "01", kicker: "The problem", title: "Step away for a few hours and you come back lost",
      rubric: "Problem statement", speaker: "Shriram", secs: 60,
      html: `<div style="position:absolute;left:0;top:0">${daySVG()}</div>
        <div class="col" style="position:absolute;right:0;top:10px;width:520px;gap:34px">
          ${stat('<span data-count="22">22</span>', "events while Pramod was away", 3.2, "var(--blue)")}
          ${stat("5 + 5", "people and agents, across 4 sessions", 3.4)}
          ${stat("1 question", "What got done, what is blocked, what do I pick up?", 3.6, "#C2255C")}
        </div>
        <div class="strip amber a" ${d(3.9)} style="position:absolute;left:0;right:0;bottom:0">${I("clock", 28)}<span>Reading the raw log takes minutes and misses the hand-offs. A catch-up has to be fast, short and never invent a fact.</span></div>`,
      say: ["This is one real-looking day of our team. Four sessions run in parallel: people in colour, agents in grey.",
        "Pramod leaves at 9:20 and comes back at 4:30. Twenty-two things happened. Some are done, one is blocked, two decisions were made, and one task is waiting for him.",
        "He has one question: what did I miss? That is the problem we solve, and with agents producing events all day, it gets worse fast."],
      qa: [["Why not just scroll the log?", "Twenty-two events from ten actors across four sessions, plus hand-offs between sessions. The catch-up groups them by status and cites each source, in about 0.3 s."]]
    },
    /* 2 ---------------------------------------------------------------- */
    {
      arc: 1, num: "02", kicker: "Architecture", title: "Five services, one event log at the centre",
      rubric: "System architecture", speaker: "Ayush", secs: 90,
      html: archSVG(),
      say: ["Here is the system. Everything a person or an agent does becomes an event in one append-only log in the session service. That gives us order, audit, hand-off and rollback.",
        "The shared document is a CRDT, so edits converge without a central server. Agents run in a LangGraph runtime and write to the same log.",
        "Blue is the live path: when someone joins, the session service asks model serving for a catch-up. Green is the data path: the log is exported into our DuckDB warehouse, next to the evaluation scores.",
        "Models are trained on one 16 GB laptop GPU and served from a checkpoint."],
      qa: [["Why two kinds of state?", "A CRDT merges text, but it cannot say whose instruction came first or roll back an agent. The event log does that, with gapless sequence numbers."],
        ["What runs in the demo?", "All of it locally: client, CRDT server, session service, serving with m1-b. The agent steps in the demo story are scripted events, not live LLM calls."],
        ["Where are M2 to M4?", "Contracts and serving routes exist; training and evaluation are 298B work."]]
    },
    /* 3 ---------------------------------------------------------------- */
    {
      arc: 1, num: "03", kicker: "One join, end to end", title: "The catch-up arrives with the join itself",
      rubric: "System architecture", speaker: "Manav", secs: 60,
      html: `<div style="position:absolute;left:0;top:0">${seqSVG()}</div>${catchCard("right:0;top:20px;width:610px", 3.6)}`,
      say: ["This is what happens when Pramod clicks join. The session service reads the log, sends the events to model serving, and m1-b scores every event against his question.",
        "The answer comes back inside the join response, so the first thing he sees is this card. It is real model output on our demo day.",
        "Every line is the event's own text with its event number. Nothing is paraphrased, so nothing can be invented."],
      qa: [["What if serving is down?", "Join still succeeds without a catch-up, and the client can fall back to the BM25 baseline."],
        ["Why is it extractive?", "Each claim is an event's own text and cites it. A generator (m1-c) writes better summaries but can cite an event that does not support its claim."]]
    },
    /* 4 ---------------------------------------------------------------- */
    {
      arc: 2, num: "04", kicker: "Data pipeline", title: "Every number goes through one warehouse and 24 checks",
      rubric: "Data pipeline and warehouse", speaker: "Naman", secs: 75,
      html: `<div style="position:absolute;left:0;top:0">${pipeSVG()}</div>
        <div class="card a" ${d(2.6)} style="position:absolute;right:0;top:0;width:460px;padding:24px 26px">
          <div style="display:flex;align-items:baseline;justify-content:space-between"><span class="label">Quality gates</span><span style="font:750 30px var(--display);color:var(--green)">24 / 24</span></div>
          <div class="gates" style="margin-top:16px">${Array.from({ length: 24 }, (_, i) => `<i class="lit" ${d(2.9 + i * 0.07)}></i>`).join("")}</div>
          <div style="font:500 17px/1.45 var(--sans);color:var(--mute);margin-top:16px">Layer reconciliations, key integrity, no event without a participant, no gaps in sequence numbers, one score per test query. Any failure stops the run.</div>
        </div>
        <div class="strip blue a" ${d(4.8)} style="position:absolute;left:0;right:0;bottom:0">${I("db", 28)}<span>The whole run takes about 8 s. The Model 1 results table is recomputed in the warehouse and matches the report.</span></div>`,
      say: ["Our warehouse is DuckDB with three layers. Four sources go in: the product's own session events, the Model 1 evaluation scores, and two public datasets pinned by checksum.",
        "Clean validates and removes duplicates; transform builds a star schema with six dimensions and five facts. Then 24 quality gates run, and any failure stops the run.",
        "The whole thing takes about eight seconds, and in the demo you can press Run and watch it."],
      qa: [["Why DuckDB?", "Everything fits on one machine: about 220 MB raw, the largest table about 23,000 rows. DuckDB gives us SQL and a star schema in a single file with no account."],
        ["Is it monitored?", "Every run writes per-stage timing, rows in and out, status and git commit to meta.pipeline_runs, and every gate result to meta.quality_checks. Tests run in CI on every pull request."],
        ["What happens on a bad file?", "Ingest refuses a file whose SHA-256 does not match the pinned value; a failed stage is logged with its error and later stages do not run."]]
    },
    /* datasets ----------------------------------------------------------- */
    {
      arc: 2, num: "05", kicker: "Real data, no synthetic data", title: "Every model is tested on real data with real labels",
      rubric: "Datasets", speaker: "Naman", secs: 75,
      html: `<table class="mini" style="font-size:21px">
          <tr><th>Model</th><th>Dataset</th><th>Where the labels come from</th><th>Train / test</th><th>Split rule</th></tr>
          ${[
            ["M1", "QMSum meetings", "Human-written queries and summaries", "1,257 / 281", "by meeting"],
            ["M2", "Ubuntu IRC (ACL 2019)", "People linked each reply; test triple-annotated", "36,450 / 2,637", "official split"],
            ["M3", "MergeBERT (FSE 2022)", "The resolution the developer committed", "109,898 / 26,895", "by merge"],
            ["M4", "RouterBench (2024)", "Each LLM answer graded against the answer key", "29,097 / 7,400", "by prompt"],
            ["M4", "Who&When (ICML 2025)", "People marked the agent and step that failed", "test only, 184", "held out"],
            ["All", "MAST (1,642 traces)", "Failure taxonomy for wrong flows; LLM-judge labels", "pipeline test", "pinned"]
          ].map((r, i) => `<tr class="a" ${d(0.2 + i * 0.15)}>${r.map((c, k) => `<td style="${k === 0 ? "font-weight:750;color:var(--blue-ink)" : k === 1 ? "font-family:var(--sans);font-weight:650" : k === 2 ? "font-family:var(--sans)" : ""}">${c}</td>`).join("")}</tr>`).join("")}
        </table>
        <div class="row a" ${d(1.3)} style="position:absolute;left:0;right:0;bottom:84px;gap:16px">${["Pinned by SHA-256", "Label distribution reported", "No group in both train and test", "Quality gates in the warehouse"].map((t) => `<span class="chip green">${I("check", 20)}${t}</span>`).join("")}</div>
        <div class="strip ink a" ${d(1.6)} style="position:absolute;left:0;right:0;bottom:0">${I("shield", 28)}<span>The scripted demo day is only for showing the product. No reported number comes from synthetic data.</span></div>`,
      say: ["We heard that synthetic data is not useful for a business solution, so every model is now tested on real data.",
        "M1 on real meetings with human summaries. M2 on Ubuntu chat, where people linked every reply to the message it answers. M3 on 137,000 real merge conflicts with what the developer actually did. M4 on graded answers from 11 real models, and on real failed agent conversations labelled by people.",
        "How we measure the datasets: every file is pinned by checksum, we report the label distribution, and the split never puts the same meeting, merge or prompt in both train and test."],
      qa: [["Why public data and not your own users?", "We have no outside users yet; consented product sessions start with the 298B study. Public data with real labels is the honest test until then."],
        ["Is the test set ever used for tuning?", "No. RouterBench's cost weight is tuned on a validation slice of train; the others have fixed settings."],
        ["Where is the code?", "benchmarks/ in the repo: fetch.py downloads and verifies, one script per model writes benchmarks/results/*.json."]]
    },
    /* 5 models ---------------------------------------------------------- */
    {
      arc: 3, num: "06", kicker: "Models", title: "Six catch-up models: search, fine-tuned, and RAG",
      rubric: "Models", speaker: "Ayush", secs: 60,
      html: `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:20px">${[
        ["m1-a", "BM25", "Keyword ranking, no training. The baseline.", "CPU · 11 ms p95", "#15171d", "#fff", "baseline"],
        ["m1-b", "ModernBERT-base", "Fine-tuned to pick the events that matter. Live in the product.", "about 11 min per seed", "#2d4bf0", "#e9edff", "extractive"],
        ["m1-c", "Phi-4-mini + QLoRA", "Fine-tuned to write the catch-up as JSON. Sees only the start of a long meeting.", "about 58 min per seed · 7.9 GB", "#e3962b", "#fdf1de", "generative"],
        ["m1-d", "Qwen3.5-4B + QLoRA", "Same recipe on a larger base model.", "about 2.8 h per seed · 8.9 GB", "#9a968c", "#fff", "generative"],
        ["m1-e", "RAG: m1-b + Phi-4-mini", "m1-b retrieves the relevant spans from the whole meeting; Phi-4-mini writes from them.", "no extra training · local GPU", "#0c8599", "#e3f6f8", "RAG"],
        ["m1-f", "RAG: m1-b + GPT-4.1", "Same retrieval, a frontier model writes. Shows the ceiling of RAG.", "API · temperature 0", "#6b3fd4", "#efe9fb", "RAG"]
      ].map(([id, name, what, cost, c, bg, kind], i) => `<div class="card tile a" ${d(0.15 + i * 0.13)} style="height:228px;padding:22px 26px;gap:8px;background:${bg};border-color:${c === "#9a968c" ? "#e2ded5" : c}">
          <div style="display:flex;justify-content:space-between;align-items:center"><span class="pill" style="background:${c};color:#fff;font-family:var(--mono)">${id}</span><span class="label">${kind}</span></div>
          <h3 style="margin-top:6px;font-size:28px">${name}</h3><p style="font-size:19px;color:var(--ink2)">${what}</p>
          <div style="margin-top:auto;font:600 16px var(--mono);color:var(--mute)">${cost}</div></div>`).join("")}</div>
        <div class="strip ink a" ${d(1.2)} style="position:absolute;left:0;right:0;bottom:0">${I("gpu", 28)}<span>QMSum: 1,257 training queries, 281 held-out test queries. Fine-tuned on one RTX 5080 Laptop GPU, 16 GB; 3 seeds each.</span></div>`,
      say: ["We now compare six catch-up models. BM25 is the baseline. m1-b fine-tunes ModernBERT to pick the relevant events. m1-c and m1-d fine-tune small language models to write the catch-up.",
        "New since the feedback: two RAG models. Our m1-b retriever finds the relevant spans anywhere in the meeting, then a language model writes from them: Phi-4-mini locally, or GPT-4.1 as a ceiling.",
        "RAG matters because m1-c, at its 1,024-token training length, only sees the start of a long meeting."],
      qa: [["Why QMSum and not your own sessions?", "QMSum is real meetings with human-written queries and summaries, the closest public task. Our product sessions are not annotated yet; the final selection runs on consented, annotated product sessions in 298B."],
        ["Is RAG fine-tuned?", "No. m1-e uses the m1-c base model without fine-tuning, so the comparison isolates retrieval. Fine-tuning the RAG writer is the next step."],
        ["m1-d seeds?", "Seed 13 is scored; seeds 29 and 47 are still generating on the lab GPU."]]
    },
    /* 6 results --------------------------------------------------------- */
    {
      arc: 3, num: "07", kicker: "Model 1 results", title: "On unseen meetings, our models beat the baselines",
      rubric: "Evaluation", speaker: "Pramod", secs: 75,
      html: `<div class="row" style="gap:60px">
          <div style="flex:1"><div class="label a" ${d(0)}>Finding the evidence · ROUGE-1</div>
            ${hbars([["Lead-3", 21.87, "#b9b6ad"], ["BM25", 24.66, "#15171d"], ["m1-b", 25.90, "#2d4bf0", "+1.24, CI [0.43, 2.14]"]], 46, "", 0.2)}</div>
          <div style="flex:1"><div class="label a" ${d(0.5)}>Writing the catch-up · ROUGE-L</div>
            ${hbars([["BM25", 16.39, "#15171d"], ["m1-d (seed 13)", 17.09, "#9a968c"], ["m1-c", 19.20, "#e3962b", "+2.81, CI [1.34, 4.30]"],
              ...RAG.map(([id, label, color]) => [label, NUM[id] ? NUM[id].rl : 0, color, NUM[id] ? NUM[id].note : "running"])], 34, "", 0.7)}</div>
        </div>
        <div class="row" style="position:absolute;left:0;right:0;top:420px;gap:50px">
          ${ring(100, "#2d4bf0", "m1-b valid", "every claim cites a real event", 1.6)}
          ${ring(76, "#e3962b", "m1-c valid", "invalid counts as empty", 1.8)}
          ${RAG.map(([id, label, color], i) => NUM[id] ? ring(NUM[id].valid, color, `${id} valid`, label, 2.0 + 0.2 * i) : "").join("")}
        </div>
        <div class="strip blue a" ${d(2.4)} style="position:absolute;left:0;right:0;bottom:0">${I("shield", 28)}<span>281 held-out queries, strict scoring, paired bootstrap 95% CIs. m1-b serves live: every output is valid.</span></div>`,
      say: ["Left: finding the right evidence. m1-b beats BM25 and Lead-3, and the confidence interval on the gain is above zero.",
        "Right: writing the catch-up. m1-c beats BM25 by 2.81 ROUGE-L points over three seeds. The two RAG rows show what happens when the writer sees the relevant spans from the whole meeting.",
        "Below: validity. Every m1-b output is valid and cited, which is why it serves the live join path."],
      qa: [["Are the m1-b ROUGE-L and BERTScore gains significant?", "No. Those two are ties with BM25; ROUGE-1 and ROUGE-2 are significant."],
        ["Is m1-b slower?", "Yes, about 80 times BM25 on GPU (863 ms vs 11 ms p95), still interactive. In the demo it answers in about 0.3 s once warm."],
        ["Why is m1-c invalid 24% of the time?", "Mostly repeated claims or JSON cut off at the token limit. It can also cite a real event that does not support its claim, which m1-b cannot do."],
        ["Is m1-f fair? It uses GPT-4.1.", "It is a ceiling, not a product choice: same retrieval and prompt, a much larger writer behind an API. m1-e is the deployable RAG."]]
    },
    /* accuracy: right flow vs wrong flow --------------------------------- */
    {
      arc: 4, num: "08", kicker: "How we measure accuracy", title: "What a right answer is, and what a wrong one costs",
      rubric: "Evaluation method", speaker: "Pramod", secs: 75,
      html: `<div style="display:grid;grid-template-columns:200px 1fr 1fr 230px;gap:0;font-family:var(--sans)">
        <div class="label a" ${d(0)} style="padding:0 0 12px">Model</div><div class="label a" ${d(0)} style="padding:0 0 12px;color:var(--green)">Right flow</div><div class="label a" ${d(0)} style="padding:0 0 12px;color:var(--red)">Wrong flow</div><div class="label a" ${d(0)} style="padding:0 0 12px">Metric</div>
        ${[
          ["M1 catch-up", "Every claim is supported by the event it cites, in the right status", "Invented or unsupported claim, missed blocker, broken output", "ROUGE vs human summary, valid rate"],
          ["M2 addressee", "The message goes to the person a human annotator chose", "Instruction lands with the wrong teammate or agent", "Addressee accuracy"],
          ["M3 conflicts", "Same action the developer took: A, B, merge, or ask a person", "A wrong resolution applied silently", "Macro-F1, harmful-merge rate"],
          ["M4 routing", "The chosen agent answers correctly, at the lowest cost", "Wrong agent, or the run fails: find who caused it", "Accuracy, relative cost, attribution"]
        ].map(([m, ok, bad, met], i) => `<div class="a" ${d(0.3 + i * 0.25)} style="display:contents">
          <div style="border-top:1.5px solid var(--line);padding:22px 0;font:700 24px var(--display)">${m}</div>
          <div style="border-top:1.5px solid var(--line);padding:18px 18px 18px 0"><div style="display:flex;gap:10px;align-items:flex-start;background:var(--green-soft);border-radius:14px;padding:14px 16px;font:550 19px/1.35 var(--sans);color:#0b6b4c">${I("check", 22)}<span>${ok}</span></div></div>
          <div style="border-top:1.5px solid var(--line);padding:18px 18px 18px 0"><div style="display:flex;gap:10px;align-items:flex-start;background:var(--red-soft);border-radius:14px;padding:14px 16px;font:550 19px/1.35 var(--sans);color:#9c2a14"><span style="font-weight:800">✗</span><span>${bad}</span></div></div>
          <div style="border-top:1.5px solid var(--line);padding:22px 0;font:600 18px var(--mono);color:var(--blue-ink)">${met}</div></div>`).join("")}
        </div>
        <div class="strip ink a" ${d(1.6)} style="position:absolute;left:0;right:0;bottom:0">${I("target", 28)}<span>Labels from people or real outcomes, held-out test sets, every gain with a 95% CI against a baseline.</span></div>`,
      say: ["We were asked how we know a flow is right or wrong. For each model we fixed this before testing.",
        "For the catch-up, right means every claim is backed by the event it cites. For addressing, right means the message reaches the person a human annotator picked. For conflicts, right means the same action the developer actually took, and the costly error is a wrong resolution applied silently. For routing, right means the chosen agent answers correctly at the lowest cost; when a run fails, we measure whether we can find the agent that caused it.",
        "Every number comes with a baseline and a confidence interval."],
      qa: [["Who decides the ground truth?", "People or real outcomes: human summaries (QMSum), human reply links (IRC), the resolution the developer committed (MergeBERT), benchmark answer keys (RouterBench), human failure annotations (Who&When)."],
        ["What about MAST?", "MAST's 14 failure modes (specification, inter-agent misalignment, verification) are our vocabulary for wrong flows. Its full-file labels come from an LLM judge, so we use them as a taxonomy and pipeline test, not as ground truth."]]
    },
    /* M3 conflicts ------------------------------------------------------- */
    {
      arc: 4, num: "09", kicker: "Conflict resolution · M3", title: "M3 cuts silent wrong merges from 81% to 6%",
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
      say: ["How do we measure conflict resolution? On real merge conflicts from GitHub, where we know what the developer actually did: kept one side, kept the other, combined them, or wrote something new, which means a person had to step in.",
        "Last writer wins, what most editors do, matches the developer only 19% of the time. Our M3 classifier matches 70.5%, macro-F1 0.695, just under our 0.70 target.",
        "How does it get resolved safely? M3 only auto-resolves when it is confident and sends the rest to a person. At 0.7 confidence it handles 38% of conflicts automatically at 84% accuracy, and silent wrong merges drop from 81% to 6%."],
      qa: [["Is code merging the same as your shared document?", "Same structure: two concurrent edits on a common base and one of four actions. The product's document edits are the 298B target; this is the real-data test of the decision logic."],
        ["Why not an LLM?", "This first model uses 20 structural features and gradient boosting, fast and explainable. The planned ModernBERT pairwise and Qwen LoRA arms (m3-b, m3-c) read the text itself."],
        ["Leakage?", "The split is by merge scenario: no conflict from the same merge appears in both train and test."]]
    },
    /* M4 routing + attribution ------------------------------------------- */
    {
      arc: 4, num: "10", kicker: "Routing and agent-to-agent · M4", title: "Routing: 92% of GPT-4 accuracy at 46% of its cost",
      rubric: "Evaluation", speaker: "Shriram", secs: 75,
      html: `<div class="row" style="gap:40px">
          <div style="flex:1.15"><div class="label a" ${d(0)}>7,400 held-out prompts, 11 LLMs · accuracy vs cost</div>${routeSVG()}</div>
          <div style="flex:0.85"><div class="label a" ${d(1.2)}>A run failed: which agent caused it? 184 real logs</div>
            ${hbars([["Random agent", 33.23, "#b9b6ad"], ["Most active", 39.13, "#9a968c"], ["Last agent", 43.48, "#15171d"], ["LLM judge", 65.22, "#2d4bf0", "+26 pts, CI [16, 36]"]], 100, "", 1.4)}
            <div class="a" ${d(2.2)} style="font:500 18px/1.45 var(--sans);color:var(--ink2);margin-top:22px">The judge also finds the exact step in 41% of runs. Logs from Who&When (ICML 2025), responsible agent labelled by people.</div></div>
        </div>
        <div class="strip blue a" ${d(2.6)} style="position:absolute;left:0;right:0;bottom:0">${I("route", 28)}<span>RouterBench: 36,497 graded prompts (MMLU, GSM8K, ARC, MBPP …). Cost weight tuned on validation only.</span></div>`,
      say: ["What does good routing look like? The task goes to the agent that answers correctly, and it costs as little as possible.",
        "On RouterBench, real answers from 11 models on 36,000 prompts, always using GPT-4 gets 84% right. Our router gets 78% at 46% of the cost. The oracle shows the headroom: 96% at 6% of the cost.",
        "And when agents talk to each other and a run fails, can we find who caused it? On 184 real failed agent conversations, an LLM judge names the right agent 65% of the time, against 33% for random."],
      qa: [["Why not beat GPT-4 accuracy?", "A text-only router cannot know which model will be right on every prompt; the oracle gap is the target for the planner and router arms in 298B."],
        ["Is the judge result comparable to the paper?", "Not directly: our judge sees the correct answer, which the paper reports as a separate setting. The paper's best method reports 53.5% agent-level accuracy."],
        ["Are costs real prices?", "They are RouterBench's recorded costs, shown relative to GPT-4, not a quote."]]
    },
    /* scoreboard --------------------------------------------------------- */
    {
      arc: 4, num: "11", kicker: "How well each model does its job", title: "Each model against its baseline, on real held-out data",
      rubric: "Evaluation", speaker: "Naman", secs: 60,
      html: `<table class="mini" style="font-size:21px">
          <tr><th>Model and task</th><th>Real test data</th><th>Baseline</th><th>Ours</th><th>Gain, 95% CI</th></tr>
          ${[
            ["M1 · find the evidence", "QMSum, 281 queries", "BM25 24.66", "m1-b 25.90", "+1.24 [0.43, 2.14] ROUGE-1"],
            ["M1 · write the catch-up", "QMSum, 281 queries", "BM25 16.39", "m1-c 19.20", "+2.81 [1.34, 4.30] ROUGE-L"],
            ["M2 · who is it for", "Ubuntu IRC, 2,637 messages", "previous speaker 43.7%", "85.6%", "+41.9 [39.7, 44.0] pts"],
            ["M3 · resolve a conflict", "GitHub merges, 26,895", "last writer wins 19.2%", "70.5%", "+51.4 [50.6, 52.1] pts"],
            ["M4 · route the task", "RouterBench, 7,400 prompts", "GPT-4 84.3% at 100% cost", "77.8% at 46% cost", "−6.6 [−7.4, −5.7] pts, −54% cost"],
            ["M4 · find the failing agent", "Who&When, 184 runs", "most active 39.1%", "65.2%", "+26.1 [15.8, 36.4] pts"]
          ].map((r, i) => `<tr class="a" ${d(0.2 + i * 0.18)}>${r.map((c, k) => `<td style="${k === 3 ? "font-weight:750;color:var(--blue-ink)" : k === 0 ? "font-family:var(--sans);font-weight:650" : ""}">${c}</td>`).join("")}</tr>`).join("")}
        </table>
        <div class="strip amber a" ${d(1.6)} style="position:absolute;left:0;right:0;bottom:0">${I("target", 28)}<span>Where we are short: M3 macro-F1 0.695 vs the 0.70 target, and the M4 router trades 6.6 points of accuracy for half the cost.</span></div>`,
      say: ["Here is how well each model does its own task, all on real, held-out data with a baseline and a confidence interval.",
        "M1, M2, M3 and attribution beat their baselines; the router keeps 92% of GPT-4 accuracy at half the cost. We also say where we are short: M3 is just under its 0.70 target, and the router trades some accuracy for half the cost."],
      qa: [["Are M2 to M4 final models?", "No. They are first models on public real data: logistic regression and gradient boosting, so the numbers are a floor. The transformer arms planned in ADR-005 style matrices come in 298B, on the same splits."]]
    },
    /* 7 ---------------------------------------------------------------- */
    {
      arc: 5, num: "12", kicker: "Live demo", title: "One team, one late joiner, one button for the pipeline",
      rubric: "Live demo", speaker: "Manav", secs: 150, flag: "switch to the browser",
      html: `${win("../presentation-m1/figures/workspace_catchup.png", "Team workspace", "left:0;top:0;width:900px;height:700px", 0.2)}
        ${win("figures/pipeline_tab.png", "Data pipeline", "left:560px;top:300px;width:620px", 0.5)}
        <div class="col" style="position:absolute;right:0;top:10px;width:440px;gap:34px">
          ${step(1, "Join as Pramod", "His question types itself. Catch me up: m1-b reads the 22 events and answers in about 0.3 s.", 0.8)}
          ${step(2, "Follow a claim", "Hover: its commit lights up. Click: the commit opens on GitHub, branch demo/team-day.", 1.0)}
          ${step(3, "Pick up a task", "Pramod resumes the work; his commit lands on the graph.", 1.2)}
          ${step(4, "Run the pipeline", "Stages and 24 gates turn green from the real log in about 8 s.", 1.4)}
        </div>`,
      say: ["CUE: Switch to the browser, Team workspace tab.",
        "This is our demo day as a GitHub-style graph: each session is a branch, each event a commit by a person or an agent.",
        "CUE: Press Join as Pramod, then Catch me up.",
        "The real m1-b model reads the active branches. Hover a claim and its commit lights up; click the hash and it opens on GitHub.",
        "CUE: Press Pick up on the to-do. Then open the Data pipeline tab and press Run pipeline.",
        "The session we just used is exported, the four stages run, and the 24 gates turn green."],
      qa: [["Are those real commits?", "Yes, on branch demo/team-day, generated from the demo story. Authors are labelled (demo) with example.com emails: it is a scripted scenario, not real work by these people."],
        ["Is the catch-up precomputed?", "No. It is computed live by m1-b on each click; the Baseline toggle reruns it with BM25."],
        ["If the browser fails?", "Terminal fallback: python scripts/demo_cli.py --live."]]
    },
    /* 8 ---------------------------------------------------------------- */
    {
      arc: 6, num: "13", kicker: "Warehouse and cloud", title: "Warehouse: yes. Cloud: when the first outside user arrives",
      rubric: "Cloud justification", speaker: "Naman", secs: 60,
      html: `<div class="row" style="gap:28px;align-items:stretch">
          <div class="card tile a" ${d(0.2)} style="flex:1;border-color:var(--green);background:var(--green-soft)">
            <div class="icwrap" style="background:var(--green);color:#fff">${I("check", 32)}</div><h3>Kept: the warehouse, inside the product loop</h3>
            <p style="color:var(--ink2);font-size:22px">Sessions are exported from the event log, rebuilt into marts and checked by 24 gates, next to the model evaluation. You saw it run.</p>
            <div class="row" style="margin-top:34px;gap:40px">${stat("≈ 8 s", "full rebuild", 0.6, "var(--green)")}${stat("22", "tables, 4 layers", 0.7, "var(--green)")}${stat("1", "command, no account", 0.8, "var(--green)")}</div>
          </div>
          <div class="card tile a" ${d(0.4)} style="flex:1;border-color:var(--amber);background:var(--amber-soft)">
            <div class="icwrap" style="background:var(--amber);color:#fff">${I("cloud", 32)}</div><h3>Cloud deployment: planned for 298B</h3>
            <p style="color:var(--ink2);font-size:22px">About 220 MB of data and one lab GPU at $0. A cloud account would add credentials and cost without changing a single result.</p>
            <div class="col" style="margin-top:26px;gap:14px">${[
              ["First participant outside the team", "session service, Postgres and warehouse move together"],
              ["Sessions recorded every day", "scheduled job, then Airflow if it branches"],
              ["Same code, hosted DuckDB", "--db md:&lt;name&gt; points the pipeline at MotherDuck"]
            ].map(([h, t], i) => `<div class="a" ${d(1.0 + i * 0.2)} style="display:flex;gap:14px;align-items:baseline"><span class="chip amber" style="font-size:16px">trigger ${i + 1}</span><div><b style="font:700 20px var(--sans)">${h}</b><div style="font:500 17px var(--sans);color:var(--amber-ink)">${t}</div></div></div>`).join("")}</div>
          </div></div>
        <div class="strip ink a" ${d(1.8)} style="position:absolute;left:0;right:0;bottom:0">${I("shield", 28)}<span>Written argument and migration map: docs/reports/T4-TA-aws-airflow-justification.md</span></div>`,
      say: ["We were asked whether the final demo should run the warehouse in the cloud. Our answer: keep the warehouse, and make it part of the product. It now ingests our own session events and the model scores, and you just saw it run.",
        "Cloud we deliberately leave for 298B. Everything fits on one machine in eight seconds, and a cloud account would make the project impossible to verify without our keys.",
        "We move when one of three triggers happens. The first is the controlled study with participants outside the team. The code is ready: one flag points the same pipeline at hosted DuckDB."],
      qa: [["Have you run it on MotherDuck?", "Not yet. The md: path is in the code but has not been run against a hosted account; that is 298B work."],
        ["Why not Airflow now?", "Four linear stages on pinned data; a scheduler would be idle. Each stage is a plain function, so wrapping them as Airflow tasks later is mechanical."],
        ["Where is the written argument?", "docs/reports/T4-TA-aws-airflow-justification.md and Workbook 2, section 4.2."]]
    },
    /* 9 ---------------------------------------------------------------- */
    {
      arc: 6, num: "14", kicker: "Next", title: "298B: stronger models and a real study",
      rubric: "Future work", speaker: "Shriram", secs: 45,
      html: `<div class="row" style="gap:22px">${[
        ["Done in 298A", "#13936a", "var(--green-soft)", ["Live sessions with people and agents", "M1 catch-up trained, served, plus RAG", "Warehouse with 24 quality gates"]],
        ["M2 attribution", "#2d4bf0", "#fff", ["First model: 85.6% on human-linked chat", "Next: a transformer ranker, then our own sessions"]],
        ["M3 arbitration", "#2d4bf0", "#fff", ["First model: macro-F1 0.695, target 0.70", "Next: ModernBERT and Qwen LoRA that read the code"]],
        ["M4 routing", "#2d4bf0", "#fff", ["92% of GPT-4 accuracy at 46% cost", "Next: close the gap to the oracle; LLM blame on live runs"]],
        ["Study and cloud", "#e3962b", "var(--amber-soft)", ["Controlled multiplayer study", "Annotated product sessions for final M1 choice", "Cloud deployment"]]
      ].map(([h, c, bg, items], i) => `<div class="card tile a" ${d(0.2 + i * 0.16)} style="flex:1;height:400px;background:${bg};border-color:${c}">
          <div style="width:44px;height:6px;border-radius:3px;background:${c}"></div><h3>${h}</h3>
          ${items.map((t) => `<p style="color:var(--ink2);font-size:20px">${t}</p>`).join("")}</div>`).join("")}</div>
        <div class="a" ${d(1.2)} style="position:absolute;left:0;right:0;bottom:0;display:flex;align-items:center;justify-content:space-between">
          <div style="font:750 64px var(--display);letter-spacing:-0.02em">Thank you. Questions?</div>
          <div style="font:600 20px var(--mono);color:var(--mute)">github.com/ayushgawai/multiplayer-agent-sessions</div></div>`,
      say: ["In 298A we built the platform, trained and served the catch-up model, and built the warehouse behind it.",
        "M2 to M4 already have first models on real data. In 298B we replace them with transformer models on the same splits, run a controlled study with real teams, choose the final catch-up model on our annotated product sessions, and deploy to the cloud.",
        "Thank you. We are happy to take questions."],
      qa: [["Biggest risk for 298B?", "Annotation volume for the product-session split and the study; the platform and evaluation harness are already in place."]]
    }
  ];
  // d() writes style="--d:…"; merge it with an element's own style attribute (a second one is ignored)
  window.DECK.forEach((sl) => { sl.html = sl.html.replace(/style="--d:([\d.]+)s"\s+style="/g, 'style="--d:$1s;'); });
})();
