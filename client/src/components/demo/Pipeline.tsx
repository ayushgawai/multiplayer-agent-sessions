import { useEffect, useRef, useState } from "react";
import { SERVING_BASE } from "../../lib/demoApi";

// Data pipeline tab: the DuckDB warehouse (infra/warehouse/pipeline.py). Shows the last run from
// meta.*, and "Run pipeline" re-runs it for real, animating stages and gates from the live log.

type Row = Record<string, string | number | boolean | null>;
interface Summary {
  exists: boolean;
  run?: Row[];
  runs_total?: number;
  checks?: Row[];
  tables?: Row[];
  m1_candidates?: Row[];
  session_activity?: Row[];
  failure_modes?: Row[];
}
type StageState = { status: "idle" | "running" | "success" | "failed"; secs?: number; rows?: string };

const STAGES = ["ingest", "clean", "transform", "quality"] as const;
const SOURCES = [
  { id: "sessions", label: "Session events", sub: "session service API" },
  { id: "eval", label: "M1 evaluation", sub: "per-example scores" },
  { id: "qmsum", label: "QMSum splits", sub: "sha256 pinned" },
  { id: "mast", label: "MAST traces", sub: "sha256 pinned" },
];
const LAYERS = ["raw", "staging", "marts", "meta"] as const;

const api = (path: string, init?: RequestInit): Promise<Response> => fetch(`${SERVING_BASE}/v1/demo${path}`, init);

function fromRun(run: Row[] | undefined): Record<string, StageState> {
  const s: Record<string, StageState> = {};
  for (const r of run ?? [])
    s[String(r.stage)] = {
      status: r.status === "success" ? "success" : "failed",
      secs: Number(r.duration_s),
      rows: `${r.rows_in} → ${r.rows_out}`,
    };
  return s;
}

