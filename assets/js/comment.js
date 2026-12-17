// „💬 Frage oder Kommentar?“ (_includes/comment-button.html). The dialog itself is opened by assets/js/abo.js.
// The form goes to our own endpoint (_server/comment/comment.php, address in the form's action):
// - as soon as someone opens the dialog or starts typing, fetch a signed challenge and solve the proof of work
//   (sha256("<challenge>:<nonce>") with `difficulty` leading zero bits) – usually done before the text is written
// - on submit: send the fields plus the page's Microdata (_includes/microdata.html) as JSON, the challenge and the
//   nonce as a simple form-urlencoded POST (no CORS preflight); show the thank-you note or an error
// - on page load: the approved public comments of this page (?action=comments&uuid=…) → list at the top of the dialog
//   and the count badge at the top of the page (_includes/comment-count.html); again on opening if that failed.
//   The answer carries the endpoint's version; if it differs from data-version on the form (the hash of
//   _server/comment/comment.php in this build) the console says so – the uploaded script is not the current one.
//   of the dialog and the count at the top of the page (both come from the build; this only brings them up to date)
// Without fetch/crypto.subtle the form stays hidden and only the GitHub way is offered.
(function () {
  if (window.ifsmbComment) return;
  window.ifsmbComment = true;
  if (!window.fetch || !window.crypto || !window.crypto.subtle || !window.TextEncoder || !window.URLSearchParams) return;

  var t = function (key, fallback) {
    var s = window.I18n ? window.I18n.t(key) : null;
    return s && s !== key ? s : fallback;
  };
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  // Reads the first Microdata item of the page: { type, id, properties: { name: value | [values] } }
  function microdata() {
    var root = document.querySelector('.microdata[itemscope]');
    if (!root) return null;
    var props = {};
    root.querySelectorAll('[itemprop]').forEach(function (el) {
      var name = el.getAttribute('itemprop');
      var value = el.getAttribute('content') || el.getAttribute('href') || el.textContent.trim();
      if (!(name in props)) props[name] = value;
      else props[name] = [].concat(props[name], value);
    });
    return { type: root.getAttribute('itemtype'), id: root.getAttribute('itemid'), properties: props };
  }

  function zeroBits(bytes) {
    var bits = 0;
    for (var i = 0; i < bytes.length; i++) {
      if (bytes[i] === 0) { bits += 8; continue; }
      for (var mask = 0x80; (bytes[i] & mask) === 0; mask >>= 1) bits++;
      break;
    }
    return bits;
  }

  // Finds a nonce for the challenge; hashes in batches so the page stays responsive
  async function solve(challenge, difficulty) {
    var enc = new TextEncoder();
    for (var start = 0; start < 1e9; start += 512) {
      var batch = [];
      for (var n = start; n < start + 512; n++) batch.push(crypto.subtle.digest('SHA-256', enc.encode(challenge + ':' + n)));
      var hashes = await Promise.all(batch);
      for (var i = 0; i < hashes.length; i++) {
        if (zeroBits(new Uint8Array(hashes[i])) >= difficulty) return String(start + i);
      }
    }
    throw new Error('no nonce');
  }

  document.querySelectorAll('form.comment-form').forEach(function (form) {
    var part = form.closest('.comment-form-part');
    if (part) part.hidden = false;
    var dialog = form.closest('dialog');
    // read on use, not once: the address can change after loading (E2E tests point it to a local server)
    var endpoint = function () { return form.getAttribute('action'); };
    var errorBox = form.querySelector('.comment-error');
    var button = form.querySelector('button[type=submit]');
    var job = null;

    function prepare() {
      if (job) return job;
      var url = new URL(endpoint(), location.href);
      url.searchParams.set('action', 'challenge');
      job = fetch(url.toString(), { mode: 'cors', credentials: 'omit', cache: 'no-store' })
        .then(function (r) { if (!r.ok) throw new Error('challenge ' + r.status); return r.json(); })
        .then(function (d) { return solve(d.challenge, d.difficulty).then(function (nonce) { return { challenge: d.challenge, nonce: nonce }; }); });
      job.catch(function () { job = null; });
      return job;
    }

    // approved public comments of this page – once per page view (on load, retried when the dialog opens)
    var listJob = null, listUrl = '';
    function loadComments() {
      var list = dialog && dialog.querySelector('.comment-list');
      var uuid = form.querySelector('input[name=uuid]');
      if (!list || !uuid) return;
      var url = new URL(endpoint(), location.href);
      url.searchParams.set('action', 'comments');
      url.searchParams.set('uuid', uuid.value);
      if (listJob && listUrl === url.toString()) return; // asked already (a changed address asks again)
      listUrl = url.toString();
      listJob = fetch(url.toString(), { mode: 'cors', credentials: 'omit', cache: 'no-store' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) {
          if (!d || !d.ok || !Array.isArray(d.comments)) throw new Error('comments');
          renderComments(list, d.comments);
          showCount(d.comments.length);
          checkVersion(d.version);
        })
        .catch(function () { listJob = null; }); // try again when the dialog is opened
    }

    // „💬 n Kommentare“ at the top of the page – only from one comment on
    function showCount(n) {
      document.querySelectorAll('.comment-count').forEach(function (box) {
        var a = box.querySelector('a');
        if (a) {
          a.setAttribute('data-i18n-params', JSON.stringify({ n: n }));
          var s = window.I18n ? window.I18n.t('comment.count', { n: n }) : null;
          a.textContent = s && s !== 'comment.count' ? s : '💬 ' + n + (n === 1 ? ' Kommentar' : ' Kommentare');
        }
        box.hidden = n === 0;
        var line = box.closest('.comment-count-line');
        if (line) line.hidden = n === 0;
      });
    }

    // the uploaded endpoint should be the script from this build (_plugins/comment_version.rb)
    function checkVersion(version) {
      var want = form.getAttribute('data-version');
      if (!want || want === version) return; // no version at all = endpoint older than API 2.0.0
      document.documentElement.setAttribute('data-comment-endpoint', 'outdated');
      if (window.console) console.warn('Kommentar-Endpunkt: Version ' + (version || '(keine – älter als API 2.0.0)') + ' auf dem Server, erwartet ' + want +
        ' – _server/comment/comment.php als index.php neu hochladen (COMMENTS.md, „Version prüfen“).');
    }

    function renderComments(list, comments) {
      var ol = list.querySelector('.comment-items');
      ol.textContent = '';
      comments.forEach(function (c) {
        var li = document.createElement('li');
        li.className = 'comment-item';
        li.id = 'kommentar-' + c.id;
        var meta = document.createElement('p');
        meta.className = 'comment-meta';
        var who = document.createElement('strong');
        who.textContent = c.name || t('comment.anonymous', 'Ohne Namen');
        var time = document.createElement('time');
        var day = String(c.date).slice(0, 10);
        time.setAttribute('datetime', day);
        time.setAttribute('data-i18n-date', '');
        time.textContent = day.split('-').reverse().join('.');
        meta.append(who, ' · ', time);
        var text = document.createElement('p');
        text.className = 'comment-text';
        String(c.message).split('\n').forEach(function (line, i) { if (i) text.appendChild(document.createElement('br')); text.appendChild(document.createTextNode(line)); });
        li.append(meta, text);
        ol.appendChild(li);
      });
      list.hidden = comments.length === 0;
      var n = list.querySelector('.comment-list-n');
      if (n) n.textContent = comments.length;
      if (window.I18n && window.I18n.apply) window.I18n.apply(list);
    }

    function showError(code) {
      errorBox.textContent = code === 'rate_limited'
        ? t('comment.rate_limited', 'Gerade kamen zu viele Nachrichten von hier – bitte in einer Stunde noch einmal versuchen.')
        : t('comment.error', 'Das hat leider nicht geklappt. Bitte später noch einmal versuchen – oder über GitHub schreiben.');
      errorBox.hidden = false;
    }

    async function send() {
      var solved = await prepare();
      var body = new URLSearchParams(new FormData(form));
      var md = microdata();
      if (md) body.set('microdata', JSON.stringify(md, null, 2));
      body.set('challenge', solved.challenge);
      body.set('nonce', solved.nonce);
      var res = await fetch(endpoint(), { method: 'POST', mode: 'cors', credentials: 'omit', body: body });
      return res.json().catch(function () { return { ok: false, error: 'server' }; });
    }

    // start early: opening the dialog or typing
    document.querySelectorAll('[data-abo="' + (dialog ? dialog.id : '') + '"]').forEach(function (a) { a.addEventListener('click', function () { prepare(); loadComments(); }); });
    form.addEventListener('focusin', function () { prepare(); });
    loadComments();
    if (dialog && dialog.open) prepare();

    form.addEventListener('submit', async function (ev) {
      ev.preventDefault();
      errorBox.hidden = true;
      var label = button.textContent;
      button.disabled = true;
      button.textContent = t('comment.sending', 'Wird gesendet …');
      try {
        var data = await send();
        if (!data.ok && data.error === 'too_fast') {
          // sent within seconds of opening: the server keeps the challenge unused – wait and send it again
          await sleep(3500);
          data = await send();
        } else if (!data.ok && (data.error === 'expired' || data.error === 'invalid')) {
          // challenge too old or not accepted: fetch a fresh one, which is only valid after a few seconds
          job = null;
          prepare();
          await sleep(3500);
          data = await send();
        }
        job = null; // a challenge counts only once – the next message gets a new one
        if (data.ok) {
          var pending = form.elements.publish && form.elements.publish.checked;
          form.reset();
          if (part) part.hidden = true;
          var thanks = dialog && dialog.querySelector(pending ? '.comment-thanks-pending' : '.comment-thanks');
          if (thanks) { thanks.hidden = false; thanks.scrollIntoView({ block: 'nearest' }); }
        } else {
          showError(data.error);
        }
      } catch (e) {
        job = null;
        showError('server');
      } finally {
        button.disabled = false;
        button.textContent = label;
      }
    });
  });
})();
