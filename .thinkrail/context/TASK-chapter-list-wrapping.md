---
id: task-chapter-list-wrapping
type: task-spec
status: done
title: "Chapter list: wrapping entries and smaller font"
parent: nuxt-app
---

## Purpose

Maintainer request after inspecting /blog/metody-datowania-w-archeologii-2/: chapter
titles extend way over the list. Remove the cut-and-ellipsis rule; wrap each entry onto
the next line instead, and make the entry font 3 points smaller.

## Product

- Approved by the request itself. "3 points" interpreted as 3pt (= 4px): entry font
  goes from 1rem (≈17.6px at the site's 110% root) to calc(1rem - 3pt) ≈ 13.6px.
  Unconfirmed interpretation — one-line change if 3px was meant.
- Reproduced on the real build before changing anything: nav 299px wide, entry boxes up
  to 730px, overflowing the dropdown's right edge by up to 443px.

## Design

- Root cause (diagnosed in Chromium): SiteShell.vue's generic
  `header, nav { display: flex; flex-wrap: wrap; align-items: center; gap: 1rem; }`
  also matches the chapter nav. `align-items: center` stops entries from stretching to
  the dropdown width — each entry takes its max-content (nowrap) width and centers, so
  long titles overflow and the ellipsis never engages (overflow: hidden clips at the
  entry's own already-too-wide box). On posts whose longest title fits, the centering is
  invisible, which is why only long-titled posts show it.
- Fix in app/components/ChapterList.vue (no template changes):
  1. `.chapters nav { align-items: stretch; }` — overrides the generic rule (higher
     specificity), entries fill the dropdown width again; one-line hazard comment.
  2. Remove `white-space: nowrap; overflow: hidden; text-overflow: ellipsis` from
     `.chapters nav a` — entries wrap onto further lines.
  3. Entry font `500 calc(1rem - 3pt)/1.4 var(--display-font)`.
- Left untouched: the generic rule's `gap: 1rem` and `flex-wrap: wrap` on the chapter
  nav (the current spacing was approved by the maintainer; wrap never triggers at auto
  height). The width machinery is unaffected: syncWidth measures max-content
  contributions, which stretching does not change; long titles now measure up to the
  column cap and wrap inside it instead of being cut.
- Verification: new long-titled fixture post in layout.test.mjs (short + very long
  chapter) with a subtest asserting every entry stays inside the dropdown horizontally
  and the long entry wraps (taller than the short one); existing geometry, style-match
  and 2r assertions stay green. Re-screenshot the real methody post before/after. Then
  npm test, lint, content:check, test:layout, site:verify. Spec amendments: SPEC.md
  (wrapping + font replaces ellipsis), chapter_list_feature.md round-3 note.

- Review round 1 finding (f1, RISK): entries had no overflow-wrap, so a future
  unbreakable token in a heading (e.g. a long URL) could paint past the dropdown and
  extend the document scroll width — invisible to fixture tests and site:verify. Every
  other prose surface uses overflow-wrap: anywhere. Resolution: added
  `overflow-wrap: anywhere` to `.chapters nav a` (also lowers min-content, so stretched
  entries can always shrink into the dropdown) and extended the long-titled fixture with
  a 64-character unbreakable token chapter; the wrap subtest now asserts the token entry
  stays inside the dropdown and wraps. Spec sentence records the mid-word breaking.

## Open items

- None. Reviewer approved after the f1 delta (overflow-wrap: anywhere + token fixture,
  mutation-checked), re-scanning all 28 real chapter posts at 1280px and 360px with zero
  overflow. Ready to commit.
