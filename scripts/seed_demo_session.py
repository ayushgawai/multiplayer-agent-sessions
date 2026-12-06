"""Create the demo session (the team story in client/src/data/team-story.json) in the session service.

Prints the session id and join code. Join it from the client's "Live session" tab as a late
joiner: the join response carries the M1 catch-up, and "Catch me up" reruns it on demand.

    python scripts/seed_demo_session.py [--base http://localhost:8000]
"""

from __future__ import annotations

import argparse
import json
import urllib.request
from pathlib import Path

STORY = json.loads((Path(__file__).resolve().parents[1] / "client" / "src" / "data" / "team-story.json").read_text(encoding="utf-8"))
# The session service has no doc_update text; a person's document edit is posted as an instruction.
PAYLOAD_KEY = {"agent_step": "thought", "tool_result": "output"}


def actor(key: str) -> dict:
    p = STORY["people"][key]
    return {"kind": p["kind"], "id": f"{p['kind'][0]}-{key}", "display_name": p["name"], "role": p["role"]}


def post(base: str, path: str, body: dict) -> dict:
    req = urllib.request.Request(f"{base}{path}", data=json.dumps(body).encode(), headers={"content-type": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.load(resp)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default="http://localhost:8000")
    args = parser.parse_args()
    created = post(args.base, "/v1/sessions", {"title": STORY["title"], "scenario_id": "demo-team-day"})
    sid = created["session_id"]
    actors = {k: actor(k) for k in STORY["people"]}
    # People must join before they can write; agents write directly.
    for a in actors.values():
        if a["kind"] == "human":
            joined = post(args.base, f"/v1/sessions/{sid}/join", {"join_code": created["join_code"], "display_name": a["display_name"], "role": a["role"]})
            a["id"] = joined["participant_id"]
    events = sorted((e for e in STORY["events"] if not e.get("inactive")), key=lambda e: e["time"])
    for e in events:
        type_ = "instruction" if e["type"] == "doc_update" else e["type"]
        post(args.base, f"/v1/sessions/{sid}/events", {"actor": actors[e["actor"]], "type": type_, "payload": {PAYLOAD_KEY.get(type_, "text"): e["text"]}})
    with urllib.request.urlopen(f"{args.base}/v1/sessions/{sid}/events?limit=1000", timeout=30) as resp:
        rejected = [e for e in json.load(resp)["events"] if e["type"] == "rejected"]
    if rejected:
        raise SystemExit(f"session service rejected {len(rejected)} events: {rejected[0]['payload']}")
    print(json.dumps({"session_id": sid, "join_code": created["join_code"], "events": len(events)}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
