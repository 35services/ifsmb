#!/usr/bin/env python3
"""Bakes the site logo into every social media preview image (issue #345).

Messengers and networks (Signal, WhatsApp, Mastodon, LinkedIn …) only fetch the file named in
<meta property="og:image"> / <meta name="twitter:image"> and never draw anything onto it, so the logo has to be in
the image itself. Nothing is committed: the previews are made at build time in CI (pages.yml, pruefen.yml) and only
exist in _site/ – a committed list used to cause merge conflicts in nearly every pull request.

After `jekyll build`, for each page in _site/:

  - takes the original image of og:image (only local files; external URLs stay as they are),
  - crops it to 1200 × 630 (a bit above centre), PNG transparency on white, lays assets/images/og-logo.png on top
    (made by _scripts/og_logo.py),
  - saves it as _site/assets/images/og/<hash>.jpg (hash of image + logo: same image → one file),
  - points og:image, twitter:image and the preview card in "🤖 Maschinenlesbar" to it.

Previews that already carry the logo stay as they are: the ➕ form draws it into NN-social.jpg when the photo is
uploaded (photo-editor.js, overlay option). has_logo() compares the image with the logo where the logo is opaque.

    python3 -I _scripts/og_bilder.py [_site]

Social preview of a single photo, by hand (the same file the ➕ form makes – convention for new posts):

    python3 -I _scripts/og_bilder.py --social assets/images/news/<slug>/01.jpg
      → assets/images/news/<slug>/01-social.jpg (1200 × 630, logo burned in, no metadata; commit it and set
        social_media_preview_image: /assets/images/news/<slug>/01-social.jpg)

Locally (`jekyll serve`) the previews stay without logo unless this script is run on the built _site.
The photos on the pages themselves stay without logo. Skipped: /assets/images/og-*.* (the default preview already
contains the logo).
"""
import hashlib
import html
import os
import re
import sys

from PIL import Image, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ARGS = [a for a in sys.argv[1:] if not a.startswith("--")]
SITE = os.path.abspath(ARGS[0]) if ARGS else os.path.join(ROOT, "_site")
LOGO = os.path.join(ROOT, "assets", "images", "og-logo.png")
W, H = 1200, 630
OUT_URL = "/assets/images/og/"

META_RE = re.compile(r'(<meta (?:property="og:image"|name="twitter:image")\s+content=")([^"]+)(")')
CARD_IMG_RE = re.compile(r'(<img class="neu-social-bild" src=")([^"]+)(")')
CARD_LINK_RE = re.compile(r'(<a href=")([^"]+)("><code>)([^<]+)(</code></a>)')
SKIP_RE = re.compile(r"^/assets/images/og-[^/]+$")


def local_path(url):
    """Path of an og:image URL inside the site, without host/query."""
    return re.sub(r"^https?://[^/]+", "", html.unescape(url)).split("?")[0].split("#")[0]


