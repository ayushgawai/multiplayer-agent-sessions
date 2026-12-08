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
// Warehouse browser presets: read-only SQL against warehouse/mas.duckdb (POST /v1/demo/warehouse/query)
const PRESETS: [string, string][] = [
  ["All tables", "SELECT schema_name AS layer, table_name, estimated_size AS approx_rows, column_count\nFROM duckdb_tables() ORDER BY 1, 2"],
  ["Star schema columns", "SELECT table_name, column_name, data_type\nFROM information_schema.columns WHERE table_schema = 'marts'\nORDER BY table_name, ordinal_position"],
  ["M1 results", "SELECT view, candidate, count(DISTINCT seed) AS seeds, round(avg(rouge_1), 2) AS rouge_1,\n  round(avg(rouge_l), 2) AS rouge_l, round(100 * avg(coalesce(valid, 1)), 0) AS valid_pct\nFROM marts.fact_m1_eval GROUP BY 1, 2 ORDER BY 1 DESC, rouge_l DESC"],
  ["Session events", "SELECT * FROM marts.fact_session_event LIMIT 50"],
  ["MAST failure modes", "SELECT d.category, d.code, d.name, count(*) AS traces\nFROM marts.fact_trace_failure f JOIN marts.dim_failure_mode d ON d.code = f.failure_code\nGROUP BY ALL ORDER BY traces DESC"],
  ["Pipeline runs", "SELECT run_id, stage, status, duration_s, rows_in, rows_out, git_sha, started_at\nFROM meta.pipeline_runs ORDER BY started_at DESC LIMIT 40"],
  ["Quality checks", "SELECT check_name, expected, actual, passed\nFROM meta.quality_checks WHERE run_id = (SELECT max(run_id) FROM meta.quality_checks)"],
];
type QueryResult = { columns: string[]; rows: (string | number | boolean | null)[][]; truncated: boolean };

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
  const [sql, setSql] = useState(PRESETS[0]?.[1] ?? "");
  const [qres, setQres] = useState<QueryResult | null>(null);
  const [qerr, setQerr] = useState<string | null>(null);
  const [qbusy, setQbusy] = useState(false);
  const browserRef = useRef<HTMLDivElement>(null);

  const query = async (text: string): Promise<void> => {
    setSql(text);
    setQbusy(true);
    setQerr(null);
    try {
      const r = await api("/warehouse/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sql: text }),
      });
      const body = (await r.json()) as QueryResult & { detail?: string };
      if (!r.ok) throw new Error(body.detail ?? `serving answered ${r.status}`);
      setQres(body);
    } catch (e) {
      setQres(null);
      setQerr(String(e instanceof Error ? e.message : e));
    } finally {
      setQbusy(false);
    }
  };
  const openTable = (layer: string, name: string): void => {
    void query(`SELECT * FROM ${layer}.${name} LIMIT 50`);
    browserRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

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
          <h3>
            Layers <span className="pl-hint">click a table to open it</span>
          </h3>
          <div className="pl-layers">
            {LAYERS.map((l) => (
              <div key={l} className={`pl-layer pl-${l}`}>
                <h4>{l}</h4>
                {(data.tables ?? [])
                  .filter((t) => t.layer === l)
                  .map((t) => (
                    <button
                      type="button"
                      key={String(t.name)}
                      className="pl-table"
                      title={`Open ${l}.${String(t.name)} below`}
                      onClick={() => openTable(l, String(t.name))}
                    >
                      <span>{String(t.name)}</span>
                      <b>{Number(t.rows).toLocaleString()}</b>
                    </button>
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

      <section className="pl-card pl-browser" ref={browserRef}>
        <h3>
          Explore the warehouse <code className="pl-path">warehouse/mas.duckdb</code>
        </h3>
        <p className="pl-hint">Read-only SQL on the DuckDB file the pipeline builds. One statement, up to 200 rows.</p>
        <div className="pl-presets">
          {PRESETS.map(([label, q]) => (
            <button type="button" key={label} className={`gh-btn ${sql === q ? "on" : ""}`} onClick={() => void query(q)}>
              {label}
            </button>
          ))}
        </div>
        <textarea
          className="pl-sql"
          value={sql}
          spellCheck={false}
          rows={4}
          aria-label="SQL query"
          onChange={(e) => setSql(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") void query(sql);
          }}
        />
        <div className="pl-run">
          <button type="button" className="gh-btn primary" onClick={() => void query(sql)} disabled={qbusy}>
            {qbusy ? "Running…" : "Run query"}
          </button>
          <span className="pl-meta">Cmd/Ctrl + Enter</span>
          {qres && (
            <span className="pl-meta">
              {qres.rows.length}
              {qres.truncated ? "+" : ""} rows
            </span>
          )}
        </div>
        {qerr && <p className="pl-bad pl-qerr">{qerr}</p>}
        {qres && (
          <div className="pl-qwrap">
            <table className="pl-tbl">
              <thead>
                <tr>
                  {qres.columns.map((c) => (
                    <th key={c}>{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {qres.rows.map((r, i) => (
                  <tr key={i}>
                    {r.map((v, j) => (
                      <td key={j}>{v === null ? <em>null</em> : String(v)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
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
