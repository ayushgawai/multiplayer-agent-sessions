"""Rebuild docs/slides/T4-Model1-Demo.pptx from this deck (needs playwright + Chrome, python-pptx, node).
    python docs/presentation-m1/build.py
Another deck on the same runtime: python docs/presentation-m1/build.py <deck dir> <out.pptx>
Numbers live at the top of slides.js (SEL, SEL_CI, M1C); edit there, then rebuild."""
import json, pathlib, subprocess, sys, tempfile
from playwright.sync_api import sync_playwright

here = pathlib.Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parent
out = sys.argv[2] if len(sys.argv) > 2 else str(here.parent / "slides" / "T4-Model1-Demo.pptx")
deck = json.loads(subprocess.check_output(["node", "-e",
    "global.window={};require(process.argv[1]);const F=(window.FAQ||[]).map(([q,a])=>q+' '+a);console.log(JSON.stringify(window.DECK.map((s,i,D)=>({rubric:s.rubric,say:s.say,qa:s.qa.map(([q,a])=>q+' '+a).concat(i===D.length-1?F:[])}))))",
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
    subprocess.check_call([sys.executable, str(pathlib.Path(__file__).resolve().parent.parent / "slides" / "build_t4_workbook2_slides.py"),
                           tmp, f"{tmp}/notes.json", out])
