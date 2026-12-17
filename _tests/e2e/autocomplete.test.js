// Autocomplete of the chip fields (assets/js/formular.js): every match is listed – no cap at 10 (with a query) or
// 8 (tags on focus) any more. The list scrolls, starts with the number of matches, the keyboard reaches the last
// entry and scrolls it into view; Pagefind hits are loaded in batches of 10 (scrolling / "load more").
"use strict";
const { test, before, after, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const { startEnv, pageWithNewButton } = require("./lib/helpers.js");
// a challenge page – or, on an instance without challenges, another page with „➕ Herausforderung“ (e.g. a team profile)
const CHALLENGE_PAGE = pageWithNewButton("herausforderung");
const NO_CHALLENGE = !CHALLENGE_PAGE && "keine Seite mit ➕ Herausforderung";

let env;
before(async () => { env = await startEnv(); });
after(() => env.close());
beforeEach(() => env.reset());
afterEach(async (t) => { if (!t.passed) env.logs().forEach((l) => console.log(l)); await env.closePeople(); });

// marks the chip field whose label matches re with data-test-ac and returns its selector
async function field(person, re) {
  await person.page.evaluate((src) => {
    const f = [...document.querySelectorAll("#neu-dialog .form-chips-feld")].find((x) => new RegExp(src).test(x.querySelector("span").textContent));
    f.querySelector("input").setAttribute("data-test-ac", src);
  }, re.source);
  return '#neu-dialog [data-test-ac="' + re.source + '"]';
}
// state of the open list: values, counter text, selected value, whether the selected entry is visible in the list
function state(person, sel) {
  return person.page.evaluate((s) => {
    const list = document.querySelector(s).closest(".form-ac").querySelector(".form-ac-liste");
    const opts = [...list.querySelectorAll("[role=option]")];
    const active = list.querySelector('[aria-selected="true"]');
    const counter = list.querySelector(".form-ac-anzahl");
    let visible = false;
    if (active) {
      const a = active.getBoundingClientRect(), l = list.getBoundingClientRect(), c = counter ? counter.getBoundingClientRect() : { bottom: l.top };
      visible = a.top >= c.bottom - 1 && a.bottom <= l.bottom + 1;
    }
    return {
      hidden: list.hidden,
      values: opts.filter((o) => o.hasAttribute("data-wert")).map((o) => o.getAttribute("data-wert")),
      more: opts.filter((o) => o.hasAttribute("data-mehr")).map((o) => o.textContent)[0] || null,
      counter: counter ? counter.textContent : null,
      active: active ? (active.getAttribute("data-wert") || "MEHR") : null,
      activeIndex: opts.indexOf(active),
      visible, scrollTop: list.scrollTop, scrollable: list.scrollHeight > list.clientHeight
    };
  }, sel);
}
function key(person, sel, k, times = 1) {
  return person.page.evaluate((s, kk, n) => {
    const input = document.querySelector(s);
    for (let i = 0; i < n; i++) input.dispatchEvent(new KeyboardEvent("keydown", { key: kk, bubbles: true, cancelable: true }));
  }, sel, k, times);
}
function index(person) { return person.page.evaluate(() => fetch("/search/index.json").then((r) => r.json())); }

test("Stichworte: beim Fokus stehen alle Stichworte in der Liste, mit Anzahl", { skip: NO_CHALLENGE }, async () => {
  const page = CHALLENGE_PAGE;
  const alice = await env.person(null);
  await alice.openNew(page.url, "herausforderung");
  const sel = await field(alice, /Stichworte/);
  await alice.page.evaluate((s) => document.querySelector(s).focus(), sel);
  await alice.page.waitFor((s) => document.querySelector(s).closest(".form-ac").querySelectorAll("[role=option]").length > 0, [sel]);
  const st = await state(alice, sel);
  const chosen = await alice.page.evaluate(() => [...document.querySelectorAll("#neu-dialog .form-chips-feld")]
    .find((x) => /Stichworte/.test(x.textContent)).querySelectorAll(".form-chip").length);
  const tags = (await index(alice)).stichworte.map((t) => t.id);
  assert.ok(tags.length > 8, "zu wenige Stichworte für den Test: " + tags.length);
  assert.equal(st.values.length, tags.length - chosen);
  assert.equal(st.counter, st.values.length + " Treffer");
  assert.ok(st.scrollable, "Liste scrollt nicht");
});

test("Verknüpft: alle Treffer, Zähler stimmt, Tastatur erreicht den letzten und scrollt ihn ins Bild", { skip: NO_CHALLENGE }, async () => {
  const page = CHALLENGE_PAGE;
  const alice = await env.person(null);
  await alice.openNew(page.url, "herausforderung");
  const sel = await field(alice, /Verknüpft/);
  await alice.page.evaluate((s) => document.querySelector(s).focus(), sel);
  await alice.page.fill(sel, "/");
  await alice.page.waitFor((s) => document.querySelector(s).closest(".form-ac").querySelectorAll("[role=option]").length > 0, [sel]);
  const st = await state(alice, sel);
  // "/" matches every address ("/" alone is no address to add as free input)
  const expected = new Set((await index(alice)).seiten.map((s) => s.url));
  assert.ok(expected.size > 10, "zu wenige Seiten für den Test");
  assert.equal(st.values.length, expected.size, "alle Seiten sollten passen");
  assert.equal(st.counter, st.values.length + " Treffer");
  assert.equal(st.activeIndex, 0);
  assert.equal(st.scrollTop, 0);

  // ↓ to the very last entry: selected, scrolled into view (not hidden under the sticky counter)
  await key(alice, sel, "ArrowDown", st.values.length - 1);
  let s2 = await state(alice, sel);
  const last = st.values[st.values.length - 1];
  assert.equal(s2.active, last);
  assert.ok(s2.scrollTop > 0 && s2.visible, JSON.stringify({ scrollTop: s2.scrollTop, visible: s2.visible }));
  // ↓ once more wraps to the first, which is visible below the counter again
  await key(alice, sel, "ArrowDown");
  s2 = await state(alice, sel);
  assert.equal(s2.active, st.values[0]);
  assert.ok(s2.visible, "erster Eintrag verdeckt");
  // ↑ goes back to the last; Enter picks it
  await key(alice, sel, "ArrowUp");
  assert.equal((await state(alice, sel)).active, last);
  await key(alice, sel, "Enter");
  const chips = await alice.page.evaluate(() => [...document.querySelectorAll("#neu-dialog .form-chips-feld")]
    .find((x) => /Verknüpft/.test(x.textContent)).querySelectorAll(".form-chip").length);
  assert.equal(chips, 1);
  // Esc closes the list
  await alice.page.fill(sel, "/");
  await key(alice, sel, "Escape");
  assert.equal((await state(alice, sel)).hidden, true);
});

test("Volltext (Pagefind): Treffer kommen in Zehnerschritten – beim Scrollen und über „Mehr laden“", { skip: NO_CHALLENGE }, async () => {
  const page = CHALLENGE_PAGE;
  const alice = await env.person(null);
  await alice.open(page.url);
  // a fake Pagefind module with 25 hits; formular.js reads the configuration only once, when it first needs it
  await alice.page.evaluate(() => {
    const code = "export async function search(q) { return { results: Array.from({ length: 25 }, (_, i) => ({ data: async () => ({ url: '/fake/' + i + '/index.html', meta: { title: 'Volltext ' + q + ' ' + i } }) })) }; }";
    const cfg = document.getElementById("formular-daten");
    const c = JSON.parse(cfg.textContent);
    c.pagefind = "data:text/javascript," + encodeURIComponent(code);
    cfg.textContent = JSON.stringify(c);
  });
  await alice.openNew(null, "herausforderung");
  const sel = await field(alice, /Verknüpft/);
  await alice.page.evaluate((s) => document.querySelector(s).focus(), sel);
  await alice.page.fill(sel, "qqxyzzy");
  await alice.page.waitFor((s) => document.querySelector(s).closest(".form-ac").querySelectorAll("[data-wert]").length >= 10, [sel], { message: "keine Volltext-Treffer" });
  let st = await state(alice, sel);
  assert.equal(st.values.length, 10);
  assert.equal(st.counter, "10 Treffer");
  assert.equal(st.more, "Mehr aus der Volltextsuche laden (noch 15)");

  // scrolled to the end → next ten
  await alice.page.evaluate((s) => {
    const list = document.querySelector(s).closest(".form-ac").querySelector(".form-ac-liste");
    list.scrollTop = list.scrollHeight; list.dispatchEvent(new Event("scroll"));
  }, sel);
  await alice.page.waitFor((s) => document.querySelector(s).closest(".form-ac").querySelectorAll("[data-wert]").length >= 20, [sel], { message: "Scrollen lädt nicht nach" });
  st = await state(alice, sel);
  assert.equal(st.counter, "20 Treffer");
  assert.equal(st.more, "Mehr aus der Volltextsuche laden (noch 5)");

  // keyboard: ↑ from the first entry wraps to "load more" at the end – scrolled into view it loads the rest by itself
  // (otherwise Enter does); the selection moves on to the first new hit
  await key(alice, sel, "ArrowUp", st.activeIndex + 1);
  if ((await state(alice, sel)).active === "MEHR") await key(alice, sel, "Enter");
  await alice.page.waitFor((s) => document.querySelector(s).closest(".form-ac").querySelectorAll("[data-wert]").length >= 25, [sel], { message: "Mehr laden lädt nicht" });
  st = await state(alice, sel);
  assert.equal(st.values.length, 25);
  assert.equal(st.counter, "25 Treffer");
  assert.equal(st.more, null);
  assert.equal(st.active, "/fake/20/");
  assert.ok(st.visible);
});