def has_logo(src, logo):
    """True if src is already a 1200 × 630 preview with the logo (e.g. NN-social.jpg from the ➕ form, #345):
    where the logo is opaque, the image must look like the logo (allowing for JPEG noise)."""
    try:
        im = Image.open(src)
    except OSError:
        return False
    if im.size != (W, H):
        return False
    box = logo.getbbox()
    if not box:
        return False
    im = im.convert("RGB").crop(box)
    lg = logo.crop(box)
    px, lpx = im.tobytes(), lg.tobytes()  # RGB and RGBA, row by row
    diff, n = 0, 0
    for i in range(len(px) // 3):
        if lpx[4 * i + 3] > 230:
            diff += sum(abs(px[3 * i + c] - lpx[4 * i + c]) for c in range(3))
            n += 3
    return n > 0 and diff / n < 20


def compose(src, logo, dst):
    """Crops src to 1200 × 630, lays the logo on top and saves dst as JPEG without metadata."""
    im = Image.open(src)
    im.seek(0)  # animated GIF/WebP: first frame
    im = ImageOps.exif_transpose(im)
    if im.mode in ("RGBA", "LA", "P"):
        im = im.convert("RGBA")
        bg = Image.new("RGBA", im.size, "white")
        im = Image.alpha_composite(bg, im)
    im = ImageOps.fit(im.convert("RGB"), (W, H), Image.LANCZOS, centering=(0.5, 0.4))  # a bit above centre: faces in portraits
    im = Image.alpha_composite(im.convert("RGBA"), logo).convert("RGB")
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    im.save(dst, "JPEG", quality=84, optimize=True, progressive=True)  # no EXIF/GPS: new image without metadata


def bake(src, logo, logo_hash):
    """File name of the preview for src; creates it in _site if missing."""
    with open(src, "rb") as fh:
        name = hashlib.sha1(fh.read() + logo_hash).hexdigest()[:16] + ".jpg"
    dst = os.path.join(SITE, OUT_URL.lstrip("/"), name)
    if not os.path.exists(dst):
        compose(src, logo, dst)
    return name


def social(src, logo):
    """NN.jpg → NN-social.jpg next to it (convention of the ➕ form); returns the path."""
    base, _ = os.path.splitext(src)
    dst = re.sub(r"-600w$", "", base) + "-social.jpg"
    compose(src, logo, dst)
    if not has_logo(dst, logo):
        sys.exit(f"{dst}: Logo wird nicht erkannt – Bild prüfen")
    return dst


def main():
    logo = Image.open(LOGO).convert("RGBA")
    if logo.size != (W, H):
        sys.exit(f"{LOGO}: muss {W}×{H} groß sein (python3 -I _scripts/og_logo.py)")
    if "--social" in sys.argv:
        if not ARGS:
            sys.exit("Aufruf: python3 -I _scripts/og_bilder.py --social assets/images/<bereich>/<slug>/NN.jpg")
        for src in ARGS:
            dst = social(os.path.abspath(src), logo)
            rel = os.path.relpath(dst, ROOT)
            print(f"✓ {rel} (1200 × 630, mit Logo) → social_media_preview_image: /{rel}")
        return
    with open(LOGO, "rb") as fh:
        logo_hash = fh.read()
    used, pages, missing, with_logo = {}, 0, set(), set()
    for dirpath, _, files in os.walk(SITE):
        for fn in files:
            if not fn.endswith(".html"):
                continue
            p = os.path.join(dirpath, fn)
            with open(p, encoding="utf-8") as fh:
                text = fh.read()
            m = META_RE.search(text)
            if not m:
                continue
            old_abs = m.group(2)
            old_path = local_path(old_abs)
            if not old_path.startswith("/") or old_path.startswith(OUT_URL) or SKIP_RE.match(old_path):
                continue  # external, already baked (script ran twice on this _site) or default preview
            src = os.path.join(SITE, old_path.lstrip("/"))
            if not os.path.isfile(src):
                missing.add(old_path)
                continue
            if has_logo(src, logo):
                with_logo.add(old_path)  # uploaded with logo already – use as is
                continue
            used[old_path] = name = bake(src, logo, logo_hash)
            pages += 1
            new_path = OUT_URL + name
            if new_path == old_path:
                continue
            host = re.match(r"^(https?://[^/]+)?", old_abs).group(0)  # keep the site URL of the meta tag
            new_abs = host + new_path
            text = META_RE.sub(lambda mm: mm.group(1) + new_abs + mm.group(3) if mm.group(2) == old_abs else mm.group(0), text)
            text = CARD_IMG_RE.sub(lambda mm: mm.group(1) + new_path + mm.group(3) if mm.group(2).endswith(old_path) else mm.group(0), text)
            text = CARD_LINK_RE.sub(lambda mm: mm.group(1) + new_path + mm.group(3) + new_abs + mm.group(5) if mm.group(4) == old_abs else mm.group(0), text)
            with open(p, "w", encoding="utf-8") as fh:
                fh.write(text)
    print(f"✓ Logo in Vorschaubildern: {pages} Seiten, {len(set(used.values()))} Bilder"
          f" ({len(with_logo)} Vorschaubilder hatten das Logo schon)")
    for s in sorted(missing):
        print(f"  ! nicht gefunden, ohne Logo: {s}")


if __name__ == "__main__":
    main()
