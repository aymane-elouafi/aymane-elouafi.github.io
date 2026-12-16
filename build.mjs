// ============================================================
//  Build script for aymaneelouafi.me
//  ----------------------------------------------------------
//  Turns your Markdown notes into real HTML pages so Google
//  and AI crawlers can read them (good for SEO).
//
//  HOW TO ADD A POST:
//    1. Write your notes in posts/<id>.md
//    2. Add a block at the TOP of posts.json (with a cheatsheet)
//    3. Run:  node build.mjs
//    4. git add -A && git commit && git push
//
//  It generates: index.html, one <id>.html per post, one page per
//  live project, sitemap.xml and robots.txt.
//  The design system (colors, type, components) is in DESIGN.md.
// ============================================================

import { readFileSync, writeFileSync, existsSync } from "fs";
import { createHash } from "crypto";
import { marked } from "marked";
import { parse } from "node-html-parser";

// ---- settings you might change one day ----
const SITE = "https://aymaneelouafi.me";
const AUTHOR = "Aymane Elouafi";
const LINKEDIN = "https://www.linkedin.com/in/aymane-elouafi";
const GITHUB = "https://github.com/aymane-elouafi";
const HTB = "https://profile.hackthebox.com/profile/019fc7ef-cecd-73b9-839f-3b4b881896dc";
// add more profile URLs here (X/Twitter...) to strengthen identity
const SAME_AS = [LINKEDIN, GITHUB, HTB];
const ROLE = "Cybersecurity Engineer";
const GA_ID = "G-V2R1YY0P62"; // Google Analytics measurement ID
const CLARITY_ID = "zds571drnj"; // Microsoft Clarity project ID
const FONTS = "https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght,SOFT,WONK@0,9..144,500..700,100,1;1,9..144,500..700,100,1&family=Figtree:ital,wght@0,400..700;1,400..600&family=IBM+Plex+Mono:wght@400;500;600&display=swap";

const posts = JSON.parse(readFileSync("posts.json", "utf8"));
const methodology = JSON.parse(readFileSync("methodology.json", "utf8"));

// living projects (projects.json) + their GitHub snapshots (live/*.json, written by sync-live.mjs)
const projects = JSON.parse(readFileSync("projects.json", "utf8"));
const live = Object.fromEntries(projects.map(p =>
  [p.id, existsSync(`live/${p.id}.json`) ? JSON.parse(readFileSync(`live/${p.id}.json`, "utf8")) : null]));

// changes whenever a css/js file changes, so browsers load the newest copy.
// A content hash (not the time) keeps builds identical, so the CI bot and a
// local build never conflict over nothing.
const VER = createHash("sha1")
  .update(["style.css", "menu.js", "post.js", "home.js", "live.js"].map(f => existsSync(f) ? readFileSync(f, "utf8") : "").join("|"))
  .digest("hex").slice(0, 10);

