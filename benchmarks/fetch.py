"""Download the public, real-world benchmark datasets used to test M2-M4 (and M1 RAG), pinned by SHA-256.
    python benchmarks/fetch.py            # downloads into benchmarks/data/ (gitignored), verifies digests
None of these are synthetic: every label comes from human annotators or from what developers actually did."""
import hashlib
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HF = "https://huggingface.co/datasets"
DATA = Path(__file__).resolve().parent / "data"
# name -> (url, pinned sha256)
FILES = {
    # M2 addressee: Ubuntu IRC, reply-to links by human annotators (Kummerfeld et al., ACL 2019), CC BY 4.0
    "irc_train.parquet": (f"{HF}/jkkummerfeld/irc_disentangle/resolve/main/ubuntu/train-00000-of-00001.parquet", "a7ef4cc537e2c88d3202e2404b7dc76df177856a94d6edaedd89b418ab896d52"),
    "irc_val.parquet": (f"{HF}/jkkummerfeld/irc_disentangle/resolve/main/ubuntu/validation-00000-of-00001.parquet", "a5aeada72085ce29c5f24127918bc9255665f3be0a5112568d504be903741d80"),
    "irc_test.parquet": (f"{HF}/jkkummerfeld/irc_disentangle/resolve/main/ubuntu/test-00000-of-00001.parquet", "a6a3a4dec7f1cfe05fd47a5b00ec5969cff5a53e33f3120a3b5d522ed3e88c83"),
    # M3 arbitration: real C# merge conflicts from GitHub with the resolution developers committed (MergeBERT, FSE 2022)
    "mergebert_meta.jsonl": (f"{HF}/t-shonverch/mergebert/resolve/main/mergebert_minimal_metadata.jsonl", "26d0564425ae45866fa5cb0a6caa8ad927f1254f88d91cf1d832299e0f5b5550"),
    # M4 attribution: failure logs of LLM multi-agent systems, responsible agent and step annotated by humans (Who&When, ICML 2025)
    "ww_algo.parquet": (f"{HF}/Kevin355/Who_and_When/resolve/main/Algorithm-Generated.parquet", "1d1720f4a8416ee0ed64bc13fa3f75655891e760a917924a071deac443133cf8"),
    "ww_hand.parquet": (f"{HF}/Kevin355/Who_and_When/resolve/main/Hand-Crafted.parquet", "d28ffe10b124b2ba46a662be3b438fbe0de7c4c4fcba4f46302c0a4b2575f62f"),
    # M4 routing: 11 LLMs answering real benchmark prompts, with correctness and cost (RouterBench, 2024)
    "routerbench_0shot.pkl": (f"{HF}/withmartian/routerbench/resolve/main/routerbench_0shot.pkl", "ba4f77f19517610a707c374e99322d7750c30fc4ae7ff5527888595a1e65d36d"),
}


def sha(p: Path) -> str:
    h = hashlib.sha256()
    with p.open("rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


def get(name: str) -> str:
    url, want = FILES[name]
    p = DATA / name
    if not p.exists():
        tmp = p.with_suffix(p.suffix + ".part")
        urllib.request.urlretrieve(url, tmp)
        tmp.rename(p)
    got = sha(p)
    if want and got != want:
        raise SystemExit(f"{name}: sha256 {got} != pinned {want}")
    return f"{name:26s} {p.stat().st_size / 1e6:8.1f} MB  sha256 {got}"


if __name__ == "__main__":
    DATA.mkdir(exist_ok=True)
    names = sys.argv[1:] or list(FILES)
    with ThreadPoolExecutor(8) as ex:
        for line in ex.map(get, names):
            print(line)