export function Pipeline(): JSX.Element {
  const [data, setData] = useState<Summary | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [stages, setStages] = useState<Record<string, StageState>>({});
  const [gates, setGates] = useState<Record<string, boolean>>({});
  const [log, setLog] = useState<string[]>([]);
  const [result, setResult] = useState<string | null>(null);
  const logRef = useRef<HTMLPreElement>(null);

  const load = async (): Promise<void> => {
    try {
      const r = await api("/warehouse");
      if (!r.ok) throw new Error(`serving answered ${r.status}`);
      const d = (await r.json()) as Summary;
      setData(d);
      setStages(fromRun(d.run));
      setGates(Object.fromEntries((d.checks ?? []).map((c) => [String(c.check_name), Boolean(c.passed)])));
      setErr(null);
    } catch (e) {
      setErr(`Cannot reach model serving on ${SERVING_BASE}. Start it with scripts/demo.sh. (${String(e)})`);
    }
  };

  useEffect(() => {
    void load();
  }, []);
  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [log]);

  const apply = (line: string): void => {
    const start = line.match(/stage (\w+): start/)?.[1];
    if (start) setStages((s) => ({ ...s, [start]: { status: "running" } }));
    const [, name = "", status, secs, rin, rout] =
      line.match(/stage (\w+): (success|failed) in ([\d.]+)s rows_in=(\d+) rows_out=(\d+)/) ?? [];
    if (name)
      setStages((s) => ({
        ...s,
        [name]: { status: status === "success" ? "success" : "failed", secs: Number(secs), rows: `${rin} → ${rout}` },
      }));
    const [, verdict, gate = ""] = line.match(/\[(PASS|FAIL)\] (.+): expected /) ?? [];
    if (gate) setGates((g) => ({ ...g, [gate]: verdict === "PASS" }));
    const done = line.match(/run \S+ (SUCCESS|FAILED)/)?.[1];
    if (done) setResult(done);
  };

  const run = async (): Promise<void> => {
    setRunning(true);
    setStages({});
    setGates({});
    setLog([]);
    setResult(null);
    const r = await api("/warehouse/run", { method: "POST" });
    if (!r.ok) {
      setErr(`Run refused: ${r.status}`);
      setRunning(false);
      return;
    }
    let next = 0;
    for (;;) {
      await new Promise((ok) => setTimeout(ok, 250));
      const s = (await (await api(`/warehouse/run?since=${next}`)).json()) as {
        running: boolean;
        lines: string[];
        next: number;
        exit_code: number | null;
      };
      next = s.next;
      // replay lines one by one so each stage and gate visibly lands
      for (const line of s.lines) {
        apply(line);
        setLog((l) => [...l, line]);
        if (line.includes("[PASS]") || line.includes("[FAIL]")) await new Promise((ok) => setTimeout(ok, 45));
      }
      if (!s.running) break;
    }
    setRunning(false);
    await load();
  };

  if (err && !data) return <div className="pl-empty">{err}</div>;
  if (!data) return <div className="pl-empty">Loading the warehouse…</div>;

  const checks = data.checks ?? [];
  const gateNames = checks.length ? checks.map((c) => String(c.check_name)) : Object.keys(gates);
  const passed = gateNames.filter((g) => gates[g]).length;
  const last = data.run?.[0];
  const total = (data.run ?? []).reduce((a, r) => a + Number(r.duration_s), 0);
  const maxEvents = Math.max(1, ...(data.session_activity ?? []).map((r) => Number(r.events)));

  return (
    <div className="pl">
      <header className="pl-head">
        <div>
          <h2>Data pipeline</h2>
          <p className="pl-sub">
            One DuckDB warehouse feeds the product analytics and the model evaluation. Every run is
            logged and gated.
          </p>
        </div>
        <div className="pl-run">
          {last && !running && (
            <span className="pl-meta">
              Last run {String(last.started_at).slice(0, 16).replace("T", " ")}, {total.toFixed(1)} s, commit{" "}
              <code>{String(last.git_sha)}</code>, {data.runs_total} runs logged
            </span>
          )}
          {result && <span className={result === "SUCCESS" ? "pl-ok" : "pl-bad"}>{result}</span>}
          <button type="button" className="gh-btn primary" onClick={() => void run()} disabled={running}>
            {running ? "Running…" : "Run pipeline"}
          </button>
        </div>
      </header>

      <Flow stages={stages} running={running} />

      <section className="pl-grid">
        <div className="pl-card">
          <h3>
            Quality gates <span className="pl-count">{passed}/{gateNames.length || 24} passed</span>
          </h3>
          <p className="pl-hint">A failed gate stops the run before any table is trusted.</p>
          <ul className="pl-gates">
            {gateNames.map((g) => (
              <li key={g} className={g in gates ? (gates[g] ? "pass" : "fail") : ""} title={g}>
                <span className="dot" />
                {g}
              </li>
            ))}
          </ul>
        </div>

        <div className="pl-card">
          <h3>Layers</h3>
          <div className="pl-layers">
            {LAYERS.map((l) => (
              <div key={l} className={`pl-layer pl-${l}`}>
                <h4>{l}</h4>
                {(data.tables ?? [])
                  .filter((t) => t.layer === l)
                  .map((t) => (
                    <div key={String(t.name)} className="pl-table">
                      <span>{String(t.name)}</span>
                      <b>{Number(t.rows).toLocaleString()}</b>
                    </div>
                  ))}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="pl-grid">
        <div className="pl-card">
          <h3>Model 1 results, computed in the warehouse</h3>
          <p className="pl-hint">marts.fact_m1_eval, mean over seeds, 281 held-out QMSum queries.</p>
          <table className="pl-tbl">
            <thead>
              <tr>
                <th>View</th>
                <th>Model</th>
                <th>Seeds</th>
                <th>ROUGE-1</th>
                <th>ROUGE-L</th>
                <th>Valid</th>
              </tr>
            </thead>
            <tbody>
              {(data.m1_candidates ?? []).map((r) => (
                <tr key={`${r.view}${r.candidate}`}>
                  <td>{r.view === "selection" ? "evidence" : "catch-up"}</td>
                  <td>
                    <code>{String(r.candidate)}</code>
                  </td>
                  <td>{Number(r.seeds) || "–"}</td>
                  <td>{r.rouge_1}</td>
                  <td>{r.rouge_l}</td>
                  <td>{r.valid_pct}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="pl-card">
          <h3>Who did the work in the demo session</h3>
          <p className="pl-hint">marts.fact_session_event, exported from the session service; joins not counted.</p>
          {(data.session_activity ?? []).map((r) => (
            <div key={String(r.display_name)} className="pl-bar">
              <span>
                {String(r.display_name)} {r.kind === "agent" && <em>agent</em>}
              </span>
              <i style={{ width: `${(100 * Number(r.events)) / maxEvents}%` }} />
              <b>{String(r.events)}</b>
            </div>
          ))}
        </div>
      </section>

      <details className="pl-log" open={running}>
        <summary>Run log{log.length ? ` (${log.length} lines)` : ""}</summary>
        <pre ref={logRef}>{log.length ? log.join("\n") : "Press Run pipeline to stream the log here."}</pre>
      </details>
    </div>
  );
}

function Flow({ stages, running }: { stages: Record<string, StageState>; running: boolean }): JSX.Element {
  const W = 1000;
  const H = 230;
  const srcX = 20;
  const srcW = 170;
  const stX = (i: number): number => 260 + i * 150;
  const stY = 85;
  const martX = 870;
  const busy = (i: number): boolean => stages[STAGES[i] ?? ""]?.status === "running";
  return (
    <svg className="pl-flow" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Pipeline flow from sources through four stages to marts">
      {SOURCES.map((s, i) => {
        const y = 14 + i * 52;
        const ingesting = busy(0) || (running && !stages.ingest);
        return (
          <g key={s.id}>
            <rect x={srcX} y={y} width={srcW} height={42} rx={6} className="pl-src" />
            <text x={srcX + 12} y={y + 18} className="pl-t1">
              {s.label}
            </text>
            <text x={srcX + 12} y={y + 33} className="pl-t2">
              {s.sub}
            </text>
            <path id={`src-${s.id}`} d={`M${srcX + srcW},${y + 21} C${225},${y + 21} ${225},${stY + 30} ${stX(0)},${stY + 30}`} className={`pl-edge ${stages.ingest?.status === "success" ? "done" : ""}`} />
            {ingesting && (
              <circle r={4} className="pl-packet">
                <animateMotion dur="1.1s" repeatCount="indefinite" begin={`${i * 0.25}s`}>
                  <mpath href={`#src-${s.id}`} />
                </animateMotion>
              </circle>
            )}
          </g>
        );
      })}
      {STAGES.map((name, i) => {
        const st = stages[name] ?? { status: "idle" };
        const x = stX(i);
        return (
          <g key={name}>
            {i < STAGES.length - 1 && (
              <>
                <path id={`edge-${i}`} d={`M${x + 120},${stY + 30} L${stX(i + 1)},${stY + 30}`} className={`pl-edge ${st.status === "success" ? "done" : ""}`} />
                {busy(i + 1) && (
                  <circle r={4} className="pl-packet">
                    <animateMotion dur="0.7s" repeatCount="indefinite">
                      <mpath href={`#edge-${i}`} />
                    </animateMotion>
                  </circle>
                )}
              </>
            )}
            <rect x={x} y={stY} width={120} height={60} rx={8} className={`pl-stage ${st.status}`} />
            <text x={x + 60} y={stY + 26} textAnchor="middle" className="pl-t1">
              {st.status === "success" ? "✓ " : st.status === "failed" ? "✗ " : ""}
              {name}
            </text>
            <text x={x + 60} y={stY + 44} textAnchor="middle" className="pl-t2">
              {st.status === "running" ? "running…" : st.secs !== undefined ? `${st.secs.toFixed(2)} s` : "waiting"}
            </text>
            {st.rows && (
              <text x={x + 60} y={stY + 80} textAnchor="middle" className="pl-t3">
                {st.rows} rows
              </text>
            )}
          </g>
        );
      })}
      <path d={`M${stX(3) + 120},${stY + 30} L${martX},${stY + 30}`} className={`pl-edge ${stages.quality?.status === "success" ? "done" : ""}`} />
      <rect x={martX} y={stY - 10} width={110} height={80} rx={8} className={`pl-mart ${stages.quality?.status === "success" ? "ready" : ""}`} />
      <text x={martX + 55} y={stY + 22} textAnchor="middle" className="pl-t1">
        marts
      </text>
      <text x={martX + 55} y={stY + 40} textAnchor="middle" className="pl-t2">
        analytics
      </text>
      <text x={martX + 55} y={stY + 55} textAnchor="middle" className="pl-t2">
        + evaluation
      </text>
    </svg>
  );
}