// escape text that goes inside an HTML attribute (meta tags, etc.)
function attr(s) {
  return String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;")
    .replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
// escape text that goes inside HTML (cheat sheet, etc.)
function esc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
// "2026-10-28" -> "28 Oct 2026"
function fmtDate(iso) {
  const [y, m, d] = String(iso).slice(0, 10).split("-");
  return `${+d} ${MONTHS[+m - 1]} ${y}`;
}
function slug(s) {
  return String(s).toLowerCase().replace(/&[a-z]+;/g, " ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
}
const hasTag = (p, t) => (p.tags || []).includes(t);
const isNote = p => !hasTag(p, "project") && !hasTag(p, "walkthrough");
// sidebar titles: "Footprinting SMTP" reads as "SMTP" inside the Footprinting section
const navTitle = p => p.title.replace(/^Footprinting\s+/, "");

// the notes filed under a methodology section (its series, newest last, plus explicit ids)
function sectionPosts(sec) {
  const ids = [];
  if (sec.series) posts.filter(p => p.series === sec.series).slice().reverse().forEach(p => ids.push(p.id));
  if (sec.posts) sec.posts.forEach(id => ids.push(id));
  return [...new Set(ids)].map(id => posts.find(p => p.id === id)).filter(Boolean).filter(isNote);
}
const phasePosts = ph => ph.sections.flatMap(sectionPosts);
const pad2 = n => String(n).padStart(2, "0");

// A painting = the static scene as an <img> (rasterized once, cached across pages)
// + an inline overlay with only the few parts that move (cheap to animate).
const ART = name => readFileSync(`art/${name}.svg`, "utf8").trim();
const ART_ALT = {
  hero: "A painting of the enterprise lab as a walled town at dawn: the gatehouse with a green flag is the firewall, the watchtower sweeping its light is the IDS, and a traveller in a red cloak walks up the road.",
  balloon: "A painting of reconnaissance from above: a striped hot-air balloon with a lookout and a telescope drifts over patchwork fields, dropping map pins on the houses it has found.",
  river: "A painting of attack detection: a river of requests flows through a fishing net; the blue fish (normal traffic) swim on, the red ones (attacks) are caught.",
};
const ART_SIZE = { hero: [600, 720], balloon: [600, 450], river: [600, 450], night: [1200, 300] };
function painting(name, { motion = false, pos = "" } = {}) {
  const [w, h] = ART_SIZE[name];
  const alt = ART_ALT[name] || "";
  return `<div class="painting-frame${pos ? ` pos-${pos}` : ""}"><img src="/art/${name}.svg" alt="${attr(alt)}" width="${w}" height="${h}"${name === "hero" ? "" : ' loading="lazy"'} decoding="async">${motion ? ART(`${name}-motion`) : ""}</div>`;
}
// every note takes the color and the painted stamp of its methodology phase
const PHASE = {};
methodology.forEach(ph => phasePosts(ph).forEach(p => { PHASE[p.id] = ph.id; }));
posts.forEach(p => { if (hasTag(p, "walkthrough")) PHASE[p.id] = "walk"; if (hasTag(p, "project")) PHASE[p.id] = "project"; });
const STAMPS = new Set(["recon", "vuln", "exploit", "post", "lateral", "ad", "walk"]);
const stamp = (key, size, cls) => STAMPS.has(key) ? `<img class="${cls}" src="/art/phase-${key}.svg" alt="" width="${size}" height="${size}">` : "";

// ---- small inline icons (stroke = currentColor) ----
const ICON = {
  menu: `<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M3 5.5h14M3 10h14M3 14.5h14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  close: `<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  search: `<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M13 13l4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  github: `<svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>`,
  linkedin: `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><rect x="0.5" y="0.5" width="15" height="15" rx="3" fill="currentColor"/><g class="cut"><circle cx="4.4" cy="4.3" r="1.25"/><rect x="3.3" y="6.3" width="2.2" height="6.4" rx=".4"/><path d="M7.4 6.3h2.1v.9c.4-.7 1.2-1.1 2.1-1.1 1.6 0 2.4 1 2.4 2.9v3.7h-2.2V9.3c0-.9-.3-1.4-1.1-1.4-.8 0-1.2.6-1.2 1.4v3.4H7.4z"/></g></svg>`,
  arrow: `<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M5 11L11 5M6 5h5v5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
};
// the "A" mark, same drawing as the favicon
const MARK = `<svg class="brand-mark" viewBox="0 0 100 100" aria-hidden="true"><path class="bm-tile" d="M15 7 C 35 2 69 2 87 8 C 96 13 98 35 97 55 C 96 74 95 89 85 94 C 66 99 33 98 14 94 C 5 90 3 70 3 50 C 3 30 5 12 15 7 Z"/><path class="bm-shine" d="M17 14 C 34 9 58 9 74 12 C 60 15 40 16 22 22 Z"/><path class="bm-a" d="M29 79 L50 21 L71 79 M37.5 60 L62.5 60"/></svg>`;
const ext = (href, text, cls = "") => `<a${cls ? ` class="${cls}"` : ""} href="${href}" target="_blank" rel="noopener">${text}</a>`;

// The shared <head>. Every page gets proper SEO + social tags.
function head({ title, description, canonical, ogType, jsonld }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <!-- Google Analytics (gtag.js) - counts your visitors -->
  <script async src="https://www.googletagmanager.com/gtag/js?id=${GA_ID}"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
    gtag('config', '${GA_ID}');
  </script>
  <!-- Microsoft Clarity - heatmaps and session recordings -->
  <script type="text/javascript">
    (function(c,l,a,r,i,t,y){
        c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
        t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
        y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
    })(window, document, "clarity", "script", "${CLARITY_ID}");
  </script>

  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${attr(title)}</title>
  <meta name="description" content="${attr(description)}">
  <meta name="author" content="${attr(AUTHOR)}">
  <meta name="robots" content="index, follow, max-image-preview:large">
  <meta name="google-site-verification" content="P6WC3YGSehH9r2o-Lon_-tKZGpFiOWJjHD41vtJqLsk">
  <meta name="theme-color" content="#fbf6ec">
  <meta name="color-scheme" content="light">
  <link rel="canonical" href="${attr(canonical)}">
  <link rel="icon" href="/favicon.ico" sizes="48x48">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="/favicon-512.png" type="image/png" sizes="512x512">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">

  <!-- Open Graph (Facebook, LinkedIn, Discord...) -->
  <meta property="og:type" content="${ogType}">
  <meta property="og:title" content="${attr(title)}">
  <meta property="og:description" content="${attr(description)}">
  <meta property="og:url" content="${attr(canonical)}">
  <meta property="og:site_name" content="${attr(AUTHOR)}">
  <meta property="og:image" content="${SITE}/images/og.png">

  <!-- Twitter / X -->
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${attr(title)}">
  <meta name="twitter:description" content="${attr(description)}">
  <meta name="twitter:image" content="${SITE}/images/og.png">

  <script type="application/ld+json">
${JSON.stringify(jsonld, null, 2)}
  </script>

  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="${FONTS}" rel="stylesheet">
  <link rel="stylesheet" href="/style.css?v=${VER}">
  <script defer src="/menu.js?v=${VER}"></script>
</head>`;
}

// ---- site header: brand, the two sections, and the profile links.
//      `section` marks where the page belongs ("projects" | "notes"); on the
//      home page menu.js moves the mark as you scroll. ----
function siteHeader(withMenu = false, section = "") {
  const navLink = (id, label, extra = "") =>
    `<a href="/#${id}" data-nav="${id}"${section === id ? ' class="is-current" aria-current="true"' : ""}>${label}${extra}</a>`;
  return `  <a class="skip-link" href="#main">Skip to content</a>
  <header class="site-header">
    <div class="site-header-inner">
${withMenu ? `      <button class="menu-toggle" type="button" aria-controls="sidebar" aria-expanded="false" aria-label="Open the notes menu">${ICON.menu}</button>\n` : ""}      <a class="brand" href="/" aria-label="${AUTHOR}, home">${MARK}<span class="brand-text"><span class="brand-name">${AUTHOR}</span><span class="brand-role">${ROLE}</span></span></a>
      <nav class="site-nav" aria-label="Main">
        ${navLink("projects", "Projects", `<span class="nav-pulse" title="${projects.length} projects update live from GitHub"><span class="live-dot" aria-hidden="true"></span></span>`)}
        ${navLink("notes", "Notes")}
      </nav>
      <div class="site-actions">
        <a class="icon-btn" href="${GITHUB}" target="_blank" rel="noopener" aria-label="GitHub profile">${ICON.github}</a>
        <a class="btn-connect" href="${LINKEDIN}" target="_blank" rel="noopener" aria-label="Connect on LinkedIn">${ICON.linkedin}<span>Connect</span></a>
      </div>
    </div>
  </header>`;
}

function siteFooter() {
  return `  <footer class="site-footer">
    <div class="footer-art" aria-hidden="true"><img src="/art/night.svg" alt="" width="1200" height="300" loading="lazy" decoding="async">${ART("night-motion")}</div>
    <div class="site-footer-inner">
      <div class="footer-id">
        <strong>${AUTHOR}</strong>
        <p>${ROLE}. Notes, write-ups and live projects on offensive and defensive security.</p>
      </div>
      <nav class="footer-links" aria-label="Elsewhere">
        ${ext(GITHUB, "GitHub")}
        ${ext(LINKEDIN, "LinkedIn")}
        ${ext(HTB, "Hack The Box")}
      </nav>
      <p class="footer-fine">© ${new Date().getUTCFullYear()} ${AUTHOR}. Written in Markdown, built with a small Node script, synced from GitHub.</p>
    </div>
  </footer>`;
}

// ---- the notes menu on note pages (left column; a drawer on small screens).
//      `currentId` marks the open page. ----
function sidebar(currentId) {
  const walkthroughs = posts.filter(p => hasTag(p, "walkthrough"));
  const projectList = posts.filter(p => hasTag(p, "project"));
  const link = (href, text, cur) =>
    `<li><a href="${href}"${cur ? ' aria-current="page"' : ""}>${esc(text)}</a></li>`;
  const list = (items, toLink) => `<ul>\n${items.map(x => "          " + toLink(x)).join("\n")}\n        </ul>`;
  const group = ({ cls = "", num, label, count, open, body, phase = "" }) => `      <details class="nav-group${cls}"${phase ? ` data-phase="${phase}"` : ""}${open ? " open" : ""}>
        <summary><span class="nav-num">${num}</span><span class="nav-label">${label}</span><span class="nav-count">${count}</span></summary>
        ${body}
      </details>`;

  const liveHtml = group({
    cls: " nav-live", num: `<span class="live-dot" aria-hidden="true"></span>`, label: "Live projects", count: projects.length, open: true,
    body: list(projects, p => link(`/${p.id}.html`, p.title, p.id === currentId)),
  });

  const phasesHtml = methodology.map(ph => {
    const all = phasePosts(ph);
    if (!all.length) {
      return `      <div class="nav-group nav-empty" data-phase="${ph.id}"><span class="nav-num">${pad2(ph.num)}</span><span class="nav-label">${esc(ph.title)}</span><span class="nav-soon">soon</span></div>`;
    }
    const body = ph.sections.map(sec => {
      const items = sectionPosts(sec);
      return items.length ? `<p class="nav-sec">${esc(sec.title)}</p>\n        ${list(items, p => link(`/${p.id}.html`, navTitle(p), p.id === currentId))}` : "";
    }).filter(Boolean).join("\n        ");
    return group({ num: pad2(ph.num), label: esc(ph.title), count: all.length, open: true, body, phase: ph.id });
  }).join("\n");

  const extra = (label, items, phase) => items.length ? group({
    num: "", label, count: items.length, open: items.some(p => p.id === currentId), phase,
    body: list(items, p => link(`/${p.id}.html`, p.title, p.id === currentId)),
  }) : "";

  return `  <aside class="sidebar" id="sidebar" aria-label="Notes">
    <div class="sidebar-head">
      <span>Notes</span>
      <button class="sidebar-close" type="button" aria-label="Close the notes menu">${ICON.close}</button>
    </div>
    <nav class="sidebar-inner" aria-label="All notes">
${liveHtml}
      <p class="nav-title">Methodology</p>
${phasesHtml}
      <p class="nav-title">More</p>
${extra("Project write-ups", projectList, "project")}
${extra("Walkthroughs", walkthroughs, "walk")}
    </nav>
  </aside>
  <div class="backdrop" id="backdrop" hidden></div>`;
}

// ---- Markdown -> article HTML ----
marked.setOptions({ breaks: true, gfm: true });

const CODE_LANG = {
  sh: "Terminal", shell: "Terminal", bash: "Terminal", zsh: "Terminal", console: "Terminal", shellsession: "Terminal",
  terminal: "Terminal", powershell: "PowerShell", ps1: "PowerShell", cmd: "Command prompt", python: "Python", py: "Python",
  sql: "SQL", php: "PHP", js: "JavaScript", javascript: "JavaScript", json: "JSON", yaml: "YAML", yml: "YAML", xml: "XML",
  html: "HTML", conf: "Config", ini: "Config", txt: "Text", text: "Text", http: "HTTP", c: "C", go: "Go", ruby: "Ruby",
  perl: "Perl", dockerfile: "Dockerfile", nginx: "Nginx", diff: "Diff", md: "Markdown", csv: "CSV",
};
const SHELLISH = new Set(["", "sh", "shell", "bash", "zsh", "console", "shellsession", "terminal", "powershell", "ps1", "cmd", "txt", "text"]);
// a shell prompt at the start of a line (the code is HTML-escaped, so ">" is "&gt;")
const PROMPT = /^((?:[\w.-]+@[\w.-]+(?:\[[^\]\n]*\])?(?::[^\s$#]*)?\s?[$#])|(?:\[[^\]\n]+\][$#])|\$|(?:msf\d*(?: [\w/()-]+)? ?&gt;)|(?:\*Evil-WinRM\* PS [^\n]*?&gt;)|(?:PS [A-Za-z]:\\[^\n]*?&gt;)|(?:cpan\[\d+\]&gt;)|(?:(?:mysql|SQL|ftp|sqlite3?)&gt;)|(?:smb: [^\n]*?\\&gt;))(?= |$)/;

// code blocks get a header (language + copy button); terminal prompts are split
// from the command so the command stands out and "Copy" grabs only commands
function enhance(html) {
  html = html.replace(/<pre><code(?: class="language-([\w+-]+)")?>([\s\S]*?)<\/code><\/pre>/g, (m, lang = "", body) => {
    const l = lang.toLowerCase();
    let prompts = 0;
    if (SHELLISH.has(l)) {
      body = body.split("\n").map(line => {
        const p = line.match(PROMPT);
        if (!p) return line;
        prompts++;
        return `<span class="tok-prompt">${p[1]}</span><span class="tok-cmd">${line.slice(p[1].length)}</span>`;
      }).join("\n");
    }
    const label = CODE_LANG[l] || (l ? l.toUpperCase() : prompts ? "Terminal" : "Output");
    return `<div class="codeblock"><div class="code-head"><span>${esc(label)}</span><button class="copy-btn" type="button">Copy</button></div><pre${prompts ? ' class="has-prompt"' : ""}><code${lang ? ` class="language-${lang}"` : ""}>${body}</code></pre></div>`;
  });
  return html.replace(/<table>/g, '<div class="table-wrap"><table>').replace(/<\/table>/g, "</table></div>");
}

function renderPost(post) {
  const md = readFileSync(`posts/${post.id}.md`, "utf8");
  let html = marked.parse(md);

  // plain text of the post, used by the search on the home page + reading time
  const searchText = parse(html).text.replace(/\s+/g, " ").trim();

  // The only <h1> on the page is the post title (better for SEO). Notes use
  // different top levels, so shift every heading: the shallowest becomes <h2>.
  let minLevel = 7;
  html.replace(/<h([1-6])[ >]/g, (m, d) => { minLevel = Math.min(minLevel, +d); return m; });
  const hasHeadings = minLevel < 7;
  if (hasHeadings && minLevel !== 2) {
    const shift = 2 - minLevel;
    html = html.replace(/<(\/?)h([1-6])([ >])/g, (m, slash, d, tail) => `<${slash}h${Math.min(6, Math.max(2, +d + shift))}${tail}`);
  }
  // a paragraph that is only bold text ("**What IPMI is**") is a heading in these notes;
  // label lines that end with ":" stay as they are
  const lvl = hasHeadings ? 3 : 2;
  html = html.replace(/<p><strong>([^<]{1,90})<\/strong><\/p>/g, (m, t) => /:\s*$/.test(t) ? m : `<h${lvl}>${t.trim()}</h${lvl}>`);

  // ids + a hover "#" link on every section heading, and the table of contents
  const root = parse(html);
  const toc = [], used = new Set();
  root.querySelectorAll("h2, h3").forEach(h => {
    const text = h.text.trim();
    const base = slug(text) || "section";
    let id = base, n = 2;
    while (used.has(id)) id = `${base}-${n++}`;
    used.add(id);
    h.setAttribute("id", id);
    h.insertAdjacentHTML("beforeend", `<a class="anchor" href="#${id}" aria-label="Link to this section">#</a>`);
    toc.push({ level: +h.tagName[1], id, text: text.replace(/\s*:\s*$/, "") });
  });
  html = root.toString();

  // screenshots: lazy-loaded, clickable (post.js opens them in the lightbox)
  html = html.replace(/<img ([^>]*?)src="([^"]+)"([^>]*)>/g,
    (m, a, src, b) => `<a href="${src}" target="_blank" rel="noopener"><img ${a}src="${src}"${b} loading="lazy" decoding="async"></a>`);

  // rewrite old-style links between posts: post.html?id=ftp -> ftp.html
  html = html.replace(/href="post\.html\?id=([a-z0-9_-]+)"/g, 'href="$1.html"');

  const minutes = Math.max(1, Math.round(searchText.split(" ").length / 200));
  return { html: enhance(html), toc, searchText, minutes };
}

