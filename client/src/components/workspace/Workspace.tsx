import { useEffect, useMemo, useState } from "react";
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
}

const PEOPLE = story.people as Record<string, Person>;
const SESSIONS = story.sessions;
const BASE_EVENTS = [...(story.events as StoryEvent[])].sort((a, b) => a.time.localeCompare(b.time));
const JOINER = story.late_joiner;
const HUMANS = Object.keys(PEOPLE).filter((k) => PEOPLE[k]?.kind === "human");

const CATS = CATEGORIES.map((id) => ({ id, ...CATEGORY_STYLE[id] }));

const MODELS = [
  { id: "m1-b", label: "Our model (fine-tuned ModernBERT)" },
  { id: "m1-a", label: "Baseline (BM25 keywords)" },
];

// Timeline geometry, in SVG user units.
const W = 1000;
const L = 190;
const R = 980;
const TOP = 46;
const LANE = 84;
const H = TOP + SESSIONS.length * LANE + 14;
const T0 = 9 * 60;
const T1 = 17 * 60;
const mins = (t: string): number => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const xOf = (t: string): number => L + ((mins(t) - T0) / (T1 - T0)) * (R - L);
const laneIdx = (s: string): number => SESSIONS.findIndex((x) => x.id === s);
const yOf = (s: string): number => TOP + laneIdx(s) * LANE + LANE / 2;
const initials = (p: Person): string => (p.kind === "agent" ? p.name.slice(0, 2) : p.name[0] ?? "?");
const stripName = (text: string): string => text.replace(/^[^:]{1,24}:\s*/, "");
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const awayMinutes = mins(story.away.to) - mins(story.away.from);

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
  const [picked, setPicked] = useState<StoryEvent[]>([]);

  // The day replays once on load (and on "Replay"): events land on their session lanes.
  useEffect(() => {
    setShown(0);
    const timer = setInterval(() => setShown((n) => (n >= BASE_EVENTS.length ? n : n + 1)), 150);
    return () => clearInterval(timer);
  }, [run]);

  // Joining types the late joiner's question into the new thread.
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

  const events = useMemo(() => [...BASE_EVENTS.slice(0, shown), ...picked], [shown, picked]);
  const byId = useMemo(() => Object.fromEntries(events.map((e) => [e.id, e])), [events]);
  const dayDone = shown >= BASE_EVENTS.length;
  const whileAway = BASE_EVENTS.filter((e) => mins(e.time) > mins(story.away.from));

  const scores = answer?.event_scores ?? {};
  const maxScore = Math.max(1e-9, ...Object.values(scores));
  const minScore = Math.min(0, ...Object.values(scores));
  const cited = new Set(CATS.flatMap((c) => (answer?.catchup[c.id] ?? []).flatMap((x) => x.source_event_ids)));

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
      events: BASE_EVENTS.map((e) => ({
        event_id: e.id,
        event_type: e.type,
        actor_id: e.actor,
        text: `${PEOPLE[e.actor]?.name}: ${e.text}`,
      })),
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
    const time = `16:${String(46 + n * 6).padStart(2, "0")}`;
    setPicked((p) => [
      ...p,
      { id: `p${n}`, session: source?.to ?? source?.session ?? "eval", time, actor: JOINER, type: "instruction", text: `Picked up: ${claimText}` },
    ]);
  };

  const hovered = hover ? byId[hover] : undefined;
  const files = useMemo(() => {
    const last = new Map<string, StoryEvent>();
    for (const e of events) if (e.file) last.set(e.file, e);
    return [...last.values()].reverse();
  }, [events]);

  return (
    <div className="ws">
      <section className="ws-top">
        <div>
          <h2 className="ws-title">{story.title}</h2>
          <p className="ws-lede">Four sessions running at once. People and agents share one event log, so anyone can catch up.</p>
        </div>
        <div className="ws-presence" aria-label="Team presence">
          {HUMANS.map((k) => {
            const p = PEOPLE[k] as Person;
            const away = k === JOINER && !joined;
            return (
              <div key={k} className={`ws-person ${away ? "away" : ""} ${k === JOINER && joined ? "arrived" : ""}`}>
                <span className="ws-avatar lg" style={{ background: away ? "#ADB5BD" : p.color }}>
                  {initials(p)}
                </span>
                <span className="ws-person-name">{p.name}</span>
                <span className="ws-person-state">{away ? "away" : k === JOINER ? (picked.length ? "working" : "just joined") : "online"}</span>
              </div>
            );
          })}
          <button type="button" className="ws-ghost" onClick={reset}>
            Replay the day
          </button>
        </div>
      </section>

      <section className="ws-card ws-timeline">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Session timeline: every event from every session">
          <defs>
            <pattern id="hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="8" height="8" fill="#FFF0F6" />
              <line x1="0" y1="0" x2="0" y2="8" stroke="#FCC2D7" strokeWidth="3" />
            </pattern>
          </defs>
          {Array.from({ length: (T1 - T0) / 60 + 1 }, (_, i) => {
            const x = L + (i * 60 * (R - L)) / (T1 - T0);
            return (
              <g key={i} className="ws-tick">
                <line x1={x} x2={x} y1={TOP - 6} y2={H - 10} />
                <text x={x} y={TOP - 14} textAnchor="middle">{`${9 + i}:00`}</text>
              </g>
            );
          })}
          <rect className="ws-away" x={xOf(story.away.from)} y={TOP} width={xOf(story.away.to) - xOf(story.away.from)} height={SESSIONS.length * LANE} rx="10" fill="url(#hatch)" />
          <text className="ws-away-label" x={xOf(story.away.from) + 10} y={TOP + 16}>
            {PEOPLE[JOINER]?.name} away, {Math.floor(awayMinutes / 60)} h {awayMinutes % 60} min
          </text>
          {SESSIONS.map((s, i) => {
            const owner = PEOPLE[s.owner] as Person;
            const y = TOP + i * LANE;
            return (
              <g key={s.id}>
                <line className="ws-lane" x1={L - 10} x2={R} y1={y + LANE / 2} y2={y + LANE / 2} />
                <rect x="6" y={y + LANE / 2 - 8} width="5" height="16" rx="2" fill={owner.color} />
                <text className="ws-lane-title" x="20" y={y + LANE / 2 - 2}>{s.title}</text>
                <text className="ws-lane-sub" x="20" y={y + LANE / 2 + 16}>{owner.name}'s session</text>
              </g>
            );
          })}
          {events
            .filter((e) => e.to)
            .map((e) => {
              const x1 = xOf(e.time);
              const y1 = yOf(e.session);
              const y2 = yOf(e.to as string);
              const x2 = x1 + 46;
              return <path key={`arc-${e.id}`} className="ws-arc" d={`M${x1},${y1} C${x1 + 30},${y1} ${x2 - 20},${y2} ${x2},${y2}`} />;
            })}
          {events.filter((e) => e.to).map((e) => (
            <circle key={`end-${e.id}`} className="ws-arc-end" cx={xOf(e.time) + 46} cy={yOf(e.to as string)} r="4" />
          ))}
          {phase === "answered" &&
            events.map((e) => {
              const s = scores[e.id];
              if (s === undefined) return null;
              const norm = (s - minScore) / (maxScore - minScore);
              return <circle key={`heat-${e.id}`} className="ws-heat" cx={xOf(e.time)} cy={yOf(e.session)} r={16 + 20 * norm} style={{ opacity: 0.12 + 0.5 * norm }} />;
            })}
          {events.map((e) => {
            const p = PEOPLE[e.actor] as Person;
            const x = xOf(e.time);
            const y = yOf(e.session);
            const dim = phase === "answered" && hover !== null && hover !== e.id;
            const cls = `ws-dot ${hover === e.id ? "hot" : ""} ${dim ? "dim" : ""} ${phase === "answered" && cited.has(e.id) ? "cited" : ""}`;
            return (
              <g
                key={e.id}
                className={cls}
                transform={`translate(${x},${y})`}
                onMouseEnter={() => setHover(e.id)}
                onMouseLeave={() => setHover(null)}
                tabIndex={0}
                onFocus={() => setHover(e.id)}
                onBlur={() => setHover(null)}
                aria-label={`${e.time} ${p.name}: ${e.text}`}
              >
                <g className="ws-dot-in">
                  {p.kind === "agent" ? (
                    <rect x="-15" y="-15" width="30" height="30" rx="8" fill={p.color} />
                  ) : (
                    <circle r="16" fill={p.color} />
                  )}
                  <text textAnchor="middle" dy="5">{initials(p)}</text>
                </g>
              </g>
            );
          })}
          {phase === "scanning" && (
            <g className="ws-scan">
              <rect x={L - 20} y={TOP} width="40" height={SESSIONS.length * LANE} fill="url(#scanfill)" />
              <line x1={L} x2={L} y1={TOP} y2={TOP + SESSIONS.length * LANE} />
              <animateTransform attributeName="transform" type="translate" from="0 0" to={`${R - L} 0`} dur="1.1s" repeatCount="indefinite" />
            </g>
          )}
          <defs>
            <linearGradient id="scanfill" x1="0" x2="1">
              <stop offset="0" stopColor="#FAB005" stopOpacity="0" />
              <stop offset="1" stopColor="#FAB005" stopOpacity="0.35" />
            </linearGradient>
          </defs>
        </svg>
        {hovered && (
          <div className="ws-tip" style={{ left: `${(xOf(hovered.time) / W) * 100}%`, top: `${(yOf(hovered.session) / H) * 100}%` }}>
            <div className="ws-tip-head">
              <span className="ws-avatar sm" style={{ background: PEOPLE[hovered.actor]?.color }}>{initials(PEOPLE[hovered.actor] as Person)}</span>
              <strong>{PEOPLE[hovered.actor]?.name}</strong>
              <span className="ws-faint">{hovered.time}</span>
            </div>
            <p>{hovered.text}</p>
            {hovered.file && <code>{hovered.file}</code>}
            {scores[hovered.id] !== undefined && <div className="ws-faint">relevance to the question: {scores[hovered.id]?.toFixed(2)}</div>}
          </div>
        )}
      </section>

      <div className="ws-bottom">
        <section className="ws-card ws-thread">
          {!joined ? (
            <div className={`ws-join ${dayDone ? "ready" : ""}`}>
              <span className="ws-avatar xl" style={{ background: PEOPLE[JOINER]?.color }}>{initials(PEOPLE[JOINER] as Person)}</span>
              <div>
                <h3>{PEOPLE[JOINER]?.name} is back</h3>
                <div className="ws-stats">
                  <Stat n={whileAway.length} label="events missed" />
                  <Stat n={new Set(whileAway.map((e) => e.session)).size} label="sessions" />
                  <Stat n={new Set(whileAway.map((e) => e.file).filter(Boolean)).size} label="files changed" />
                </div>
              </div>
              <button type="button" className="ws-primary" disabled={!dayDone} onClick={() => setJoined(true)}>
                Join as {PEOPLE[JOINER]?.name}
              </button>
            </div>
          ) : (
            <div className="ws-chat">
              <div className="ws-msg">
                <span className="ws-avatar" style={{ background: PEOPLE[JOINER]?.color }}>{initials(PEOPLE[JOINER] as Person)}</span>
                <textarea aria-label="Question for the catch-up" value={query} onChange={(e) => setQuery(e.target.value)} rows={2} />
              </div>
              <div className="ws-controls">
                <div className="ws-seg" role="radiogroup" aria-label="Model">
                  {MODELS.map((m) => (
                    <button key={m.id} type="button" role="radio" aria-checked={model === m.id} className={model === m.id ? "on" : ""} onClick={() => setModel(m.id)}>
                      {m.label}
                    </button>
                  ))}
                </div>
                <button type="button" className="ws-primary" disabled={phase === "scanning" || !query.trim()} onClick={() => void ask()}>
                  {phase === "scanning" ? "Reading every session…" : "Catch me up"}
                </button>
              </div>
              {error && <p className="error">{error}</p>}
              {answer && (
                <>
                  <div className="ws-stats ws-answer-stats">
                    <Stat n={answer.events.length} label="events read" />
                    <Stat n={SESSIONS.length} label="sessions" />
                    <Stat n={cited.size} label="events cited" />
                    <Stat n={`${Math.round(answer.latency_ms)} ms`} label={answer.usedModel === "m1-b" ? "fine-tuned model" : "baseline"} />
                  </div>
                  {answer.note && <p className="ws-faint">{answer.note}</p>}
                  <div className="ws-cats">
                    {CATS.map((c, ci) => {
                      const claims = answer.catchup[c.id] ?? [];
                      if (claims.length === 0) return null;
                      return (
                        <div key={c.id} className="ws-cat" style={{ ["--cat" as string]: c.color }}>
                          <div className="ws-cat-head">
                            <span className="ws-glyph">{c.glyph}</span>
                            {c.label}
                          </div>
                          {claims.map((cl, i) => {
                            const src = byId[cl.source_event_ids[0] ?? ""];
                            const who = src ? (PEOPLE[src.actor] as Person) : undefined;
                            const text = stripName(cl.text);
                            const done = picked.some((p) => p.text === `Picked up: ${text}`);
                            return (
                              <div
                                key={i}
                                className={`ws-claim ${hover && cl.source_event_ids.includes(hover) ? "hot" : ""}`}
                                style={{ animationDelay: `${(ci * 3 + i) * 70}ms` }}
                                onMouseEnter={() => setHover(cl.source_event_ids[0] ?? null)}
                                onMouseLeave={() => setHover(null)}
                              >
                                {who && <span className="ws-avatar sm" style={{ background: who.color }} title={who.name}>{initials(who)}</span>}
                                <span className={`ws-claim-text ${done ? "done" : ""}`}>{text}</span>
                                {src && <span className="ws-src">{SESSIONS[laneIdx(src.session)]?.title}, {src.time}</span>}
                                {c.id === "pending_actions" && (
                                  <button type="button" className="ws-pick" disabled={done} onClick={() => pickUp(text, src)}>
                                    {done ? "Picked up" : "Pick up"}
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}
        </section>

        <section className="ws-card ws-files">
          <h3>Shared files</h3>
          <ul>
            {files.map((e) => {
              const p = PEOPLE[e.actor] as Person;
              const fresh = mins(e.time) > mins(story.away.from) && mins(e.time) < mins(story.away.to);
              return (
                <li key={e.file} className={hovered?.file === e.file ? "hot" : ""} onMouseEnter={() => setHover(e.id)} onMouseLeave={() => setHover(null)}>
                  <span className="ws-avatar sm" style={{ background: p.color }} title={p.name}>{initials(p)}</span>
                  <code>{e.file}</code>
                  {fresh && <span className="ws-new">new</span>}
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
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
