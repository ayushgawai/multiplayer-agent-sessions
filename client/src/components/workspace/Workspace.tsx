import { useEffect, useMemo, useState } from "react";
import gitMap from "../../data/team-story-commits.json";
import story from "../../data/team-story.json";
import { CATEGORIES, CATEGORY_STYLE, demoApi, type LiveCatchup } from "../../lib/demoApi";

interface Person {
  name: string;
  kind: string;
  color: string;
}
interface StoryEvent {
  id: string;
  session: string;
  time: string;
  actor: string;
  type: string;
  text: string;
  file?: string;
  to?: string;
  inactive?: boolean;
}
interface Session {
  id: string;
  title: string;
  owner: string;
  branch: string;
  state: string;
  note?: string;
}

const PEOPLE = story.people as Record<string, Person>;
const SESSIONS = story.sessions as Session[];
const ALL_EVENTS = [...(story.events as StoryEvent[])].sort((a, b) => a.time.localeCompare(b.time));
// The catch-up reads the active sessions; inactive and closed sessions are shown, not summarised.
const MODEL_EVENTS = ALL_EVENTS.filter((e) => !e.inactive);
const SHAS = gitMap.commits as Record<string, string>;
const REPO = story.repo;
const JOINER = story.late_joiner;
const HUMANS = Object.keys(PEOPLE).filter((k) => PEOPLE[k]?.kind === "human");
const CATS = CATEGORIES.map((id) => ({ id, ...CATEGORY_STYLE[id] }));
const MODELS = [
  { id: "m1-b", label: "Our model (fine-tuned)" },
  { id: "m1-a", label: "Baseline (BM25)" },
];
const STATE_LABEL: Record<string, string> = { active: "Active", inactive: "Inactive", closed: "Closed" };

// Network graph geometry, in SVG user units. Lane 0 is the demo branch; one lane per session below.
const W = 1000;
const L = 250;
const R = 985;
const TOP = 34;
const LANE = 56;
const H = TOP + (SESSIONS.length + 1) * LANE + 6;
const T0 = 8 * 60 + 30;
const T1 = 17 * 60;
const MERGE_AT = "16:40";
const mins = (t: string): number => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const xOf = (t: string): number => L + ((mins(t) - T0) / (T1 - T0)) * (R - L);
const laneIdx = (s: string): number => SESSIONS.findIndex((x) => x.id === s) + 1;
const yLane = (i: number): number => TOP + i * LANE + LANE / 2;
const yOf = (s: string): number => yLane(laneIdx(s));
const initials = (p: Person): string => (p.kind === "agent" ? p.name.slice(0, 2) : p.name[0] ?? "?");
const stripName = (text: string): string => text.replace(/^[^:]{1,24}:\s*/, "");
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const sha7 = (id: string): string | undefined => SHAS[id]?.slice(0, 7);
const commitUrl = (id: string): string | undefined => (SHAS[id] ? `${REPO.url}/commit/${SHAS[id]}` : undefined);
const awayMinutes = mins(story.away.to) - mins(story.away.from);
const firstTime = (sid: string): string => ALL_EVENTS.find((e) => e.session === sid)?.time ?? "09:00";

type Answer = LiveCatchup & { latency_ms: number; usedModel: string; note?: string };