// ---- quick reference (the post's cheat sheet) ----
function cheatSheet(post) {
  if (!post.cheatsheet || !post.cheatsheet.length) return "";
  const rows = post.cheatsheet.map(c => `          <div class="cheat-row">
            <code>${esc(c.cmd)}</code>
            <span class="cheat-desc">${esc(c.desc)}</span>
            <button class="copy-btn" type="button" data-copy="${attr(c.cmd)}" aria-label="Copy: ${attr(c.cmd)}">Copy</button>
          </div>`).join("\n");
  return `      <details class="cheatsheet" open>
        <summary><h2>Quick reference</h2><span class="cheat-count">${post.cheatsheet.length} commands</span></summary>
        <div class="cheat-body">
${rows}
        </div>
      </details>`;
}

// ---- "on this page" + find-in-note ----
function railHtml(toc) {
  const items = toc.length >= 2
    ? `\n          <ol class="toc-list">\n${toc.map(t => `            <li class="toc-l${t.level}"><a href="#${t.id}">${esc(t.text)}</a></li>`).join("\n")}\n          </ol>`
    : "";
  return `      <aside class="doc-rail" aria-label="On this page">
        <details class="toc" open>
          <summary>${items ? "On this page" : "Find in this note"}</summary>
          <div class="toc-search">
            ${ICON.search}
            <input id="post-search" type="search" placeholder="Find in this note" aria-label="Find in this note" autocomplete="off">
            <p id="post-search-count" class="search-count" aria-live="polite" hidden></p>
          </div>${items}
        </details>
      </aside>`;
}

