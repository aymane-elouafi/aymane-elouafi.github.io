// ===== Note pages: find in note, copy buttons, "on this page" tracking, lightbox =====
// (also loaded on the live project pages, for the lightbox and the README's code blocks)

const content = document.getElementById("content");
const searchBox = document.getElementById("post-search");
const countLabel = document.getElementById("post-search-count");

// keep the original post so we can restore it when the search changes
const originalHTML = content ? content.innerHTML : "";

let marks = [];      // the <mark> elements currently highlighted
let current = -1;    // which match we are focused on

// highlight every occurrence of "query" inside the post content
function runSearch(query) {
  // always start from the clean post
  content.innerHTML = originalHTML;
  marks = [];
  current = -1;

  if (!query) {
    countLabel.hidden = true;
    return;
  }

  const safe = query.toLowerCase();

  // walk every piece of text in the post and wrap the matches
  const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
  const textNodes = [];
  let node;
  while ((node = walker.nextNode())) {
    if (!node.parentNode.closest(".code-head, .anchor")) textNodes.push(node);
  }

  textNodes.forEach(function (textNode) {
    const text = textNode.nodeValue;
    const lower = text.toLowerCase();
    if (!lower.includes(safe)) return;

    const frag = document.createDocumentFragment();
    let i = 0, hit;
    while ((hit = lower.indexOf(safe, i)) !== -1) {
      if (hit > i) frag.appendChild(document.createTextNode(text.slice(i, hit)));
      const mark = document.createElement("mark");
      mark.className = "hl";
      mark.textContent = text.slice(hit, hit + safe.length);
      frag.appendChild(mark);
      marks.push(mark);
      i = hit + safe.length;
    }
    if (i < text.length) frag.appendChild(document.createTextNode(text.slice(i)));
    textNode.parentNode.replaceChild(frag, textNode);
  });

  countLabel.hidden = false;
  if (marks.length === 0) {
    countLabel.textContent = "No match";
  } else {
    jumpTo(0);
  }
}

// focus one match: highlight it stronger and scroll to it
function jumpTo(index) {
  if (!marks.length) return;
  if (current >= 0 && marks[current]) marks[current].classList.remove("active");
  current = (index + marks.length) % marks.length;
  marks[current].classList.add("active");
  marks[current].scrollIntoView({ block: "center", behavior: "smooth" });
  countLabel.textContent = (current + 1) + " of " + marks.length + " · Enter for next";
}

let timer;
searchBox && searchBox.addEventListener("input", function () {
  clearTimeout(timer);
  timer = setTimeout(function () { runSearch(searchBox.value.trim()); }, 150);
});

searchBox && searchBox.addEventListener("keydown", function (e) {
  if (e.key === "Enter") {
    e.preventDefault();
    jumpTo(current + (e.shiftKey ? -1 : 1));
  } else if (e.key === "Escape") {
    searchBox.value = "";
    runSearch("");
  }
});


// ===== Copy buttons =====
// Quick-reference rows carry their command in data-copy. Code blocks copy
// their text; in a terminal block that is only the commands, not the output.
document.addEventListener("click", function (e) {
  const btn = e.target.closest && e.target.closest(".copy-btn");
  if (!btn) return;
  let text = btn.getAttribute("data-copy");
  if (text == null) {
    const pre = btn.closest(".codeblock").querySelector("pre");
    const cmds = pre.querySelectorAll(".tok-cmd");
    text = cmds.length
      ? Array.prototype.map.call(cmds, function (c) { return c.textContent.trim(); }).filter(Boolean).join("\n")
      : pre.textContent.replace(/\n$/, "");
  }
  navigator.clipboard.writeText(text).then(function () {
    btn.textContent = "Copied";
    btn.classList.add("is-copied");
    clearTimeout(btn._t);
    btn._t = setTimeout(function () { btn.textContent = "Copy"; btn.classList.remove("is-copied"); }, 1400);
  });
});


