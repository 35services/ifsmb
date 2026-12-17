// /equipment/?owner=<key> / ?location=<key> (assets/js/equipment-filter.js) and the links from a partner page.
// Instance-neutral: owners, locations and partner pages come from the built site (_site/), not from fixed names.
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

const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// what the built /equipment/ page offers: labels (key → name) and per filter attribute the key with the most devices
function builtEquipment() {
  const html = fs.readFileSync(path.join(SITE, "equipment", "index.html"), "utf8");
  const m = html.match(/<script type="application\/json" id="equipment-filter-labels">([\s\S]*?)<\/script>/);
  const labels = m ? JSON.parse(m[1]) : {};
  const cards = [...html.matchAll(/<a [^>]*class="[^"]*\bequipment-card\b[^"]*"[^>]*>/g)].map((t) => ({
    owners: ((t[0].match(/data-owners="([^"]*)"/) || [])[1] || "").split(/\s+/).filter(Boolean),
    locations: ((t[0].match(/data-locations="([^"]*)"/) || [])[1] || "").split(/\s+/).filter(Boolean)
  }));
  const top = (attr) => {
    const counts = {};
    cards.forEach((c) => c[attr].forEach((k) => { counts[k] = (counts[k] || 0) + 1; }));
    const key = Object.keys(counts).sort((a, b) => counts[b] - counts[a] || a.localeCompare(b))[0];
    return key ? { key, count: counts[key], label: labels[key] || key } : null;
  };
  return { labels, total: cards.length, owner: top("owners"), location: top("locations") };
}
// a partner page of the built site with links to its devices → its URL, or null
function partnerWithEquipment() {
  const dir = path.join(SITE, "partners");
  if (!fs.existsSync(dir)) return null;
  for (const name of fs.readdirSync(dir).sort()) {
    const f = path.join(dir, name, "index.html");
    if (fs.existsSync(f) && fs.readFileSync(f, "utf8").includes('class="partner-equipment-links"')) return "/partners/" + name + "/";
  }
  return null;
}
const EQ = builtEquipment();

// visible cards: [href, data-owners, data-locations]
const visible = (p) => p.page.evaluate(() => [...document.querySelectorAll(".equipment-card")]
  .filter((c) => c.style.display !== "none").map((c) => [c.getAttribute("href"), c.dataset.owners, c.dataset.locations]));
const total = (p) => p.page.evaluate(() => document.querySelectorAll(".equipment-card").length);

test("Ausstattung ohne Filter: alle Geräte, Filterleiste mit Besitz und Standort", { skip: !EQ.owner && "keine Geräte mit Besitz-Eintrag" }, async () => {
  const p = await env.person(null);
  await p.open("/equipment/");
  await p.page.waitFor(() => !document.querySelector("[data-equipment-filter]").hidden);
  assert.equal((await visible(p)).length, await total(p));
  const bar = await p.page.text("[data-equipment-filter]");
  assert.match(bar, new RegExp("Gehört:.*" + reEsc(EQ.owner.label) + " \\(" + EQ.owner.count + "\\)", "s"));
  if (EQ.location) assert.match(bar, new RegExp("Steht bei:.*" + reEsc(EQ.location.label) + " \\(" + EQ.location.count + "\\)", "s"));
});

test("?owner=<Besitz> zeigt nur dessen Geräte, „Alle zeigen“ hebt den Filter auf", { skip: !EQ.owner && "keine Geräte mit Besitz-Eintrag" }, async () => {
  const p = await env.person(null);
  await p.open("/equipment/?owner=" + encodeURIComponent(EQ.owner.key));
  await p.page.waitFor(() => !!document.querySelector(".equipment-filter-status"));
  const shown = await visible(p);
  assert.equal(shown.length, EQ.owner.count);
  assert.ok(shown.length > 0 && shown.length <= await total(p));
  assert.ok(shown.every(([, owners]) => owners.split(" ").includes(EQ.owner.key)), JSON.stringify(shown));
  assert.match(await p.page.text(".equipment-filter-status"), new RegExp("Geräte von " + reEsc(EQ.owner.label) + " – " + shown.length + " Geräte?"));
  // counts in the jump links follow the filter; empty groups are hidden
  const counts = await p.page.evaluate(() => [...document.querySelectorAll("[data-equipment-count]")].map((c) => Number(c.textContent)));
  assert.equal(counts.reduce((a, b) => a + b, 0), shown.length);
  await p.page.click(".equipment-filter-status a");
  await p.page.waitFor(() => !document.querySelector(".equipment-filter-status"));
  assert.equal((await visible(p)).length, await total(p));
});

test("?location=<Ort> zeigt die Geräte, die dort stehen", { skip: !EQ.location && "keine Geräte mit Standort-Partner" }, async () => {
  const p = await env.person(null);
  await p.open("/equipment/?location=" + encodeURIComponent(EQ.location.key));
  await p.page.waitFor(() => !!document.querySelector(".equipment-filter-status"));
  const shown = await visible(p);
  assert.equal(shown.length, EQ.location.count);
  assert.ok(shown.every(([, , locations]) => locations.split(" ").includes(EQ.location.key)), JSON.stringify(shown));
  assert.match(await p.page.text(".equipment-filter-status"), new RegExp("Geräte bei " + reEsc(EQ.location.label)));
});

const PARTNER = partnerWithEquipment();
test("Partnerseite verlinkt die gefilterte Ausstattung, Zahl stimmt", { skip: !PARTNER && "keine Partnerseite mit Geräten" }, async () => {
  const p = await env.person(null);
  await p.open(PARTNER);
  const links = await p.page.evaluate(() => [...document.querySelectorAll(".partner-equipment-links a")].map((a) => [a.getAttribute("href"), a.nextSibling ? a.nextSibling.textContent : ""]));
  assert.ok(links.length >= 1 && links.length <= 2, JSON.stringify(links));
  const key = links[0][0].split("=")[1];
  for (const [h] of links) assert.match(h, new RegExp("^/equipment/\\?(owner|location)=" + reEsc(key) + "$"));
  const n = Number(/\((\d+)\)/.exec(links[0][1])[1]);
  await p.page.click(".partner-equipment-links a");
  await p.page.waitFor(() => location.pathname === "/equipment/" && !!document.querySelector(".equipment-filter-status"));
  assert.equal((await visible(p)).length, n);
});

test("Filter auf Französisch: Beschriftung übersetzt, Namen bleiben", { skip: !EQ.owner && "keine Geräte mit Besitz-Eintrag" }, async () => {
  const p = await env.person(null, { language: "fr" });
  await p.open("/equipment/?owner=" + encodeURIComponent(EQ.owner.key));
  await p.page.waitFor((re) => new RegExp(re).test((document.querySelector(".equipment-filter-status") || {}).textContent || ""), ["Équipement de " + reEsc(EQ.owner.label)]);
  assert.match(await p.page.text("[data-equipment-filter]"), /Appartient à :/);
});
