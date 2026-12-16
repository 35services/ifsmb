/*
  Format of one slogan line (_data/slogans.yml), shared by the homepage (assets/js/slogan.js) and the slogan editor
  (assets/js/slogan-editor.js); the static first slogan uses the same rules in Ruby (_plugins/slogan_format.rb).
  - **bold** = highlighted (span.hl)
  - [text](url) = link, only https://, http:// or a path starting with "/"; anything else stays plain text.
    Links are shown in the text colour, underlined (.slogan a in style.css).
  cells(line) -> [{ ch, hl, href }] (one per visible character), append(el, line) adds the DOM nodes.
*/
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.SloganFormat = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var LINK = /\[([^\]]+)\]\(([^)\s]+)\)/g;

  function safeHref(url) {
    return /^(https?:\/\/[^\s"'<>]+|\/(?!\/)[^\s"'<>]*)$/.test(url) ? url : null; // "//host" is another site
  }

  function cells(line) {
    var out = [], hl = false, last = 0, m;
    function push(text, href) {
      for (var i = 0; i < text.length; i++) {
        if (text[i] === '*' && text[i + 1] === '*') { hl = !hl; i++; continue; }
        out.push({ ch: text[i], hl: hl, href: href });
      }
    }
    line = String(line);
    LINK.lastIndex = 0;
    while ((m = LINK.exec(line))) {
      push(line.slice(last, m.index), null);
      push(m[1], safeHref(m[2]));
      last = m.index + m[0].length;
    }
    push(line.slice(last), null);
    return out;
  }

  // consecutive characters with the same highlight and link → one text node / span.hl, inside one <a> per link
  function appendCells(el, list, hlTag) {
    var doc = el.ownerDocument, i = 0;
    while (i < list.length) {
      var href = list[i].href, target = el;
      if (href) {
        target = doc.createElement('a');
        target.href = href;
        if (/^https?:/.test(href)) { target.target = '_blank'; target.rel = 'noopener'; }
        el.appendChild(target);
      }
      while (i < list.length && list[i].href === href) {
        var hl = list[i].hl, run = '';
        while (i < list.length && list[i].href === href && list[i].hl === hl) { run += list[i].ch; i++; }
        if (hl) {
          var span = doc.createElement(hlTag || 'span');
          span.className = 'hl';
          span.textContent = run;
          target.appendChild(span);
        } else {
          target.appendChild(doc.createTextNode(run));
        }
      }
    }
  }

  function append(el, line, hlTag) { appendCells(el, cells(line), hlTag); }

  // visible text without ** and link syntax (for length checks)
  function plain(line) { return cells(line).map(function (c) { return c.ch; }).join(''); }

  return { cells: cells, append: append, appendCells: appendCells, plain: plain, safeHref: safeHref };
});
