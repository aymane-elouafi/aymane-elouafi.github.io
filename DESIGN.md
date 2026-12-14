# Design

The site is a security engineer's notebook. It is light, typographic and quiet, so the
content and the live projects carry it. These rules keep new pages consistent.
Colors and sizes live as tokens at the top of `style.css`. Use the tokens; never hard-code a color.

## Why it looks like this

| Decision | Reason |
|---|---|
| Light theme (dark text on warm paper) | Reading studies summarized by NN/g favor positive polarity for normal vision, especially for small text such as code and tables. Warm off-white (`--paper`) instead of pure white cuts glare. |
| Article column of about 70 characters (720px at 17px) | Baymard's line-length research puts comfortable reading at 50–75 characters per line. |
| Navigation stays visible on desktop | NN/g found that hiding the main navigation roughly halves discoverability, and the effect is worst on desktop. The notes menu is a drawer only below 1024px. |
| "On this page" list that tracks the current section | NN/g: in-page contents help on long pages, but only if readers notice them. Highlighting the current section makes them noticeable. |
| Restraint (no glows, gradients, blurred blobs, marquees, scramble text or emoji) | Visual polish is the first thing people judge credibility on (Stanford Web Credibility Project). Decoration that carries no information reads as template or AI-generated. |
| Content organized by the pentest methodology | Recruiters scan, learners search. The index shows the thinking (phases, then sections, then notes) and what is planned next. |

## Tokens

- **Surfaces:** `--paper` (page), `--surface` (cards, panels), `--sunken` (code, meters), `--tint` (hover). Use `--line` / `--line-strong` for hairlines.
- **Text:** `--ink` for headings, `--ink-2` for body copy, `--muted` for secondary text, `--faint` for meta only. All pass WCAG AA on `--paper`.
- **Meaning:** `--accent` green means links, done, passed and the brand. `--live` red means "live" or "blocked". `--warn`/`--amber` means in progress or an alert. `--info` blue means the IDS mirror. Use each color only for its meaning. One accent, used sparingly.
- **Type:** IBM Plex Sans for everything people read; IBM Plex Mono only for code, commands, IPs, dates in lists and counters. Headings use weight 600 with slight negative tracking. Body text is 17px/1.72 in articles and 16px elsewhere.
- **Shape:** radii are 6, 10 and 14px. Shadows are rare, a hover state or a floating panel only. Borders do the separating.

## Layout

- **Home:** intro with a "Now building" card (live from the featured project), then Projects (live cards and write-ups), then Notes (methodology index with search; press `/`).
- **Note pages:** notes menu on the left, article in the middle, "On this page" plus find-in-note on the right.
  - At 1279px and below, the contents become a collapsible box above the article.
  - At 1023px and below, the menu becomes a drawer.
- **Live project pages:** full width (1120px). The README is still capped to the reading column.
- Section headings on the home page sit on a 1px ink rule. Everything else uses `--line`.

## Components worth knowing

- **Code blocks:** each block gets a header with the language and a **Copy** button.
  - In terminal blocks the prompt is green and not selectable, and the command is dark.
  - Output is muted, so commands stand out.
  - **Copy** copies only the commands.
- **Bold-only lines** in a note (`**What IPMI is**`) become headings, so they appear in "On this page". Lines ending in `:` stay as text.
- **Cards** (live projects, write-ups, notes): only the title is a link. It is stretched over the whole card, so screen readers hear a short link.
- **Motion** only shows something real: the live dot, the network map's traffic and the agent replay. Everything respects `prefers-reduced-motion`.

## Sources

- NN/g, Dark Mode vs. Light Mode: https://www.nngroup.com/articles/dark-mode/
- Baymard, Line length and readability: https://baymard.com/blog/line-length-readability
- NN/g, Hamburger menus and hidden navigation: https://www.nngroup.com/articles/find-navigation-desktop-not-hamburger/
- NN/g, Table of contents: https://www.nngroup.com/articles/table-of-contents/
- Stanford Web Credibility Project: https://credibility.stanford.edu/guidelines
