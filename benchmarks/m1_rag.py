"""m1-e: retrieval-augmented generation (RAG) for the M1 catch-up, on the same QMSum test split.

Retrieve: our m1-b selector (ModernBERT, seed 13) scores every transcript span for the query; the
highest-scoring spans are kept until CONTEXT_TOKENS is full, then put back in transcript order.
Generate: Phi-4-mini-instruct (the m1-c base model, no fine-tuning) writes the m1-output-v1 JSON
with the same system prompt as m1-c and must cite span ids. Greedy decoding, so one deterministic run.

Why: m1-c sees only the transcript prefix that fits its 1,024-token training length (about 192
tokens of context after the answer budget). RAG lets the generator see the relevant spans from
anywhere in the meeting.

    python benchmarks/m1_rag.py                       # m1-e: generate (resumable cache), Apple MPS or CUDA
    OPENAI_API_KEY=... python benchmarks/m1_rag.py --api   # m1-f: same retrieval, GPT-4.1 writes (temperature 0)
    python -m eval.qmsum_aux_eval --generator m1-e --seeds 0   # score with the standard strict scorer (m1-f likewise)
"""
import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from eval.contracts.m1 import qmsum_row_to_m1_input  # noqa: E402
from models.m1_catchup.candidates import SYSTEM_PROMPT, event_line, parse_generation, user_prompt  # noqa: E402

REPO = "microsoft/Phi-4-mini-instruct"
REVISION = "cfbefacb99257ffa30c83adab238a50856ac3083"  # same pin as eval/configs/m1-c.yaml
CONTEXT_TOKENS = 1024
MAX_NEW_TOKENS = 768  # same as m1-c
BATCH = 8  # same as the m1-c generator eval
RETRIEVER = ROOT / "eval/results/demo/m1-b_seed13_test.jsonl"  # m1-b span scores for every test query
CACHE = ROOT / "eval/results/qmsum_aux/predictions/test_m1-e_seed0.jsonl"


def retrieve(model_input, scores, count) -> list:
    order = sorted(range(len(scores)), key=lambda i: (-scores[i], i))
    kept, used = [], 0
    for i in order:
        cost = count(event_line(model_input.events[i])) + 1
        if kept and used + cost > CONTEXT_TOKENS:
            continue
        kept.append(i)
        used += cost
    return [model_input.events[i] for i in sorted(kept)]


def main_api() -> None:
    """m1-f: identical retrieval and prompt; GPT-4.1 at temperature 0 writes the JSON."""
    from concurrent.futures import ThreadPoolExecutor

    from transformers import AutoTokenizer

    sys.path.insert(0, str(ROOT / "benchmarks"))
    from _util import openai_chat

    cache = CACHE.with_name("test_m1-f_seed0.jsonl")
    rows = [json.loads(l) for l in (ROOT / "data/splits/m1_v1/test.jsonl").read_text().splitlines() if l.strip()]
    scores = {r["id"]: r["span_scores"] for r in map(json.loads, RETRIEVER.read_text().splitlines())}
    done = {json.loads(l)["id"] for l in cache.read_text().splitlines()} if cache.exists() else set()
    tok = AutoTokenizer.from_pretrained(REPO, revision=REVISION)  # same token budget as m1-e
    count = lambda t: len(tok(t, add_special_tokens=False).input_ids)  # noqa: E731

    def one(row):
        mi = qmsum_row_to_m1_input(row)
        events = retrieve(mi, scores[row["id"]], count)
        t0 = time.perf_counter()
        text = openai_chat([{"role": "system", "content": SYSTEM_PROMPT}, {"role": "user", "content": user_prompt(mi.query, events)}],
                           "gpt-4.1", max_tokens=MAX_NEW_TOKENS)
        return {"id": row["id"], "output": parse_generation(text, mi.example_id, "m1-f"), "latency_ms": (time.perf_counter() - t0) * 1000,
                "retrieved": [e.event_id for e in events], "n_spans": len(mi.events), "device": "api:gpt-4.1"}

    with ThreadPoolExecutor(8) as ex, cache.open("a") as f:
        for n, rec in enumerate(ex.map(one, [r for r in rows if r["id"] not in done])):
            f.write(json.dumps(rec) + "\n")
            f.flush()
            print(n + 1, rec["id"], flush=True)


def main() -> None:
    import torch
    from transformers import AutoModelForCausalLM, AutoTokenizer

    device = "cuda" if torch.cuda.is_available() else "mps" if torch.backends.mps.is_available() else "cpu"
    rows = [json.loads(l) for l in (ROOT / "data/splits/m1_v1/test.jsonl").read_text().splitlines() if l.strip()]
    scores = {r["id"]: r["span_scores"] for r in map(json.loads, RETRIEVER.read_text().splitlines())}
    done = {json.loads(l)["id"] for l in CACHE.read_text().splitlines()} if CACHE.exists() else set()
    tok = AutoTokenizer.from_pretrained(REPO, revision=REVISION, padding_side="left")
    model = AutoModelForCausalLM.from_pretrained(REPO, revision=REVISION, dtype=torch.bfloat16).to(device).eval()
    count = lambda t: len(tok(t, add_special_tokens=False).input_ids)  # noqa: E731
    todo = [r for r in rows if r["id"] not in done]
    for start in range(0, len(todo), BATCH):  # batched greedy, like the m1-c eval; latency_ms is per batch / batch size
        batch, prompts, metas = todo[start:start + BATCH], [], []
        for row in batch:
            mi = qmsum_row_to_m1_input(row)
            events = retrieve(mi, scores[row["id"]], count)
            messages = [{"role": "system", "content": SYSTEM_PROMPT}, {"role": "user", "content": user_prompt(mi.query, events)}]
            prompts.append(tok.apply_chat_template(messages, tokenize=False, add_generation_prompt=True))
            metas.append((row, mi, events))
        enc = tok(prompts, add_special_tokens=False, return_tensors="pt", padding=True).to(device)
        t0 = time.perf_counter()
        with torch.no_grad():
            out = model.generate(**enc, max_new_tokens=MAX_NEW_TOKENS, do_sample=False, pad_token_id=tok.eos_token_id)
        ms = (time.perf_counter() - t0) * 1000 / len(batch)
        with CACHE.open("a") as f:
            for k, (row, mi, events) in enumerate(metas):
                text = tok.decode(out[k, enc["input_ids"].shape[1]:], skip_special_tokens=True)
                f.write(json.dumps({"id": row["id"], "output": parse_generation(text, mi.example_id, "m1-e"), "latency_ms": ms,
                                    "retrieved": [e.event_id for e in events], "n_spans": len(mi.events), "device": device, "batch": len(batch)}) + "\n")
        print(f"{start + len(batch)}/{len(todo)} {ms / 1000:.1f}s per query", flush=True)


if __name__ == "__main__":
    main_api() if "--api" in sys.argv else main()
