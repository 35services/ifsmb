// Timeline of the network view (/network/, assets/js/netzwerk.js): months or weeks, a range dragged across the bars,
// and the slideshow of all post photos in the selected time (/network/fotos.json, assets/js/diashow.js).
"use strict";
const { test, before, after, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { startEnv, SITE } = require("./lib/helpers.js");

let env;
before(async () => { env = await startEnv(); });
after(() => env.close());
afterEach(async (t) => { if (!t.passed) env.logs().forEach((l) => console.log(l)); await env.closePeople(); });

const fotos = () => JSON.parse(fs.readFileSync(path.join(SITE, "network/fotos.json"), "utf8")).photos;
// the month with the most photos → "2026-11"
function busyMonth() {
  const c = {};
  fotos().forEach((p) => { const k = p.day.slice(0, 7); c[k] = (c[k] || 0) + 1; });
  return Object.keys(c).sort((a, b) => c[b] - c[a])[0];
}

test("🗓️ Netzwerk: #zeit:<Monat> → Diashow mit allen Beitragsfotos dieses Monats", async () => {
  const month = busyMonth(), expected = fotos().filter((p) => p.day.startsWith(month));
  const alice = await env.person(null);
  await alice.page.evaluate(() => localStorage.setItem("ifsmb-diashow-sekunden", "60"));
  await alice.open("/network/#zeit:" + month);
  await alice.page.waitForSelector("#netz-panel [data-netz-diashow]", { timeout: 15000 });
  assert.equal(await alice.page.text("#netz-panel [data-netz-diashow]"), "▶ Diashow: " + expected.length + (expected.length === 1 ? " Foto" : " Fotos"));
  await alice.page.click("#netz-panel [data-netz-diashow]");
  await alice.page.waitForSelector(".diashow img");
  assert.equal(await alice.page.evaluate(() => new URL(document.querySelector(".diashow img").src).pathname), expected[0].src);
  assert.equal(await alice.page.text(".diashow-zahl"), "1 / " + expected.length);
  assert.equal(await alice.page.evaluate(() => location.hash), "#zeit:" + month, "die Diashow ändert die Adresse hier nicht");
  assert.equal(await alice.page.evaluate(() => document.querySelector('.diashow [data-d="link"]').hidden), true, "kein 🔗 im Netzwerk");
});

test("🗓️ Netzwerk: Wochen-Zoom, #zeit:<Woche>, Bereich mit der Maus ziehen", async () => {
  const month = busyMonth();
  const alice = await env.person(null);
  await alice.page.evaluate(() => localStorage.removeItem("ifsmb-netz-zeit"));
  await alice.open("/network/");
  await alice.page.waitForSelector("#netz-zeit-svg .tl-hit");
  await alice.page.click('[data-zeit-unit="week"]');
  await alice.page.waitFor(() => [...document.querySelectorAll("#netz-zeit-svg .tl-hit")].some((h) => /W\d\d$/.test(h._key)), [], { message: "keine Wochen" });
  assert.equal(await alice.page.evaluate(() => localStorage.getItem("ifsmb-netz-zeit")), "week");
  await new Promise((r) => setTimeout(r, 500)); // let the graph settle (it re-renders the timeline while it moves)

  // drag from the first to the last week of the busy month that have entries
  const range = await alice.page.evaluate(() => {
    const hits = [...document.querySelectorAll("#netz-zeit-svg .tl-hit")].filter((h) => h._bin);
    return hits.map((h) => h._key);
  });
  assert.ok(range.length >= 2, "mindestens zwei Wochen mit Einträgen");
  const [a, b] = [range[range.length - 2], range[range.length - 1]];
  await alice.page.evaluate((a, b) => {
    const find = (k) => [...document.querySelectorAll("#netz-zeit-svg .tl-hit")].find((h) => h._key === k);
    const ha = find(a), hb = find(b);
    ha.scrollIntoView({ block: "center", inline: "center" });
    const ra = ha.getBoundingClientRect(), rb = hb.getBoundingClientRect();
    const at = (r) => ({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true, pointerType: "mouse", button: 0 });
    ha.dispatchEvent(new PointerEvent("pointerdown", at(ra)));
    window.dispatchEvent(new PointerEvent("pointermove", at(rb)));
    window.dispatchEvent(new PointerEvent("pointerup", at(rb)));
  }, a, b);
  await alice.page.waitFor((a, b) => location.hash === "#zeit:" + a + ".." + b, [a, b], { message: "Bereich nicht gewählt" }).catch(async (e) => { e.message += " – " + a + ".." + b + " Adresse: " + await alice.page.evaluate(() => location.hash); throw e; });
  assert.match(await alice.page.text("#netz-panel h2"), /^KW \d+ .* – KW \d+ /);

  // a week as a link, and back to months by a month link
  await alice.page.evaluate((k) => { location.hash = "#zeit:" + k; }, a);
  await alice.page.waitFor((k) => /^KW /.test(document.querySelector("#netz-panel h2").textContent) && location.hash === "#zeit:" + k, [a]);
  await alice.page.evaluate((m) => { location.hash = "#zeit:" + m; }, month);
  await alice.page.waitFor(() => document.querySelector('[data-zeit-unit="month"]').getAttribute("aria-pressed") === "true", [], { message: "Monats-Link stellt nicht auf Monate" });
});

// the month with the most dated nodes of the timeline (projects, posts, events, press) → { key: "2026-05", name: "Mai 2026" }
const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
function busyGraphMonth() {
  const nodes = JSON.parse(fs.readFileSync(path.join(SITE, "network/graph.json"), "utf8")).nodes, c = {};
  nodes.filter((n) => ["projekt", "beitrag", "termin", "presse"].includes(n.type) && !n.personal && /^\d{4}-\d{2}/.test(n.date || ""))
    .forEach((n) => { const k = n.date.slice(0, 7); c[k] = (c[k] || 0) + 1; });
  const key = Object.keys(c).sort((a, b) => c[b] - c[a] || a.localeCompare(b))[0];
  return key ? { key, name: MONTHS[+key.slice(5, 7) - 1] + " " + key.slice(0, 4) } : null;
}

test("🗓️ Netzwerk: ein Zeitraum filtert den Graphen, Hintergrund-Klick bleibt im Zeitraum, „Alles zeigen“ holt alles zurück", async () => {
  const alice = await env.person(null);
  await alice.open("/network/");
  await alice.page.waitFor(() => +document.getElementById("netz-canvas").getAttribute("data-nodes") > 0, []);
  const all = await alice.page.evaluate(() => +document.getElementById("netz-canvas").getAttribute("data-nodes"));
  const month = busyGraphMonth();
  assert.ok(month, "keine datierten Knoten im Graphen");
  await alice.page.evaluate((k) => { location.hash = "zeit:" + k; }, month.key);   // hashchange, same page
  await alice.page.waitFor((name) => (document.querySelector("#netz-panel h2") || {}).textContent.includes(name), [month.name]);
  const some = await alice.page.evaluate(() => +document.getElementById("netz-canvas").getAttribute("data-nodes"));
  assert.ok(some > 0 && some < all, "der Graph zeigt nur den Zeitraum: " + some + " von " + all);
  // click on the empty background (no node is ever exactly in the corner)
  await alice.page.evaluate(() => {
    const c = document.getElementById("netz-canvas"), r = c.getBoundingClientRect();
    ["pointerdown", "pointerup"].forEach((t) => c.dispatchEvent(new PointerEvent(t, { bubbles: true, clientX: r.left + 3, clientY: r.top + 3, pointerId: 1 })));
  });
  assert.equal(await alice.page.evaluate(() => location.hash), "#zeit:" + month.key, "Hintergrund-Klick verlässt den Zeitraum nicht");
  await alice.page.click("#netz-reset");
  await alice.page.waitFor((n) => +document.getElementById("netz-canvas").getAttribute("data-nodes") === n, [all]);
  assert.equal(await alice.page.evaluate(() => location.hash), "");
});
