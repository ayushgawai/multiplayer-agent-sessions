import { useEffect, useMemo, useRef, useState } from "react";
import {
  demoApi,
  fmt,
  type CandidateInfo,
  type CandidateView,
  type ExampleDetail,
  type ExampleSummary,
} from "../../lib/demoApi";
import { CatchupView } from "./CatchupView";

const DEFAULT_SHOWN = ["m1-a", "m1-b", "m1-c"];
const COLOR: Record<string, string> = {
  "lead-3": "#98a2b3",
  "m1-a": "#2f5bea",
  "m1-b": "#12a150",
  "m1-c": "#c2410c",
  "m1-d": "#7c3aed",
};

function delta(e: ExampleSummary): number | undefined {
  const a = e.selection_rouge_1["m1-a"];
  const b = e.selection_rouge_1["m1-b"];
  return a === undefined || b === undefined ? undefined : b - a;
}

/** Held-out QMSum test meetings: every candidate's catch-up, its evidence, and its score. */
export function DemoExplorer(): JSX.Element {
  const [info, setInfo] = useState<CandidateInfo[]>([]);
  const [list, setList] = useState<ExampleSummary[]>([]);
  const [filter, setFilter] = useState("");
  const [winsOnly, setWinsOnly] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<ExampleDetail | null>(null);
  const [shown, setShown] = useState<string[]>(DEFAULT_SHOWN);
  const [flash, setFlash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rowRefs = useRef<Record<string, HTMLLIElement | null>>({});

  useEffect(() => {
    Promise.all([demoApi.candidates(), demoApi.examples()])
      .then(([c, e]) => {
        setInfo(c);
        setList(e);
        // Open on the largest m1-b gain among long meetings (a showcase; every query is browsable).
        const best = [...e].filter((x) => x.n_spans >= 40).sort((x, y) => (delta(y) ?? -99) - (delta(x) ?? -99))[0];
        setSelected((best ?? e[0])?.id ?? null);
      })
      .catch((err: Error) => setError(`Serving API unreachable: ${err.message}`));
  }, []);

  useEffect(() => {
    if (selected === null) return;
    setDetail(null);
    demoApi
      .example(selected)
      .then(setDetail)
      .catch((err: Error) => setError(err.message));
  }, [selected]);

  const filtered = useMemo(() => {
    const q = filter.toLowerCase();
    return list.filter((e) => (!q || e.query.toLowerCase().includes(q)) && (!winsOnly || (delta(e) ?? 0) > 0));
  }, [list, filter, winsOnly]);

  const wins = useMemo(() => list.filter((e) => (delta(e) ?? 0) > 0).length, [list]);
  const ties = useMemo(() => list.filter((e) => delta(e) === 0).length, [list]);
  const losses = useMemo(() => list.filter((e) => (delta(e) ?? 0) < 0).length, [list]);

  const position = useMemo(() => {
    const map: Record<string, number> = {};
    detail?.events.forEach((e, i) => (map[e.event_id] = i + 1));
    return map;
  }, [detail]);
  const eventText = useMemo(() => {
    const map: Record<string, string> = {};
    detail?.events.forEach((e) => (map[e.event_id] = e.text));
    return map;
  }, [detail]);

  const cite = (id: string): void => {
    setFlash(id);
    rowRefs.current[id]?.scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(() => setFlash(null), 1600);
  };

  const views = (detail?.candidates ?? []).filter((v) => shown.includes(v.id));
  const label = (id: string): string => info.find((c) => c.id === id)?.label ?? id;

  if (error !== null) {
    return <p className="error">{error}</p>;
  }

  return (
    <div className="explorer">
      <aside className="card explorer-list">
        <h2>Held-out test queries ({list.length})</h2>
        <p className="muted small">
          QMSum test split, meetings never seen in training. Per query, ROUGE-1 of the top-3 evidence, m1-b vs BM25:{" "}
          <strong>{wins}</strong> wins, {ties} ties, {losses} losses. Badges show the difference.
        </p>
        <input placeholder="Search queries…" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <label className="small">
          <input type="checkbox" checked={winsOnly} onChange={(e) => setWinsOnly(e.target.checked)} /> only where m1-b
          beats BM25
        </label>
        <ul>
          {filtered.map((e) => {
            const d = delta(e);
            return (
              <li key={e.id}>
                <button
                  type="button"
                  className={`example-item ${e.id === selected ? "active" : ""}`}
                  onClick={() => setSelected(e.id)}
                >
                  <span>{e.query}</span>
                  {d !== undefined && (
                    <span className={`delta ${d > 0 ? "up" : d < 0 ? "down" : ""}`}>
                      {d > 0 ? "+" : ""}
                      {d.toFixed(1)}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </aside>

      <section className="explorer-main">
        {detail === null ? (
          <p className="muted">Loading…</p>
        ) : (
          <>
            <div className="card">
              <div className="small muted">
                Late joiner asks · <code>{detail.id}</code> · {detail.events.length} transcript spans
              </div>
              <h2 className="query">“{detail.query}”</h2>
              <details>
                <summary>Human reference summary (used only for scoring)</summary>
                <p className="reference">{detail.reference}</p>
              </details>
              <div className="toggles">
                {info.map((c) => {
                  const available = detail.candidates.some((v) => v.id === c.id);
                  return (
                    <label key={c.id} className={`toggle ${available ? "" : "disabled"}`} title={c.about}>
                      <input
                        type="checkbox"
                        disabled={!available}
                        checked={shown.includes(c.id) && available}
                        onChange={(e) =>
                          setShown((s) => (e.target.checked ? [...s, c.id] : s.filter((x) => x !== c.id)))
                        }
                      />
                      <span className="swatch" style={{ background: COLOR[c.id] }} />
                      {c.label}
                      {!available && " (pending)"}
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="columns" style={{ gridTemplateColumns: `repeat(${Math.max(views.length, 1)}, minmax(0, 1fr))` }}>
              {views.map((v) => (
                <CandidateColumn key={v.id} view={v} info={info.find((c) => c.id === v.id)} position={position} eventText={eventText} onCite={cite} />
              ))}
            </div>

            <div className="card">
              <h2>Transcript</h2>
              <p className="small muted">
                Bars show each model’s relevance score for the span. Coloured edges mark the top-3 evidence each model
                selected. Click a citation chip above to jump to its span.
              </p>
              <ol className="transcript">
                {detail.events.map((e, i) => {
                  const pickers = views.filter((v) => v.selection?.includes(e.event_id));
                  return (
                    <li
                      key={e.event_id}
                      ref={(el) => (rowRefs.current[e.event_id] = el)}
                      className={`${flash === e.event_id ? "flash" : ""} ${pickers.length ? "picked" : ""}`}
                      style={{ boxShadow: pickers.map((p, k) => `inset ${4 * (k + 1)}px 0 0 ${COLOR[p.id]}`).join(", ") || undefined }}
                    >
                      <span className="pos">#{i + 1}</span>
                      <span className="span-text">{e.text}</span>
                      <span className="bars">
                        {views
                          .filter((v) => v.scores)
                          .map((v) => (
                            <ScoreBar key={v.id} view={v} index={i} color={COLOR[v.id] ?? "#999"} title={label(v.id)} />
                          ))}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function ScoreBar({ view, index, color, title }: { view: CandidateView; index: number; color: string; title: string }): JSX.Element {
  const scores = view.scores ?? [];
  const max = Math.max(...scores);
  const min = Math.min(...scores);
  const value = scores[index] ?? min;
  const width = max > min ? ((value - min) / (max - min)) * 100 : 0;
  return (
    <span className="bar" title={`${title}: ${value.toFixed(3)}`}>
      <span style={{ width: `${width}%`, background: color }} />
    </span>
  );
}

function CandidateColumn({
  view,
  info,
  position,
  eventText,
  onCite,
}: {
  view: CandidateView;
  info: CandidateInfo | undefined;
  position: Record<string, number>;
  eventText: Record<string, string>;
  onCite: (id: string) => void;
}): JSX.Element {
  return (
    <div className="card column" style={{ borderTop: `4px solid ${COLOR[view.id] ?? "#999"}` }}>
      <div className="column-head">
        <strong>{info?.label ?? view.id}</strong>
        <span className={`badge ${info?.kind === "ours" ? "badge-ours" : "badge-base"}`}>{info?.kind ?? ""}</span>
      </div>
      <p className="small muted">{info?.about}</p>
      <div className="scores">
        {view.selection_rouge && (
          <span className="score" title="ROUGE of the top-3 selected spans vs the human reference">
            Evidence R-1 <b>{fmt(view.selection_rouge.rouge_1, 1)}</b> R-L <b>{fmt(view.selection_rouge.rouge_l, 1)}</b>
          </span>
        )}
        {view.catchup_rouge && (
          <span className="score" title="ROUGE of the structured catch-up text (0 if the output is invalid)">
            Catch-up R-L <b>{fmt(view.catchup_rouge.rouge_l, 1)}</b>
          </span>
        )}
        {view.valid !== undefined && (
          <span className={`badge ${view.valid ? "badge-ok" : "badge-bad"}`}>{view.valid ? "valid + cited" : "invalid"}</span>
        )}
      </div>
      {view.selection && (
        <>
          <div className="sub">Top-3 evidence</div>
          <ol className="evidence">
            {view.selection.map((id) => (
              <li key={id}>
                <button type="button" className="cite" onClick={() => onCite(id)}>
                  #{position[id]}
                </button>{" "}
                {eventText[id]}
              </li>
            ))}
          </ol>
        </>
      )}
      {view.catchup ? (
        <>
          <div className="sub">Structured catch-up</div>
          <CatchupView catchup={view.catchup} position={position} eventText={eventText} onCite={onCite} />
        </>
      ) : view.raw_text ? (
        <>
          <div className="sub">Raw generation (not valid JSON)</div>
          <pre className="raw">{view.raw_text.slice(0, 600)}</pre>
        </>
      ) : null}
      {view.error && <p className="small error">Contract check: {view.error}</p>}
    </div>
  );
}
