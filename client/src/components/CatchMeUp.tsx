import { useState } from "react";
import type { SessionEvent } from "../lib/api";
import { demoApi, type LiveCatchup } from "../lib/demoApi";
import { CatchupView } from "./demo/CatchupView";

/** Late-joiner catch-up for the live session: sends the session's events to the M1 model. */
export function CatchMeUp({ sessionId, events }: { sessionId: string; events: SessionEvent[] }): JSX.Element {
  const [candidate, setCandidate] = useState("m1-b");
  const [query, setQuery] = useState("What happened while I was away?");
  const [result, setResult] = useState<(LiveCatchup & { latency_ms: number }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      setResult(await demoApi.catchup({ session_id: sessionId, query, session_events: events }, candidate));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const position: Record<string, number> = {};
  const eventText: Record<string, string> = {};
  events.forEach((e) => {
    if (e.seq !== null && e.seq !== undefined) position[e.event_id] = e.seq;
  });
  result?.events.forEach((e) => (eventText[e.event_id] = e.text));

  return (
    <section className="card">
      <h2>Catch me up (Model 1)</h2>
      <div className="row">
        <input className="grow" value={query} onChange={(e) => setQuery(e.target.value)} />
        <select value={candidate} onChange={(e) => setCandidate(e.target.value)}>
          <option value="m1-b">m1-b ModernBERT (trained)</option>
          <option value="m1-a">m1-a BM25 (baseline)</option>
        </select>
        <button type="button" onClick={() => void run()} disabled={busy || events.length === 0}>
          {busy ? "Summarising…" : "Catch me up"}
        </button>
      </div>
      {error && <p className="error small">{error}</p>}
      {result && (
        <>
          <p className="small muted">
            {result.candidate} · {result.events.length} events read · {Math.round(result.latency_ms)} ms · chips show the
            event sequence number each claim cites
          </p>
          <CatchupView catchup={result.catchup} position={position} eventText={eventText} />
        </>
      )}
    </section>
  );
}
