#!/usr/bin/env python3
"""Draws the logo that _scripts/og_bilder.py bakes into every social media preview image.

Renders the brand mark of the site header (`.brand-mark`: short_title from _config.yml, yellow, tilted -3°, black and
white shadow – same look as in the slideshow) with headless Chrome onto a transparent 1200 × 630 PNG:
assets/images/og-logo.png. Run it again only when short_title or the look changes, and commit the PNG – CI does not
need Chrome for it.

    python3 -I _scripts/og_logo.py            # writes assets/images/og-logo.png
    python3 -I _scripts/og_logo.py --text X   # other text (e.g. for another instance)
"""
import argparse
import os
import re
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "images", "og-logo.png")
CHROME = os.environ.get("CHROME", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")

# Sizes for a 1200 × 630 image (chosen in issue #345: 20 % smaller than the first draft)
HTML = """<!doctype html><html><head><meta charset="utf-8"><style>
html, body {{ margin: 0; width: 1200px; height: 630px; overflow: hidden; background: transparent; }}
.m {{ position: absolute; top: 32px; left: 32px; font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace;
      font-weight: 800; font-size: 45px; color: #16161d; background: #ffcc00; border: 3px solid #16161d;
      border-radius: 11px; padding: 8px 19px; box-shadow: 6px 6px 0 #16161d, 12px 12px 0 #fff; transform: rotate(-3deg); }}
</style></head><body><div class="m">{text}</div></body></html>"""


def short_title():
    with open(os.path.join(ROOT, "_config.yml"), encoding="utf-8") as f:
        m = re.search(r"^short_title:\s*[\"']?(.+?)[\"']?\s*(#.*)?$", f.read(), re.M)
    return m.group(1) if m else "IfsMB"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--text", default=None)
    ap.add_argument("--out", default=OUT)
    a = ap.parse_args()
    text = (a.text or short_title()).replace("&", "&amp;").replace("<", "&lt;")
    with tempfile.TemporaryDirectory() as d:
        page = os.path.join(d, "logo.html")
        with open(page, "w", encoding="utf-8") as f:
            f.write(HTML.format(text=text))
        subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars",
                        "--default-background-color=00000000", "--window-size=1200,630",
                        "--force-device-scale-factor=1", "--screenshot=" + a.out, "file://" + page],
                       check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print("gespeichert:", os.path.relpath(a.out, ROOT))


if __name__ == "__main__":
    sys.exit(main())