// ---- end of a post: tags, previous / next in the series, the whole series ----
function docFoot(post) {
  const tags = (post.tags || []).filter(t => t !== "project" && t !== "walkthrough");
  const tagLine = tags.length ? `        <p class="doc-tags">Topics: ${tags.map(t => `<span>${esc(t)}</span>`).join("")}</p>` : "";
  if (!post.series) return `      <footer class="doc-foot">\n${tagLine}\n      </footer>`;
  const inSeries = posts.filter(p => p.series === post.series).slice().reverse(); // oldest first
  const i = inSeries.findIndex(p => p.id === post.id);
  const prev = inSeries[i - 1], next = inSeries[i + 1];
  const pager = inSeries.length > 1 ? `        <nav class="pager" aria-label="${attr(post.series)}">
          ${prev ? `<a class="pager-prev" href="/${prev.id}.html" rel="prev"><small>← Previous</small><span>${esc(prev.title)}</span></a>` : "<span></span>"}
          ${next ? `<a class="pager-next" href="/${next.id}.html" rel="next"><small>Next →</small><span>${esc(next.title)}</span></a>` : ""}
        </nav>
        <details class="series-list">
          <summary>All ${inSeries.length} posts in ${esc(post.series)}</summary>
          <ol>
${inSeries.map(p => `            <li>${p.id === post.id ? `<span aria-current="page">${esc(p.title)}</span>` : `<a href="/${p.id}.html">${esc(p.title)}</a>`}</li>`).join("\n")}
          </ol>
        </details>` : "";
  return `      <footer class="doc-foot">
${tagLine}
${pager}
      </footer>`;
}

// ============================================================
//  Build each post page
// ============================================================
const searchIndex = [];
const postMinutes = {};

