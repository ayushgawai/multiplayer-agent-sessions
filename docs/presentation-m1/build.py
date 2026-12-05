"""Rebuild docs/slides/T4-Model1-Demo.pptx from this deck (needs playwright + Chrome, python-pptx, node).
    python docs/presentation-m1/build.py
Numbers live at the top of slides.js (SEL, SEL_CI, M1C); edit there, then rebuild."""
import json, pathlib, subprocess, sys, tempfile
from playwright.sync_api import sync_playwright

here = pathlib.Path(__file__).resolve().parent
deck = json.loads(subprocess.check_output(["node", "-e",
    "global.window={};require(process.argv[1]);console.log(JSON.stringify(window.DECK.map(s=>({rubric:s.rubric,say:s.say,qa:s.qa.map(([q,a])=>q+' '+a)}))))",
    str(here / "slides.js")]))
with tempfile.TemporaryDirectory() as tmp:
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome")
        pg = b.new_page(viewport={"width": 1600, "height": 900}, device_scale_factor=1.2)
        for i in range(len(deck)):
            pg.goto(f"{(here / 'render.html').as_uri()}?i={i}"); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(300)
            pg.screenshot(path=f"{tmp}/s{i:02d}.png")
        b.close()
    (pathlib.Path(tmp) / "notes.json").write_text(json.dumps(deck))
    subprocess.check_call([sys.executable, str(here.parent / "slides" / "build_t4_workbook2_slides.py"), tmp,
                           f"{tmp}/notes.json", str(here.parent / "slides" / "T4-Model1-Demo.pptx")])
