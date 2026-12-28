---
id: task-chapter-list-polish
type: task-spec
status: done
title: "Chapter list polish: spacing and equal folded width"
parent: nuxt-app
---

## Purpose

Follow-up to task-chapter-list (maintainer request, explicit acceptance criteria):
1. The folded chapter list and the field guide touch — add vertical space between them
   ("push the field guide a little bit down").
2. The folded list's width should equal the width of the entries of the unfolded list
   (today the folded circle is `width: 100%` of the margin column while the unfolded nav
   is absolutely positioned and `fit-content`, so the two states have different widths).

## Product

- Approved by the request itself; no interview needed. Interpretation recorded:
  the entries keep their shrink-to-fit width capped at the field-guide width (original
  design); the *folded* list adapts to that width, so the component keeps one constant
  width across folded and unfolded states. The unfolded list still overlays the field
  guide (unchanged).
- Spacing value: 1rem below the list (maintainer said "a little bit"; value chosen by
  the agent, unconfirmed — easy to adjust).
- No-JS baseline unchanged: folding and fragment scrolling keep working; the width
  equality is a JS enhancement (without JS the folded list keeps its current full-width
  look).

## Design

- `app/components/ChapterList.vue` only; no DOM changes (tests and the verifier select
  `details.chapters nav` and count its links — a hidden duplicate "sizer" nav was
  considered and rejected for that reason).
- Spacing: `margin: 0 auto 1rem` on `.chapters` — the 1rem gap plus horizontal centering
  over the field guide (the narrower circle would otherwise default to left-aligned;
  centering matches the original "centered horizontally to the field guide" description).
  Only rendered on articles, so no other page is affected; on mobile the gap also
  separates the list from the body text below.
- Width: `.chapters { width: var(--entries-width, 100%); min-width: min-content;
  max-width: 100%; }`. A `syncWidth` enhancement in `onMounted` briefly opens the
  details, measures the nav's natural width (inline `width: fit-content` during the
  measurement, the property reset first so it is not anchored to the previous width),
  restores the open state, and sets `--entries-width`. Re-runs on window resize,
  `document.fonts.ready`, and chapters prop changes (watch, flush post); listeners
  removed on unmount, fonts callback guards on `el.isConnected`. The nav is
  `box-sizing: border-box; width: calc(100% + 4px)` — always exactly the details'
  border-box width (the details' 2px borders lie outside the nav's containing block),
  so both states share one width even when the summary floor applies.
- Review round 1 finding (f1, BUG): the `min-width: min-content` floor made the folded
  line wider than the nav when entries are narrower than the CHAPTERS line — measured
  on the real /blog/alfabetyczny-indeks-postaci/ (folded 122.86px vs nav 58.34px).
  Resolution: the nav now always equals the details' border-box width (above), so the
  floor applies to both states; the entries stretch to the shared width. Without
  JavaScript both states span the full column width (still equal to each other). A
  letters-led fixture (single-letter chapters) locks the floor case in layout.test.mjs.
- `min-width: min-content` keeps the summary from wrapping when the entries are narrower
  than the "CHAPTERS" line; the nav stretches to the same width, so both states still
  share one width (see review round 1 below).
- Trade-off accepted: SSR/first paint shows the fallback full-width circle until
  hydration sets the measured width.
- Verification: layout.test.mjs gains assertions — gap between list and field guide
  (desktop and mobile), centering over the field guide, and folded width == unfolded
  nav width (the interaction test waits for the `--entries-width` property, since the
  enhancement runs at hydration); existing geometry and interaction assertions stay
  green. Then npm test, lint, content:check, test:layout, site:verify, plus screenshots
  of the real AI post (folded, unfolded, mobile). Spec amendments: SPEC.md chapter-list
  sentence (gap, centering, shared width), architecture.md test descriptions.

## Open items

- None. Reviewer approved after one round (f1: summary floor broke the shared width on
  narrow-entry posts — fixed structurally, regression fixture added); real-content
  re-measurement confirms folded == unfolded on every checked post. Ready to commit.
