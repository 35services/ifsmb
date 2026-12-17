// „💬 Frage oder Kommentar?“ (_includes/comment-button.html, assets/js/comment.js) against the real PHP endpoint
// (_server/comment/comment.php), started here with PHP's built-in server and a test config (mails → log file).
// Skipped without a `php` binary; the form tests also when the instance has no endpoint (`comments.endpoint` empty in
// _config.yml – then the dialog only offers the GitHub issue, which is still tested). The endpoint's own rules are tested by _server/comment/test_endpoint.php.
// Explained in COMMENTS.md.
"use strict";
const { test, before, after, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const net = require("node:net");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawn, spawnSync } = require("node:child_process");
const { startEnv, builtPages, ROOT, SITE, CONFIG } = require("./lib/helpers.js");

const PHP = process.env.PHP || "php";
const hasPhp = spawnSync(PHP, ["-v"]).status === 0;
// the form (and with it the PHP endpoint) is only built when _config.yml has comments.endpoint
const FORM_SKIP = !hasPhp ? "kein php" : !CONFIG.commentsEndpoint ? "kein Kommentar-Endpunkt (comments.endpoint in _config.yml leer)" : false;

let env, php, dir, endpoint, siteOrigin;

function freePort() {
  return new Promise((ok, fail) => {
    const s = net.createServer().listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => ok(port)); });
    s.on("error", fail);
  });
}

// a page of the built site (preferably a project) whose comment dialog matches → its path, or null
function findCommentPage(ok) {
  for (const p of [...builtPages("projects"), ...builtPages()]) {
    const html = fs.readFileSync(p.file, "utf8");
    if (html.includes('id="comment"') && ok(html)) return p.url;
  }
  return null;
}
// … with the form and Microdata
const pageWithComments = () => findCommentPage((html) => html.includes('class="comment-form"') && html.includes('class="microdata"'));
const COMMENT_PAGE = findCommentPage(() => true);

before(async () => {
  if (!COMMENT_PAGE) return;
  env = await startEnv();
  if (FORM_SKIP) return;
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "ifsmb-comment-"));
  fs.copyFileSync(path.join(ROOT, "_server/comment/comment.php"), path.join(dir, "index.php"));
  // test config, written by PHP itself (var_export) from JSON
  // allowed: the test server (Origin header) and the site's own address (absolute page addresses in the build)
  const html = fs.readFileSync(path.join(SITE, pageWithComments(), "index.html"), "utf8");
  siteOrigin = new URL(html.match(/name="page" value="([^"]+)"/)[1]).origin;
  const config = JSON.stringify({
    to: "empfang@example.org", from: "website@example.org", allowed_origins: [env.siteUrl, siteOrigin],
    secret: crypto.randomBytes(32).toString("hex"), difficulty: 12, min_seconds: 1, transport: "log"
  });
  const php_config = spawnSync(PHP, ["-r", 'echo "<?php return " . var_export(json_decode(getenv("CONFIG"), true), true) . ";\\n";'],
    { env: Object.assign({}, process.env, { CONFIG: config }), encoding: "utf8" });
  fs.writeFileSync(path.join(dir, "config.php"), php_config.stdout);
  const port = await freePort();
  endpoint = "http://127.0.0.1:" + port + "/";
  php = spawn(PHP, ["-S", "127.0.0.1:" + port, "-t", dir], { stdio: "ignore" });
  for (let i = 0; i < 50; i++) {
    try { await fetch(endpoint + "config.php"); break; } catch (e) { await new Promise((r) => setTimeout(r, 100)); }
  }
});
after(async () => {
  if (php) php.kill();
  if (dir) fs.rmSync(dir, { recursive: true, force: true });
  if (env) await env.close();
});
afterEach(async (t) => { if (env) { if (!t.passed) env.logs().forEach((l) => console.log(l)); await env.closePeople(); } });