for (const post of posts) {
  const { html, toc, searchText, minutes } = renderPost(post);
  postMinutes[post.id] = minutes;
  const canonical = `${SITE}/${post.id}.html`;
  const isProject = hasTag(post, "project");

  searchIndex.push({
    id: post.id, title: post.title, description: post.description,
    series: post.series || "", tags: post.tags, date: post.date, text: searchText,
  });

  // Breadcrumb: Home > [Series] > Title  — helps Google show structured
  // breadcrumbs under the result and understand the site hierarchy.
  const crumbs = [{ "@type": "ListItem", "position": 1, "name": AUTHOR, "item": SITE + "/" }];
  if (post.series) crumbs.push({ "@type": "ListItem", "position": 2, "name": post.series });
  crumbs.push({ "@type": "ListItem", "position": crumbs.length + 1, "name": post.title, "item": canonical });

  const jsonld = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BlogPosting",
        "headline": post.title,
        "description": post.description,
        "datePublished": post.date,
        "dateModified": post.date,
        "author": { "@type": "Person", "name": AUTHOR, "@id": SITE + "/#person", "url": SITE },
        "publisher": { "@type": "Person", "name": AUTHOR, "url": SITE },
        "mainEntityOfPage": { "@type": "WebPage", "@id": canonical },
        "url": canonical,
        "image": `${SITE}/images/og.png`,
        "keywords": post.tags.join(", "),
        "articleSection": post.series || "Notes",
        "inLanguage": "en",
      },
      { "@type": "BreadcrumbList", "itemListElement": crumbs },
    ],
  };

  // "Part 3 of 16 in Footprinting Services"
  let partOf = "";
  if (post.series) {
    const inSeries = posts.filter(p => p.series === post.series).slice().reverse();
    if (inSeries.length > 1) partOf = `<span>Part ${inSeries.findIndex(p => p.id === post.id) + 1} of ${inSeries.length} in ${esc(post.series)}</span>`;
  }

  const page = `${head({
    title: `${post.title} · ${AUTHOR}`,
    description: post.description,
    canonical,
    ogType: "article",
    jsonld,
  })}
<body class="page-doc" data-phase="${PHASE[post.id] || "project"}">
${siteHeader(true, isProject ? "projects" : "notes")}
  <div class="doc-shell">
${sidebar(post.id)}
    <main id="main" class="doc">
      <header class="doc-head">
        <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a><span aria-hidden="true">/</span><a href="/#${isProject ? "projects" : "notes"}">${isProject ? "Projects" : "Notes"}</a>${post.series && !isProject ? `<span aria-hidden="true">/</span><span>${esc(post.series)}</span>` : ""}</nav>
        <div class="doc-title">
          ${stamp(PHASE[post.id], 88, "doc-stamp")}
          <div>
            <h1>${esc(post.title)}</h1>
            <p class="doc-dek">${esc(post.description)}</p>
          </div>
        </div>
        <p class="doc-meta"><time datetime="${attr(post.date)}">${fmtDate(post.date)}</time><span>${minutes} min read</span>${partOf}</p>
      </header>
${railHtml(toc)}
      <div class="doc-body">
${cheatSheet(post)}
        <article id="content" class="prose">
${html}
        </article>
${docFoot(post)}
      </div>
    </main>
  </div>
${siteFooter()}
  <script src="/post.js?v=${VER}"></script>
</body>
</html>
`;
  writeFileSync(`${post.id}.html`, page);
  console.log("built", post.id + ".html");
}

// ============================================================
//  LIVING PROJECT PAGES (projects.json + live/<id>.json)
//  Rebuilt by the CI pipeline whenever a project repo changes;
//  live.js then keeps them moving in the browser.
// ============================================================
const LANG_COLORS = { Python: "#3572A5", Shell: "#5a9e2f", JavaScript: "#d4b106", CSS: "#663399", HTML: "#e34c26", Go: "#00ADD8", Dockerfile: "#384d54" };

function progressOf(d) {
  const ms = (d && d.milestones) || [];
  if (!ms.length) return { pct: 0, done: 0, wip: 0, total: 0 };
  const done = ms.filter(m => m.status === "done").length;
  const wip = ms.filter(m => m.status === "wip").length;
  return { pct: Math.round(((done + wip * 0.5) / ms.length) * 100), done, wip, total: ms.length };
}
// a progress bar: done in green, in-progress in amber
function meter(prog) {
  const w = n => prog.total ? ((n / prog.total) * 100).toFixed(1) : 0;
  return `<span class="meter" role="img" aria-label="${prog.done} of ${prog.total} milestones done${prog.wip ? `, ${prog.wip} in progress` : ""}"><i class="m-done" style="width:${w(prog.done)}%"></i><i class="m-wip" style="width:${w(prog.wip)}%"></i></span>`;
}

// commits per day over the 21 days that end with the last push (deterministic)
function sparkline(d, w = 120, h = 28) {
  if (!d || !d.commits.length) return "";
  const end = new Date(d.pushed_at); end.setUTCHours(23, 59, 59, 999);
  const bins = Array(21).fill(0);
  d.commits.forEach(c => { const i = 20 - Math.floor((end - new Date(c.date)) / 864e5); if (i >= 0 && i < 21) bins[i]++; });
  const max = Math.max(1, ...bins);
  const bw = w / 21;
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="commits per day over the last 21 days">${bins.map((v, i) =>
    `<rect x="${(i * bw + 1).toFixed(1)}" y="${(h - Math.max(2, v / max * h)).toFixed(1)}" width="${(bw - 2).toFixed(1)}" height="${Math.max(2, v / max * h).toFixed(1)}" rx="1"${v ? "" : ' class="zero"'}/>`).join("")}</svg>`;
}

function langBar(d) {
  if (!d) return "";
  const entries = Object.entries(d.languages);
  const total = entries.reduce((s, [, v]) => s + v, 0) || 1;
  const parts = entries.map(([k, v]) => ({ k, p: (v / total) * 100 })).filter(x => x.p >= 0.5);
  if (!parts.length) return "";
  return `<div class="langs-row"><div class="langbar" role="img" aria-label="languages">${parts.map(x => `<i style="width:${x.p.toFixed(1)}%;background:${LANG_COLORS[x.k] || "#8b929b"}"></i>`).join("")}</div>
        <div class="langs">${parts.map(x => `<span><b style="background:${LANG_COLORS[x.k] || "#8b929b"}"></b>${esc(x.k)} ${x.p.toFixed(0)}%</span>`).join("")}</div></div>`;
}

const STATUS_LABEL = { done: "done", wip: "in progress", todo: "planned" };
function milestonesHtml(d) {
  if (!d || !d.milestones || !d.milestones.length) return "";
  return `    <section class="live-section milestones" aria-labelledby="roadmap">
      <header class="live-section-head"><h2 id="roadmap">Roadmap</h2><p>Parsed from the repo on every push.</p></header>
      <ol class="ms-track">
${d.milestones.map((m, i) => `        <li class="ms ms-${m.status}">
          <span class="ms-dot" aria-hidden="true"></span>
          <span class="ms-id">${esc(m.id || String(i + 1))}</span>
          <span class="ms-label">${esc(m.label)}</span>
          ${m.detail ? `<span class="ms-detail">${esc(m.detail)}</span>` : ""}
          <span class="ms-status">${esc(m.statusText && m.status === "wip" ? m.statusText : STATUS_LABEL[m.status])}</span>
        </li>`).join("\n")}
      </ol>
    </section>`;
}

function feedHtml(d) {
  if (!d) return "";
  return `    <section class="live-section feed" aria-labelledby="commits-title">
      <header class="live-section-head"><h2 id="commits-title">Latest commits</h2><p>Straight from GitHub, checked again every two minutes while this page is open.</p></header>
      <div class="term">
        <div class="term-bar"><span>git log · ${esc(d.repo)}</span><span class="feed-state" id="feed-state">snapshot</span></div>
        <ol class="commits" id="commits">
${d.commits.slice(0, 12).map(c => `          <li><a href="${attr(c.url)}" target="_blank" rel="noopener"><span class="sha">${esc(c.sha)}</span><span class="msg">${esc(c.msg)}</span><time datetime="${attr(c.date)}" data-ago="${attr(c.date)}">${esc(c.date.slice(0, 10))}</time></a></li>`).join("\n")}
        </ol>
      </div>
    </section>`;
}

function stepsHtml(d) {
  if (!d || !d.steps || !d.steps.length) return "";
  return `    <section class="live-section steps" aria-labelledby="attack-log">
      <header class="live-section-head"><h2 id="attack-log">Attack log</h2><p>Every screenshot pushed to the repo shows up here. Click one to enlarge it.</p></header>
      <div class="step-grid shots">
${d.steps.map(s => `        <article class="step">
          <header><span class="step-id">${esc(s.id)}</span><span class="step-title">${esc(s.shots[0].caption)}</span><span class="step-n">${s.shots.length} shot${s.shots.length > 1 ? "s" : ""}</span></header>
          <div class="step-shots">${s.shots.map(sh => `<img src="${attr(sh.src)}" alt="${attr(s.id + ": " + sh.caption)}" loading="lazy" decoding="async">`).join("")}</div>
        </article>`).join("\n")}
      </div>
    </section>`;
}

// the repo README, rendered as the body of the living post
function readmeHtml(p, d) {
  if (!d || !d.readme) return "";
  let html = marked.parse(d.readme.replace(/^#\s+.*\n/, ""));          // the page has its own h1
  html = html.replace(/<script[\s\S]*?<\/script>|<iframe[\s\S]*?<\/iframe>/gi, "")   // repo content is data, not code
    .replace(/\son\w+="[^"]*"/gi, "").replace(/href="javascript:[^"]*"/gi, 'href="#"');
  html = html.replace(/<(\/?)h1([ >])/g, "<$1h2$2");                    // the only h1 is the page title
  const abs = (u, kind) => {
    if (/^(https?:|mailto:|#|\/)/.test(u)) return u;
    const path = u.replace(/^\.\//, "");
    const dec = decodeURIComponent(path);
    for (const [prefix, to] of Object.entries(p.linkMap || {})) if (dec.startsWith(prefix)) return to;
    return kind === "img" ? `https://raw.githubusercontent.com/${d.repo}/${d.branch}/${path}` : `${d.url}/blob/${d.branch}/${path}`;
  };
  html = html.replace(/<a href="([^"]+)"/g, (m, u) => {
    const to = abs(u, "a");
    return `<a href="${to}"${/^https?:/.test(to) ? ' target="_blank" rel="noopener"' : ""}`;
  }).replace(/<img ([^>]*?)src="([^"]+)"/g, (m, a, u) => `<img ${a}src="${abs(u, "img")}" loading="lazy"`);
  return `    <section class="live-section readme-section" aria-labelledby="readme-title">
      <header class="live-section-head"><h2 id="readme-title">README</h2><p>Synced from <a href="${attr(d.url)}" target="_blank" rel="noopener">${esc(d.repo)}</a>.</p></header>
      <article id="content" class="prose readme">
${enhance(html)}
      </article>
    </section>`;
}

