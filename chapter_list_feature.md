# A new feature

A floating, foldable list of chapters and subchapters

# Definitions

A Markdown file with contents that are displayed on the website as a static page or a blog post, is usually divided into chapters. A chapter is defined as a header followed by one or more paragraphs of text plus optionally embedded graphics or other media. 

A chapter may contain subchapters. A subchapter is in turn defined as a header of smaller type (e.g. the chapter is defined with `#` while its subchapter with `##`) followed again by one or more parapgraphs with text and embedded media. A subchapter may have its own sub-subchapters, and so on, although it's unlikely.

A complication: The top-level chapter does not necessarily starts with the top level header (i.e. a header starting with only one `#`). The author may decide to use smaller headers for their top-level chapters. You need to look through the whole contents and decide what header size is associated with the top-level header in the given Markdown file.

# Feature description

If a given Markdown file contains more than one top-level chapter, the page or blog post generated from such Markdown file displays a floating, foldable list. At start, the list is folded into one line of text and displays only the text "CHAPTERS" in the center and a "down arrow" icon ton the right edge. The whole line is circled in thick black or white line (depending on the color theme, black in "day", white in "night"). The folded list is displayed to the right of the first line of contents, directly above the field guide and centered horizontally to the field guide's width.

When clicked, the list comes on top and unfolds. The unfolded list consists of the following entries, arranged vertically one below the other: 

1. The same text "CHAPTERS" in the first entry, centered, and an "up arrow" icon on the right edge.
2. Below, the titles (headers) of each chapter, aligned to the left,
3. If a given chapter has subchapters, they should be displayed below their parent chapter, aligned to the left and indented by 4 whitespaces to their parent chapter indentation (so, 4 whitespaces for a subchapter, 8 whitespaces for a sub-subchapter, and so on).

The width of the unfolded list should be adjusted to the width of the largest title but not larger than the width of the field guide behind it. If the largest title is still larger, cut it and display an elission "...".

When the user clicks on any chapter title, two actions occur: 1. The list is folded back. 2. The contents of the page / blog post is scrolled to the clicked chapter.

If the user clicks on the top entry (the one with the text "CHAPTERS"), the list is folded back and nothing else happens.

# Decisions made during design

The description above left several points open; these were settled in the design interview and are now the accepted behavior:

- **Top-level detection: most frequent heading level.** The header size used most often in the file marks the top-level chapters; ties break toward the smaller level number. Headings at any other level — including a lone `#` that merely duplicates the front-matter title — are treated as titles or dividers: never listed, never nesting. (The AI post decided this rule: one `#` plus ten `##` sections yields its 10-section list.)
- **Scope: blog articles only.** Static pages get no chapter list (the book page has no headings and renders through a different pipeline whose headings would need id generation).
- **Trigger: at least two top-level chapters.** Fewer than two headings at the top level means no list.
- **Native `<details>`/`<summary>` instead of a JavaScript button.** Keeps the site's no-JS invariant: without JS the list still folds and its links still scroll (it just stays open after navigation). Keyboard-operable, with the expanded state exposed natively.
- **Folding interactions.** Clicking a chapter link folds the list while the native fragment scroll proceeds; Escape folds it and returns focus to the summary; clicking outside folds it. Scrolling is the native fragment jump — no smooth-scroll JS.
- **Links reuse the renderer's heading ids** (`props.id` from the Nuxt Content AST) verbatim; the parser already dedupes duplicate heading texts (`first-chapter`, `first-chapter-1`), so scroll targets are unambiguous and diacritics keep working.
- **Indentation is 1.25rem per depth** (styling detail replacing the literal "4 whitespaces"); overlong titles are nowrap with text-overflow ellipsis; the unfolded width is fit-content capped at the field-guide width.
- **Theme-aware chrome.** All colors come from palette variables rather than literal black/white, so day/night themes follow automatically. The "CHAPTERS" label is hardcoded English, consistent with the existing chrome ("Field guide", "Previous/Next"). (The border and header were later restyled to mirror the field guide — see the follow-up rounds below.)
- **Mobile (<680px): the folded list moves to the top of the article body**; the field guide stays at the bottom. A chapter list stacked at the bottom would be useless for navigation.

# Implementation summary

Built, reviewed, and committed on master as `19eee6f` (the unrelated subtitle tweak in the AI post went in separately as `dc941f9`).

- `app/utils/chapters.mjs` (new) — `extractChapters(root)`: a pure function over the decompressed Nuxt Content AST. Collects h1–h6 with `props.id` in document order, detects the top level by frequency (ties toward the smaller level), returns null below two top-level headings, builds nesting depths with a stack-based outline (skipped levels indent one step), and skips headings above the top level as dividers. Output: a flat `[{ id, label, depth }]` list in document order.
- `app/components/ChapterList.vue` (new) — `<details class="chapters">` with a circled `<summary>` CHAPTERS line and a nav of `#id` fragment links; indentation per depth in rem, fit-content width capped at 100% of the margin column, ellipsis on overlong labels. JS enhancement (listeners added on mount, removed on unmount) adds link-click, Escape, and click-outside folding; without JS the native details behavior remains.
- `app/components/FieldGuidePage.vue` — the field-guide aside is wrapped in a `.margin-column` div with a new optional `above-guide` slot; the float/grid placement moved from the notebook to the wrapper (width-preserving: `notebook-w + 2px`). On narrow screens the wrapper becomes `display: contents` so the list orders to the top of the body and the notebook to the bottom.
- `app/pages/blog/[slug].vue` — computes the chapter list from `post.body` (`decompressTree` for minimark bodies + `extractChapters`, memoized) and renders `<ChapterList>` through the `above-guide` slot when a list exists.
- Tests — `site.test.mjs`: unit tests for the heuristic (mode + ties, singleton dividers, trigger threshold, skipped levels, an AI-post-shaped fixture) plus prerendered-fixture assertions (a multi-chapter post gets a details list whose hrefs match the heading ids; single-chapter and heading-less posts get none). `layout.test.mjs`: two Chrome tests covering folded/unfolded geometry, the folding interaction, mobile placement, and no sideways scroll; all pre-existing geometry assertions stayed green through the wrapper refactor. `eslint.config.mjs` gains a `window` global for the layout test.
- Specs amended — `SPEC.md` (the chapter-list rule: trigger, heuristic, placement, interaction, no-JS behavior), `_posts/SPEC.md` (heading levels now feed navigation), `architecture.md` (test descriptions). The full design record lives in `.thinkrail/context/TASK-chapter-list.md` (status: done).
- Verification — npm test 174/174, lint clean, content:check 0 errors, test:layout 12/12 in Chromium, site:verify 0 errors over 231 pages. On the real build 28 posts render chapter lists; the AI post gets its 10-section list. An independent reviewer subagent approved the change set and re-approved after the commit-split resolution.

