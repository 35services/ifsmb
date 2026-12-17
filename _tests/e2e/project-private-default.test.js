// New projects default to private: in the ➕ form "Persönlich" (personal) is ticked for projects, not for posts.
"use strict";
const { test, before, after, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const { startEnv } = require("./lib/helpers.js");

let env;
before(async () => { env = await startEnv(); });
after(() => env.close());
beforeEach(() => env.reset());
afterEach(async (t) => { if (!t.passed) env.logs().forEach((l) => console.log(l)); await env.closePeople(); });

const ticked = (person) => person.page.evaluate(() => {
  const e = document.querySelector('#neu-dialog [name="personal"]');
  return e ? e.checked : null;
});

test("➕ Neues Projekt ist standardmäßig persönlich", async () => {
  const alice = await env.person(null);
  await alice.openNew("/projects/", "projekt");
  assert.equal(await ticked(alice), true);
});

test("➕ Neuer Beitrag ist nicht standardmäßig persönlich", async () => {
  const alice = await env.person(null);
  await alice.openNew("/news/", "beitrag");
  assert.equal(await ticked(alice), false);
});