function chaptersHtml(p) {
  if (!p.chapters) return "";
  return `    <section class="live-section chapters" aria-labelledby="writeups">
      <header class="live-section-head"><h2 id="writeups">Write-ups</h2><p>The long-form posts that come out of this project.</p></header>
      <div class="chapter-grid">
${p.chapters.map(c => `        <a class="chapter ch-${c.status}" href="${attr(c.href)}"${/^https?:/.test(c.href) ? ' target="_blank" rel="noopener"' : ""}><span class="pill pill-${c.status}">${STATUS_LABEL[c.status]}</span><span class="ch-title">${esc(c.title)}</span><span class="ch-go">${c.status === "done" ? "Read the write-up →" : "Follow it on GitHub →"}</span></a>`).join("\n")}
      </div>
    </section>`;
}

const LIVE_ART = { network: "hero", pipeline: "balloon", stream: "river" };
const VIZ_CAPTION = {
  network: "Simulated traffic that follows the lab's real firewall policy. Attack scenarios appear once their screenshots are in the repo. Click a machine for its role and config.",
  pipeline: "How a tool call moves through the agent, then a replay of a real run from the repo's test fixtures.",
};

for (const p of projects) {
  const d = live[p.id];
  const prog = progressOf(d);
  const canonical = `${SITE}/${p.id}.html`;
  const jsonld = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareSourceCode",
        "name": p.title,
        "description": p.description,
        "codeRepository": `https://github.com/${p.repo}`,
        "programmingLanguage": d ? Object.keys(d.languages) : [],
        "author": { "@type": "Person", "name": AUTHOR, "@id": SITE + "/#person", "url": SITE },
        "dateCreated": d ? d.created_at.slice(0, 10) : undefined,
        "dateModified": d ? d.pushed_at.slice(0, 10) : undefined,
        "url": canonical,
        "keywords": p.tags.join(", "),
      },
      { "@type": "BreadcrumbList", "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": AUTHOR, "item": SITE + "/" },
        { "@type": "ListItem", "position": 2, "name": "Live projects" },
        { "@type": "ListItem", "position": 3, "name": p.title, "item": canonical },
      ] },
    ],
  };
  const page = `${head({ title: `${p.title} (live) · ${AUTHOR}`, description: p.description, canonical, ogType: "website", jsonld })}
<body class="page-live">
${siteHeader(false, "projects")}
  <main id="main" class="live-page" data-live="${p.id}" data-repo="${attr(p.repo)}" data-visual="${p.visual}" data-ver="${attr(d ? d.synced_at : "")}">

    <header class="live-hero">
      <div class="live-hero-top">
        <div class="live-hero-text">
          <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a><span aria-hidden="true">/</span><a href="/#projects">Projects</a></nav>
          <p class="live-kicker"><span class="live-tag"><span class="live-dot" aria-hidden="true"></span>Live</span><span>Synced from ${ext(`https://github.com/${attr(p.repo)}`, `<span class="repo-owner">${esc(p.repo.split("/")[0])}/</span>${esc(p.repo.split("/")[1])}`)}</span></p>
          <h1>${esc(p.title)}</h1>
          <p class="lede">${esc(p.tagline)}</p>
        </div>
        <figure class="painting live-art">${painting(LIVE_ART[p.visual], { pos: p.visual === "network" ? "bottom" : "" })}</figure>
      </div>
      <dl class="live-stats">
        <div class="stat stat-wide"><dt>Roadmap</dt><dd>${prog.done} of ${prog.total} done${prog.wip ? ` <span class="stat-wip">· ${prog.wip} in progress</span>` : ""}</dd><dd class="stat-meter">${meter(prog)}</dd></div>
        <div class="stat"><dt>Last push</dt><dd data-ago="${attr(d ? d.pushed_at : "")}" data-push="${attr(p.repo)}">${d ? fmtDate(d.pushed_at) : "-"}</dd></div>
        <div class="stat"><dt>Commits</dt><dd>${d ? d.commit_count : "-"}</dd></div>
        <div class="stat"><dt>Files</dt><dd>${d ? d.files : "-"}</dd></div>
        <div class="stat"><dt>Activity, 21 days</dt><dd>${sparkline(d)}</dd></div>
      </dl>
      ${langBar(d)}
    </header>

    <figure class="viz-frame">
      <div class="viz viz-${p.visual}" id="viz" aria-label="${attr(p.title)} live visualisation"></div>
      ${VIZ_CAPTION[p.visual] ? `<figcaption>${esc(VIZ_CAPTION[p.visual])}</figcaption>` : ""}
    </figure>

