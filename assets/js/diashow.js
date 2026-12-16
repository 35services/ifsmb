/* Slideshow of a project (_layouts/project.html, data from _plugins/diashow.rb): every photo of the posts that belong
 * to the project, oldest first, full screen, in a loop.
 *
 *   Space        pause / play
 *   ← / →        previous / next photo (the timer starts again)
 *   Esc          close
 *   Seconds      on screen, remembered in this browser (localStorage "ifsmb-diashow-sekunden")
 *   L / 🏷️       logo of the site top left on/off (a copy of the header's .brand-mark, so it fits the instance and theme;
 *                remembered in localStorage "ifsmb-diashow-logo", on by default)
 *
 * While it plays, the screen stays on (Screen Wake Lock API, where the browser has it): released on pause and close,
 * requested again when the tab becomes visible (the browser drops it when the tab is hidden).
 *
 * Under each photo: its alt text, and the post it comes from (title, date, link). The next photo is loaded ahead.
 *
 * Deep links: <project>/#diashow starts the slideshow, #diashow-12 at photo 12 (counted from 1, oldest first). While
 * it runs the address follows the current photo (#diashow-N, without new history entries), so it can be shared at any
 * time; 🔗 copies that link. Closing removes the #diashow part again.
 * No library; loaded only when someone clicks "▶ Diashow".
 */
