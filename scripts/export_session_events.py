"""Export session-service event logs for the warehouse (data/sessions/raw/session_<id>.jsonl).

Reads through the public API, so the warehouse never touches the service's database.
Default session: the one scripts/demo.sh seeded (client/public/demo-session.json).

    python scripts/export_session_events.py [--base http://localhost:8000] [--session ses_...]
"""

from __future__ import annotations

import argparse
import json
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "sessions" / "raw"


def events(base: str, sid: str) -> list[dict]:
    out, since = [], 0
    while True:
        with urllib.request.urlopen(f"{base}/v1/sessions/{sid}/events?since={since}&limit=1000", timeout=30) as r:
            page = json.load(r)
        out += page["events"]
        if not page["events"] or page["next_seq"] <= since:
            return out
        since = page["next_seq"]


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--base", default="http://localhost:8000")
    p.add_argument("--session", action="append")
    a = p.parse_args()
    seeded = ROOT / "client" / "public" / "demo-session.json"
    sids = a.session or ([json.loads(seeded.read_text())["session_id"]] if seeded.exists() else [])
    if not sids:
        raise SystemExit("no session given and no seeded demo session found")
    OUT.mkdir(parents=True, exist_ok=True)
    for sid in sids:
        rows = events(a.base, sid)
        (OUT / f"session_{sid}.jsonl").write_text("".join(json.dumps(e) + "\n" for e in rows), encoding="utf-8")
        print(json.dumps({"session_id": sid, "events": len(rows), "file": str((OUT / f"session_{sid}.jsonl").relative_to(ROOT))}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
