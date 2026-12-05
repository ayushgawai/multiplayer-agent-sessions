const NOTES = [
  "We are Team 4. The product is one live workspace where several humans and several agents edit together, hand work off, interrupt a running agent, and roll an action back. Today I will cover the goal, the four models, the papers, the products we are not, the data, who owns what, the schedule, and the risks. The ISA sees the data pipeline after this, not a trained model.",
  "The goal is a session for up to eight participants whose replay matches the live state. Success is measurable. Model 1 has to reach a ROUGE-L of 28.2 on held-out summaries. That is a target. We have not posted a score. The MAST judge has a published accuracy of 0.94, and we have to land near it before we claim an improvement. This semester is the platform, the reproduction, and Model 1. Next semester is attribution, arbitration, routing, and the study.",
  "There are four bake-offs, and we have not picked a winner. Model 1 summarizes the session for someone who joined late. The four candidates are already in eval/configs: an extractive ModernBERT, two Qwen LoRA sizes, and Gemma. Models 2, 3, and 4 are next semester. Model 3's configs are on main: last-writer-wins, a ModernBERT pairwise encoder, a Qwen LoRA, and a few-shot prompt. MAST is not a fifth model. The artifact for each bake-off is a checkpoint plus a result JSON that names the split, the git SHA, and the hardware.",
  "Four papers, four jobs. MAST gives us the failure taxonomy and the judge we reproduce. Quote Table 2, o1 few-shot: 0.94 accuracy, 0.80 F1, 0.77 kappa, on 1,642 traces. QMSum supervises the catch-up model only. It is not the baseline, and we are not reproducing their BART number. Yjs is how the document converges. AutoGen and MetaGPT show agents under one supervisor, which is the piece we are not copying as the whole product. The full IEEE list is in the workbook, references 1 through 17.",
  "Docs and Figma already let people share a canvas. Copilots already give one person an agent. AutoGen already lets agents talk. None of them records several humans and several agents in one audit log with interrupt and rollback. We use Yjs for the page and Postgres for the commands. LangGraph is the loop inside the runtime. It is not the product.",
  "The corpus is MAST, Hugging Face mcemri/MAD, one pinned commit, licence CC-BY-4.0. 1,642 traces. The schema is framework, model, benchmark, a trace id, the trajectory text, and 14 binary failure codes. Cleaning keeps every paper row. Fifty-six null cells become zero. trace_id repeats, so the key is row order. We have not split this for training, and we have not augmented it. The labels are from an LLM judge. The human file is only 19 rows. About 75 percent of traces have at least one failure.",
  "Ownership is exclusive so we do not edit each other's packages. Ayush has the session service and Model 1. Naman has the data and will run the pipeline. Manav has the client and Model 3. Shriram has the runtime and Model 4. Pramod has the metrics. Code is GitHub with CI. Issues are Linear. A schema change needs an ADR first. The log is Postgres. If someone asks about the client, it is in review. It is not what we demo from main today.",
  "The chain that cannot slip is schema, then integration, then collecting sessions, then frozen splits, then the study, then the defence on 8 December. MAST and Model 1 sit beside that chain. Missing a reproduction date delays a number. It does not move the defence. Progress Report 2 is 22 October. Workbook 2 is 11 November.",
  "Four risks. First, treating judge labels as human ground truth. We will not. Second, missing 0.94. We check the prompt and that the judge is o1 few-shot, and MultiAgentBench is the documented fallback. Third, a wiped lab machine. We train adapters and keep checkpoints off the box. The GPU lab is free. Do not quote a cloud GPU price. Fourth, privacy. No participants outside the team until that is settled, and synthetic rows never go in a test split.",
  "With the ISA we run two commands from the repo root. download_mast.py pins the files and checks the hashes. eda_mast.py cleans, flattens the 14 codes, and prints the quality gate. The line we want is that all checks passed. Walkthrough with the file paths is docs/meeting1/isa.html. I can take questions."
];

const channel = ("BroadcastChannel" in window) ? new BroadcastChannel("t4-meeting1") : null;

function slides() {
  return Array.from(document.querySelectorAll(".slide"));
}