export function Workspace(): JSX.Element {
  const [shown, setShown] = useState(0);
  const [run, setRun] = useState(0);
  const [joined, setJoined] = useState(false);
  const [query, setQuery] = useState("");
  const [model, setModel] = useState("m1-b");
  const [phase, setPhase] = useState<"idle" | "scanning" | "answered">("idle");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [hoverLane, setHoverLane] = useState<string | null>(null);
  const [picked, setPicked] = useState<StoryEvent[]>([]);

  // The day replays once on load (and on "Replay"): commits land on their session branches.
  useEffect(() => {
    setShown(0);
    const timer = setInterval(() => setShown((n) => (n >= ALL_EVENTS.length ? n : n + 1)), 140);
    return () => clearInterval(timer);
  }, [run]);

  // Warm the live model once, so the first catch-up in front of an audience is not the slow one.
  useEffect(() => {
    demoApi.catchup({ events: [{ event_id: "w", event_type: "instruction", text: "warm up" }], query: "warm up" }, "m1-b").catch(() => undefined);
  }, []);

  // Joining types the late joiner's question into the comment box.
  useEffect(() => {
    if (!joined) return;
    let i = 0;
    const timer = setInterval(() => {
      i += 2;
      setQuery(story.query.slice(0, i));
      if (i >= story.query.length) clearInterval(timer);
    }, 22);
    return () => clearInterval(timer);
  }, [joined]);

  const events = useMemo(() => [...ALL_EVENTS.slice(0, shown), ...picked], [shown, picked]);
  const byId = useMemo(() => Object.fromEntries(events.map((e) => [e.id, e])), [events]);
  const dayDone = shown >= ALL_EVENTS.length;
  const whileAway = MODEL_EVENTS.filter((e) => mins(e.time) > mins(story.away.from));
  const scores = answer?.event_scores ?? {};
  const vals = Object.values(scores);
  const maxScore = Math.max(1e-9, ...vals);
  const minScore = Math.min(0, ...vals);
  const cited = new Set(CATS.flatMap((c) => (answer?.catchup[c.id] ?? []).flatMap((x) => x.source_event_ids)));
  const hovered = hover ? byId[hover] : undefined;
  const lastBySession = (sid: string): StoryEvent | undefined => [...events].reverse().find((e) => e.session === sid);

  const reset = (): void => {
    setRun((n) => n + 1);
    setJoined(false);
    setQuery("");
    setPhase("idle");
    setAnswer(null);
    setError(null);
    setPicked([]);
  };

  const ask = async (): Promise<void> => {
    setPhase("scanning");
    setError(null);
    setAnswer(null);
    const inputs = {
      session_id: "team-4-demo-day",
      query,
      events: MODEL_EVENTS.map((e) => ({ event_id: e.id, event_type: e.type, actor_id: e.actor, text: `${PEOPLE[e.actor]?.name}: ${e.text}` })),
    };
    try {
      let note: string | undefined;
      let used = model;
      const call = demoApi.catchup(inputs, model).catch(async (err: Error) => {
        if (model !== "m1-b") throw err;
        note = "The fine-tuned model is not loaded on this machine, so the baseline answered.";
        used = "m1-a";
        return demoApi.catchup(inputs, "m1-a");
      });
      const [res] = await Promise.all([call, sleep(1300)]);
      setAnswer({ ...res, usedModel: used, note });
      setPhase("answered");
    } catch (err) {
      setError(`Model service unreachable: ${(err as Error).message}`);
      setPhase("idle");
    }
  };

  const pickUp = (claimText: string, source: StoryEvent | undefined): void => {
    const n = picked.length;
    const time = `16:${String(46 + n * 5).padStart(2, "0")}`;
    const session = source?.to ?? source?.session ?? "eval";
    setPicked((p) => [...p, { id: `p${n}`, session, time, actor: JOINER, type: "instruction", text: `Picked up: ${claimText}` }]);
  };

  const files = useMemo(() => {
    const last = new Map<string, StoryEvent>();
    for (const e of events) if (e.file) last.set(e.file, e);
    return [...last.values()].reverse();
  }, [events]);

  const joiner = PEOPLE[JOINER] as Person;

  return (
    <div className="gh">
      <div className="gh-repo">
        <div className="gh-repo-name">
          <RepoIcon />
          <a href={REPO.url} target="_blank" rel="noreferrer">
            ayushgawai / <strong>multiplayer-agent-sessions</strong>
          </a>
          <span className="gh-pill">Public</span>
        </div>
        <div className="gh-people" aria-label="Team presence">
          {HUMANS.map((k) => {
            const p = PEOPLE[k] as Person;
            const away = k === JOINER && !joined;
            return (
              <span key={k} className={`gh-presence ${away ? "away" : ""} ${k === JOINER && joined ? "arrived" : ""}`} title={`${p.name}: ${away ? "away" : "online"}`}>
                <span className="ws-avatar" style={{ background: away ? "#afb8c1" : p.color }}>{initials(p)}</span>
                <span>{p.name}</span>
                <i className={away ? "off" : "on"} />
              </span>
            );
          })}
        </div>
      </div>

      <div className="gh-branchbar">
        <span className="gh-branch-select">
          <BranchIcon /> {REPO.branch}
        </span>
        <span className="gh-muted">
          {SESSIONS.length} session branches, forked from <code>{REPO.base}</code>
        </span>
        <span className="gh-spacer" />
        <button type="button" className="gh-btn" onClick={reset}>
          Replay the day
        </button>
        <a className="gh-btn" href={`${REPO.url}/commits/${REPO.branch}`} target="_blank" rel="noreferrer">
          View commits on GitHub
        </a>
      </div>

      <section className="gh-box gh-graph">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Network graph: one branch per session, each event a commit">
          <defs>
            <pattern id="gh-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="8" height="8" fill="#fff8c5" />
              <line x1="0" y1="0" x2="0" y2="8" stroke="#f5e0a0" strokeWidth="3" />
            </pattern>
            <linearGradient id="gh-scan" x1="0" x2="1">
              <stop offset="0" stopColor="#0969da" stopOpacity="0" />
              <stop offset="1" stopColor="#0969da" stopOpacity="0.25" />
            </linearGradient>
          </defs>
          {Array.from({ length: 9 }, (_, i) => {
            const t = `${String(9 + i).padStart(2, "0")}:00`;
            return (
              <g key={t} className="gh-tick">
                <line x1={xOf(t)} x2={xOf(t)} y1={TOP - 4} y2={H - 4} />
                <text x={xOf(t)} y={TOP - 12} textAnchor="middle">{`${9 + i}:00`}</text>
              </g>
            );
          })}
          <rect x={xOf(story.away.from)} y={TOP + LANE} width={xOf(story.away.to) - xOf(story.away.from)} height={SESSIONS.length * LANE} rx="6" fill="url(#gh-hatch)" />
          <text className="gh-away-label" x={xOf(story.away.from) + 8} y={H - 12}>
            {joiner.name} away, {Math.floor(awayMinutes / 60)} h {awayMinutes % 60} min
          </text>

          {/* demo branch (lane 0) */}
          <line className="gh-trunk" x1={xOf("08:36")} x2={R} y1={yLane(0)} y2={yLane(0)} />
          <circle className="gh-trunk-dot" cx={xOf("08:38")} cy={yLane(0)} r="6" />
          <BranchLabel y={yLane(0)} branch={REPO.branch} sub={`from ${REPO.base}`} color="#1f2328" state="base" />

          {SESSIONS.map((s, i) => {
            const y = yLane(i + 1);
            const owner = PEOPLE[s.owner] as Person;
            const x0 = Math.max(xOf(firstTime(s.id)) - 30, xOf("08:44") + 20);
            const xm = xOf(MERGE_AT) + i * 5;
            const visible = events.some((e) => e.session === s.id);
            const cls = `gh-lane ${s.state} ${hoverLane === s.id ? "hot" : ""}`;
            return (
              <g key={s.id} className={cls} onMouseEnter={() => setHoverLane(s.id)} onMouseLeave={() => setHoverLane(null)}>
                <BranchLabel y={y} branch={s.branch} sub={`${owner.name} · ${STATE_LABEL[s.state]}`} color={owner.color} state={s.state} />
                {visible && (
                  <>
                    <path className="gh-edge" stroke={owner.color} d={`M${x0 - 20},${yLane(0)} C${x0},${yLane(0)} ${x0 - 14},${y} ${x0 + 8},${y}`} />
                    <line className="gh-edge" stroke={owner.color} x1={x0 + 8} x2={xm - 14} y1={y} y2={y} />
                    {dayDone && <path className="gh-edge gh-merge" stroke={owner.color} d={`M${xm - 14},${y} C${xm},${y} ${xm - 6},${yLane(0)} ${xm + 8},${yLane(0)}`} />}
                  </>
                )}
              </g>
            );
          })}
          {dayDone && <circle className="gh-trunk-dot" cx={xOf(MERGE_AT) + SESSIONS.length * 5 + 10} cy={yLane(0)} r="6" />}

          {events
            .filter((e) => e.to)
            .map((e) => {
              const x1 = xOf(e.time);
              const y1 = yOf(e.session);
              const y2 = yOf(e.to as string);
              return <path key={`arc-${e.id}`} className="gh-handoff" d={`M${x1},${y1} C${x1 + 26},${y1} ${x1 + 18},${y2} ${x1 + 42},${y2}`} />;
            })}

          {phase === "answered" &&
            events.map((e) => {
              const s = scores[e.id];
              if (s === undefined) return null;
              const norm = (s - minScore) / (maxScore - minScore);
              return <circle key={`heat-${e.id}`} className="gh-heat" cx={xOf(e.time)} cy={yOf(e.session)} r={14 + 16 * norm} style={{ opacity: 0.1 + 0.45 * norm }} />;
            })}

          {events.map((e) => {
            const p = PEOPLE[e.actor] as Person;
            const dim = (phase === "answered" && hover !== null && hover !== e.id) || (hoverLane !== null && hoverLane !== e.session);
            const cls = `ws-dot ${hover === e.id ? "hot" : ""} ${dim ? "dim" : ""} ${phase === "answered" && cited.has(e.id) ? "cited" : ""} ${e.inactive ? "faded" : ""}`;
            return (
              <g
                key={e.id}
                className={cls}
                transform={`translate(${xOf(e.time)},${yOf(e.session)})`}
                onMouseEnter={() => setHover(e.id)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(e.id)}
                onBlur={() => setHover(null)}
                tabIndex={0}
                aria-label={`${e.time} ${p.name}: ${e.text}`}
              >
                <g className="ws-dot-in">
                  {p.kind === "agent" ? <rect x="-13" y="-13" width="26" height="26" rx="7" fill={p.color} /> : <circle r="13" fill={p.color} />}
                  <text textAnchor="middle" dy="4">{initials(p)}</text>
                </g>
              </g>
            );
          })}

          {phase === "scanning" && (
            <g className="gh-scanline">
              <rect x={L - 30} y={TOP + LANE} width="30" height={SESSIONS.length * LANE} fill="url(#gh-scan)" />
              <line x1={L} x2={L} y1={TOP + LANE} y2={TOP + (SESSIONS.length + 1) * LANE} />
              <animateTransform attributeName="transform" type="translate" from="0 0" to={`${R - L} 0`} dur="1.1s" repeatCount="indefinite" />
            </g>
          )}
        </svg>
        {hovered && (
          <div className="gh-tip" style={{ left: `${(xOf(hovered.time) / W) * 100}%`, top: `${(yOf(hovered.session) / H) * 100}%` }}>
            <div className="gh-tip-head">
              <span className="ws-avatar sm" style={{ background: PEOPLE[hovered.actor]?.color }}>{initials(PEOPLE[hovered.actor] as Person)}</span>
              <strong>{PEOPLE[hovered.actor]?.name}</strong>
              <span className="gh-muted">committed at {hovered.time}</span>
            </div>
            <p>{hovered.text}</p>
            <div className="gh-tip-meta">
              {sha7(hovered.id) && <code className="gh-sha">{sha7(hovered.id)}</code>}
              <code>{SESSIONS[laneIdx(hovered.session) - 1]?.branch}</code>
              {hovered.file && <code>{hovered.file}</code>}
            </div>
            {scores[hovered.id] !== undefined && <div className="gh-muted">relevance to Pramod's question: {scores[hovered.id]?.toFixed(2)}</div>}
          </div>
        )}
      </section>

      <div className="gh-cols">
        <section className="gh-thread">
          {!joined ? (
            <div className={`gh-flash ${dayDone ? "ready" : ""}`}>
              <span className="ws-avatar xl" style={{ background: joiner.color }}>{initials(joiner)}</span>
              <div className="gh-flash-body">
                <h3>{joiner.name} is back</h3>
                <div className="ws-stats">
                  <Stat n={whileAway.length} label="new commits" />
                  <Stat n={new Set(whileAway.map((e) => e.session)).size} label="active branches" />
                  <Stat n={new Set(whileAway.map((e) => e.file).filter(Boolean)).size} label="files changed" />
                </div>
              </div>
              <button type="button" className="gh-btn primary" disabled={!dayDone} onClick={() => setJoined(true)}>
                Join as {joiner.name}
              </button>
            </div>
          ) : (
            <>
              <div className="gh-comment">
                <span className="ws-avatar gh-comment-avatar" style={{ background: joiner.color }}>{initials(joiner)}</span>
                <div className="gh-comment-box">
                  <div className="gh-comment-head">
                    <strong>{joiner.name}</strong> <span className="gh-muted">opened a new thread on {REPO.branch}</span>
                  </div>
                  <textarea aria-label="Question for the catch-up" value={query} onChange={(e) => setQuery(e.target.value)} rows={2} />
                  <div className="gh-comment-foot">
                    <div className="gh-seg" role="radiogroup" aria-label="Model">
                      {MODELS.map((m) => (
                        <button key={m.id} type="button" role="radio" aria-checked={model === m.id} className={model === m.id ? "on" : ""} onClick={() => setModel(m.id)}>
                          {m.label}
                        </button>
                      ))}
                    </div>
                    <button type="button" className="gh-btn primary" disabled={phase === "scanning" || !query.trim()} onClick={() => void ask()}>
                      {phase === "scanning" ? "Reading every branch…" : "Catch me up"}
                    </button>
                  </div>
                </div>
              </div>
              {error && <p className="error">{error}</p>}
              {answer && (
                <div className="gh-comment">
                  <span className="ws-avatar gh-comment-avatar gh-bot">M1</span>
                  <div className="gh-comment-box">
                    <div className="gh-comment-head">
                      <strong>catch-up</strong> <span className="gh-label bot">bot</span>
                      <span className="gh-muted">
                        {answer.usedModel === "m1-b" ? "fine-tuned m1-b" : "BM25 baseline"} read {answer.events.length} commits on {new Set(MODEL_EVENTS.map((e) => e.session)).size} branches in{" "}
                        {Math.round(answer.latency_ms)} ms, cited {cited.size}
                      </span>
                    </div>
                    {answer.note && <p className="gh-muted gh-pad">{answer.note}</p>}
                    <div className="gh-cats">
                      {CATS.map((c, ci) => {
                        const claims = answer.catchup[c.id] ?? [];
                        if (claims.length === 0) return null;
                        return (
                          <div key={c.id} className="gh-cat" style={{ ["--cat" as string]: c.color }}>
                            <span className="gh-label">{c.label}</span>
                            {claims.map((cl, i) => {
                              const id = cl.source_event_ids[0] ?? "";
                              const src = byId[id];
                              const who = src ? (PEOPLE[src.actor] as Person) : undefined;
                              const text = stripName(cl.text);
                              const done = picked.some((p) => p.text === `Picked up: ${text}`);
                              return (
                                <div
                                  key={i}
                                  className={`gh-claim ${hover && cl.source_event_ids.includes(hover) ? "hot" : ""}`}
                                  style={{ animationDelay: `${(ci * 3 + i) * 70}ms` }}
                                  onMouseEnter={() => setHover(id)}
                                  onMouseLeave={() => setHover(null)}
                                >
                                  {who && <span className="ws-avatar sm" style={{ background: who.color }} title={who.name}>{initials(who)}</span>}
                                  <span className={`gh-claim-text ${done ? "done" : ""}`}>{text}</span>
                                  {src && <code className="gh-branch-chip">{SESSIONS[laneIdx(src.session) - 1]?.branch}</code>}
                                  {commitUrl(id) ? (
                                    <a className="gh-sha" href={commitUrl(id)} target="_blank" rel="noreferrer" title="Open the cited commit on GitHub">
                                      {sha7(id)}
                                    </a>
                                  ) : (
                                    <span />
                                  )}
                                  {c.id === "pending_actions" ? (
                                    <button type="button" className="gh-btn sm" disabled={done} onClick={() => pickUp(text, src)}>
                                      {done ? "Picked up" : "Pick up"}
                                    </button>
                                  ) : (
                                    <span />
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
              {picked.map((p) => (
                <div key={p.id} className="gh-event">
                  <span className="gh-event-icon">
                    <BranchIcon />
                  </span>
                  <span>
                    <strong>{joiner.name}</strong> resumed work on <code>{SESSIONS[laneIdx(p.session) - 1]?.branch}</code> at {p.time}: {p.text.replace("Picked up: ", "")}
                  </span>
                </div>
              ))}
            </>
          )}
        </section>

        <aside className="gh-side">
          <section className="gh-box">
            <h3 className="gh-box-head">Branches</h3>
            {(["active", "inactive", "closed"] as const).map((state) => {
              const list = SESSIONS.filter((s) => s.state === state);
              if (list.length === 0) return null;
              return (
                <div key={state}>
                  <div className="gh-group">{STATE_LABEL[state]}</div>
                  {list.map((s) => {
                    const last = lastBySession(s.id);
                    const owner = PEOPLE[s.owner] as Person;
                    return (
                      <div key={s.id} className={`gh-branch-row ${hoverLane === s.id ? "hot" : ""}`} onMouseEnter={() => setHoverLane(s.id)} onMouseLeave={() => setHoverLane(null)}>
                        <span className="ws-avatar sm" style={{ background: owner.color }}>{initials(owner)}</span>
                        <div className="gh-branch-main">
                          <code>{s.branch}</code>
                          <span className="gh-muted">
                            {last ? `${PEOPLE[last.actor]?.name}, ${last.time}` : "no commits yet"}
                            {s.note ? `. ${s.note}` : ""}
                          </span>
                        </div>
                        <span className={`gh-state ${s.state}`}>{STATE_LABEL[s.state]}</span>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </section>
          <section className="gh-box">
            <h3 className="gh-box-head">Files changed</h3>
            <ul className="gh-files">
              {files.map((e) => {
                const p = PEOPLE[e.actor] as Person;
                return (
                  <li key={e.file} className={hovered?.file === e.file ? "hot" : ""} onMouseEnter={() => setHover(e.id)} onMouseLeave={() => setHover(null)}>
                    <span className="ws-avatar sm" style={{ background: p.color }} title={p.name}>{initials(p)}</span>
                    <code>{e.file}</code>
                  </li>
                );
              })}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}

function BranchLabel({ y, branch, sub, color, state }: { y: number; branch: string; sub: string; color: string; state: string }): JSX.Element {
  return (
    <g className={`gh-blabel ${state}`}>
      <rect x="4" y={y - 9} width="4" height="18" rx="2" fill={color} />
      <text className="gh-bname" x="16" y={y - 2}>{branch}</text>
      <text className="gh-bsub" x="16" y={y + 13}>{sub}</text>
    </g>
  );
}

function Stat({ n, label }: { n: number | string; label: string }): JSX.Element {
  return (
    <div className="ws-stat">
      <span className="ws-stat-n">{n}</span>
      <span className="ws-stat-l">{label}</span>
    </div>
  );
}

function BranchIcon(): JSX.Element {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" className="gh-icon">
      <path d="M5 3.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Zm0 9.5a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Zm7.25-7.75a.75.75 0 1 1 0-1.5.75.75 0 0 1 0 1.5ZM4.25 4.5v7M12.25 5v.5a2.5 2.5 0 0 1-2.5 2.5h-3a2.5 2.5 0 0 0-2.5 2.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function RepoIcon(): JSX.Element {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" className="gh-icon">
      <path d="M3 2.75A1.75 1.75 0 0 1 4.75 1h8.5v11.5h-8.5a1.75 1.75 0 0 0-1.75 1.75V2.75Zm0 11.5A1.75 1.75 0 0 0 4.75 16h8.5v-3.5M6 4h4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}
