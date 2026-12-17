/* Horizontal card carousel (used on /news/ by _includes/news-topics.html), no library.
 * Markup: a section with [data-carousel] (the scrolling list) and a hidden .carousel-nav with [data-carousel-prev]
 * and [data-carousel-next]. Without JavaScript the list just scrolls sideways (scroll-snap in style.css); with it the
 * buttons appear, move by about one screen width and are disabled at either end. Arrow keys work while the list has focus.
 */
(function () {
  "use strict";
  var smooth = !(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  function setup(track) {
    var root = track.closest("section") || track.parentNode;
    var nav = root.querySelector(".carousel-nav");
    var prev = root.querySelector("[data-carousel-prev]"), next = root.querySelector("[data-carousel-next]");
    if (!nav || !prev || !next) return;
    function step(dir) { track.scrollBy({ left: dir * Math.max(200, track.clientWidth * 0.85), behavior: smooth ? "smooth" : "auto" }); }
    function update() {
      var max = track.scrollWidth - track.clientWidth - 2;
      nav.hidden = max <= 0;
      prev.disabled = track.scrollLeft <= 2;
      next.disabled = track.scrollLeft >= max;
    }
    prev.addEventListener("click", function () { step(-1); });
    next.addEventListener("click", function () { step(1); });
    track.setAttribute("tabindex", "0");
    track.addEventListener("keydown", function (e) {
      if (e.target !== track) return;
      if (e.key === "ArrowLeft") { e.preventDefault(); step(-1); }
      else if (e.key === "ArrowRight") { e.preventDefault(); step(1); }
    });
    track.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    update();
  }
  function init() { Array.prototype.forEach.call(document.querySelectorAll("[data-carousel]"), setup); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
