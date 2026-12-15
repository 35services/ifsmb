/*
  Word swap editor (_includes/word-swap-editor.html): live preview of a proposed replacement word in the site
  title and "copy and open on GitHub" – the current _data/word_swap.yml (from /source/…) with the new word at the
  end of `replacements` goes to the clipboard, GitHub's editor for the file opens in a new tab.
  Same flow as the slogan editor (assets/js/slogan-editor.js).
*/
(function () {
  var box = document.getElementById('wort-vorschlagen');
  if (!box) return;
  var input = box.querySelector('#word-swap-input');
  var word = box.querySelector('.word-swap-editor-word');
  var hint = box.querySelector('.word-swap-editor-hint');
  var status = box.querySelector('.word-swap-editor-status');
  var fallback = box.querySelector('.word-swap-editor-fallback');
  var github = box.querySelector('[data-action="github"]');
  var letter = box.dataset.letter || '';
  var known = [];
  try { known = JSON.parse(document.getElementById('word-swap-words').textContent) || []; } catch (e) {}

  var t = function (key, params, fallbackText) {
    var s = window.I18n ? window.I18n.t(key, params) : null;
    return s && s !== key ? s : fallbackText;
  };

  function value() { return input.value.replace(/\s+/g, ' ').trim(); }

  function check(w) {
    var problems = [];
    if (!w) return problems;
    if (letter && w.charAt(0).toLocaleLowerCase('de') !== letter.toLocaleLowerCase('de'))
      problems.push(t('word_swap_editor.hint_letter', { letter: letter }, 'Fängt nicht mit „' + letter + '“ an – das ist eigentlich der Witz.'));
    var lower = w.toLocaleLowerCase('de');
    if (known.some(function (k) { return String(k).toLocaleLowerCase('de') === lower; }))
      problems.push(t('word_swap_editor.hint_known', { word: w }, '„' + w + '“ gibt es schon.'));
    if (/\s/.test(w))
      problems.push(t('word_swap_editor.hint_spaces', null, 'Mehrere Wörter gehen auch – ein einzelnes Wort passt aber besser in den Satz.'));
    return problems;
  }

  function update() {
    var w = value();
    word.textContent = w || word.dataset.original;
    var p = check(w);
    hint.hidden = !p.length;
    hint.textContent = p.join(' ');
    status.textContent = '';
    fallback.hidden = true;
  }

  // YAML scalar: plain if it is only letters, digits, spaces and hyphens, otherwise double-quoted (JSON is valid YAML)
  function scalar(w) {
    return /^[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ0-9 \-]*$/.test(w) ? w : JSON.stringify(w);
  }

  // Inserts "- word" after the last item of the `replacements:` list (keeps comments and order of the file)
  function withWord(text, w) {
    var lines = text.replace(/\s*$/, '').split('\n');
    var start = -1;
    for (var i = 0; i < lines.length; i++) if (/^replacements:\s*$/.test(lines[i])) { start = i; break; }
    if (start < 0) return null;
    var last = start, indent = '  ';
    for (var j = start + 1; j < lines.length; j++) {
      var m = /^(\s+)- /.exec(lines[j]);
      if (m) { last = j; indent = m[1]; continue; }
      if (/^\s*(#.*)?$/.test(lines[j])) continue; // blank lines and comments inside the list
      break;
    }
    lines.splice(last + 1, 0, indent + '- ' + scalar(w));
    return lines.join('\n') + '\n';
  }

  function copy(text, url, whole) {
    function open(msg) { status.textContent = msg; window.open(url, '_blank', 'noopener'); }
    function manual(msg) { fallback.textContent = text; fallback.hidden = false; open(msg); }
    var manualMsg = t('word_swap_editor.status_manual', null, 'Kopieren ging nicht – bitte den Text unten kopieren und auf GitHub einfügen.');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        open(whole
          ? t('word_swap_editor.status_file', null, 'Kopiert: die ganze Datei mit deinem Wort. Auf GitHub alles markieren, einfügen und „Propose changes“ klicken.')
          : t('word_swap_editor.status_entry', null, 'Kopiert: dein Eintrag. Auf GitHub ans Ende der Liste unter „replacements:“ einfügen und „Propose changes“ klicken.'));
      }, function () { manual(manualMsg); });
    } else manual(manualMsg);
  }

  // Load the current file right away: the clipboard write must happen directly in the click (Safari)
  var source = null;
  if (window.fetch) {
    fetch(box.dataset.source, { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then(function (text) { source = text; })
      .catch(function () {});
  }

  github.addEventListener('click', function (e) {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return; // plain link to GitHub
    e.preventDefault();
    var w = value();
    if (!w) {
      status.textContent = t('word_swap_editor.status_empty', null, 'Schreib zuerst dein Wort ins Feld.');
      input.focus();
      return;
    }
    var whole = source ? withWord(source, w) : null;
    // Without the current file (still loading or failed) only the entry is copied
    copy(whole || '  - ' + scalar(w) + '\n', github.href, !!whole);
  });

  box.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-action="random"]');
    if (!b || !known.length) return;
    input.value = known[Math.floor(Math.random() * known.length)];
    update();
  });
  input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); github.click(); } });
  input.addEventListener('input', update);
  update();
})();