(function () {
  "use strict";
  if (window.Diashow) return;
  var KEY = "ifsmb-diashow-sekunden", DEFAULT_S = 5, LOGO_KEY = "ifsmb-diashow-logo";
  function logoOn(v) {
    if (v != null) { try { localStorage.setItem(LOGO_KEY, v ? "1" : "0"); } catch (e) { /* storage blocked */ } return v; }
    try { return localStorage.getItem(LOGO_KEY) !== "0"; } catch (e) { return true; }
  }

  function t(key, params, fallback) {
    if (!window.I18n) return fallback;
    var s = window.I18n.t("diashow." + key, params);
    return s === "diashow." + key ? fallback : s;
  }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function seconds(v) {
    if (v != null) { try { localStorage.setItem(KEY, String(v)); } catch (e) { /* storage blocked */ } return v; }
    var s = DEFAULT_S;
    try { s = +localStorage.getItem(KEY) || DEFAULT_S; } catch (e) { /* storage blocked */ }
    return Math.min(60, Math.max(1, s));
  }
  // the address follows the slideshow without new history entries (back still leaves the page)
  function setHash(h) {
    if (!window.history || !history.replaceState) return;
    history.replaceState(history.state, "", location.pathname + location.search + h);
  }
  function copyLink(btn) {
    var url = location.href, done = function () {
      btn.textContent = "✓";
      btn.setAttribute("title", t("copied", null, "Link kopiert"));
      setTimeout(function () { btn.textContent = "🔗"; btn.setAttribute("title", t("link", null, "Link zu diesem Foto kopieren")); }, 1500);
    };
    // no clipboard (http, older browser): show the link selected next to the button, to copy by hand
    var fallback = function () {
      var f = btn.parentNode.querySelector(".diashow-link") || document.createElement("input");
      f.className = "diashow-link"; f.readOnly = true; f.value = url;
      if (!f.parentNode) btn.after(f);
      f.focus(); f.select();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, fallback);
    else fallback();
  }
  // #diashow → 0, #diashow-12 → 11, anything else → -1
  function startFromHash(n) {
    var m = String(location.hash).match(/^#diashow(?:-(\d+))?$/);
    if (!m) return -1;
    var k = m[1] ? +m[1] - 1 : 0;
    return Math.min(Math.max(k, 0), n - 1);
  }
  function caption(alt) { return alt && String(alt).replace(/[.…\-–\s]/g, "") ? alt : ""; }

  // opts.hash === false: don't touch the address (the network view uses #… for itself)
  function open(photos, start, opts) {
    if (!photos || !photos.length) return;
    var useHash = !(opts && opts.hash === false);
    var box = document.createElement("div"), i = Math.max(0, start || 0), timer = null, playing = true, secs = seconds();
    var lastFocus = document.activeElement;
    box.className = "diashow";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-label", t("title", null, "Diashow"));
    box.tabIndex = -1;
    box.innerHTML =
      '<figure class="diashow-bild"><img alt=""><figcaption><span class="diashow-alt"></span><a class="diashow-quelle"></a></figcaption></figure>'
      + '<div class="diashow-leiste">'
      + '<button type="button" data-d="prev" aria-label="' + esc(t("previous", null, "Vorheriges Foto")) + '">‹</button>'
      + '<button type="button" data-d="play"></button>'
      + '<button type="button" data-d="next" aria-label="' + esc(t("next", null, "Nächstes Foto")) + '">›</button>'
      + '<label class="diashow-sek"><input type="number" min="1" max="60" step="1" value="' + secs + '" data-d="secs"> <span>' + esc(t("seconds", null, "Sekunden pro Foto")) + "</span></label>"
      + '<span class="diashow-zahl" aria-live="polite"></span>'
      + '<button type="button" data-d="logo" aria-pressed="true" aria-label="' + esc(t("logo", null, "Logo ein/aus (L)")) + '" title="' + esc(t("logo", null, "Logo ein/aus (L)")) + '">🏷️</button>'
      + '<button type="button" data-d="link" aria-label="' + esc(t("link", null, "Link zu diesem Foto kopieren")) + '" title="' + esc(t("link", null, "Link zu diesem Foto kopieren")) + '">🔗</button>'
      + '<button type="button" data-d="full" aria-label="' + esc(t("fullscreen", null, "Vollbild")) + '" title="' + esc(t("fullscreen", null, "Vollbild")) + '">⛶</button>'
      + '<button type="button" data-d="close" aria-label="' + esc(t("close", null, "Diashow schließen")) + '">×</button>'
      + '<span class="diashow-tasten">' + esc(t("keys", null, "Leertaste: Pause · ← →: blättern · L: Logo · Esc: schließen")) + "</span>"
      + "</div>";
    var img = box.querySelector("img"), alt = box.querySelector(".diashow-alt"), src = box.querySelector(".diashow-quelle");
    var playBtn = box.querySelector('[data-d="play"]'), count = box.querySelector(".diashow-zahl"), secsInput = box.querySelector('[data-d="secs"]');
    var preload = new Image();
    if (!useHash) box.querySelector('[data-d="link"]').hidden = true; // no #diashow-N here, nothing to copy
    // the site's logo mark from the page header, top left (not a link: a click would leave the slideshow)
    var brand = document.querySelector(".site-header .brand"), logoBox = null, logoBtn = box.querySelector('[data-d="logo"]');
    if (brand) {
      logoBox = document.createElement("div");
      logoBox.className = "diashow-logo";
      logoBox.setAttribute("aria-hidden", "true");
      var mark = brand.querySelector(".brand-mark"); // only the mark, without the name next to it
      logoBox.innerHTML = mark ? mark.outerHTML : brand.innerHTML;
      box.appendChild(logoBox);
    } else logoBtn.hidden = true;
    function setLogo(on) {
      if (!logoBox) return;
      logoBox.hidden = !on;
      logoBtn.setAttribute("aria-pressed", String(on));
      logoOn(on);
    }
    setLogo(logoOn());

    function show(n) {
      i = (n + photos.length) % photos.length;
      var p = photos[i];
      img.src = p.src;
      img.alt = caption(p.alt) || p.post || "";
      alt.textContent = caption(p.alt);
      src.textContent = (p.post || "") + (p.date ? " · " + p.date : "");
      src.href = p.url || "#";
      count.textContent = (i + 1) + " / " + photos.length;
      if (useHash) setHash("#diashow-" + (i + 1));
      preload.src = photos[(i + 1) % photos.length].src;
      schedule();
    }
    function schedule() {
      clearTimeout(timer);
      if (playing) timer = setTimeout(function () { show(i + 1); }, secs * 1000);
    }
    // keep the screen on while playing; browsers without the API or that refuse (low battery …) just ignore it
    var wakeLock = null, open_ = true;
    function wake(on) {
      if (!on) { if (wakeLock) wakeLock.release().catch(function () {}); wakeLock = null; return; }
      if (wakeLock || !navigator.wakeLock || document.visibilityState !== "visible") return;
      navigator.wakeLock.request("screen").then(function (l) {
        if (!open_ || !playing) { l.release().catch(function () {}); return; }
        wakeLock = l;
        l.addEventListener("release", function () { if (wakeLock === l) wakeLock = null; });
      }).catch(function () {});
    }
    function onVisible() { if (document.visibilityState === "visible" && playing) wake(true); }
    function setPlaying(on) {
      playing = on;
      wake(on);
      playBtn.textContent = on ? "⏸" : "▶";
      playBtn.setAttribute("aria-label", on ? t("pause", null, "Pause") : t("play", null, "Abspielen"));
      box.classList.toggle("diashow-pause", !on);
      schedule();
    }
    function close() {
      clearTimeout(timer);
      open_ = false;
      wake(false);
      document.removeEventListener("visibilitychange", onVisible);
      if (useHash) setHash("");
      document.removeEventListener("keydown", onKey, true);
      if (document.fullscreenElement === box && document.exitFullscreen) document.exitFullscreen().catch(function () {});
      box.remove();
      document.body.style.overflow = "";
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    }
    function onKey(e) {
      if (e.target === secsInput && e.key !== "Escape") return; // typing the seconds
      if (e.key === " " || e.key === "Spacebar") { e.preventDefault(); setPlaying(!playing); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); show(i - 1); }
      else if (e.key === "ArrowRight") { e.preventDefault(); show(i + 1); }
      else if (e.key === "Escape") { e.preventDefault(); close(); }
      else if ((e.key === "l" || e.key === "L") && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); setLogo(logoBox ? logoBox.hidden : false); }
      else return;
      e.stopPropagation();
    }
    box.addEventListener("click", function (e) {
      var b = e.target.closest("[data-d]");
      if (!b) return;
      var d = b.getAttribute("data-d");
      if (d === "prev") show(i - 1);
      else if (d === "next") show(i + 1);
      else if (d === "play") setPlaying(!playing);
      else if (d === "close") close();
      else if (d === "link") copyLink(b);
      else if (d === "logo") setLogo(logoBox ? logoBox.hidden : false);
      else if (d === "full") {
        if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
        else if (box.requestFullscreen) box.requestFullscreen().catch(function () {});
      }
    });
    secsInput.addEventListener("change", function () {
      var v = Math.round(+secsInput.value);
      if (!(v >= 1)) v = DEFAULT_S;
      secs = seconds(Math.min(60, v));
      secsInput.value = secs;
      schedule();
    });
    // swipe on phones
    var x0 = null;
    box.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    box.addEventListener("touchend", function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 50) show(i + (dx < 0 ? 1 : -1));
    });
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("visibilitychange", onVisible);
    document.body.appendChild(box);
    document.body.style.overflow = "hidden";
    box.focus();
    setPlaying(true);
    show(i);
  }

  // the button on the project page: <button data-diashow> + <script type="application/json" id="diashow-daten">
  function init() {
    var data = document.getElementById("diashow-daten");
    if (!data) return;
    var photos = [];
    try { photos = JSON.parse(data.textContent); } catch (e) { return; }
    document.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("[data-diashow]");
      if (b) { e.preventDefault(); open(photos, 0); }
    });
    // deep link: start right away (and again when someone changes #diashow-N in the address bar)
    var k = startFromHash(photos.length);
    if (k >= 0) open(photos, k);
    window.addEventListener("hashchange", function () {
      var n = startFromHash(photos.length);
      if (n >= 0 && !document.querySelector(".diashow")) open(photos, n);
    });
  }
  window.Diashow = { open: open };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