${chaptersHtml(p)}
${milestonesHtml(d)}
${stepsHtml(d)}
${feedHtml(d)}
${readmeHtml(p, d)}

  </main>
  <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
${siteFooter()}
  <script src="/post.js?v=${VER}"></script>
  <script src="/live.js?v=${VER}"></script>
</body>
</html>
`;
  writeFileSync(`${p.id}.html`, page);
  console.log("built", p.id + ".html (live)");
}

// ============================================================
//  Build the home page (everything baked in, for SEO)
// ============================================================

// home cards for the live projects
function liveCard(p) {
  const d = live[p.id];
  const prog = progressOf(d);
  return `        <article class="live-card${p.featured ? " is-featured" : ""}" data-color="${p.visual}">
          <div class="lc-top"><span class="live-tag"><span class="live-dot" aria-hidden="true"></span>Live</span><span class="lc-repo">${esc(p.repo.split("/")[1])}</span><span class="lc-push">pushed <b data-ago="${attr(d ? d.pushed_at : "")}" data-push="${attr(p.repo)}">${d ? fmtDate(d.pushed_at) : "-"}</b></span></div>
          <div class="lc-art" aria-hidden="true"><img src="/art/${LIVE_ART[p.visual]}.svg" alt="" width="600" height="${LIVE_ART[p.visual] === "hero" ? 720 : 450}" loading="lazy" decoding="async"></div>
          <div class="lc-viz" data-mini="${p.visual}" data-id="${p.id}" aria-hidden="true"></div>
          <div class="lc-body">
            <h3 class="lc-title"><a href="/${p.id}.html">${esc(p.title)}</a></h3>
            <p class="lc-text">${esc(p.tagline)}</p>
            <div class="lc-progress">${meter(prog)}<span>${prog.done}/${prog.total} milestones</span></div>
          </div>
        </article>`;
}

// what the featured project is working on right now
function nowCard() {
  const p = projects.find(x => x.featured) || projects[0];
  const d = p && live[p.id];
  if (!d) return "";
  const m = d.milestones.find(x => x.status === "wip") || d.milestones.find(x => x.status === "todo");
  const prog = progressOf(d);
  return `      <aside class="now" aria-labelledby="now-title">
        <p class="now-label"><span class="live-dot" aria-hidden="true"></span>Now building</p>
        <h2 class="now-title" id="now-title"><a href="/${p.id}.html">${esc(p.title)}</a></h2>
        ${m ? `<p class="now-step"><span>${esc(m.id ? `Step ${m.id}` : "Next")}</span> ${esc(m.label)}${m.statusText ? ` <em>${esc(m.statusText)}</em>` : ""}</p>` : ""}
        ${meter(prog)}
        <dl class="now-stats">
          <div><dt>Roadmap</dt><dd>${prog.done} of ${prog.total} done</dd></div>
          <div><dt>Last push</dt><dd data-ago="${attr(d.pushed_at)}" data-push="${attr(p.repo)}">${fmtDate(d.pushed_at)}</dd></div>
        </dl>
        <a class="now-link" href="/${p.id}.html">Follow the build →</a>
      </aside>`;
}

const WASH = ["sky", "sand", "sage", "lilac", "peach", "mint"];
function writeupCard(post, i) {
  const tags = post.tags.filter(t => t !== "project").slice(0, 4).join(" · ");
  return `        <li>
          <article class="writeup wash-${WASH[i % WASH.length]}">
            <p class="wu-meta"><time datetime="${attr(post.date)}">${fmtDate(post.date)}</time> · ${postMinutes[post.id]} min read</p>
            <h4 class="wu-title"><a href="/${post.id}.html">${esc(post.title)}</a></h4>
            <p class="wu-text">${esc(post.description)}</p>
            <p class="wu-tags">${esc(tags)}</p>
          </article>
        </li>`;
}

// one note in the methodology index
const kbRow = p => `            <li data-id="${p.id}"><a class="kb-title" href="/${p.id}.html">${esc(p.title)}</a><time datetime="${attr(p.date)}">${fmtDate(p.date)}</time><span class="kb-desc">${esc(p.description)}</span></li>`;

function notesIndex() {
  const phases = methodology.map(ph => {
    const all = phasePosts(ph);
    const secs = ph.sections.map(sec => {
      const items = sectionPosts(sec);
      if (!items.length) return `          <div class="kb-sec is-empty"><h4>${esc(sec.title)}</h4><span class="soon">coming soon</span></div>`;
      return `          <div class="kb-sec">
          <h4>${esc(sec.title)}</h4>
          <ul class="kb-list">
${items.map(kbRow).join("\n")}
          </ul>
          </div>`;
    });
    return `      <li class="kb-phase${all.length ? "" : " is-empty"}" data-phase="${ph.id}">
        <div class="kb-side">${stamp(ph.id, 72, "kb-stamp")}</div>
        <div class="kb-main">
          <div class="kb-phase-head"><span class="kb-num">${pad2(ph.num)}</span><h3>${esc(ph.title)}</h3><span class="kb-count">${all.length ? `${all.length} note${all.length > 1 ? "s" : ""}` : "planned"}</span></div>
          <p class="kb-summary">${esc(ph.summary)}</p>