# Follow-up rounds (current state)

Two polish rounds after the first build refined the width rule and the visual style. They supersede the equal-width idea, the thick `--ink` circle border and the plain header described in the sections above; everything else there still holds.

## Round 1 — spacing, centering, synchronized width

- The folded list and the field guide touched, so the list gained a 1rem bottom margin and is centered horizontally over the guide.
- The folded line's width is synchronized to the entries' natural width by a small client-side enhancement (`syncWidth` in `ChapterList.vue`: briefly opens the list, measures the nav with its inline offsets neutralized, sets a `--entries-width` custom property; re-runs on resize, font loading and chapter changes, listeners removed on unmount).
- A `min-width: min-content` floor keeps the CHAPTERS line from wrapping when entries are very narrow (e.g. the alphabet-index post's single-letter chapters), with the entries stretching to the shared width. A reviewer caught this floor breaking width equality on that real post; it was fixed structurally and locked in with a single-letter-chapters regression fixture.
- Before hydration and without JavaScript the folded line spans the full column width; folding and fragment scrolling keep working.

## Round 2 — field-guide style and the radius calculation

- **Style mirrored from the field guide notebook:** the same 1px rule-colored border, .6rem corner radius and 8px offset rule-colored shadow (suppressed on the folded line while open, so cap and dropdown don't double-shadow), a band-colored monospace header line like the guide's spine, and dashed separators between entries. Deliberately not mirrored: the notebook's 1° rotation (it would tilt the interactive dropdown text). The summary keeps 2rem right padding to clear the absolutely positioned arrow at the minimum width.
- **Junction glitch and the calculation.** With equal widths the dropdown's square top corners protruded past the circle's flat bottom edge. A rounded rectangle of width W with corner radius r has a flat bottom edge of W − 2r, so for the rounded lower edges to begin exactly at the dropdown's top corners the folded line must be wider than the entries by **2r — 0.6rem per side, 1.2rem total** (≈10.5px per side, ≈21px total at the site's 110% root font). The dropdown is positioned by insets of exactly r per side (`left/right: calc(.6rem - 1px)`, the radius minus the 1px border), which keeps the junction flush in every regime: natural entries width, the CHAPTERS-line minimum, and the column cap. This refines round 1's equal-width rule to folded = entries + 2r.
- **Verified on the real build:** folded − entries = 2r and inset = r per side on every checked post (AI post 264.53px vs 243.44px; alphabet post 124.38px vs 103.28px). 13/13 layout tests in Chromium (including computed-style match against the notebook and spine, the 2r/inset geometry assertions, and the narrow-entries fixture), 174/174 unit tests, lint clean, content:check 0 errors, site:verify 0 errors over 231 pages. The independent reviewer approved each round, re-measuring all three width regimes on the real build. Design records: `.thinkrail/context/TASK-chapter-list-polish.md` and `.thinkrail/context/TASK-chapter-list-style.md` (both status: done).

## Round 3 — wrapping instead of ellipsis

On blog/metody-datowania-w-archeologii-2/ the chapter titles extended far past the dropdown (measured: entries up to 730px wide inside a 299px dropdown, overflowing by up to 443px). Root cause: SiteShell's generic `header, nav { align-items: center }` rule also matched the chapter nav, so entries were centered at their max-content width instead of stretching to the dropdown width — the ellipsis could never engage, because `overflow: hidden` clipped at each entry's own already-too-wide box. On posts whose longest title fits, the centering is invisible, which is why only long-titled posts showed it.

- The chapter nav now sets `align-items: stretch`, overriding the generic rule, so entries fill the dropdown width.
- The ellipsis rule is removed as requested: no more `nowrap`/`overflow`/`text-overflow` — entries wrap onto the next line instead of being cut. This supersedes the "cut it and display an ellipsis" rule in the original description above.
- The entry font is 3pt smaller: `calc(1rem - 3pt)` (≈13.6px at the site's 110% root, down from ≈17.6px).
- Verified on the real post: every entry now stays inside the dropdown and the long title wraps to three lines. A long-title fixture in layout.test.mjs locks this in (entries stay inside the dropdown; the long entry is taller than the short one). 14/14 layout tests, 174/174 unit tests, lint, content:check, site:verify all green. Design record: `.thinkrail/context/TASK-chapter-list-wrapping.md`.
- A reviewer follow-up added `overflow-wrap: anywhere` to the entries (matching every other prose surface), so a future unbreakable token in a heading — e.g. a long URL — breaks mid-word instead of painting past the dropdown; the fixture gained a 64-character unbreakable token chapter that asserts this.



