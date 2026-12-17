// Shared building blocks for the pop-up forms, without libraries. Used by
//   - assets/js/todos.js  (todo editor)
//   - assets/js/neu.js    ("➕ new" forms for posts, events, projects, equipment …)
// Contents: helpers, search index + autocomplete sources, people/avatars, chip field widget,
// dialog shell, YAML output and the "copy & open GitHub" step.
// Configuration: <script type="application/json" id="formular-daten"> from _includes/formular-config.html.
var Formular = (function () {
  "use strict";

  // ---------- helpers ----------
  // UI string (assets/js/i18n.js, _data/i18n/*.yml); German fallback where the page has no i18n.js (and in Node)
  function t(key, params, fallback) {
    return typeof window !== "undefined" && window.I18n ? window.I18n.t(key, params) : (fallback != null ? fallback : key);
  }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }
  function slugify(s, ersatz) {
    var r = norm(String(s || "").replace(/ß/g, "ss")).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");
    return r || (ersatz == null ? "" : ersatz);
  }
  function zwei(n) { return String(n).padStart(2, "0"); }
  function heute() { var d = new Date(); return d.getFullYear() + "-" + zwei(d.getMonth() + 1) + "-" + zwei(d.getDate()); }
  function datumDE(d) { var p = String(d || "").split("-"); return p.length === 3 ? p[2] + "." + p[1] + "." + p[0] : d; }
  // HTML → a detached element (parentNode null, so callers can test whether it is mounted yet)
  function el(html) { var t = document.createElement("template"); t.innerHTML = html.trim(); var n = t.content.firstElementChild; n.remove(); return n; }

  // ---------- configuration + search index ----------
  var CFG = null;
  function cfg() {
    if (!CFG) { var d = document.getElementById("formular-daten"); CFG = d ? JSON.parse(d.textContent) : {}; }
    return CFG;
  }

  // Index (/search/index.json, search/index.json): personen, projekte, stichworte, seiten, partner, kategorien. Loaded once, on demand.
  var INDEX = null, indexPromise = null;
  function I(key) { return (INDEX && INDEX[key]) || []; }
  function ladeIndex() {
    if (!indexPromise) {
      indexPromise = fetch(cfg().suchindex).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .catch(function () { return {}; })
        .then(function (j) {
          INDEX = j;
          personen(j.personen || []);
          // chip fields that are already on screen show names and links now instead of raw ids
          document.querySelectorAll(".form-chips-feld").forEach(function (f) { if (f.aktualisiere) f.aktualisiere(); });
          return j;
        });
    }
    return indexPromise;
  }
  var pagefind = null, pagefindVersucht = false;
  function ladePagefind() {
    if (pagefindVersucht || !cfg().pagefind) return Promise.resolve(pagefind);
    pagefindVersucht = true;
    return import(cfg().pagefind).then(function (m) { pagefind = m; return m; }).catch(function () { return null; });
  }

  // ---------- people ----------
  var PERSONEN = {}, REIHENFOLGE = [];
  // Register people { id, name, bild, url }; later calls only fill in missing fields.
  function personen(liste) {
    liste.forEach(function (p) {
      var alt = PERSONEN[p.id];
      if (!alt) { REIHENFOLGE.push(p.id); PERSONEN[p.id] = Object.assign({}, p); return; }
      Object.keys(p).forEach(function (k) { if (!alt[k] && p[k]) alt[k] = p[k]; });
    });
  }
  function person(id) { return PERSONEN[id] || { id: id, name: id, bild: "" }; }
  function initialen(name) { return String(name || "?").split(/[\s-]+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0].toUpperCase(); }).join(""); }
  function avatar(id, cls) {
    var p = person(id);
    return p.bild
      ? '<img class="person-avatar ' + (cls || "") + '" src="' + esc(p.bild) + '" alt="" title="' + esc(p.name) + '" width="24" height="24" loading="lazy">'
      : '<span class="person-avatar person-avatar-text ' + (cls || "") + '" title="' + esc(p.name) + '" aria-hidden="true">' + esc(initialen(p.name)) + "</span>";
  }

  // ---------- autocomplete sources ----------
  // treffer(nq, text) → [{ wert, name, typ, person }]; beschreibe(wert) → { name, url, person }.
  // Optional: neu(text) → entry for free input (new tag, address), neuZuerst, leer = true: an empty query (focus)
  // already lists every entry, pagefind = Pagefind full-text search as extra source.
  // There is no cap on the number of hits: the list scrolls and shows how many there are (#autocomplete-all).
  function passt(nq) { var a = Array.prototype.slice.call(arguments, 1); return !nq || a.some(function (s) { return norm(s).indexOf(nq) >= 0; }); }
  function finde(liste, key, wert) { return liste.filter(function (x) { return x[key] === wert; })[0]; }
  var QUELLEN = {
    personen: {
      leer: true,
      treffer: function (nq) {
        return REIHENFOLGE.map(person).filter(function (p) { return passt(nq, p.name, p.id); })
          .map(function (p) { return { wert: p.id, name: p.name, person: p.id }; });
      },
      beschreibe: function (v) { var p = person(v); return { name: p.name, url: p.url, person: v }; }
    },
    projekte: {
      leer: true,
      treffer: function (nq) {
        return I("projekte").filter(function (p) { return passt(nq, p.name, p.id); })
          .map(function (p) { return { wert: p.id, name: p.name, typ: p.status === "abgeschlossen" ? "Archiv" : "Projekt" }; });
      },
      beschreibe: function (v) { var p = finde(I("projekte"), "id", v); return { name: p ? p.name : v, url: p && p.url }; }
    },
    stichworte: {
      leer: true,
      treffer: function (nq) {
        return I("stichworte").filter(function (s) { return passt(nq, s.name, s.id); }).map(function (s) { return { wert: s.id, name: s.name, typ: s.id }; });
      },
      neu: function (text) { var s = slugify(text); return s && { wert: s, name: "Neues Stichwort „" + s + "“", typ: "neu" }; },
      beschreibe: function (v) { var s = finde(I("stichworte"), "id", v); return { name: s ? s.name : v }; }
    },
    seiten: {
      leer: false,
      pagefind: true,
      neuZuerst: true,
      treffer: function (nq) {
        return nq ? I("seiten").filter(function (s) { return passt(nq, s.name, s.url); })
          .map(function (s) { return { wert: s.url, name: s.name, typ: s.typ + (s.datum ? " · " + datumDE(s.datum) : "") }; }) : [];
      },
      neu: function (text) { return /^(\/|https?:\/\/)\S+$/.test(text) && { wert: text, name: text, typ: "Adresse" }; },
      beschreibe: function (v) { var s = finde(I("seiten"), "url", v); return { name: s ? s.name : v, url: /^(\/|https?:)/.test(v) ? v : null }; }
    },
    partner: {
      leer: true,
      treffer: function (nq) { return I("partner").filter(function (p) { return passt(nq, p.name); }).map(function (p) { return { wert: p.name, name: p.name, typ: "Partner" }; }); },
      beschreibe: function (v) { var p = finde(I("partner"), "name", v); return { name: v, url: p && p.url }; }
    }
  };

  // ---------- chip field ----------
  // A list of values (people, projects, tags, pages …) with autocomplete. Returns the element; element.aktualisiere()
  // redraws the chips. o = { label, quelle (key of QUELLEN or own source), werte() → array, setze(array),
  // placeholder, hilfe, einzeln (at most one value), ausser() → values not to offer, gewaehlt(wert) after a pick }
  var zaehler = 0;
  function chipFeld(o) {
    var q = typeof o.quelle === "string" ? QUELLEN[o.quelle] : o.quelle;
    var id = "fc" + (++zaehler);
    var feld = el('<div class="form-feld form-chips-feld"><span id="' + id + '-l">' + esc(o.label) + "</span>"
      + '<div class="form-chips"><ul class="form-chip-liste"></ul><div class="form-ac">'
      + '<input type="text" class="form-ac-input" aria-labelledby="' + id + '-l" placeholder="' + esc(o.placeholder || t("form.search", null, "Suchen …")) + '"'
      + ' role="combobox" aria-expanded="false" aria-autocomplete="list" aria-controls="' + id + '-a">'
      + '<ul class="form-ac-liste" id="' + id + '-a" role="listbox" hidden></ul></div></div>'
      + (o.hilfe ? '<small class="form-hilfe">' + esc(o.hilfe) + "</small>" : "") + "</div>");
    var chips = feld.querySelector(".form-chip-liste"), input = feld.querySelector("input"), liste = feld.querySelector(".form-ac-liste");
    var timer = null;
    function werte() { return (o.werte() || []).slice(); }

    function aktualisiere() {
      var w = werte();
      chips.innerHTML = w.map(function (v, i) {
        var info = q.beschreibe(v);
        return '<li class="form-chip' + (info.person ? " form-chip-person" : "") + '">' + (info.person ? avatar(info.person) : "")
          + (info.url ? '<a href="' + esc(info.url) + '" target="_blank" rel="noopener">' + esc(info.name) + "</a>" : "<span>" + esc(info.name) + "</span>")
          + '<button type="button" data-i="' + i + '" aria-label="' + esc(t("form.remove", { name: info.name }, info.name + " entfernen")) + '">✕</button></li>';
      }).join("");
      input.hidden = !!o.einzeln && w.length > 0;
    }
    function zu() { liste.hidden = true; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); }
    // Pagefind hits of the current text: all results come at once, their data() is loaded in batches of PF_BATCH
    // (next batch: scrolling to the end of the list, or the "load more" entry with click/Enter).
    var pf = { text: null, results: [], daten: [], laedt: false };
    function pfTreffer() {
      return pf.text === input.value.trim() ? pf.daten.map(function (d) { return { wert: d.url.replace(/index\.html$/, ""), name: (d.meta && d.meta.title) || d.url, typ: "Suche" }; }) : [];
    }
    function pfRest() { return pf.text === input.value.trim() ? pf.results.length - pf.daten.length : 0; }
    // All matches, no cap: the list scrolls (max-height in style.css) and starts with the number of matches.
    // halte = {} keeps the selection and the scroll position across a redraw, { wert } selects that entry.
    function zeige(halte) {
      var text = input.value.trim(), nq = norm(text), schon = werte().concat(o.ausser ? o.ausser() : []);
      var r = nq || q.leer ? rangiere(q.treffer(nq, text), nq) : [];
      var neu = text && q.neu && q.neu(text);
      if (neu && !r.some(function (x) { return x.wert === neu.wert; })) r[q.neuZuerst ? "unshift" : "push"](neu);
      pfTreffer().forEach(function (x) { if (!r.some(function (y) { return y.wert === x.wert; })) r.push(x); });
      r = r.filter(function (x) { return schon.indexOf(x.wert) < 0; });
      var rest = pfRest(), alt = halte && liste.querySelector('[aria-selected="true"]'), oben = liste.scrollTop;
      var wahl = halte && halte.wert != null ? halte.wert : alt && alt.getAttribute("data-wert");
      var aktiv = halte ? Math.max(0, r.findIndex(function (x) { return x.wert === wahl; })) : 0;
      if (halte && halte.wert == null && alt && alt.hasAttribute("data-mehr")) aktiv = rest > 0 ? r.length : r.length - 1;
      // one string, one innerHTML: fast enough for hundreds of entries (no DOM work per item)
      var html = r.map(function (x, i) {
        return '<li role="option" id="' + id + "-" + i + '" data-wert="' + esc(x.wert) + '"' + (i === aktiv ? ' aria-selected="true"' : "") + ">"
          + (x.person ? avatar(x.person) : "") + '<span class="form-ac-name">' + esc(x.name) + "</span>"
          + (x.typ ? '<span class="form-ac-typ">' + esc(x.typ) + "</span>" : "") + "</li>";
      }).join("");
      if (rest > 0) {
        html += '<li role="option" class="form-ac-mehr" id="' + id + '-mehr" data-mehr' + (aktiv === r.length ? ' aria-selected="true"' : "") + ">"
          + esc(t("form.ac_more", { n: rest }, "Mehr aus der Volltextsuche laden (noch " + rest + ")")) + "</li>";
      }
      if (html) {
        html = '<li class="form-ac-anzahl" role="presentation">' + esc(t("form.ac_count", { n: r.length }, r.length + " Treffer")) + "</li>" + html;
      } else if (!INDEX) html = '<li class="muted small">' + esc(t("form.index_loading", null, "Suchindex lädt …")) + "</li>";
      liste.innerHTML = html;
      liste.hidden = !html;
      input.setAttribute("aria-expanded", liste.hidden ? "false" : "true");
      var sel = liste.querySelector('[aria-selected="true"]');
      if (sel) input.setAttribute("aria-activedescendant", sel.id); else input.removeAttribute("aria-activedescendant");
      if (!halte) liste.scrollTop = 0;
      else { liste.scrollTop = oben; if (sel && halte.wert != null) sel.scrollIntoView({ block: "nearest" }); }
    }
    // best matches first: exact name, name (or value) starts with the query, a word starts with it, the rest –
    // each group in the source's own order (stable sort)
    function rangiere(r, nq) {
      if (!nq) return r;
      var wort = new RegExp("(^|[^a-z0-9])" + nq.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
      function rang(x) {
        var n = norm(x.name), w = norm(x.wert);
        if (n === nq || w === nq) return 0;
        if (n.indexOf(nq) === 0 || w.indexOf(nq) === 0) return 1;
        return wort.test(n) ? 2 : 3;
      }
      return r.map(function (x, i) { return { x: x, r: rang(x), i: i }; })
        .sort(function (a, b) { return a.r - b.r || a.i - b.i; }).map(function (e) { return e.x; });
    }
    function waehle(wert) {
      if (!wert) return;
      o.setze(o.einzeln ? [wert] : werte().concat([wert]));
      input.value = "";
      zu(); aktualisiere();
      if (o.gewaehlt) o.gewaehlt(wert);
      (input.hidden ? chips.querySelector("button") : input).focus();
    }
    function entferne(i) {
      var w = werte(); w.splice(i, 1); o.setze(w); aktualisiere();
    }
    var PF_BATCH = 10;
    function sucheVoll() {
      clearTimeout(timer);
      var text = input.value.trim();
      if (!q.pagefind || text.length < 3) return;
      timer = setTimeout(function () {
        ladePagefind().then(function (m) { return m && m.search(text); }).then(function (s) {
          if (!s || input.value.trim() !== text) return;
          pf = { text: text, results: s.results || [], daten: [], laedt: false };
          return ladeMehr();
        }).catch(function () {});
      }, 250);
    }
    // loads the next PF_BATCH Pagefind hits (data() is one request each); waehleNeu: the selection moves to the
    // first new hit (keyboard on "load more")
    function ladeMehr(waehleNeu) {
      var text = pf.text;
      if (pf.laedt || text !== input.value.trim() || pf.daten.length >= pf.results.length) return Promise.resolve();
      pf.laedt = true;
      var vorher = pfTreffer().map(function (x) { return x.wert; });
      return Promise.all(pf.results.slice(pf.daten.length, pf.daten.length + PF_BATCH).map(function (r) { return r.data(); }))
        .then(function (daten) {
          pf.laedt = false;
          if (pf.text !== text || input.value.trim() !== text) return;
          pf.daten = pf.daten.concat(daten);
          if (document.activeElement !== input && liste.hidden) return;
          var liste0 = liste.querySelectorAll("[role=option][data-wert]");
          // "load more" selected (keyboard went there and the list scrolled to it): go on with the first new hit
          if (liste.querySelector('[data-mehr][aria-selected="true"]')) waehleNeu = true;
          var erster = waehleNeu && pfTreffer().filter(function (x) {
            return vorher.indexOf(x.wert) < 0 && !Array.prototype.some.call(liste0, function (li) { return li.getAttribute("data-wert") === x.wert; });
          })[0];
          zeige(erster ? { wert: erster.wert } : {});
        }, function () { pf.laedt = false; });
    }
    // scrolled to the end of the list → next batch of full-text hits
    liste.addEventListener("scroll", function () {
      if (pfRest() > 0 && liste.scrollTop + liste.clientHeight >= liste.scrollHeight - 40) ladeMehr();
    });

    input.addEventListener("focus", function () { ladeIndex().then(function () { if (document.activeElement === input) zeige(); }); });
    input.addEventListener("blur", function () { setTimeout(function () { if (!feld.contains(document.activeElement)) zu(); }, 150); });
    input.addEventListener("input", function () { zeige(); sucheVoll(); });
    input.addEventListener("keydown", function (e) {
      var opts = Array.prototype.slice.call(liste.querySelectorAll("[role=option]"));
      var i = opts.findIndex(function (x) { return x.getAttribute("aria-selected") === "true"; });
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (!opts.length) return;
        e.preventDefault();
        if (i >= 0) opts[i].removeAttribute("aria-selected");
        i = (i + (e.key === "ArrowDown" ? 1 : -1) + opts.length) % opts.length;
        opts[i].setAttribute("aria-selected", "true");
        input.setAttribute("aria-activedescendant", opts[i].id);
        opts[i].scrollIntoView({ block: "nearest" });
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (!liste.hidden && i >= 0) {
          if (opts[i].hasAttribute("data-mehr")) ladeMehr(true); else waehle(opts[i].getAttribute("data-wert"));
        }
      } else if (e.key === "Escape" && !liste.hidden) {
        e.preventDefault(); e.stopPropagation(); zu();
      } else if (e.key === "Backspace" && !input.value && werte().length) {
        entferne(werte().length - 1);
      }
    });
    liste.addEventListener("mousedown", function (e) {
      var opt = e.target.closest("[role=option]");
      if (!opt) return;
      e.preventDefault();
      if (opt.hasAttribute("data-mehr")) ladeMehr(true); else waehle(opt.getAttribute("data-wert"));
    });
    chips.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-i]");
      if (!b) return;
      entferne(+b.getAttribute("data-i"));
      input.focus();
    });
    feld.aktualisiere = aktualisiere;
    aktualisiere();
    return feld;
  }

  // ---------- dialog ----------
  // <dialog> with a header (title, optional extra HTML, ✕), appended to <body>. Closes on ✕, on [data-schliessen]
  // and on a click on the backdrop (only if the click also started there, so selecting text never closes it).
  // Escape in an open autocomplete only closes the list.
  function dialog(o) {
    var d = el('<dialog class="form-dialog ' + (o.klasse || "") + '" id="' + o.id + '" aria-labelledby="' + o.id + '-titel">'
      + '<div class="form-dialog-kopf"><h2 id="' + o.id + '-titel">' + esc(o.titel || "") + "</h2>" + (o.kopf || "")
      + '<button type="button" class="btn btn-small btn-ghost" data-schliessen aria-label="' + esc(t("common.close", null, "Schließen")) + '">✕</button></div></dialog>');
    var start = null;
    d.addEventListener("pointerdown", function (e) { start = e.target; });
    d.addEventListener("click", function (e) {
      if ((e.target === d && start === d) || e.target.closest("[data-schliessen]")) d.close();
    });
    d.addEventListener("cancel", function (e) { if (d.querySelector('.form-ac-input[aria-expanded="true"]')) e.preventDefault(); });
    d.titel = function (t) { d.querySelector("h2").textContent = t; };
    document.body.appendChild(d);
    return d;
  }

  // ---------- YAML ----------
  var RESERVIERT = /^(true|false|null|yes|no|on|off|~|[-+]?\d[\d._:-]*)$/i;
  function yamlText(s) {
    s = String(s);
    if (s === "" || /^[\s\[\]{}#&*!|>'"%@`,?:-]/.test(s) || /: | #|:$|\s$/.test(s) || RESERVIERT.test(s) && !/^\d{4}-\d{2}-\d{2}/.test(s)) {
      return '"' + s.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
    }
    return s;
  }
  function yamlListe(a) {
    return "[" + a.map(function (x) { x = String(x); return /[,\[\]{}"'#]|: |^[\s&*!|>%@`?-]|\s$/.test(x) || RESERVIERT.test(x) ? '"' + x.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"' : x; }).join(", ") + "]";
  }
  function leer(v) { return v == null || v === "" || v === false || (Array.isArray(v) && !v.length); }
  // [[key, value], …] → YAML lines; empty values are left out, multi-line text becomes a block scalar.
  // external links (field type "links"): [{ title, url, category }] → block list, empty keys left out
  var LINK_KEYS = ["title", "url", "category"];
  function yamlLinkList(k, a) {
    var entries = a.filter(function (o) { return o && o.url; }).map(function (o) {
      return LINK_KEYS.filter(function (x) { return o[x] != null && o[x] !== ""; })
        .map(function (x, i) { return (i ? "    " : "  - ") + x + ": " + yamlText(o[x]); }).join("\n");
    });
    return entries.length ? k + ":\n" + entries.join("\n") : "";
  }
  function yaml(paare) {
    return paare.filter(function (p) { return !leer(p[1]); }).map(function (p) {
      var k = p[0], v = p[1];
      if (Array.isArray(v) && v.length && v[0] !== null && typeof v[0] === "object") return yamlLinkList(k, v);
      if (Array.isArray(v)) return k + ": " + yamlListe(v);
      if (typeof v === "boolean" || typeof v === "number") return k + ": " + v;
      if (/\n/.test(v)) return k + ": |\n" + String(v).replace(/\s+$/, "").split("\n").map(function (z) { return z ? "  " + z : ""; }).join("\n");
      return k + ": " + yamlText(v);
    }).filter(function (line) { return line !== ""; }).join("\n");
  }
  // ---------- reading front matter (edit forms) ----------
  // Splits a file into front matter blocks and body, keeping every byte: joining the raw blocks with "\n" gives the
  // front matter back unchanged. A block is one top-level key with its following lines (indented lines, "- " list
  // items, blank lines) or a top-level comment. → { blocks: [{ key, raw }], rest } or null without front matter.
  // rest = everything after the closing "---" line, including its newline.
  function splitFile(text) {
    text = String(text).replace(/\r\n/g, "\n");
    if (!/^---\n/.test(text)) return null;
    var end = text.indexOf("\n---", 3);
    while (end >= 0 && !/^\n---(\n|$)/.test(text.slice(end, end + 5))) end = text.indexOf("\n---", end + 1);
    var emptyFrontMatter = /^---\n---(\n|$)/.test(text);
    if (end < 0 && !emptyFrontMatter) return null;
    var frontMatterText = emptyFrontMatter ? "" : text.slice(4, end), rest = emptyFrontMatter ? text.slice(3) : text.slice(end + 4);
    var blocks = [];
    if (frontMatterText !== "") frontMatterText.split("\n").forEach(function (line) {
      var m = line.match(/^([A-Za-z_][\w-]*)\s*:(\s|$)/);
      if (m) blocks.push({ key: m[1], lines: [line] });
      else if (/^#/.test(line) || !blocks.length) blocks.push({ key: null, lines: [line] });
      else blocks[blocks.length - 1].lines.push(line);
    });
    return { blocks: blocks.map(function (b) { return { key: b.key, raw: b.lines.join("\n") }; }), rest: rest };
  }
  // Inverse of splitFile: raw blocks + rest → file text
  function joinFile(blocks, rest) {
    var frontMatterText = blocks.join("\n");
    return "---\n" + (frontMatterText === "" ? "" : frontMatterText + "\n") + "---" + rest;
  }
  function stripComment(s) { return s.replace(/\s+#.*$/, ""); }
  function scalarValue(s) {
    s = s.trim();
    var m = s.match(/^"((?:[^"\\]|\\.)*)"\s*(#.*)?$/);
    if (m) return m[1].replace(/\\(["\\\/])/g, "$1").replace(/\\n/g, "\n").replace(/\\t/g, "\t");
    m = s.match(/^'((?:[^']|'')*)'\s*(#.*)?$/);
    if (m) return m[1].replace(/''/g, "'");
    if (/^["']/.test(s)) return undefined; // unclosed quote (multi-line) – too complex
    s = stripComment(s);
    if (/^(true|false)$/i.test(s)) return /^true$/i.test(s);
    if (/^(null|~)?$/i.test(s)) return "";
    if (/^[\[{&*!|>]/.test(s)) return undefined;
    return s;
  }
  function inlineList(s) {
    s = stripComment(s.trim());
    if (!/^\[.*\]$/.test(s)) return undefined;
    var inner = s.slice(1, -1), parts = [], current = "", quote = null;
    for (var i = 0; i < inner.length; i++) {
      var c = inner[i];
      if (quote) { current += c; if (c === quote && inner[i - 1] !== "\\") quote = null; }
      else if (c === '"' || c === "'") { quote = c; current += c; }
      else if (c === ",") { parts.push(current); current = ""; }
      else if (c === "[" || c === "{") return undefined;
      else current += c;
    }
    if (current.trim() !== "" || parts.length) parts.push(current);
    var r = parts.map(scalarValue);
    return r.some(function (x) { return x === undefined || typeof x === "boolean"; }) ? undefined : r.map(String);
  }
  // Value of a raw block from splitFile: string, boolean, array of strings, "" for empty, undefined if the value
  // is something the forms don't edit (objects, lists of objects, anchors …).
  function yamlValue(raw) {
    var lines = raw.split("\n"), head = lines[0].replace(/^[^:]*:\s?/, ""), following = lines.slice(1);
    var content = following.filter(function (l) { return l.trim() !== "" && !/^\s*#/.test(l); });
    var block = head.trim().match(/^([|>])([+-]?)\s*(#.*)?$/);
    if (block) {
      var indent = Math.min.apply(null, content.map(function (l) { return l.match(/^ */)[0].length; }).concat([Infinity]));
      var text = following.map(function (l) { return l.slice(Math.min(indent, l.length)); });
      while (text.length && text[text.length - 1] === "") text.pop();
      var s = block[1] === "|" ? text.join("\n") : text.join("\n").replace(/([^\n])\n(?=[^\n])/g, "$1 ");
      return block[2] === "-" ? s : s + "\n";
    }
    if (head.trim() === "" || /^#/.test(head.trim())) {
      if (!content.length) return "";
      if (content.every(function (l) { return /^\s*- /.test(l) || /^\s*-$/.test(l); })) {
        var r = content.map(function (l) { return scalarValue(l.replace(/^\s*-\s?/, "")); });
        return r.some(function (x) { return x === undefined || typeof x === "boolean" || /^[\w-]+:\s/.test(x); }) ? undefined : r.map(String);
      }
      return undefined; // mapping or list of objects
    }
    if (/^\s*\[/.test(head)) return content.length ? undefined : inlineList(head);
    if (content.length) {
      if (/^["']/.test(head.trim())) return undefined;
      return scalarValue([head].concat(content.map(function (l) { return l.trim(); })).join(" ")); // folded plain scalar
    }
    return scalarValue(head);
  }

  // links block (field type "links") → [{ title, url, category }], [] for "links: []"; undefined for anything the
  // form can't edit without losing it (other keys, nested values, comments inside entries are fine)
  function yamlLinks(raw) {
    var lines = raw.split("\n"), head = stripComment(lines[0].replace(/^[^:]*:\s?/, "")).trim(), out = [], cur = null;
    if (/^\[\s*\]$/.test(head)) return [];
    if (head !== "") return undefined;
    for (var i = 1; i < lines.length; i++) {
      var l = lines[i];
      if (l.trim() === "" || /^\s*#/.test(l)) continue;
      var m = l.match(/^\s*-\s+([A-Za-z_]+):\s?(.*)$/) || null, n = m || l.match(/^\s+([A-Za-z_]+):\s?(.*)$/);
      if (m) { cur = {}; out.push(cur); }
      if (!n || !cur || LINK_KEYS.indexOf(n[1]) < 0) return undefined;
      var v = scalarValue(n[2]);
      if (v === undefined || typeof v === "boolean") return undefined;
      if (v !== "") cur[n[1]] = String(v);
    }
    return out;
  }

  // kinds of resources (same names as _plugins/federation_links.rb), for the category of an external link
  var LINK_KINDS = [["", "– Art wählen –"], ["equipment", "🛠️ Gerät / Ausstattung"], ["person", "👤 Person"], ["partner", "🤝 Partner / Organisation"],
    ["event", "📅 Termin"], ["post", "📰 Beitrag / Artikel"], ["project", "🔧 Projekt"], ["challenge", "🧗 Herausforderung"], ["press", "🗞️ Presse"], ["link", "🔗 Link (z. B. Instagram-Beitrag)"]];
  var SCHEMA_KINDS = { Product: "equipment", Person: "person", Organization: "partner", Event: "event", BlogPosting: "post",
    Article: "post", NewsArticle: "press", Project: "project", CreativeWork: "challenge" };
  // Title and kind of a page someone links to (editor only, after they added the link): Microdata (our instances),
  // else JSON-LD (e.g. WordPress), else og:title/<title>. → Promise of { title, category } or null if the page can't
  // be read (CORS, network) – then the editor fills both in by hand. The URL is never trusted for the kind.
  function linkMetadata(url) {
    if (typeof fetch === "undefined" || typeof DOMParser === "undefined") return Promise.resolve(null);
    var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = ctrl && setTimeout(function () { ctrl.abort(); }, 8000);
    return fetch(url, ctrl ? { signal: ctrl.signal } : {}).then(function (r) { return r.ok ? r.text() : null; }).then(function (html) {
      if (timer) clearTimeout(timer);
      if (!html) return null;
      var doc = new DOMParser().parseFromString(html, "text/html"), title = null, kind = null;
      var norm = function (u) { return String(u || "").replace(/#.*$/, "").replace(/\/?$/, "/"); };
      var items = Array.prototype.slice.call(doc.querySelectorAll("[itemscope]"));
      var root = items.filter(function (el) { return norm(el.getAttribute("itemid")) === norm(url); })[0] || items[0];
      if (root) {
        kind = SCHEMA_KINDS[String(root.getAttribute("itemtype") || "").split(/\s+/)[0].replace(/^https?:\/\/schema\.org\//, "")] || null;
        Array.prototype.forEach.call(root.querySelectorAll("[itemprop]"), function (el) {
          if (title || el.parentElement.closest("[itemscope]") !== root) return;
          if ((el.getAttribute("itemprop") || "").split(/\s+/).indexOf("name") >= 0) title = el.getAttribute("content") || el.textContent;
        });
      }
      if (!kind || !title) Array.prototype.forEach.call(doc.querySelectorAll('script[type="application/ld+json"]'), function (s) {
        try {
          var data = JSON.parse(s.textContent), nodes = [].concat(data["@graph"] || data);
          nodes.forEach(function (n) {
            var t = [].concat(n["@type"] || [])[0];
            if (!SCHEMA_KINDS[t]) return;
            if (!kind) kind = SCHEMA_KINDS[t];
            if (!title) title = n.headline || n.name || null;
          });
        } catch (e) { /* broken JSON-LD */ }
      });
      if (!title) { var og = doc.querySelector('meta[property="og:title"]'); title = og ? og.getAttribute("content") : (doc.title || null); }
      if (!kind) { var ot = doc.querySelector('meta[property="og:type"]'); if (ot && ot.getAttribute("content") === "article") kind = "post"; }
      return { title: title ? String(title).replace(/\s+/g, " ").trim() : "", category: kind || "" };
    }).catch(function () { if (timer) clearTimeout(timer); return null; });
  }

  function frontMatter(paare, text) { return "---\n" + yaml(paare) + "\n---\n" + (String(text || "").trim() ? "\n" + String(text).trim() + "\n" : ""); }

  // ---------- GitHub ----------
  // Address of GitHub's "new file" editor with name and content filled in.
  function githubNeu(ordner, datei, inhalt) {
    var c = cfg();
    return c.github + "/new/" + c.branch + "/" + ordner + "?filename=" + encodeURIComponent(datei) + (inhalt == null ? "" : "&value=" + encodeURIComponent(inhalt));
  }
  function githubEdit(pfad) { var c = cfg(); return c.github + "/edit/" + c.branch + "/" + pfad; }
  function githubFile(path) { var c = cfg(); return c.github + "/blob/" + c.branch + "/" + path; }
  // Copy text, then open url in a new tab. status (element) gets a hint; if copying fails, fallback() is called
  // (e.g. to show the text for manual copying).
  function kopierenUndOeffnen(text, url, status, fallback) {
    function oeffnen(msg) { status.textContent = msg; window.open(url, "_blank", "noopener"); }
    function manuell(msg) { if (fallback) fallback(); oeffnen(msg); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { oeffnen(t("form.copied_github", null, "Kopiert – GitHub ist in einem neuen Tab offen.")); },
        function () { manuell(t("form.copy_failed", null, "Kopieren ging nicht – bitte den Text unten kopieren.")); });
    } else manuell(t("form.copy_manually", null, "Bitte den Text unten kopieren."));
  }

  return {
    t: t, esc: esc, norm: norm, slugify: slugify, heute: heute, datumDE: datumDE, el: el, zwei: zwei,
    cfg: cfg, ladeIndex: ladeIndex, index: function () { return INDEX; },
    personen: personen, person: person, avatar: avatar,
    QUELLEN: QUELLEN, chipFeld: chipFeld, dialog: dialog,
    yaml: yaml, yamlText: yamlText, yamlListe: yamlListe, frontMatter: frontMatter, leer: leer,
    splitFile: splitFile, joinFile: joinFile, yamlValue: yamlValue, yamlLinks: yamlLinks, LINK_KINDS: LINK_KINDS, linkMetadata: linkMetadata,
    githubNeu: githubNeu, githubEdit: githubEdit, githubFile: githubFile, kopierenUndOeffnen: kopierenUndOeffnen
  };
})();
if (typeof module !== "undefined") module.exports = Formular;
