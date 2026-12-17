// Slideshow of a project (_plugins/diashow.rb, assets/js/diashow.js) and alt texts below gallery photos
// (_plugins/galerie.rb). Uses the real site: the project with the most slideshow photos.
"use strict";
const { test, before, after, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { startEnv, builtPages, hasPage, SITE } = require("./lib/helpers.js");

let env;
before(async () => { env = await startEnv(); });
after(() => env.close());
afterEach(async (t) => { if (!t.passed) env.logs().forEach((l) => console.log(l)); await env.closePeople(); });

// the project page with the most photos in its slideshow, from the built site → { url, photos }; on an instance
// without projects the page of another kind (team profile, device …) with the most photos; null if there is none
function projectWithSlideshow() {
  const best = (pages) => {
    let hit = null;
    for (const p of pages) {
      const m = fs.readFileSync(p.file, "utf8").match(/<script type="application\/json" id="diashow-daten">([\s\S]*?)<\/script>/);
      if (!m) continue;
      const photos = JSON.parse(m[1]);
      if (!hit || photos.length > hit.photos.length) hit = { url: p.url, photos };
    }
    return hit;
  };
  return best(builtPages("projects")) || best(builtPages());
}
const SLIDESHOW = projectWithSlideshow();
const NO_SLIDESHOW = !(SLIDESHOW && SLIDESHOW.photos.length >= 3) && "keine Seite mit mindestens 3 Fotos in der Diashow";

test("▶ Diashow: Button auf der Projektseite, Fotos in Reihenfolge, ← → blättern, Leertaste pausiert, Sekunden einstellbar, Esc schließt", { skip: NO_SLIDESHOW }, async () => {
  const p = SLIDESHOW;
  const alice = await env.person(null);
  await alice.open(p.url);
  await alice.page.click("[data-diashow]");
  await alice.page.waitForSelector(".diashow img");
  const src = () => alice.page.evaluate(() => new URL(document.querySelector(".diashow img").src).pathname);
  const count = () => alice.page.text(".diashow-zahl");
  assert.equal(await src(), p.photos[0].src);
  assert.equal(await count(), "1 / " + p.photos.length);
  assert.match(await alice.page.text(".diashow-quelle"), new RegExp(p.photos[0].post.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));

  await alice.page.evaluate(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })));
  assert.equal(await src(), p.photos[1].src);
  await alice.page.evaluate(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true })));
  await alice.page.evaluate(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true })));
  assert.equal(await src(), p.photos[p.photos.length - 1].src, "← vom ersten Foto springt ans Ende (Schleife)");

  // 1 second per photo → it moves on by itself
  await alice.page.evaluate(() => { const i = document.querySelector('.diashow [data-d="secs"]'); i.value = "1"; i.dispatchEvent(new Event("change", { bubbles: true })); });
  await alice.page.waitFor(() => document.querySelector(".diashow-zahl").textContent.startsWith("1 / "), [], { timeout: 3000, message: "läuft nicht weiter" });
  // space pauses: nothing moves for 1.5 s
  await alice.page.evaluate(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true })));
  const paused = await count();
  await new Promise((r) => setTimeout(r, 1500));
  assert.equal(await count(), paused, "pausiert");
  assert.equal(await alice.page.evaluate(() => localStorage.getItem("ifsmb-diashow-sekunden")), "1", "Sekunden gemerkt");

  await alice.page.evaluate(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
  assert.equal(await alice.page.evaluate(() => !!document.querySelector(".diashow")), false, "Esc schließt");
});

test("🖼️ Galerie: Alt-Text unter dem Foto und in der Lightbox, Platzhalter wie „...“ ohne Text", { skip: NO_SLIDESHOW }, async () => {
  // a post with a gallery: any built page with .gallery-item
  const p = SLIDESHOW;
  const alice = await env.person(null);
  await alice.open(p.photos[0].url);
  await alice.page.waitForSelector(".gallery .gallery-item figcaption");
  const first = await alice.page.evaluate(() => {
    const f = document.querySelector(".gallery .gallery-item");
    return { cap: f.querySelector("figcaption").textContent, alt: f.querySelector("img").alt };
  });
  assert.equal(first.cap, first.alt);
  await alice.page.click(".gallery .gallery-item a.lightbox");
  await alice.page.waitFor(() => !document.getElementById("lightbox").hidden);
  assert.match(await alice.page.text("#lightbox figcaption"), new RegExp("^" + first.alt.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + " · 1 / \\d+$"));
  // no caption for placeholder alt texts anywhere on the built site
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : e.name === "index.html" ? [path.join(d, e.name)] : []);
  const bad = walk(path.join(SITE, "news")).filter((f) => /<\/a><figcaption>\s*[.…\-–]*\s*<\/figcaption>/.test(fs.readFileSync(f, "utf8")));
  assert.deepEqual(bad, [], "keine leeren/Platzhalter-Bildunterschriften");
});

