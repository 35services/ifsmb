/* Playful word swap: replaces a word (from _data/word_swap.yml, passed in
   data-config on the script tag) in the visible text with random
   alternatives that keep changing. Purely cosmetic – the HTML, the search
   index and the machine-readable data keep the original word.
   Skipped: footer, forms/dialogs, code, editable fields, skip_pages.
   With prefers-reduced-motion the words are swapped once and then stay. */
(function () {
  "use strict";
  var script = document.currentScript;
  var config;
  try { config = JSON.parse(script.getAttribute("data-config")); } catch (e) { return; }
  if (!config || !config.word || !config.replacements || !config.replacements.length) return;

  var path = location.pathname;
  var skip = config.skip_pages || [];
  for (var i = 0; i < skip.length; i++) {
    if (path === skip[i] || path.indexOf(skip[i]) === 0) return;
  }

  var SKIP_SELECTOR = "footer, script, style, noscript, textarea, input, select, code, pre, " +
    "form, dialog, [contenteditable], .word-swap";
  var escaped = config.word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // whole word, optionally with genitive ending ("Instituts", "Institutes")
  var pattern = new RegExp("\\b" + escaped + "(?:es|s)?\\b", "g");
  var words = [config.word].concat(config.replacements);
  var spans = [];

  function pick(current) {
    var next = current;
    while (next === current) next = words[Math.floor(Math.random() * words.length)];
    return next;
  }

  function wrap(node) {
    var text = node.nodeValue;
    pattern.lastIndex = 0;
    if (!pattern.test(text)) return;
    pattern.lastIndex = 0;
    var frag = document.createDocumentFragment();
    var last = 0, m;
    while ((m = pattern.exec(text))) {
      if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
      var span = document.createElement("span");
      span.className = "word-swap";
      span.title = m[0];
      span.textContent = m[0];
      frag.appendChild(span);
      spans.push(span);
      last = m.index + m[0].length;
    }
    if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
    node.parentNode.replaceChild(frag, node);
  }

  function collect() {
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        var p = n.parentElement;
        if (!p || p.closest(SKIP_SELECTOR)) return NodeFilter.FILTER_REJECT;
        return n.nodeValue.indexOf(config.word) === -1 ? NodeFilter.FILTER_SKIP : NodeFilter.FILTER_ACCEPT;
      }
    });
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(wrap);
  }

  function swap(all) {
    spans.forEach(function (span) {
      if (all || Math.random() < 0.3) span.textContent = pick(span.textContent);
    });
  }

  function start() {
    collect();
    if (!spans.length) return;
    var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) { swap(true); return; }
    var ms = Math.max(1, Number(config.interval_seconds) || 3) * 1000;
    setInterval(function () { if (!document.hidden) swap(false); }, ms);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
