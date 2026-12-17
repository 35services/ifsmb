// Tests for the slogan line format (assets/js/slogan-format.js) and its Ruby twin (_plugins/slogan_format.rb):
// **bold**, [text](url) with safe addresses only, and the same result in both for every slogan in _data/slogans.yml.
//   node --test _scripts/test_slogan_format.js   (needs Ruby with the bundle for the comparison)
"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const path = require("node:path");
const SF = require("../assets/js/slogan-format.js");

const ROOT = path.join(__dirname, "..");
const text = (cells) => cells.map((c) => c.ch).join("");

test("**fett** wird hervorgehoben, Zeichen ohne Sternchen", () => {
  const c = SF.cells("Wir bauen **Makespaces**.");
  assert.equal(text(c), "Wir bauen Makespaces.");
  assert.equal(c.filter((x) => x.hl).map((x) => x.ch).join(""), "Makespaces");
});

test("[Text](url) wird ein Link – auch fett im Link und mit Text danach", () => {
  const c = SF.cells('**all in**" [Kloppo](https://www.instagram.com/reels/DWRwLv7jAge/) sagt das');
  assert.equal(text(c), 'all in" Kloppo sagt das');
  assert.equal(c.filter((x) => x.href).map((x) => x.ch).join(""), "Kloppo");
  assert.equal(c.find((x) => x.href).href, "https://www.instagram.com/reels/DWRwLv7jAge/");
  const b = SF.cells("[**fett**](/news/)");
  assert.ok(b.every((x) => x.hl && x.href === "/news/"));
});

test("unsichere Adressen bleiben Text ohne Link", () => {
  for (const url of ["javascript:alert(1)", "data:text/html,x", "mailto:a", "//evil.example/"]) {
    const c = SF.cells("[klick](" + url + ")");
    assert.match(text(c), /^klick/); // "alert(1)" ends the link syntax early – no link either way
    assert.ok(c.every((x) => x.href === null), url);
  }
});

test("plain() zählt nur sichtbare Zeichen", () => {
  assert.equal(SF.plain("**a** [bc](https://x.example/) d"), "a bc d");
});

test("Ruby (slogan_line) = JavaScript für alle Slogans in _data/slogans.yml", () => {
  const ruby = `
    require "liquid"; require "yaml"; require "json"
    require_relative "_plugins/slogan_format"
    lines = YAML.load_file("_data/slogans.yml").flat_map { |s| s["text"].to_s.strip.split("\\n").map(&:strip) }
    lines += ['x [**fett**](/news/) y', '[böse](javascript:alert(1))', '[fremd](//evil.example/)', 'a <b> & "c"']
    puts JSON.generate(lines.map { |l| [l, SloganFormat.cells(l)] })`;
  const out = JSON.parse(execFileSync("bundle", ["exec", "ruby", "-e", ruby], { cwd: ROOT, encoding: "utf8" }));
  // 4 fixed test lines above + at least one slogan line (an instance may have only one slogan)
  assert.ok(out.length > 4, "keine Zeilen aus _data/slogans.yml gelesen");
  for (const [line, rubyCells] of out) {
    assert.deepEqual(SF.cells(line).map((c) => [c.ch, c.hl, c.href]), rubyCells, line);
  }
});
