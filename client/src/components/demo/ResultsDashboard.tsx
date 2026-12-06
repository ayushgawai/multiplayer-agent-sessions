import { useEffect, useState } from "react";
import { demoApi, fmt, type BootstrapCI, type Results, type TableRow, type ValidSubset } from "../../lib/demoApi";

const METRIC_LABEL: Record<string, string> = {
  rouge_1: "ROUGE-1",
  rouge_2: "ROUGE-2",
  rouge_l: "ROUGE-L",
  bertscore_f1: "BERTScore-F1",
};

/** Measured results, read from the committed result files through the serving API. */
export function ResultsDashboard(): JSX.Element {
  const [r, setR] = useState<Results | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    demoApi
      .results()
      .then(setR)
      .catch((err: Error) => setError(`Serving API unreachable: ${err.message}`));
  }, []);

  if (error !== null) return <p className="error">{error}</p>;
  if (r === null) return <p className="muted">Loading…</p>;

  const sel = r.selection;
  const boot = sel?.paired_bootstrap ?? {};
  const b = (m: string): BootstrapCI | undefined => boot[`m1-b_minus_m1-a_${m}`];

  return (
    <div className="results">
      <Scoreboard r={r} />

      <details className="more">
        <summary>Full tables, confidence intervals, training and the MAST pilot</summary>
      <section className="card">
        <h2>Model 1 catch-up on held-out meetings (QMSum test, {sel?.n_examples ?? "–"} queries)</h2>
        <p className="small muted">
          Each model ranks the transcript spans for the late joiner’s question. The top 3 spans are scored against the
          human-written summary. All ROUGE values are F1 on a 0–100 scale.
        </p>
        {sel && <MetricTable rows={sel.table} highlight="mean" />}
      </section>

      <section className="card">
        <h2>Is the gain real? Paired bootstrap, m1-b minus BM25 (95% CI, 2,000 resamples)</h2>
        <Forest items={["rouge_1", "rouge_2", "rouge_l"].map((m) => ({ label: METRIC_LABEL[m] ?? m, ci: b(m) }))} />
        <p className="small muted">
          ROUGE-1 and ROUGE-2 intervals exclude zero, so the trained selector reliably finds evidence closer to what a
          human would summarise. ROUGE-L (+{fmt(b("rouge_l")?.mean_diff)}) and BERTScore ({fmt(b("bertscore_f1")?.mean_diff, 4)}) are
          within noise.
        </p>
      </section>

      <section className="card">
        <h2>Generative candidates (QLoRA), strict contract view</h2>
        <p className="small muted">
          The generator writes the catch-up itself as JSON with citations. Strict scoring: an output that fails the
          contract (bad JSON, unknown citation, duplicate claim) counts as empty.
        </p>
        {Object.entries(r.generators).map(([g, s]) => (
          <div key={g} className="gen-block">
            <strong>{g}</strong>{" "}
            {s.summary ? (
              <>
                <MetricTable rows={s.summary.table} highlight="mean" />
                <Forest
                  items={["rouge_1", "rouge_2", "rouge_l"].map((m) => ({
                    label: METRIC_LABEL[m] ?? m,
                    ci: s.summary?.paired_bootstrap[`${g}_minus_m1-a_${m}`],
                  }))}
                />
                <p className="small muted">
                  Paired bootstrap, {g} (mean of its seeds) minus BM25, both scored on their full structured catch-up.
                  BERTScore is lower because every invalid output scores 0.
                </p>
                {(s.summary.runs ?? [])
                  .filter((r) => r.valid_subset)
                  .map((r) => {
                    const v = r.valid_subset as ValidSubset;
                    const gen = v[g] as Record<string, number>;
                    const base = v["m1-a"] as Record<string, number>;
                    return (
                      <p key={r.candidate} className="small">
                        <strong>{r.candidate}</strong>, on its {v.n} valid outputs ({Math.round((100 * v.n) / s.n_test)}% of
                        queries): ROUGE-1 <b>{fmt(gen.rouge_1, 1)}</b> vs BM25 {fmt(base.rouge_1, 1)}, ROUGE-L{" "}
                        <b>{fmt(gen.rouge_l, 1)}</b> vs {fmt(base.rouge_l, 1)}, BERTScore <b>{fmt(gen.bertscore_f1, 3)}</b> vs{" "}
                        {fmt(base.bertscore_f1, 3)} on the same queries.
                      </p>
                    );
                  })}
                {Object.entries(s.generated_per_seed).some(([, n]) => n < s.n_test) && (
                  <p className="small muted">
                    Remaining seeds still generating:{" "}
                    {Object.entries(s.generated_per_seed)
                      .map(([seed, n]) => `seed ${seed} ${n}/${s.n_test}`)
                      .join(" · ")}
                  </p>
                )}
              </>
            ) : (
              <span className="small">
                evaluation running:{" "}
                {Object.entries(s.generated_per_seed)
                  .map(([seed, n]) => `seed ${seed} ${n}/${s.n_test}`)
                  .join(" · ")}
              </span>
            )}
          </div>
        ))}
      </section>

      <section className="card">
        <h2>Training (RTX 5080 Laptop GPU, 16 GB)</h2>
        <table>
          <thead>
            <tr>
              <th>Model</th>
              <th>Seeds</th>
              <th>Steps / seed</th>
              <th>Loss first → last</th>
              <th>Time / seed</th>
              <th>Peak VRAM</th>
              <th>Max tokens</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(r.training)
              .filter(([, runs]) => runs.length > 0)
              .map(([model, runs]) => {
                const avg = (f: (x: (typeof runs)[number]) => number): number => runs.reduce((a, x) => a + f(x), 0) / runs.length;
                return (
                  <tr key={model}>
                    <td>{model}</td>
                    <td>{runs.length}</td>
                    <td>{runs[0]?.global_step}</td>
                    <td>
                      {fmt(avg((x) => x.loss_first))} → {fmt(avg((x) => x.loss_last))}
                    </td>
                    <td>{fmt(avg((x) => x.train_runtime_s) / 60, 0)} min</td>
                    <td>{fmt(avg((x) => x.peak_vram_mb) / 1024, 1)} GB</td>
                    <td>{runs[0]?.max_seq_len}</td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </section>

      {r.mast_pilot && (
        <section className="card">
          <h2>MAST failure-taxonomy judge: pipeline pilot</h2>
          <p className="small muted">
            End-to-end run of the MAST baseline pipeline (frozen prompt, runner, parser, scorer) with a substitute judge.
            Paper reference (o1 vs humans): accuracy 0.94, κ 0.77.
          </p>
          <table>
            <thead>
              <tr>
                <th>Reference</th>
                <th>Traces</th>
                <th>Parsed</th>
                <th>Accuracy</th>
                <th>F1</th>
                <th>Cohen κ</th>
                <th>Flag rate judge / reference</th>
              </tr>
            </thead>
            <tbody>
              {r.mast_pilot.map((m) => (
                <tr key={m.result_dir}>
                  <td>{m.reference_source.replace(/_/g, " ")}</td>
                  <td>{m.records}</td>
                  <td>{m.scored}</td>
                  <td>{fmt(m.metrics.accuracy, 3)}</td>
                  <td>{fmt(m.metrics.f1, 3)}</td>
                  <td>{fmt(m.metrics.cohen_kappa, 3)}</td>
                  <td>
                    {fmt(m.positive_rate_judge, 2)} / {fmt(m.positive_rate_reference, 2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <p className="small muted">
        Source files: <code>eval/results/qmsum_aux/</code>, <code>eval/results/m1-*-training/</code>,{" "}
        <code>models/baseline_mast/results/pilot-2026-12-04/</code>
        {sel?.provenance?.git_sha && (
          <>
            {" "}
            · eval commit <code>{sel.provenance.git_sha.slice(0, 7)}</code>
          </>
        )}
        . QMSum is supporting evidence; final model selection uses the annotated product-session split.
      </p>
      </details>
    </div>
  );
}

const pct = (v: number | string | undefined): string => (typeof v === "number" ? `${Math.round(v * 100)}%` : "–");

type Bar = { label: string; value: number; ours: boolean };

function Bars({ bars, max }: { bars: Bar[]; max: number }): JSX.Element {
  return (
    <div className="sb-bars">
      {bars.map((b, i) => (
        <div key={b.label} className={`sb-row ${b.ours ? "ours" : ""}`}>
          <span className="sb-label">{b.label}</span>
          <span className="sb-track">
            <span className="sb-fill" style={{ width: `${(100 * b.value) / max}%`, animationDelay: `${i * 120}ms` }} />
          </span>
          <span className="sb-val">{b.value.toFixed(1)}</span>
        </div>
      ))}
    </div>
  );
}

/** The headline numbers as pictures; everything else sits in the details below. */
function Scoreboard({ r }: { r: Results }): JSX.Element {
  const row = (t: TableRow[] | undefined, f: (c: string) => boolean): TableRow | undefined => t?.find((x) => f(x.candidate));
  const sel = r.selection?.table;
  const selBars: Bar[] = [
    { label: "Lead-3", value: row(sel, (c) => c === "lead-3")?.rouge_1 ?? 0, ours: false },
    { label: "BM25", value: row(sel, (c) => c.startsWith("m1-a"))?.rouge_1 ?? 0, ours: false },
    { label: "m1-b (ours)", value: row(sel, (c) => c.startsWith("m1-b") && c.includes("mean"))?.rouge_1 ?? 0, ours: true },
  ];
  const genBars: Bar[] = [];
  const c = r.generators["m1-c"]?.summary?.table;
  const d = r.generators["m1-d"]?.summary?.table;
  const bm = row(c, (x) => x.startsWith("m1-a"));
  if (bm) genBars.push({ label: "BM25", value: bm.rouge_l, ours: false });
  const cm = row(c, (x) => x.includes("mean"));
  if (cm) genBars.push({ label: "m1-c (ours)", value: cm.rouge_l, ours: true });
  const dm = row(d, (x) => x.includes("mean"));
  if (dm) genBars.push({ label: dm.candidate.includes("of 3") ? "m1-d (ours)" : "m1-d (1 seed)", value: dm.rouge_l, ours: true });
  const selGain = r.selection?.paired_bootstrap["m1-b_minus_m1-a_rouge_1"];
  const genGain = r.generators["m1-c"]?.summary?.paired_bootstrap["m1-c_minus_m1-a_rouge_l"];
  const valid = row(sel, (x) => x.startsWith("m1-b") && x.includes("mean"))?.schema_valid_rate;
  const validPct = typeof valid === "number" ? Math.round(valid * 100) : 0;
  return (
    <div className="sb">
      <section className="sb-card">
        <h3>Finding what matters</h3>
        <p className="sb-sub">ROUGE-1 of the 3 events each model picks, {r.selection?.n_examples ?? 281} held-out meetings</p>
        <Bars bars={selBars} max={30} />
        {selGain && <Gain d={selGain} />}
      </section>
      <section className="sb-card">
        <h3>Writing the catch-up</h3>
        <p className="sb-sub">ROUGE-L of the full catch-up; a broken output scores zero</p>
        <Bars bars={genBars} max={24} />
        {genGain && <Gain d={genGain} />}
      </section>
      <section className="sb-card sb-ring-card">
        <h3>Every claim cited</h3>
        <svg viewBox="0 0 120 120" className="sb-ring" role="img" aria-label={`${validPct}% of m1-b outputs valid and cited`}>
          <circle cx="60" cy="60" r="50" className="sb-ring-bg" />
          <circle cx="60" cy="60" r="50" className="sb-ring-fg" style={{ strokeDasharray: `${(validPct / 100) * 314} 314` }} />
          <text x="60" y="68" textAnchor="middle">{validPct}%</text>
        </svg>
        <p className="sb-sub">of m1-b catch-ups pass the contract: each claim points to a real event</p>
      </section>
    </div>
  );
}

function Gain({ d }: { d: BootstrapCI }): JSX.Element {
  return (
    <div className="sb-gain">
      <strong>+{fmt(d.mean_diff)}</strong> over BM25, 95% CI {fmt(d.ci95_low)} to {fmt(d.ci95_high)}
    </div>
  );
}

function MetricTable({ rows, highlight }: { rows: TableRow[]; highlight: string }): JSX.Element {
  const best = (k: keyof TableRow): number => Math.max(...rows.map((r) => (typeof r[k] === "number" ? (r[k] as number) : -1)));
  const cell = (r: TableRow, k: "rouge_1" | "rouge_2" | "rouge_l"): JSX.Element => (
    <td className={r[k] === best(k) ? "best" : ""}>{fmt(r[k])}</td>
  );
  return (
    <table>
      <thead>
        <tr>
          <th>Candidate</th>
          <th>ROUGE-1</th>
          <th>ROUGE-2</th>
          <th>ROUGE-L</th>
          <th>BERTScore</th>
          <th>Valid</th>
          <th>p95 latency</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.candidate} className={r.candidate.includes(highlight) ? "row-highlight" : ""}>
            <td>{r.candidate}</td>
            {cell(r, "rouge_1")}
            {cell(r, "rouge_2")}
            {cell(r, "rouge_l")}
            <td>{fmt(r.bertscore_f1, 4)}</td>
            <td>{pct(r.schema_valid_rate)}</td>
            <td>{r.latency_p95_ms < 1000 ? `${fmt(r.latency_p95_ms, 0)} ms` : `${fmt(r.latency_p95_ms / 1000, 1)} s`}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Horizontal CI chart: one row per metric, zero line marked. */
function Forest({ items }: { items: { label: string; ci: BootstrapCI | undefined }[] }): JSX.Element {
  const vals = items.flatMap((i) => (i.ci ? [i.ci.ci95_low, i.ci.ci95_high] : []));
  const lo = Math.min(-0.5, ...vals);
  const hi = Math.max(0.5, ...vals);
  const W = 640;
  const L = 110;
  const R = 70;
  const x = (v: number): number => L + ((v - lo) / (hi - lo)) * (W - L - R);
  const rowH = 34;
  return (
    <svg className="forest" viewBox={`0 0 ${W} ${items.length * rowH + 30}`} role="img" aria-label="Bootstrap confidence intervals">
      <line x1={x(0)} x2={x(0)} y1={6} y2={items.length * rowH + 8} stroke="#98a2b3" strokeDasharray="4 3" />
      <text x={x(0)} y={items.length * rowH + 24} textAnchor="middle" className="axis">
        0 (no difference)
      </text>
      {items.map((it, i) => {
        const y = 22 + i * rowH;
        if (!it.ci) return null;
        const sig = it.ci.ci95_low > 0;
        const color = sig ? "#12a150" : "#98a2b3";
        return (
          <g key={it.label}>
            <text x={8} y={y + 4} className="axis-label">
              {it.label}
            </text>
            <line x1={x(it.ci.ci95_low)} x2={x(it.ci.ci95_high)} y1={y} y2={y} stroke={color} strokeWidth={4} strokeLinecap="round" />
            <circle cx={x(it.ci.mean_diff)} cy={y} r={7} fill={color} />
            <text x={W - R + 8} y={y + 4} className="axis-label">
              {it.ci.mean_diff > 0 ? "+" : ""}
              {it.ci.mean_diff.toFixed(2)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
