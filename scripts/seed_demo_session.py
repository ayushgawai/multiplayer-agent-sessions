"""Create a demo multiplayer session (two people, three agents) in the session service.

Prints the session id and join code. Join it from the client's "Live session" tab as a late
joiner: the join response carries the M1 catch-up, and "Catch me up" reruns it on demand.

    python scripts/seed_demo_session.py [--base http://localhost:8000]
"""

from __future__ import annotations

import argparse
import json
import urllib.request

PRIYA = {"kind": "human", "id": "u-priya", "display_name": "Priya", "role": "author"}
MARCO = {"kind": "human", "id": "u-marco", "display_name": "Marco", "role": "reviewer"}
PLANNER = {"kind": "agent", "id": "a-planner", "display_name": "Planner agent", "role": "author"}
QA = {"kind": "agent", "id": "a-qa", "display_name": "QA agent", "role": "author"}
WRITER = {"kind": "agent", "id": "a-writer", "display_name": "Writer agent", "role": "author"}

EVENTS = [
    (PRIYA, "instruction", {"text": "Goal for today: launch checklist for the new payments page. I own the copy; agents handle QA and release notes."}),
    (PLANNER, "agent_step", {"phase": "plan", "thought": "Plan: audit checkout copy, run the regression suite, draft release notes, get Marco's sign-off."}),
    (QA, "agent_step", {"phase": "act", "thought": "Started the regression suite on the staging build.", "tool": "run_tests"}),
    (MARCO, "arbitration", {"text": "Pricing table reviewed. We decided to keep the annual discount at 15 percent, not 20."}),
    (QA, "tool_result", {"output": "Regression suite finished: 212 passed, 3 failed. All failures are in the refund flow."}),
    (QA, "agent_step", {"phase": "observe", "thought": "The refund flow is blocked until the payments API team fixes the currency rounding bug."}),
    (WRITER, "agent_step", {"phase": "act", "thought": "Release notes draft is done and linked in the doc."}),
    (PRIYA, "interrupt", {"text": "Stop the copy rewrite on the FAQ section; legal is reviewing that wording."}),
    (MARCO, "arbitration", {"text": "Decision: we ship the payments page on Thursday even if refunds stay behind a feature flag."}),
    (PRIYA, "instruction", {"text": "Marco will sign off on the final copy tomorrow, and the Writer agent needs to update the support macros."}),
    (QA, "agent_step", {"phase": "act", "thought": "Re-running the three refund tests every hour; I will post when they pass."}),
    (WRITER, "handoff", {"text": "Handing the support-macro update to Priya for tone review once my draft is in."}),
]


def post(base: str, path: str, body: dict) -> dict:
    req = urllib.request.Request(f"{base}{path}", data=json.dumps(body).encode(), headers={"content-type": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.load(resp)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default="http://localhost:8000")
    args = parser.parse_args()
    created = post(args.base, "/v1/sessions", {"title": "Payments page launch (demo)", "scenario_id": "demo-launch"})
    sid = created["session_id"]
    # People must join before they can write; agents write directly.
    for person in (PRIYA, MARCO):
        joined = post(args.base, f"/v1/sessions/{sid}/join", {"join_code": created["join_code"], "display_name": person["display_name"], "role": person["role"]})
        person["id"] = joined["participant_id"]
    for actor, type_, payload in EVENTS:
        post(args.base, f"/v1/sessions/{sid}/events", {"actor": actor, "type": type_, "payload": payload})
    with urllib.request.urlopen(f"{args.base}/v1/sessions/{sid}/events?limit=1000", timeout=30) as resp:
        rejected = [e for e in json.load(resp)["events"] if e["type"] == "rejected"]
    if rejected:
        raise SystemExit(f"session service rejected {len(rejected)} events: {rejected[0]['payload']}")
    print(json.dumps({"session_id": sid, "join_code": created["join_code"], "events": len(EVENTS)}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
