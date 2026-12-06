"""M4 / agent-to-agent communication: when a multi-agent run fails, which agent caused it?

Data: Who&When (Zhang et al., ICML 2025): 184 failed runs of LLM multi-agent systems on real tasks
(GAIA, AssistantBench), the full agent-to-agent message log, and the responsible agent and decisive
step annotated by people. 126 runs come from automatically built agent teams, 58 from hand-built
ones (Magentic-One). Test-only: it is small, so nothing is trained on it.

Systems: random agent (expected accuracy), most active agent, last agent, and an LLM judge (GPT-4.1,
temperature 0) that reads the whole log once and names the agent and step ("all-at-once" in the paper).

    OPENAI_API_KEY=... python benchmarks/m4_attribution.py
"""
import json
import re
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import pandas as pd

from _util import DATA, RESULTS, bootstrap_diff, openai_chat, save

MODEL = "gpt-4.1"
CACHE = RESULTS / "m4_attribution_judge_cache.jsonl"
STEP_CHARS = 4000


def norm(name: str) -> str:
    return re.sub(r"\s*\(.*\)$", "", str(name)).strip().lower()


def agent_of(step: dict) -> str:
    return norm(step.get("name") or step.get("role") or "")


def load() -> list[dict]:
    runs = []
    for part, file, gt in (("algorithm-generated", "ww_algo", "ground_truth"), ("hand-crafted", "ww_hand", "groundtruth")):
        for r in pd.read_parquet(DATA / f"{file}.parquet").itertuples():
            steps = [dict(s) for s in r.history]
            agents = [a for a in dict.fromkeys(agent_of(s) for s in steps) if a not in ("human", "user", "")]
            runs.append({"id": f"{part}:{r.question_ID}", "part": part, "question": r.question, "answer": getattr(r, gt),
                         "steps": steps, "agents": agents, "gold_agent": norm(r.mistake_agent), "gold_step": int(r.mistake_step)})
    return runs


def judge(run: dict) -> dict:
    log = "\n\n".join(f"Step {i} - {s.get('name') or s.get('role')}:\n{str(s.get('content'))[:STEP_CHARS]}" for i, s in enumerate(run["steps"]))
    prompt = (f"A team of AI agents tried to solve a task and failed.\nTask: {run['question']}\nCorrect answer: {run['answer']}\n"
              f"Agents in the team: {', '.join(run['agents'])}\n\nConversation log:\n{log}\n\n"
              "Which agent made the decisive mistake that caused the failure, and at which step? "
              'Reply as JSON: {"agent": "<agent name>", "step": <step number>, "reason": "<one sentence>"}')
    out = json.loads(openai_chat([{"role": "user", "content": prompt}], MODEL, max_tokens=400))
    return {"id": run["id"], "agent": norm(out.get("agent", "")), "step": int(out.get("step", -1)) if str(out.get("step", "")).lstrip("-").isdigit() else -1,
            "reason": out.get("reason", "")}


def main() -> None:
    runs = load()
    cached = {r["id"]: r for r in map(json.loads, CACHE.read_text().splitlines())} if CACHE.exists() else {}
    todo = [r for r in runs if r["id"] not in cached]
    with ThreadPoolExecutor(8) as ex, CACHE.open("a") as f:
        for res in ex.map(judge, todo):
            cached[res["id"]] = res
            f.write(json.dumps(res) + "\n")
            f.flush()
    rows = {"random_expected": [], "most_active_agent": [], "last_agent": [], "llm_judge": []}
    step_hit = []
    for r in runs:
        counts = {a: sum(agent_of(s) == a for s in r["steps"]) for a in r["agents"]}
        last = next((agent_of(s) for s in reversed(r["steps"]) if agent_of(s) in r["agents"]), "")
        rows["random_expected"].append(1 / len(r["agents"]) if r["gold_agent"] in r["agents"] else 0.0)
        rows["most_active_agent"].append(float(max(counts, key=counts.get) == r["gold_agent"]))
        rows["last_agent"].append(float(last == r["gold_agent"]))
        j = cached[r["id"]]
        rows["llm_judge"].append(float(j["agent"] == r["gold_agent"]))
        step_hit.append(float(j["step"] == r["gold_step"]))
    parts = np.array([r["part"] for r in runs])
    acc = {k: float(np.mean(v)) for k, v in rows.items()}
    by_part = {p: {k: float(np.mean(np.array(v)[parts == p])) for k, v in rows.items()} for p in ("algorithm-generated", "hand-crafted")}
    out = {
        "task": "Failure attribution in agent-to-agent logs (which agent caused the failure)",
        "dataset": {"name": "Who&When (Zhang et al., ICML 2025), human-annotated responsible agent and step",
                    "source": "huggingface.co/datasets/Kevin355/Who_and_When", "n_runs": len(runs),
                    "parts": {p: int((parts == p).sum()) for p in ("algorithm-generated", "hand-crafted")},
                    "mean_agents_per_run": float(np.mean([len(r["agents"]) for r in runs])),
                    "split": "test only (too small to train on)"},
        "judge_model": MODEL,
        "agent_accuracy": acc, "agent_accuracy_by_part": by_part,
        "llm_judge_step_accuracy": float(np.mean(step_hit)),
        "judge_minus_most_active": bootstrap_diff(rows["most_active_agent"], rows["llm_judge"]),
        "paper_reference": "best method in the paper: 53.5% agent-level, 14.2% step-level",
    }
    path = save("m4_attribution", out)
    print(json.dumps(out, indent=2))
    print("wrote", path)


if __name__ == "__main__":
    main()