function index() {
  const all = slides();
  const i = all.findIndex((s) => s.classList.contains("on"));
  return i < 0 ? 0 : i;
}

function show(i) {
  const all = slides();
  if (!all.length) return;
  const n = (i + all.length) % all.length;
  all.forEach((s, k) => s.classList.toggle("on", k === n));
  try { localStorage.setItem("t4-meeting1", String(n)); } catch (e) {}
  if (channel) channel.postMessage({ i: n });
  const note = document.getElementById("note");
  if (note) note.textContent = NOTES[n] || "";
  const count = document.getElementById("count");
  if (count) count.textContent = (n + 1) + " / " + NOTES.length;
  const frame = document.getElementById("room");
  if (frame && frame.contentWindow) {
    frame.contentWindow.postMessage({ type: "t4-go", i: n }, "*");
  }
}

function bootDeck() {
  if (!slides().length) return;
  let start = 0;
  try { start = parseInt(localStorage.getItem("t4-meeting1") || "0", 10) || 0; } catch (e) {}
  const params = new URLSearchParams(location.search);
  if (params.has("slide")) start = parseInt(params.get("slide"), 10) || 0;
  show(start);
  window.addEventListener("keydown", (ev) => {
    if (["ArrowRight", "PageDown", " "].includes(ev.key)) { ev.preventDefault(); show(index() + 1); }
    if (["ArrowLeft", "PageUp", "Backspace"].includes(ev.key)) { ev.preventDefault(); show(index() - 1); }
    if (ev.key === "Home") show(0);
    if (ev.key === "End") show(slides().length - 1);
  });
  window.addEventListener("message", (ev) => {
    if (ev.data && ev.data.type === "t4-go") {
      const all = slides();
      const n = (ev.data.i + all.length) % all.length;
      all.forEach((s, k) => s.classList.toggle("on", k === n));
    }
  });
  if (channel) {
    channel.onmessage = (ev) => {
      if (typeof ev.data.i === "number" && !document.getElementById("note")) {
        const all = slides();
        const n = (ev.data.i + all.length) % all.length;
        all.forEach((s, k) => s.classList.toggle("on", k === n));
      }
    };
  }
}

function bootPresenter() {
  const note = document.getElementById("note");
  if (!note) return;
  let start = 0;
  try { start = parseInt(localStorage.getItem("t4-meeting1") || "0", 10) || 0; } catch (e) {}
  const apply = (i) => {
    const n = (i + NOTES.length) % NOTES.length;
    note.textContent = NOTES[n];
    const count = document.getElementById("count");
    if (count) count.textContent = (n + 1) + " / " + NOTES.length;
    const next = document.getElementById("next");
    if (next) next.textContent = NOTES[(n + 1) % NOTES.length].slice(0, 180);
    try { localStorage.setItem("t4-meeting1", String(n)); } catch (e) {}
    if (channel) channel.postMessage({ i: n });
    const frame = document.getElementById("room");
    if (frame && frame.contentWindow) frame.contentWindow.postMessage({ type: "t4-go", i: n }, "*");
    window.__i = n;
  };
  window.__i = start;
  document.getElementById("prev").onclick = () => apply(window.__i - 1);
  document.getElementById("nextbtn").onclick = () => apply(window.__i + 1);
  window.addEventListener("keydown", (ev) => {
    if (["ArrowRight", "PageDown", " "].includes(ev.key)) { ev.preventDefault(); apply(window.__i + 1); }
    if (["ArrowLeft", "PageUp", "Backspace"].includes(ev.key)) { ev.preventDefault(); apply(window.__i - 1); }
  });
  const frame = document.getElementById("room");
  frame.addEventListener("load", () => apply(window.__i));
  if (channel) {
    channel.onmessage = (ev) => {
      if (typeof ev.data.i === "number" && ev.data.i !== window.__i) apply(ev.data.i);
    };
  }
  apply(start);
}

document.addEventListener("DOMContentLoaded", () => {
  if (new URLSearchParams(location.search).has("embed")) document.body.classList.add("embed");
  bootDeck();
  bootPresenter();
});
