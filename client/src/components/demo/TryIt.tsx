import { useMemo, useState } from "react";
import story from "../../data/team-story.json";
import { demoApi, type LiveCatchup } from "../../lib/demoApi";
import { CatchupView } from "./CatchupView";

// The team story from the workspace tab, one event per line.
const PEOPLE = story.people as Record<string, { name: string }>;
const SAMPLE = story.events
  .filter((e) => !("inactive" in e))
  .sort((x, y) => x.time.localeCompare(y.time))
  .map((e) => `${PEOPLE[e.actor]?.name}: ${e.text}`)
  .join("\n");
const QUERY = story.query;

type Result = (LiveCatchup & { latency_ms: number }) | { error: string };

/** Session event types the way the platform records them: agents emit agent steps, people instructions. */
function toEvents(lines: string[]): { event_id: string; event_type: string; text: string }[] {
  return lines.map((text, i) => {
    const speaker = text.split(":")[0] ?? "";
    return { event_id: `span-${i}`, event_type: /agent/i.test(speaker) ? "agent_step" : "instruction", text };
  });
}

/** Live catch-up on any transcript: the BM25 control and the trained selector side by side. */
export function TryIt(): JSX.Element {
  const [text, setText] = useState(SAMPLE);
  const [query, setQuery] = useState(QUERY);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<Record<string, Result>>({});

  const lines = useMemo(() => text.split("\n").map((l) => l.trim()).filter(Boolean), [text]);

  const run = async (): Promise<void> => {
    setBusy(true);
    const entries = await Promise.all(
      ["m1-a", "m1-b"].map(async (c): Promise<[string, Result]> => {
        try {
          return [c, await demoApi.catchup({ events: toEvents(lines), query }, c)];
        } catch (err) {
          return [c, { error: (err as Error).message }];
        }
      }),
    );
    setResults(Object.fromEntries(entries));
    setBusy(false);
  };

  const position: Record<string, number> = {};
  const eventText: Record<string, string> = {};
  lines.forEach((l, i) => {
    position[`span-${i}`] = i + 1;
    eventText[`span-${i}`] = l;
  });

  return (
    <div className="tryit">
      <section className="card">
        <h2>Try it live: paste any session, ask a catch-up question</h2>
        <p className="small muted">One event per line, e.g. “Name (role): what they said or did”. Runs on the serving API right now.</p>
        <textarea rows={11} value={text} onChange={(e) => setText(e.target.value)} />
        <div className="row">
          <input className="grow" value={query} onChange={(e) => setQuery(e.target.value)} />
          <button type="button" onClick={() => void run()} disabled={busy || lines.length === 0}>
            {busy ? "Running…" : "Catch me up"}
          </button>
        </div>
      </section>
      <div className="columns" style={{ gridTemplateColumns: "1fr 1fr" }}>
        {["m1-a", "m1-b"].map((c) => {
          const r = results[c];
          return (
            <div key={c} className="card column" style={{ borderTop: `4px solid ${c === "m1-a" ? "#2f5bea" : "#12a150"}` }}>
              <div className="column-head">
                <strong>{c === "m1-a" ? "m1-a BM25 (baseline)" : "m1-b ModernBERT (ours)"}</strong>
                {r && "latency_ms" in r && <span className="small muted">{Math.round(r.latency_ms)} ms</span>}
              </div>
              {!r ? (
                <p className="muted small">Press “Catch me up”.</p>
              ) : "error" in r ? (
                <p className="error small">{r.error}</p>
              ) : (
                <>
                  <CatchupView catchup={r.catchup} position={position} eventText={eventText} />
                  <div className="sub">Top-ranked events</div>
                  <ol className="evidence">
                    {Object.entries(r.event_scores)
                      .sort((a, b) => b[1] - a[1])
                      .slice(0, 3)
                      .map(([id, s]) => (
                        <li key={id}>
                          <span className="cite">#{position[id]}</span> {eventText[id]} <span className="muted small">({s.toFixed(3)})</span>
                        </li>
                      ))}
                  </ol>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
