"""Capture slide-ready screenshots of every demo tab (needs scripts/demo.sh running and Playwright).

    pip install playwright && python scripts/demo_screenshots.py --session-id SES --join-code CODE
"""

from __future__ import annotations

import argparse
from pathlib import Path

from playwright.sync_api import sync_playwright

OUT = Path(__file__).resolve().parents[1] / "docs" / "demo" / "screenshots"
BASE = "http://localhost:5173"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--session-id", required=True)
    parser.add_argument("--join-code", required=True)
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)
        page = browser.new_page(viewport={"width": 1440, "height": 900}, device_scale_factor=2)
        page.goto(f"{BASE}/#results")
        page.get_by_text("Is the gain real?").wait_for()
        page.screenshot(path=OUT / "1-results.png", full_page=True)
        page.goto(f"{BASE}/#explorer")
        page.reload()
        page.get_by_role("heading", name="Transcript", exact=True).wait_for(timeout=60000)
        page.wait_for_timeout(1000)
        page.screenshot(path=OUT / "2-explorer.png")
        page.goto(f"{BASE}/#tryit")
        page.reload()
        page.get_by_role("button", name="Catch me up").click()
        page.get_by_text("Top-ranked events").first.wait_for(timeout=60000)
        page.screenshot(path=OUT / "3-tryit.png", full_page=True)
        page.goto(f"{BASE}/#session")
        page.reload()
        page.get_by_label("Session id").fill(args.session_id)
        page.get_by_label("Join code").fill(args.join_code)
        page.get_by_label("Display name").fill("Late joiner")
        page.get_by_role("button", name="Join").click()
        page.get_by_text("While you were away").wait_for(timeout=30000)
        page.get_by_role("button", name="Catch me up").click()
        page.get_by_text("events read").wait_for(timeout=60000)
        page.screenshot(path=OUT / "4-live-session.png", full_page=True)
        browser.close()
    print(f"wrote {OUT}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