// opens the page, points the form at `action` and opens the dialog → the person
async function openDialog(url, action) {
  const alice = await env.person(null);
  await alice.open(url);
  await alice.page.evaluate((a) => document.querySelector("form.comment-form").setAttribute("action", a), action);
  await alice.page.click("a.comment-open");
  await alice.page.waitFor(() => document.getElementById("comment").open && !document.querySelector(".comment-form-part").hidden, [],
    { message: "Fenster mit Formular nicht offen" });
  return alice;
}

test("💬 Formular: absenden → Danke-Hinweis, Mail mit Seite, uuid und Microdata", { skip: FORM_SKIP }, async () => {
  const url = pageWithComments();
  assert.ok(url, "eine Projektseite mit Kommentar-Formular");
  const alice = await openDialog(url, endpoint);
  const uuid = await alice.page.evaluate(() => document.body.dataset.uuid);
  await alice.page.fill("form.comment-form input[name=name]", "E2E-Test");
  await alice.page.fill("form.comment-form input[name=email]", "antwort@example.org");
  await alice.page.fill("form.comment-form textarea[name=message]", "Hallo aus dem E2E-Test – äöü „x“");
  await alice.page.click("form.comment-form button[type=submit]");
  await alice.page.waitFor(() => !document.querySelector(".comment-thanks").hidden || !document.querySelector(".comment-error").hidden, [],
    { timeout: 30000, message: "weder Danke noch Fehler" });
  assert.equal(await alice.page.evaluate(() => document.querySelector(".comment-error").hidden), true, "kein Fehler");
  assert.equal(await alice.page.evaluate(() => document.querySelector(".comment-form-part").hidden), true, "Formular nach dem Senden ausgeblendet");

  const log = fs.readFileSync(path.join(dir, "data/mail.log"), "utf8");
  assert.match(log, /Reply-To: antwort@example\.org/);
  assert.ok(log.includes("Seite: " + siteOrigin + url), "Adresse der Seite");
  assert.ok(log.includes("Kennung (uuid): " + uuid), "uuid der Seite");
  assert.ok(log.includes("Hallo aus dem E2E-Test – äöü „x“"), "Nachricht mit Umlauten");
  const md = JSON.parse(log.split("-- Microdata --\n")[1].trim());
  assert.equal(md.properties.identifier, uuid, "Microdata mit der uuid");
  assert.match(md.type, /^https:\/\/schema\.org\//);
});

test("💬 Öffentlicher Kommentar: mit Zustimmung senden → Link aus der Mail freigeben → steht im Fenster", { skip: FORM_SKIP }, async () => {
  const url = pageWithComments();
  const logFile = path.join(dir, "data/mail.log");
  fs.rmSync(logFile, { force: true });
  let alice = await openDialog(url, endpoint);
  const uuid = await alice.page.evaluate(() => document.body.dataset.uuid);
  await alice.page.fill("form.comment-form input[name=name]", "Robin");
  await alice.page.fill("form.comment-form textarea[name=message]", "Bitte veröffentlichen!\nZweite Zeile <i>ohne HTML</i>");
  await alice.page.click("form.comment-form input[name=publish]");
  await alice.page.click("form.comment-form button[type=submit]");
  await alice.page.waitFor(() => !document.querySelector(".comment-thanks-pending").hidden || !document.querySelector(".comment-error").hidden, [],
    { timeout: 30000, message: "weder Danke noch Fehler" });
  assert.equal(await alice.page.evaluate(() => document.querySelector(".comment-thanks-pending").hidden), false, "Hinweis „erscheint nach Freigabe“");
  assert.equal(await alice.page.evaluate(() => document.querySelector(".comment-list").hidden), true, "noch nicht freigegeben → keine Liste");

  const log = fs.readFileSync(logFile, "utf8");
  assert.match(log, /Darf veröffentlicht werden: ja/);
  const approve = log.match(/Freigeben: (\S+)/)[1];
  // the link from the mail: GET only shows a button, POST approves
  assert.match(await (await fetch(approve)).text(), /<button>Freigeben<\/button>/);
  assert.match(await (await fetch(approve, { method: "POST" })).text(), /Freigegeben ✓/);

  await env.closePeople();
  alice = await openDialog(url, endpoint);
  await alice.page.waitFor(() => !document.querySelector(".comment-list").hidden, [], { message: "Liste nach dem Öffnen nicht geladen" });
  const shown = await alice.page.evaluate(() => [...document.querySelectorAll(".comment-item")].map((li) => ({
    who: li.querySelector("strong").textContent, text: li.querySelector(".comment-text").innerHTML, n: document.querySelector(".comment-list-n").textContent })));
  assert.equal(shown.length, 1);
  assert.equal(shown[0].who, "Robin");
  assert.equal(shown[0].text, "Bitte veröffentlichen!<br>Zweite Zeile &lt;i&gt;ohne HTML&lt;/i&gt;", "Zeilenumbruch, HTML nur als Text");
  assert.equal(shown[0].n, "1");
  // the count at the top of the page is filled from the same answer
  assert.equal(await alice.page.evaluate(() => document.querySelector(".comment-count").hidden), false, "Zahl oben sichtbar");
  assert.match(await alice.page.text(".comment-count a"), /1/);
});

test("💬 Version: Endpunkt = Stand der Website → still; abweichend → Markierung „outdated“", { skip: FORM_SKIP }, async () => {
  let alice = await openDialog(pageWithComments(), endpoint);
  await alice.page.waitFor(() => document.querySelector("form.comment-form").dataset.version, [], { message: "keine erwartete Version am Formular" });
  await new Promise((r) => setTimeout(r, 800));
  assert.equal(await alice.page.evaluate(() => document.documentElement.getAttribute("data-comment-endpoint")), null, "gleiche Version → keine Markierung");
  await env.closePeople();
  alice = await env.person(null);
  await alice.open(pageWithComments());
  await alice.page.evaluate((a) => { const f = document.querySelector("form.comment-form"); f.setAttribute("data-version", "000000000000"); f.setAttribute("action", a); }, endpoint);
  await alice.page.click("a.comment-open");
  await alice.page.waitFor(() => document.documentElement.getAttribute("data-comment-endpoint") === "outdated", [], { message: "keine Warnung bei anderer Version" });
});

test("💬 Formular: Endpunkt nicht erreichbar → Fehlerhinweis, Formular bleibt", { skip: FORM_SKIP }, async () => {
  const alice = await openDialog(pageWithComments(), "http://127.0.0.1:9/");
  await alice.page.fill("form.comment-form textarea[name=message]", "Geht nicht an.");
  await alice.page.click("form.comment-form button[type=submit]");
  await alice.page.waitFor(() => !document.querySelector(".comment-error").hidden, [], { timeout: 15000, message: "kein Fehlerhinweis" });
  assert.match(await alice.page.text(".comment-error"), /nicht geklappt/);
  assert.equal(await alice.page.evaluate(() => document.querySelector(".comment-form-part").hidden), false);
  assert.equal(await alice.page.evaluate(() => document.querySelector("form.comment-form textarea").value), "Geht nicht an.", "Text bleibt stehen");
});

test("💬 GitHub-Weg: Issue-Link mit Adresse und uuid; keine Box auf Übersichtsseiten", { skip: !COMMENT_PAGE && "keine Seite mit 💬" }, async () => {
  const url = COMMENT_PAGE;
  const alice = await env.person(null);
  await alice.open(url);
  const { href, uuid } = await alice.page.evaluate(() => ({ href: document.querySelector("#comment .cal-subscribe a").href, uuid: document.body.dataset.uuid }));
  const u = new URL(href);
  assert.match(u.pathname, /\/issues\/new$/);
  assert.ok(u.searchParams.get("body").includes(uuid), "uuid im Issue-Text");
  await alice.open("/news/");
  assert.equal(await alice.page.evaluate(() => !!document.getElementById("comment")), false, "Übersicht ohne Kommentar-Fenster");
});
