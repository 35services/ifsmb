// Encrypted page: access link "<page>#a=<base64url password>" (🔗 Zugangslink) and comments on encrypted pages.
// Uses the demo post (password in its title).
"use strict";
const { test, before, after, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const { startEnv } = require("./lib/helpers.js");
const CP = require("../../assets/js/crypto-page.js");

const PAGE = "/news/2026/11/25/vertraulicher-bericht/";
const PASSWORD = "geheim123";

let env;
before(async () => { env = await startEnv(); });
after(() => env.close());
afterEach(async (t) => { if (!t.passed) env.logs().forEach((l) => console.log(l)); await env.closePeople(); });

const unlocked = () => { const v = document.querySelector(".encrypted-view"); return v && !v.hidden && /UPDATE 16\.12\.2026/.test(v.textContent); };

test("🔗 Kodierung: Base64url ohne Padding, Umlaute/Emoji, kaputte Werte → null", () => {
  assert.equal(CP.encodeLinkPassword(PASSWORD), "Z2VoZWltMTIz");
  for (const pw of ["geheim123", "pässwört 🔐", "a+b/c=d", "x"]) assert.equal(CP.passwordFromHash("#a=" + CP.encodeLinkPassword(pw)), pw);
  assert.equal(CP.passwordFromHash("#comment&a=" + CP.encodeLinkPassword("zwei")), "zwei");
  assert.equal(CP.passwordFromHash("#a=!!"), null);
  assert.equal(CP.passwordFromHash("#comment"), null);
  assert.match(CP.linkWithPassword("x", "https://example.org/seite/#alt"), /^https:\/\/example\.org\/seite\/#a=eA$/);
});

test("🔗 Zugangslink öffnet die Seite, verschwindet aus der Adresszeile; Knopf zeigt erst die Warnung, dann den Link", async () => {
  const p = await env.person(null);
  await p.page.goto(env.siteUrl + PAGE + "#a=" + CP.encodeLinkPassword(PASSWORD));
  await p.page.waitFor(unlocked, [], { timeout: 30000, message: "Seite nicht per Link entsperrt" });
  const state = await p.page.evaluate(() => ({
    hash: location.hash,
    note: !document.querySelector(".encrypted-link-note").hidden,
    img: (document.querySelector(".encrypted-content img") || {}).src || "",
    saved: Object.keys(localStorage).some((k) => k.indexOf("ifsmb-crypto:") === 0)
  }));
  assert.equal(state.hash, "", "Passwort bleibt in der Adresszeile");
  assert.ok(state.note, "Hinweis „Mit einem Zugangslink geöffnet“ fehlt");
  assert.match(state.img, /^blob:/, "verschlüsselter Anhang nicht entschlüsselt");
  assert.ok(state.saved, "Passwort nicht gemerkt");

  // share dialog: warning first, no link in the page yet
  await p.page.click(".encrypted-share-btn");
  const step = await p.page.evaluate(() => {
    const d = document.querySelector(".encrypted-share-dialog");
    return { open: d.open, step2: !d.querySelector(".encrypted-share-step2").hidden, url: d.querySelector(".encrypted-share-url").value, text: d.textContent };
  });
  assert.ok(step.open, "Fenster nicht offen");
  assert.ok(!step.step2 && step.url === "", "Link vor der Bestätigung sichtbar");
  assert.match(step.text, /ein bisschen unsicherer/);
  assert.match(step.text, /Base64/);
  await p.page.click(".encrypted-share-confirm");
  const url = await p.page.evaluate(() => document.querySelector(".encrypted-share-url").value);
  assert.equal(url, env.siteUrl + PAGE + "#a=Z2VoZWltMTIz");
  // closing forgets the link; reopening asks again
  await p.page.evaluate(() => document.querySelector(".encrypted-share-dialog").close());
  await p.page.click(".encrypted-share-btn");
  assert.ok(await p.page.evaluate(() => document.querySelector(".encrypted-share-step2").hidden && document.querySelector(".encrypted-share-url").value === ""));
  await p.page.evaluate(() => document.querySelector(".encrypted-share-dialog").close());

  // lock again → forgotten, dialog button gone with the view
  await p.page.click(".encrypted-lock-btn");
  assert.ok(await p.page.evaluate(() => !document.querySelector(".encrypted-prompt").hidden && !Object.keys(localStorage).some((k) => k.indexOf("ifsmb-crypto:") === 0)));
});

test("🔗 falsches Passwort im Zugangslink → gesperrt mit Hinweis, Adresse trotzdem bereinigt", async () => {
  const p = await env.person(null);
  await p.page.goto(env.siteUrl + PAGE + "#a=" + CP.encodeLinkPassword("falsch"));
  await p.page.waitFor(() => { const e = document.querySelector(".encrypted-error"); return e && !e.hidden; }, [], { timeout: 30000 });
  const s = await p.page.evaluate(() => ({ hash: location.hash, err: document.querySelector(".encrypted-error").textContent, locked: !document.querySelector(".encrypted-prompt").hidden }));
  assert.equal(s.hash, "");
  assert.ok(s.locked);
  assert.match(s.err, /Zugangslink passt nicht/);
});

test("💬 verschlüsselte Seite hat das Kommentar-Fenster mit Hinweis „Kommentar nicht verschlüsselt“", async () => {
  const p = await env.person(null);
  await p.page.goto(env.siteUrl + PAGE);
  const s = await p.page.evaluate(() => ({
    button: !!document.querySelector("a.comment-open"),
    note: (document.querySelector("#comment .comment-encrypted-note") || {}).textContent || ""
  }));
  assert.ok(s.button, "kein „💬 Frage oder Kommentar?“");
  assert.match(s.note, /dein Kommentar nicht/);
});

test("🔗 Zugangslink im schon offenen Tab (nur # ändert sich): entsperrt, # verschwindet, offenes Fenster schließt", async () => {
  const p = await env.person(null);
  await p.page.goto(env.siteUrl + PAGE);
  await p.page.waitFor(() => { const f = document.querySelector(".encrypted-prompt"); return f && !f.hidden; }, [], { timeout: 30000 });
  // locked page, link pasted into the same tab
  await p.page.evaluate((h) => { location.hash = h; }, "a=" + CP.encodeLinkPassword(PASSWORD));
  await p.page.waitFor(unlocked, [], { timeout: 30000, message: "nicht entsperrt nach hashchange" });
  await p.page.waitFor(() => location.hash === "", [], { message: "# bleibt in der Adresszeile" });
  // share dialog open, link clicked again (e.g. the one in the text)
  await p.page.click(".encrypted-share-btn");
  assert.ok(await p.page.evaluate(() => document.querySelector(".encrypted-share-dialog").open));
  await p.page.evaluate((h) => { location.hash = h; }, "a=" + CP.encodeLinkPassword(PASSWORD));
  await p.page.waitFor(() => location.hash === "" && !document.querySelector(".encrypted-share-dialog").open, [], { message: "Fenster bleibt offen oder # bleibt" });
  assert.ok(await p.page.evaluate(() => !document.querySelector(".encrypted-link-note").hidden));
});

test("🚫 no_access_link: true → kein Knopf, Link mit Passwort öffnet nicht, Hinweis; Seite nicht für Suchmaschinen", async () => {
  const fs = require("node:fs"), path = require("node:path");
  const { SITE } = require("./lib/helpers.js");
  const html = fs.readFileSync(path.join(SITE, PAGE, "index.html"), "utf8");
  assert.match(html, /<meta name="robots" content="noindex, nofollow, noarchive">/);
  // same page as with `no_access_link: true` (attribute on the container; button and dialog are left out by Liquid)
  const off = html.replace('<div class="encrypted-container" data-pagefind-ignore', '<div class="encrypted-container" data-pagefind-ignore data-no-access-link')
    .replace(/<button type="button" class="btn btn-ghost encrypted-share-btn"[^]*?<\/button>/, "")
    .replace(/<dialog class="abo-dialog encrypted-share-dialog"[^]*?<\/dialog>/, "");
  const dir = path.join(SITE, "__e2e-no-access-link");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "index.html"), off);
  try {
    const p = await env.person(null);
    await p.page.goto(env.siteUrl + "/__e2e-no-access-link/#a=" + CP.encodeLinkPassword(PASSWORD));
    await p.page.waitFor(() => { const e = document.querySelector(".encrypted-error"); return e && !e.hidden; }, [], { timeout: 30000 });
    const s = await p.page.evaluate(() => ({ hash: location.hash, err: document.querySelector(".encrypted-error").textContent, locked: !document.querySelector(".encrypted-prompt").hidden, btn: !!document.querySelector(".encrypted-share-btn") }));
    assert.equal(s.hash, "", "Passwort bleibt in der Adresszeile");
    assert.ok(s.locked, "Seite trotz no_access_link entsperrt");
    assert.match(s.err, /Zugangslinks ausgeschaltet/);
    assert.ok(!s.btn);
    // also not via a fragment change in the open tab
    await p.page.evaluate((h) => { location.hash = h; }, "a=" + CP.encodeLinkPassword(PASSWORD));
    await p.page.waitFor(() => location.hash === "");
    assert.ok(await p.page.evaluate(() => !document.querySelector(".encrypted-prompt").hidden));
    // typing the password still works
    await p.page.fill(".encrypted-password", PASSWORD);
    await p.page.click(".encrypted-form button[type=submit]");
    await p.page.waitFor(unlocked, [], { timeout: 30000 });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