// ===== "On this page": closed by default on narrow screens, tracks the current section =====
(function () {
  const toc = document.querySelector(".toc");
  if (!toc) return;
  if (window.matchMedia("(max-width: 1279px)").matches) toc.open = false;
  const list = toc.querySelector(".toc-list");
  const links = Array.prototype.slice.call(toc.querySelectorAll(".toc-list a"));
  if (!links.length || !content) return;

  let ticking = false, lastActive = null;
  function update() {
    ticking = false;
    // headings are looked up each time: the in-note search rebuilds the article
    let active = null;
    const line = 120;
    for (let i = 0; i < links.length; i++) {
      const h = document.getElementById(links[i].getAttribute("href").slice(1));
      if (h && h.getBoundingClientRect().top - line <= 0) active = links[i];
      else if (h) break;
    }
    links.forEach(function (a) {
      const on = a === active;
      a.classList.toggle("is-active", on);
      if (on) a.setAttribute("aria-current", "location"); else a.removeAttribute("aria-current");
    });
    // long contents lists scroll on their own: keep the current entry in view
    if (active && active !== lastActive && list.scrollHeight > list.clientHeight) {
      const y = active.offsetTop;   // relative to the list (it is position: relative)
      if (y < list.scrollTop + 40 || y > list.scrollTop + list.clientHeight - 40) list.scrollTop = y - list.clientHeight / 3;
    }
    lastActive = active;
  }
  window.addEventListener("scroll", function () {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  }, { passive: true });
  update();
  // on narrow screens the contents box closes after a jump
  toc.addEventListener("click", function (e) {
    if (e.target.closest(".toc-list a") && window.matchMedia("(max-width: 1279px)").matches) toc.open = false;
  });
})();


// ===== Image lightbox =====
// Clicking a screenshot opens it in an overlay on the SAME page (no new tab).
// Close: click outside / the X / Esc.  Browse: ← → keys or the arrow buttons.
// One delegated listener, so it keeps working after the in-post search rebuilds the article.
(function () {
  var box = document.createElement("div");
  box.className = "lightbox";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("aria-label", "Image viewer");
  box.hidden = true;
  box.innerHTML =
    '<button class="lb-close" aria-label="Close image">&times;</button>' +
    '<button class="lb-prev" aria-label="Previous image">&#8249;</button>' +
    '<figure><img alt=""><figcaption></figcaption></figure>' +
    '<button class="lb-next" aria-label="Next image">&#8250;</button>';
  document.body.appendChild(box);

  var big = box.querySelector("img");
  var caption = box.querySelector("figcaption");
  var list = [];
  var index = 0;
  var opener = null;

  function isShot(img) {              // skip tiny logos in tables
    var w = parseInt(img.getAttribute("width"), 10);
    return !(w && w <= 120);
  }
  function show(i) {
    index = (i + list.length) % list.length;
    var img = list[index];
    big.src = img.currentSrc || img.src;
    big.alt = img.alt;
    caption.textContent = (img.alt ? img.alt + "  " : "") + "(" + (index + 1) + " / " + list.length + ")";
    var many = list.length > 1;
    box.querySelector(".lb-prev").style.display = many ? "" : "none";
    box.querySelector(".lb-next").style.display = many ? "" : "none";
  }
  function open(img) {
    opener = document.activeElement;
    list = Array.prototype.filter.call(document.querySelectorAll(img.closest(".shots") ? ".shots img" : "#content img"), isShot);
    show(list.indexOf(img));
    box.hidden = false;
    requestAnimationFrame(function () { box.classList.add("open"); });
    document.body.classList.add("lb-lock");
    box.querySelector(".lb-close").focus({ preventScroll: true });
  }
  function close() {
    box.classList.remove("open");
    document.body.classList.remove("lb-lock");
    setTimeout(function () { box.hidden = true; big.removeAttribute("src"); }, 180);
    if (opener && opener.focus) opener.focus({ preventScroll: true });
  }

  document.addEventListener("click", function (e) {
    var img = e.target.closest && e.target.closest("#content img, .shots img");
    if (!img) return;
    e.preventDefault();               // stops the link from opening a new tab
    if (isShot(img)) open(img);
  });
  box.addEventListener("click", function (e) {
    if (e.target === box || e.target.closest(".lb-close") || e.target === big.parentNode) close();
    else if (e.target.closest(".lb-prev")) show(index - 1);
    else if (e.target.closest(".lb-next")) show(index + 1);
  });
  document.addEventListener("keydown", function (e) {
    if (box.hidden) return;
    if (e.key === "Escape") close();
    else if (e.key === "ArrowLeft") show(index - 1);
    else if (e.key === "ArrowRight") show(index + 1);
  });
})();
