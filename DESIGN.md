# Design

The site is a security engineer's notebook, illustrated. It is warm paper, gouache paintings
and one paint color per methodology phase. The reading surfaces stay calm and light, so the
color lives in the art, the headers and the stamps, never in the body text.
Colors and sizes are tokens at the top of `style.css`. Use the tokens; never hard-code a color.

## Why it looks like this

| Decision | Reason |
|---|---|
| Light theme (dark ink on warm paper) | Reading studies summarized by NN/g favor dark text on a light background for normal vision, especially for small text such as code and tables. Cream (`--paper`) is softer than white and matches the paintings. |
| Paintings and painted stamps | They make the site feel alive and personal, and each one carries a security idea (the lab as a walled town, recon as a balloon, detection as a net). Decoration that means something reads as craft. Generic decoration reads as template. |
| One color per methodology phase | Color then works as wayfinding: blue is recon, ochre is vulnerability assessment, red is exploitation, and so on. The same color shows up in the notes index, the notes menu, the note header, links and code prompts. |
| Article column of about 70 characters (720px at 17px) | Baymard's line-length research puts comfortable reading at 50–75 characters per line. |
| Navigation stays visible on desktop | NN/g found that hiding the main navigation roughly halves discoverability. The notes menu is a drawer only below 1024px. |
| "On this page" list that tracks the current section | NN/g: in-page contents help on long pages if readers notice them, and highlighting the current section makes them noticeable. |

## Type

- **Fraunces** (soft, slightly wonky serif) for headings. Its italic is the "painted word" in a title: `<span class="flourish fl-red">`. Use one flourish per heading at most.
- **Figtree** for everything people read.
- **IBM Plex Mono** only for code, commands, IPs, dates in lists and counters.

## Color

- **Surfaces:** `--paper` (page, with `--grain`), `--surface` (cards), `--sunken` (code, meters), `--tint` (hover). Use `--line` / `--line-strong` for hairlines.
- **Ink:** `--ink` for headings, `--ink-2` for body copy, `--muted` for secondary text, `--faint` for meta only. All pass WCAG AA on paper.
- **Phases:** each phase is set with `[data-phase="recon|vuln|exploit|post|lateral|ad|walk"]`, which redefines `--accent`, `--accent-ink`, `--accent-soft` and `--accent-line`. Put `data-phase` on a container, and links, stamps, meters, the "On this page" marker and terminal prompts inside it follow. Every phase color passes AA on paper and on its own soft tint.
- **The brand:** green `#0a7a4e` is the default accent and the logo color on every page.
- **Live:** red means "live" or "blocked", amber means in progress or an alert, blue means the IDS mirror.
- **Washes** (`--wash-*`) are the soft backgrounds of bands and write-up cards.

## Art (`art/`)

- **Paintings** (`hero`, `balloon`, `river`, `night`) are hand-written SVG drawn in a gouache style: flat shapes without outlines, a lit side and a shadow side, brushed edges (`feDisplacementMap`), and pigment and grain textures on top. Palette: sky blues, peach, lavender mountains, greens, and red, ochre, cobalt and pink roofs.
- **How a painting is placed:** the static scene is an `<img>`, which the browser rasterizes once and caches. The few moving parts (clouds, birds, flags, the IDS beam, stars) live in `*-motion.svg`, which is inlined on top with the same viewBox and crop. This keeps animation cheap: never animate anything inside a filtered group of the static scene. Use `painting(name, { motion, pos })` in `build.mjs`.
- **Stamps** (`phase-*.svg`) are 96×96: a painted blob in the phase's soft color plus one object (telescope, magnifier, padlock, chest, bridge, castle, map).
- **Motion** is slow and ambient (drift, sweep, flutter, twinkle) and is off with `prefers-reduced-motion`.
- **Adding art:** reuse the filters and the palette from an existing file. Keep the subject inside the middle of the canvas so the 4:3 crops on phones still show it. Write an alt text that says what it shows and what it means.

## Layout

- **Home:**
  1. Intro, next to the framed hero painting, with the "Now building" card pinned over its sky.
  2. Projects on a sky band: live cards in their project color, and write-ups on soft washes.
  3. Notes on paper: the methodology index with a stamp per phase, plus search (press `/`).
  4. The night footer.
- **Note pages:** notes menu on the left, article in the middle, "On this page" plus find-in-note on the right.
  - The note header is a panel in its phase's soft color, with the stamp.
  - At 1279px and below, the contents collapse above the article.
  - At 1023px and below, the menu becomes a drawer.
- **Live project pages:** the title next to the project's painting, then stats, the live visual, write-ups, roadmap, attack log, commits and README.
- **Section edges are painted:** `.band::before` draws a wavy brush edge in the band's color.

## Components worth knowing

- **Code blocks:** the language and a **Copy** button sit in a header.
  - In terminal blocks the prompt takes the phase color and isn't selectable, and the command is dark.
  - Output is muted.
  - **Copy** copies only the commands.
- **Bold-only lines** in a note (`**What IPMI is**`) become headings, so they appear in "On this page". Lines ending in `:` stay as text.
- **Cards:** only the title is a link, stretched over the whole card.

## Sources

- NN/g, Dark Mode vs. Light Mode: https://www.nngroup.com/articles/dark-mode/
- Baymard, Line length and readability: https://baymard.com/blog/line-length-readability
- NN/g, Hamburger menus and hidden navigation: https://www.nngroup.com/articles/find-navigation-desktop-not-hamburger/
- NN/g, Table of contents: https://www.nngroup.com/articles/table-of-contents/
- Stanford Web Credibility Project: https://credibility.stanford.edu/guidelines
