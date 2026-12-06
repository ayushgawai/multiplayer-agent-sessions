// Client for the serving API (M1 catch-up + demo endpoints). Default: local serving on :8001.
export const SERVING_BASE: string =
  (import.meta.env.VITE_SERVING_BASE as string | undefined) ?? "http://localhost:8001";

export const CATEGORIES = ["completed", "in_progress", "blocked", "decisions", "pending_actions"] as const;
export type Category = (typeof CATEGORIES)[number];
export const CATEGORY_LABEL: Record<Category, string> = {
  completed: "Completed",
  in_progress: "In progress",
  blocked: "Blocked",
  decisions: "Decisions",
  pending_actions: "Pending actions",
};

/** Short label, colour and glyph per category, for the visual catch-up views. */
export const CATEGORY_STYLE: Record<Category, { label: string; color: string; glyph: string }> = {
  completed: { label: "Done", color: "#2B8A3E", glyph: "✓" },
  in_progress: { label: "In progress", color: "#1971C2", glyph: "◐" },
  blocked: { label: "Blocked", color: "#C92A2A", glyph: "■" },
  decisions: { label: "Decided", color: "#6741D9", glyph: "◆" },
  pending_actions: { label: "To do", color: "#D9480F", glyph: "○" },
};

export interface Claim {
  text: string;
  source_event_ids: string[];
}
export type Catchup = Partial<Record<Category, Claim[]>>;
export interface Rouge {
  rouge_1: number;
  rouge_2: number;
  rouge_l: number;
}
export interface DemoEvent {
  event_id: string;
  text: string;
}
export interface CandidateInfo {
  id: string;
  label: string;
  kind: "baseline" | "ours";
  about: string;
}
export interface CandidateView {
  id: string;
  selection?: string[];
  selection_rouge?: Rouge;
  scores?: number[];
  valid?: boolean;
  error?: string | null;
  catchup?: Catchup | null;
  raw_text?: string | null;
  catchup_rouge?: Rouge;
}
export interface ExampleSummary {
  id: string;
  meeting: string;
  query: string;
  n_spans: number;
  selection_rouge_1: Record<string, number>;
  selection_rouge_l: Record<string, number>;
  available: string[];
}
export interface ExampleDetail {
  id: string;
  query: string;
  reference: string;
  events: DemoEvent[];
  candidates: CandidateView[];
}
export interface LiveCatchup {
  candidate: string;
  catchup: Catchup;
  summary: string;
  event_scores: Record<string, number>;
  events: { event_id: string; text: string; event_type: string }[];
}

// The results payload mirrors committed JSON files; only the fields the UI reads are typed.
export interface BootstrapCI {
  mean_diff: number;
  ci95_low: number;
  ci95_high: number;
  share_resamples_above_zero: number;
}
export interface TableRow {
  candidate: string;
  rouge_1: number;
  rouge_2: number;
  rouge_l: number;
  bertscore_f1: number;
  schema_valid_rate: number | string;
  latency_p95_ms: number;
}
export interface ValidSubset {
  n: number;
  [who: string]: number | Record<string, number>;
}
export interface RunSummary {
  n_examples: number;
  table: TableRow[];
  paired_bootstrap: Record<string, BootstrapCI>;
  provenance?: { git_sha?: string };
  runs?: { candidate: string; valid_subset?: ValidSubset | null }[];
}
export interface TrainingSummary {
  global_step: number;
  loss_first: number;
  loss_last: number;
  train_runtime_s: number;
  peak_vram_mb: number;
  max_seq_len: number;
}
export interface MastSummary {
  result_dir: string;
  reference_source: string;
  records: number;
  scored: number;
  metrics: Record<string, number>;
  positive_rate_reference: number;
  positive_rate_judge: number;
}
export interface Results {
  selection: RunSummary | null;
  generators: Record<string, { summary: RunSummary | null; generated_per_seed: Record<string, number>; n_test: number }>;
  training: Record<string, TrainingSummary[]>;
  mast_pilot: MastSummary[] | null;
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${SERVING_BASE}${path}`, init);
  if (!res.ok) {
    let detail = `${res.status} ${res.statusText}`;
    try {
      const body = (await res.json()) as { detail?: unknown };
      if (body.detail !== undefined) detail = String(body.detail);
    } catch {
      /* keep status text */
    }
    throw new Error(detail);
  }
  return (await res.json()) as T;
}

export const demoApi = {
  candidates: () => call<CandidateInfo[]>("/v1/demo/candidates"),
  examples: () => call<ExampleSummary[]>("/v1/demo/examples"),
  example: (id: string) => call<ExampleDetail>(`/v1/demo/examples/${encodeURIComponent(id)}`),
  results: () => call<Results>("/v1/demo/results"),
  catchup: async (inputs: Record<string, unknown>, candidate: string): Promise<LiveCatchup & { latency_ms: number }> => {
    const body = await call<{ outputs: LiveCatchup; latency_ms: number }>("/v1/models/m1/predict", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ inputs, params: { candidate, seed: 13 } }),
    });
    return { ...body.outputs, latency_ms: body.latency_ms };
  },
};

export const fmt = (n: number | undefined, digits = 2): string =>
  n === undefined || Number.isNaN(n) ? "–" : n.toFixed(digits);