${all.length ? secs.join("\n") : ""}
        </div>
      </li>`;
  });
  const walkthroughs = posts.filter(p => hasTag(p, "walkthrough"));
  if (walkthroughs.length) {
    phases.push(`      <li class="kb-phase kb-extra" data-phase="walk">
        <div class="kb-side">${stamp("walk", 72, "kb-stamp")}</div>
        <div class="kb-main">
          <div class="kb-phase-head"><span class="kb-num">+</span><h3>Walkthroughs</h3><span class="kb-count">${walkthroughs.length} box${walkthroughs.length > 1 ? "es" : ""}</span></div>
          <p class="kb-summary">Full boxes, start to finish, with the methodology above applied end to end.</p>
          <div class="kb-sec">
          <ul class="kb-list">
${walkthroughs.map(kbRow).join("\n")}
          </ul>
          </div>
        </div>
      </li>`);
  }
  return phases.join("\n");
}

const projectPosts = posts.filter(p => hasTag(p, "project"));
const noteCount = posts.filter(p => !hasTag(p, "project")).length;

const homeDesc = `${AUTHOR} - ${ROLE} interested in offensive and defensive security: penetration testing, detection engineering, SOC operations and incident response. Write-ups and notes.`;

const homeJsonld = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Person",
      "@id": SITE + "/#person",
      "name": AUTHOR,
      "alternateName": ["Aymane El Ouafi", "aymaneelouafi"],
      "jobTitle": ROLE,
      "description": `${AUTHOR} is a cybersecurity engineer interested in offensive and defensive security — penetration testing, detection engineering, SOC operations and incident response.`,
      "url": SITE,
      "image": SITE + "/images/og.png",
      "sameAs": SAME_AS,
      "knowsAbout": ["Penetration Testing", "Detection Engineering", "SOC Operations",
        "Incident Response", "Offensive Security", "Defensive Security",
        "Hack The Box", "Cybersecurity"],
    },
    {
      "@type": "WebSite",
      "@id": SITE + "/#website",
      "url": SITE,
      "name": AUTHOR,
      "description": homeDesc,
      "author": { "@id": SITE + "/#person" },
      "inLanguage": "en",
    },
  ],
};

const home = `${head({
  title: `${AUTHOR} · ${ROLE}`,
  description: homeDesc,
  canonical: SITE + "/",
  ogType: "website",
  jsonld: homeJsonld,
})}
<body class="page-home">
${siteHeader()}
  <main id="main" class="home">

    <!-- ===== INTRO ===== -->
    <section class="hero wrap" aria-labelledby="hero-name">
      <div class="hero-main">
        <p class="eyebrow">${ROLE}</p>
        <h1 id="hero-name">Aymane <span class="flourish fl-red">Elouafi</span></h1>
        <p class="hero-lede">I work on both sides of security: penetration testing, detection engineering, SOC operations and incident response.</p>
        <p class="hero-bio">I like breaking things and catching the people who break things. Lately I've been spending a lot of time on ${ext("https://www.hackthebox.com", "Hack The Box")}, and this is where I write down what I learn so I don't lose it.</p>
        <ul class="hero-links">
          <li>${ext(GITHUB, `GitHub ${ICON.arrow}`)}</li>
          <li>${ext(LINKEDIN, `LinkedIn ${ICON.arrow}`)}</li>
          <li>${ext(HTB, `Hack The Box ${ICON.arrow}`)}</li>
        </ul>
      </div>
      <div class="hero-art">
        <figure class="painting">
          ${painting("hero", { motion: true })}
          <figcaption>The enterprise lab, painted: the firewall guards the gate, the IDS watches from the tower.</figcaption>
        </figure>
${nowCard()}
      </div>
    </section>

    <!-- ===== PROJECTS: live (synced from GitHub) + write-ups ===== -->
    <div class="band band-sky">
    <section id="projects" class="section wrap" aria-labelledby="projects-title">
      <header class="section-head">
        <p class="eyebrow">Projects</p>
        <h2 id="projects-title">Built in the <span class="flourish fl-blue">open</span></h2>
        <p>Live projects are wired to GitHub: a pipeline syncs every push, so their pages change as the work does. Write-ups document finished builds.</p>
      </header>
      <div class="live-grid">
${projects.map(liveCard).join("\n")}
      </div>
      <h3 class="sub-head">Write-ups</h3>
      <ul class="writeups">
${projectPosts.map(writeupCard).join("\n")}
      </ul>
    </section>
    </div>

    <!-- ===== NOTES: the methodology, phase by phase ===== -->
    <div class="band band-paper">
    <section id="notes" class="section wrap" aria-labelledby="notes-title">
      <header class="section-head section-head-split">
        <div>
          <p class="eyebrow">Notes</p>
          <h2 id="notes-title">My methodology, <span class="flourish fl-rasp">phase by phase</span></h2>
          <p>My penetration testing methodology, documented phase by phase while I work through Hack The Box. ${noteCount} notes so far, each with a quick reference of the commands that matter.</p>
        </div>
        <div class="search-field">
          ${ICON.search}
          <input id="search" type="search" placeholder="Search notes" aria-label="Search notes" autocomplete="off">
          <kbd aria-hidden="true">/</kbd>
        </div>
      </header>
      <p id="no-results" class="no-results" role="status" hidden></p>
      <ol class="kb" id="kb">
${notesIndex()}
      </ol>
    </section>
    </div>

  </main>
${siteFooter()}
  <!-- search index for the notes search -->
  <script id="posts-data" type="application/json">${JSON.stringify(searchIndex).replace(/</g, "\\u003c")}</script>
  <script src="/home.js?v=${VER}"></script>
  <script src="/live.js?v=${VER}"></script>
</body>
</html>
`;
writeFileSync("index.html", home);
console.log("built index.html");

// ============================================================
//  sitemap.xml + robots.txt (helps Google find everything)
// ============================================================
const urls = [
  { loc: SITE + "/", lastmod: posts[0].date },
  ...projects.map(p => ({ loc: `${SITE}/${p.id}.html`, lastmod: live[p.id] ? live[p.id].pushed_at.slice(0, 10) : posts[0].date })),
  ...posts.map(p => ({ loc: `${SITE}/${p.id}.html`, lastmod: p.date })),
];
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url>
    <loc>${u.loc}</loc>
    <lastmod>${u.lastmod}</lastmod>
  </url>`).join("\n")}
</urlset>
`;
writeFileSync("sitemap.xml", sitemap);
console.log("built sitemap.xml");

const robots = `User-agent: *
Allow: /

Sitemap: ${SITE}/sitemap.xml
`;
writeFileSync("robots.txt", robots);
console.log("built robots.txt");

console.log("\nDone. " + posts.length + " posts built.");
