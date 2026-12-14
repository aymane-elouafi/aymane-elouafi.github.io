// ============================================================
//  Header + notes menu
//  - the header gets a hairline once the page scrolls
//  - note pages: below 1024px the notes menu is a drawer. It follows
//    the finger (drag to close), settles with a critically damped
//    spring, and is inert while closed so keyboard focus can't get lost
//    in it. Esc / backdrop / close button all close it.
// ============================================================

(function () {
  "use strict";

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var isDrawer = function () { return window.innerWidth < 1024; };

  // ---------- header hairline ----------
  var header = document.querySelector(".site-header");
  if (header) {
    var onScroll = function () { header.classList.toggle("scrolled", window.scrollY > 4); };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  // ---------- home: the header marks the section you are reading ----------
  var navLinks = [].slice.call(document.querySelectorAll(".site-nav [data-nav]"));
  var navTargets = navLinks.map(function (a) { return document.getElementById(a.getAttribute("data-nav")); });
  if (document.body.classList.contains("page-home") && navTargets.every(Boolean)) {
    var spyQueued = false;
    var spy = function () {
      spyQueued = false;
      var line = (header ? header.offsetHeight : 72) + 120;
      var cur = -1;
      navTargets.forEach(function (sec, i) {
        var r = sec.getBoundingClientRect();
        if (r.top <= line && r.bottom > line) cur = i;
      });
      navLinks.forEach(function (a, i) {
        a.classList.toggle("is-current", i === cur);
        if (i === cur) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
      });
    };
    window.addEventListener("scroll", function () { if (!spyQueued) { spyQueued = true; requestAnimationFrame(spy); } }, { passive: true });
    spy();
  }

  // ---------- the drawer ----------
  var toggle = document.querySelector(".menu-toggle");
  var sidebar = document.getElementById("sidebar");
  var backdrop = document.getElementById("backdrop");
  var closeBtn = sidebar && sidebar.querySelector(".sidebar-close");
  if (!sidebar || !toggle) return;

  sidebar.style.touchAction = "pan-y"; // vertical = native scroll, horizontal = ours

  var W = function () { return sidebar.offsetWidth || 300; };
  var x = -W();            // px: 0 = fully open, -W = closed
  var v = 0;               // px/s
  var target = -W();
  var raf = null, lastT = 0;
  var SCRIM = 1;           // backdrop opacity when fully open (its color carries the alpha)

  function setInert(closed) {
    sidebar.inert = closed && isDrawer();
    if (closed && isDrawer()) sidebar.setAttribute("aria-hidden", "true"); else sidebar.removeAttribute("aria-hidden");
  }

  function paint() {
    sidebar.style.transform = "translateX(" + x + "px)";
    var open = (x + W()) / W();            // 0 closed … 1 open
    if (backdrop) {
      if (open <= 0.001) { backdrop.hidden = true; }
      else { backdrop.hidden = false; backdrop.style.opacity = (open * SCRIM).toFixed(3); }
    }
  }

  function settled() {
    var closed = x <= -W() + 0.5;
    if (closed) document.body.classList.remove("menu-open");
    setInert(closed);
  }

  // critically-damped spring (no overshoot) stepped per frame
  var STIFF = 210, DAMP = 29;
  function step(now) {
    if (!lastT) lastT = now;
    var dt = Math.min((now - lastT) / 1000, 0.032); lastT = now;
    var a = -STIFF * (x - target) - DAMP * v;
    v += a * dt;
    x += v * dt;
    paint();
    if (Math.abs(x - target) < 0.4 && Math.abs(v) < 6) {
      x = target; v = 0; paint();
      raf = null; lastT = 0;
      settled();
      return;
    }
    raf = requestAnimationFrame(step);
  }
  function springTo(t, initialV) {
    target = t;
    if (initialV != null) v = initialV;
    if (t > -W() + 0.5) { document.body.classList.add("menu-open"); setInert(false); }
    if (reduceMotion) {                     // no spring: settle immediately
      if (raf) { cancelAnimationFrame(raf); raf = null; }
      x = t; v = 0; lastT = 0; paint(); settled();
      return;
    }
    lastT = 0;
    if (!raf) raf = requestAnimationFrame(step);
  }

  var isOpen = function () { return target > -W() + 0.5; };
  function open() {
    springTo(0);
    toggle.setAttribute("aria-expanded", "true");
    var cur = sidebar.querySelector('[aria-current="page"]');
    (cur || closeBtn || sidebar).focus({ preventScroll: true });
    if (cur) cur.scrollIntoView({ block: "center" });
  }
  function close(restoreFocus) {
    springTo(-W());
    toggle.setAttribute("aria-expanded", "false");
    if (restoreFocus) toggle.focus({ preventScroll: true });
  }

  toggle.addEventListener("click", function () { isOpen() ? close(true) : open(); });
  if (backdrop) backdrop.addEventListener("click", function () { close(true); });
  if (closeBtn) closeBtn.addEventListener("click", function () { close(true); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && isOpen() && isDrawer()) close(true); });
  // following a link inside the drawer (same-page anchors included) closes it
  sidebar.addEventListener("click", function (e) { if (e.target.closest("a") && isDrawer()) close(false); });

  // ----- drag to close (1:1, with velocity + rubber-band) -----
  var down = false, dragging = false, decided = false, startX = 0, startY = 0, startTx = 0, samples = [];

  function rubber(over) {           // progressive resistance past the open edge
    var c = 0.55, d = W();
    return (over * d * c) / (d + c * Math.abs(over));
  }

  sidebar.addEventListener("pointerdown", function (e) {
    if (!isDrawer() || !isOpen() || (e.pointerType === "mouse" && e.button !== 0)) return;
    down = true; decided = false; dragging = false;
    startX = e.clientX; startY = e.clientY; startTx = x;
    samples = [{ x: e.clientX, t: performance.now() }];
  });

  sidebar.addEventListener("pointermove", function (e) {
    if (!down || !isDrawer()) return;
    var dx = e.clientX - startX, dy = e.clientY - startY;
    if (!decided) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dx) > Math.abs(dy)) {        // horizontal: we take over
        decided = true; dragging = true;
        if (raf) { cancelAnimationFrame(raf); raf = null; lastT = 0; }
        try { sidebar.setPointerCapture(e.pointerId); } catch (_) {}
      } else { decided = true; dragging = false; return; } // vertical: let it scroll
    }
    if (!dragging) return;
    e.preventDefault();
    var nx = startTx + dx;
    if (nx > 0) nx = rubber(nx);                // resist pulling past fully-open
    if (nx < -W()) nx = -W();
    x = nx; paint();
    samples.push({ x: e.clientX, t: performance.now() });
    if (samples.length > 6) samples.shift();
  }, { passive: false });

  function endDrag(e) {
    if (!down) return;
    down = false;
    if (!dragging) { decided = false; return; }
    dragging = false; decided = false;
    try { sidebar.releasePointerCapture(e.pointerId); } catch (_) {}
    var vel = 0;                                 // px/s from the last samples
    if (samples.length >= 2) {
      var a = samples[0], b = samples[samples.length - 1];
      var dt = (b.t - a.t) / 1000;
      if (dt > 0) vel = (b.x - a.x) / dt;
    }
    // project where momentum would carry it, then pick the nearer rest state
    var projected = x + (vel / 1000) * 0.998 / (1 - 0.998);
    var toOpen = projected > -W() / 2;
    springTo(toOpen ? 0 : -W(), vel);
    toggle.setAttribute("aria-expanded", toOpen ? "true" : "false");
  }
  sidebar.addEventListener("pointerup", endDrag);
  sidebar.addEventListener("pointercancel", endDrag);

  // keep things sane across the desktop / mobile boundary
  function sync() {
    if (!isDrawer()) {                 // pinned column on desktop: drop inline styles
      if (raf) { cancelAnimationFrame(raf); raf = null; }
      sidebar.style.transform = "";
      if (backdrop) { backdrop.hidden = true; backdrop.style.opacity = ""; }
      document.body.classList.remove("menu-open");
      target = x = -W();
      toggle.setAttribute("aria-expanded", "false");
      setInert(false);
    } else if (!isOpen()) {
      x = target = -W(); paint(); setInert(true);
    }
  }
  window.addEventListener("resize", sync);
  sync();
})();