test("🔗 Diashow per Link: #diashow-3 startet bei Foto 3, Adresse folgt dem Foto, Schließen entfernt #diashow", { skip: NO_SLIDESHOW }, async () => {
  const p = SLIDESHOW;
  const alice = await env.person(null);
  await alice.page.evaluate(() => localStorage.setItem("ifsmb-diashow-sekunden", "60"));
  await alice.open(p.url + "#diashow-3");
  await alice.page.waitForSelector(".diashow img");
  assert.equal(await alice.page.evaluate(() => new URL(document.querySelector(".diashow img").src).pathname), p.photos[2].src);
  assert.equal(await alice.page.evaluate(() => location.hash), "#diashow-3");
  await alice.page.evaluate(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })));
  assert.equal(await alice.page.evaluate(() => location.hash), "#diashow-4", "Adresse folgt");
  await alice.page.evaluate(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
  assert.equal(await alice.page.evaluate(() => location.hash), "");
  // changing #diashow-N in the address bar opens it again; a number past the end shows the last photo
  await alice.page.evaluate(() => { location.hash = "#diashow-99999"; });
  await alice.page.waitForSelector(".diashow img");
  assert.equal(await alice.page.text(".diashow-zahl"), p.photos.length + " / " + p.photos.length);
});

test("🏷️ Diashow: Logo oben links (nur das Zeichen aus dem Kopf), mit L und 🏷️ aus- und einschalten, gemerkt", { skip: NO_SLIDESHOW }, async () => {
  const p = SLIDESHOW;
  const alice = await env.person(null);
  await alice.open(p.url + "#diashow");
  await alice.page.waitForSelector(".diashow .diashow-logo .brand-mark");
  assert.equal(await alice.page.text(".diashow-logo .brand-mark"), await alice.page.text(".site-header .brand-mark"));
  assert.equal(await alice.page.evaluate(() => !!document.querySelector(".diashow-logo .brand-name")), false, "nur das Zeichen, ohne den Namen");
  assert.equal(await alice.page.evaluate(() => document.querySelector(".diashow-logo").hidden), false, "standardmäßig an");
  await alice.page.evaluate(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "l", bubbles: true })));
  assert.equal(await alice.page.evaluate(() => document.querySelector(".diashow-logo").hidden), true, "L schaltet aus");
  assert.equal(await alice.page.evaluate(() => localStorage.getItem("ifsmb-diashow-logo")), "0");
  await alice.page.click('.diashow [data-d="logo"]');
  assert.equal(await alice.page.evaluate(() => document.querySelector(".diashow-logo").hidden), false, "🏷️ schaltet wieder an");
});

test("▶ Diashow auf allen Seitenarten – und nur mit Fotos aus Beiträgen (nicht von verknüpften Geräten/Seiten)", () => {
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : e.name === "index.html" ? [path.join(d, e.name)] : []);
  const kinds = new Set();
  for (const f of walk(SITE)) {
    const m = fs.readFileSync(f, "utf8").match(/<script type="application\/json" id="diashow-daten">([\s\S]*?)<\/script>/);
    if (!m) continue;
    kinds.add(path.relative(SITE, f).split(path.sep)[0]);
    for (const ph of JSON.parse(m[1])) {
      assert.match(ph.url, /^\/news\//, path.relative(SITE, f) + ": Foto nicht aus einem Beitrag: " + ph.src);
      assert.match(ph.src, /^\/assets\/images\//);
    }
  }
  // every kind only on an instance that has all of them (a small instance has too few posts for that)
  const all = ["projects", "team", "partners", "equipment", "calendar"];
  if (all.every((k) => hasPage("/" + k + "/"))) for (const k of all) assert.ok(kinds.has(k), "Diashow auf " + k);
});

test("▶ Diashow: hält den Bildschirm an (Wake Lock), gibt ihn bei Pause und Schließen frei", { skip: NO_SLIDESHOW }, async () => {
  const p = SLIDESHOW;
  const alice = await env.person(null);
  await alice.open(p.url);
  // fake Screen Wake Lock API: counts requests, knows whether a lock is held
  await alice.page.evaluate(() => {
    window.__wl = { requests: 0, held: 0 };
    Object.defineProperty(navigator, "wakeLock", { configurable: true, value: {
      request: (type) => {
        window.__wl.requests++; window.__wl.type = type; window.__wl.held++;
        const l = new EventTarget();
        l.release = () => { window.__wl.held--; l.dispatchEvent(new Event("release")); return Promise.resolve(); };
        window.__wl.last = l;
        return Promise.resolve(l);
      },
    } });
  });
  const wl = () => alice.page.evaluate(() => window.__wl);
  await alice.page.click("[data-diashow]");
  await alice.page.waitForSelector(".diashow img");
  await alice.page.waitFor(() => window.__wl.held === 1, [], { timeout: 2000, message: "kein Wake Lock beim Start" });
  assert.equal((await wl()).type, "screen");

  await alice.page.evaluate(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true })));
  assert.equal((await wl()).held, 0, "Pause gibt ihn frei");
  await alice.page.evaluate(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true })));
  await alice.page.waitFor(() => window.__wl.held === 1, [], { timeout: 2000, message: "Weiter holt ihn nicht wieder" });

  // the browser drops the lock when the tab is hidden; back on the tab it is requested again
  await alice.page.evaluate(() => window.__wl.last.release().then(() => document.dispatchEvent(new Event("visibilitychange"))));
  await alice.page.waitFor(() => window.__wl.held === 1, [], { timeout: 2000, message: "nach visibilitychange nicht neu angefordert" });

  await alice.page.evaluate(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
  assert.equal((await wl()).held, 0, "Schließen gibt ihn frei");
});
