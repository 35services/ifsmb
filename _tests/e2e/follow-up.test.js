// Follow-up ("Wiedervorlage", #425): the ✏️ form asks "another follow-up or done?" for entries with follow_up, a due
// one must be answered before saving; the ➕ form has the plain field; /wiedervorlage/ lists and filters.
// No page of the site has follow_up yet – the tests add it to the loaded source (/source/<path>) in the browser.
"use strict";
const { test, before, after, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const { startEnv, editPage } = require("./lib/helpers.js");

let env;
before(async () => { env = await startEnv(); });
after(() => env.close());
beforeEach(() => env.reset());
afterEach(async (t) => { if (!t.passed) env.logs().forEach((l) => console.log(l)); await env.closePeople(); });

const pad = (n) => String(n).padStart(2, "0");
function day(offset, months = 0) {
  const d = new Date(); d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + offset); d.setMonth(d.getMonth() + months);
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}
// open a post and let its source carry follow_up: <date> (inserted after the first "---")
async function openWithFollowUp(person, date) {
  const post = editPage("beitrag");
  await person.open(post.url);
  await person.page.evaluate((d) => {
    const orig = window.fetch;
    window.fetch = (url, o) => orig(url, o).then((r) => (!String(url).includes("/source/") ? r : r.text().then((t) =>
      new Response(t.replace(/^---\n/, "---\nfollow_up: " + d + "\n"), { status: r.status, headers: { "content-type": "text/plain" } }))));
  }, date);
  await person.openEdit();
}
const box = (person) => person.page.evaluate(() => {
  const b = document.querySelector("#neu-dialog [data-follow-up]");
  return b && { text: b.textContent, due: b.classList.contains("form-follow-up-due"), first: b === b.parentElement.firstElementChild };
});

test("📅 ✏️ Fällige Wiedervorlage: Frage oben, Speichern erst nach Antwort, „Erledigt“ entfernt das Feld", async () => {
  const alice = await env.person(null);
  await openWithFollowUp(alice, day(-3));
  const b = await box(alice);
  assert.ok(b, "Frage-Box fehlt");
  assert.ok(b.first, "Frage-Box steht nicht oben im Formular");
  assert.ok(b.due, "fällige Wiedervorlage nicht hervorgehoben");
  assert.match(b.text, /seit 3 Tagen überfällig/);
  assert.match(b.text, /weitere Wiedervorlage/);
  // the plain field is not shown twice under "Weitere Felder"
  assert.equal(await alice.page.evaluate(() => document.querySelectorAll('#neu-dialog [name="follow_up"]').length), 1);

  // something else changed (the save button is disabled while nothing changed) → saving asks for the follow-up first
  await alice.fill({ title: "Titel geändert" });
  await alice.submit();
  await alice.waitStatus(/Wiedervorlage ist fällig/);

  await alice.page.click('#neu-dialog [data-follow-up-choice="done"]');
  assert.match(await alice.page.text("#neu-dialog [data-follow-up-status]"), /Erledigt/);
  assert.doesNotMatch(await alice.preview(), /follow_up:/, "Erledigt: follow_up bleibt in der Datei");
  await alice.submit();
  assert.doesNotMatch(await alice.status(), /Wiedervorlage ist fällig/);
});

test("📅 ✏️ Wiedervorlage in der Zukunft: „+1 Woche“ setzt das Datum ab heute, eigenes Datum geht auch", async () => {
  const alice = await env.person(null);
  await openWithFollowUp(alice, day(10));
  const b = await box(alice);
  assert.ok(b && !b.due);
  assert.match(b.text, /in 10 Tagen fällig/);
  assert.equal(await alice.value("follow_up"), day(10));

  await alice.page.click('#neu-dialog [data-follow-up-choice="w"]');
  assert.equal(await alice.value("follow_up"), day(7));
  assert.match(await alice.preview(), new RegExp("follow_up: " + day(7)));
  assert.match(await alice.page.text("#neu-dialog [data-follow-up-status]"), /Nächste Wiedervorlage/);

  await alice.page.fill('#neu-dialog [name="follow_up"]', day(0, 2));
  assert.match(await alice.preview(), new RegExp("follow_up: " + day(0, 2)));
});

test("📅 ➕ Neuer Termin: Feld Wiedervorlage unter „Weitere Felder“, keine Frage", async () => {
  const alice = await env.person(null);
  await alice.openNew("/calendar/", "termin");
  assert.equal(await box(alice), null);
  assert.equal(await alice.page.evaluate(() => !!document.querySelector('#neu-dialog details [name="follow_up"]')), true);
  await alice.page.evaluate(() => { document.querySelector('#neu-dialog details').open = true; });
  await alice.fill({ follow_up: day(14) });
  assert.match(await alice.preview(), new RegExp("follow_up: " + day(14)));
});

test("📅 /wiedervorlage/: fällig/später markiert und gefiltert", async () => {
  const alice = await env.person(null);
  await alice.open("/wiedervorlage/");
  // the built site has no follow-ups: add three entries to the list like the page renders them, then run the script again
  const result = await alice.page.evaluate(async (dates) => {
    const list = document.querySelector("[data-follow-up-list]");
    const ol = document.createElement("ol"); ol.className = "follow-up-items";
    ol.innerHTML = dates.map((d, i) => '<li class="follow-up-item" data-follow-up-date="' + d[0] + '" data-follow-up-type="' + d[1] + '">'
      + '<span class="follow-up-date">' + d[0] + ' <span class="follow-up-when" data-follow-up-when></span></span>'
      + '<span class="follow-up-type badge">' + d[1] + '</span><a class="follow-up-title" href="/">Eintrag ' + i + "</a></li>").join("");
    list.insertBefore(ol, list.querySelector("[data-follow-up-empty]"));
    const s = document.createElement("script"); s.src = "/assets/js/follow-up.js?again";
    await new Promise((ok) => { s.onload = ok; document.body.appendChild(s); });
    const shown = () => [...ol.children].filter((li) => !li.hidden).map((li) => li.querySelector(".follow-up-title").textContent);
    const out = { all: shown(), when: [...ol.querySelectorAll("[data-follow-up-when]")].map((e) => e.textContent), overdue: ol.children[0].classList.contains("follow-up-overdue") };
    list.querySelector('[data-period="due"]').click(); out.due = shown();
    list.querySelector('[data-period="all"]').click();
    list.querySelector('[data-type="event"]').click(); out.events = shown();
    const q = list.querySelector("[data-follow-up-search]"); q.value = "Eintrag 2"; q.dispatchEvent(new Event("input", { bubbles: true }));
    out.search = shown();
    return out;
  }, [[day(-2), "post"], [day(0), "event"], [day(40), "event"]]);
  assert.deepEqual(result.all, ["Eintrag 0", "Eintrag 1", "Eintrag 2"]);
  assert.equal(result.overdue, true);
  assert.match(result.when[0], /seit 2 Tagen überfällig/);
  assert.match(result.when[1], /heute fällig/);
  assert.deepEqual(result.due, ["Eintrag 0", "Eintrag 1"]);
  assert.deepEqual(result.events, ["Eintrag 1", "Eintrag 2"]);
  assert.deepEqual(result.search, ["Eintrag 2"]);
});
