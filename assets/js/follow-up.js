// Follow-up list on /wiedervorlage/ (wiedervorlage/index.html, #425): marks every entry as overdue / due today / in n
// days (counted in the visitor's time zone, so the static page stays right after the build) and filters the list in
// the browser by period, type and text. Without JS the whole list stays, sorted by date.
(function () {
  "use strict";
  var root = document.querySelector("[data-follow-up-list]");
  if (!root) return;
  var bar = root.querySelector("[data-follow-up-filter]");
  var empty = root.querySelector("[data-follow-up-empty]");
  var items = Array.prototype.slice.call(root.querySelectorAll(".follow-up-item"));
  // [id, label key, German fallback, test on the days until the date]
  var PERIODS = [
    ["all", "follow_up.all", "Alle", function () { return true; }],
    ["due", "follow_up.due", "Fällig", function (n) { return n <= 0; }],
    ["week", "follow_up.week", "Nächste 7 Tage", function (n) { return n <= 7; }],
    ["month", "follow_up.month", "Nächste 30 Tage", function (n) { return n <= 30; }],
    ["later", "follow_up.later", "Später", function (n) { return n > 30; }]
  ];
  var state = { period: "all", type: "", text: "" };

  function tr(key, params, fallback) {
    var s = window.I18n && window.I18n.t ? window.I18n.t(key, params) : key;
    if (s === key) s = fallback.replace(/\{(\w+)\}/g, function (m, n) { return params && params[n] != null ? String(params[n]) : m; });
    return s;
  }
  function esc(s) { var x = document.createElement("span"); x.textContent = s; return x.innerHTML; }
  function pad(n) { return String(n).padStart(2, "0"); }
  function today() { var d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function daysUntil(iso) { return Math.round((new Date(iso + "T12:00:00") - new Date(today() + "T12:00:00")) / 864e5); }
  function when(n) {
    if (n < -1) return tr("form.follow_up.overdue", { n: -n }, "seit {n} Tagen überfällig");
    if (n === -1) return tr("form.follow_up.overdue_one", null, "seit gestern überfällig");
    if (n === 0) return tr("form.follow_up.today", null, "heute fällig");
    if (n === 1) return tr("form.follow_up.tomorrow", null, "morgen fällig");
    return tr("form.follow_up.in_days", { n: n }, "in {n} Tagen fällig");
  }
  function typeLabel(item) { var b = item.querySelector(".follow-up-type"); return b ? b.textContent.trim() : item.getAttribute("data-follow-up-type"); }

  function apply() {
    var period = PERIODS.filter(function (p) { return p[0] === state.period; })[0] || PERIODS[0];
    var q = state.text.toLowerCase(), shown = 0;
    items.forEach(function (item) {
      var n = daysUntil(item.getAttribute("data-follow-up-date"));
      var ok = period[3](n) && (!state.type || item.getAttribute("data-follow-up-type") === state.type) &&
        (!q || item.textContent.toLowerCase().indexOf(q) !== -1);
      item.hidden = !ok;
      if (ok) shown++;
    });
    var count = bar.querySelector("[data-follow-up-count]");
    if (count) count.textContent = tr("follow_up.count", { shown: shown, total: items.length }, "{shown} von {total}");
    if (empty) {
      empty.hidden = shown > 0;
      empty.innerHTML = esc(items.length ? tr("follow_up.none", null, "Nichts in dieser Auswahl.") : tr("follow_up.empty", null, "Gerade liegt nichts auf Wiedervorlage."));
    }
  }

  function render() {
    items.forEach(function (item) {
      var n = daysUntil(item.getAttribute("data-follow-up-date")), el = item.querySelector("[data-follow-up-when]");
      item.classList.toggle("follow-up-overdue", n < 0);
      item.classList.toggle("follow-up-today", n === 0);
      item.classList.toggle("follow-up-soon", n > 0 && n <= 7);
      if (el) el.textContent = "· " + when(n);
    });
    if (!items.length) { bar.hidden = true; return; }
    var types = {};
    items.forEach(function (item) { var t = item.getAttribute("data-follow-up-type"); if (!types[t]) types[t] = { label: typeLabel(item), n: 0 }; types[t].n++; });
    var html = '<p class="follow-up-filter-row"><span class="follow-up-filter-label">' + esc(tr("follow_up.filter_period", null, "Zeitraum:")) + "</span> "
      + PERIODS.map(function (p) {
        var n = items.filter(function (item) { return p[3](daysUntil(item.getAttribute("data-follow-up-date"))); }).length;
        return '<button type="button" class="btn btn-small' + (state.period === p[0] ? "" : " btn-ghost") + '" data-period="' + p[0] + '" aria-pressed="' + (state.period === p[0]) + '">'
          + esc(tr(p[1], null, p[2])) + " (" + n + ")</button>";
      }).join(" ") + "</p>";
    var keys = Object.keys(types).sort(function (a, b) { return types[a].label.localeCompare(types[b].label); });
    if (keys.length > 1) {
      html += '<p class="follow-up-filter-row"><span class="follow-up-filter-label">' + esc(tr("follow_up.filter_type", null, "Art:")) + "</span> "
        + ['<button type="button" class="btn btn-small' + (state.type ? " btn-ghost" : "") + '" data-type="" aria-pressed="' + !state.type + '">' + esc(tr("follow_up.all", null, "Alle")) + "</button>"]
          .concat(keys.map(function (k) {
            return '<button type="button" class="btn btn-small' + (state.type === k ? "" : " btn-ghost") + '" data-type="' + esc(k) + '" aria-pressed="' + (state.type === k) + '">'
              + esc(types[k].label) + " (" + types[k].n + ")</button>";
          })).join(" ") + "</p>";
    }
    html += '<p class="follow-up-filter-row"><label class="follow-up-search"><span class="sr-only">' + esc(tr("follow_up.search", null, "Suchen …")) + "</span>"
      + '<input type="search" data-follow-up-search placeholder="' + esc(tr("follow_up.search", null, "Suchen …")) + '" value="' + esc(state.text) + '"></label> '
      + '<span class="muted small" data-follow-up-count role="status"></span></p>';
    bar.innerHTML = html;
    bar.hidden = false;
    apply();
  }

  bar.addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (!b) return;
    if (b.hasAttribute("data-period")) state.period = b.getAttribute("data-period");
    else if (b.hasAttribute("data-type")) state.type = b.getAttribute("data-type");
    else return;
    render();
  });
  bar.addEventListener("input", function (e) {
    if (!e.target.hasAttribute("data-follow-up-search")) return;
    state.text = e.target.value.trim();
    apply();
  });
  render();
  document.addEventListener("i18n:change", function () {
    var focus = document.activeElement && document.activeElement.hasAttribute("data-follow-up-search");
    render();
    if (focus) bar.querySelector("[data-follow-up-search]").focus();
  });
})();
