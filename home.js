// ===== Home page: search the notes =====
// The methodology index is baked into the page by build.mjs (good for SEO).
// Searching filters it in place: titles, descriptions, tags and the full
// text of every note. Press "/" anywhere to jump to the search box.
(function () {
  "use strict";

  var input = document.getElementById("search");
  var kb = document.getElementById("kb");
  var empty = document.getElementById("no-results");
  if (!input || !kb) return;

  var byId = {};
  JSON.parse(document.getElementById("posts-data").textContent).forEach(function (p) { byId[p.id] = p; });
  var rows = Array.prototype.slice.call(kb.querySelectorAll("li[data-id]"));
  var boxes = Array.prototype.slice.call(kb.querySelectorAll(".kb-sec, .kb-phase"));

  function esc(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  function highlight(text, query) {
    var safe = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return esc(text).replace(new RegExp("(" + esc(safe) + ")", "gi"), "<mark>$1</mark>");
  }
  // a short preview around the match, for when it's only in the body text
  function snippet(text, query) {
    var i = text.toLowerCase().indexOf(query.toLowerCase());
    if (i === -1) return "";
    var start = Math.max(0, i - 50), end = Math.min(text.length, i + query.length + 70);
    return (start > 0 ? "…" : "") + text.slice(start, end) + (end < text.length ? "…" : "");
  }

  function apply() {
    var raw = input.value.trim();
    var q = raw.toLowerCase();
    var words = q.split(/\s+/).filter(Boolean);
    var shown = 0;

    rows.forEach(function (li) {
      var p = byId[li.getAttribute("data-id")];
      var old = li.querySelector(".kb-match");
      if (old) old.remove();
      if (!p) return;
      var meta = (p.title + " " + p.description + " " + p.series + " " + p.tags.join(" ")).toLowerCase();
      var all = meta + " " + p.text.toLowerCase();
      var ok = words.every(function (w) { return all.indexOf(w) !== -1; });
      li.hidden = !ok;
      if (!ok) return;
      shown++;
      // when the hit is only in the body, show where
      if (q && words.length === 1 && meta.indexOf(q) === -1) {
        var s = snippet(p.text, raw);
        if (s) {
          var m = document.createElement("span");
          m.className = "kb-match";
          m.innerHTML = highlight(s, raw);
          li.appendChild(m);
        }
      }
    });

    // while searching, hide sections and phases with nothing left in them
    boxes.forEach(function (box) {
      box.hidden = !!q && !box.querySelector("li[data-id]:not([hidden])");
    });
    empty.hidden = !q || shown > 0;
    if (!empty.hidden) empty.textContent = "No notes match “" + raw + "”.";
  }

  input.addEventListener("input", apply);
  input.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { input.value = ""; apply(); input.blur(); }
  });
  document.addEventListener("keydown", function (e) {
    var t = e.target;
    if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
    if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
    e.preventDefault();
    input.focus();
    input.scrollIntoView({ block: "center", behavior: "smooth" });
  });
})();
