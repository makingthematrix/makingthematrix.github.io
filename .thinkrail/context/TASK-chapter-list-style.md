---
id: task-chapter-list-style
type: task-spec
status: done
title: "Chapter list: field-guide style and radius-matched widening"
parent: nuxt-app
---

## Purpose

Two maintainer requests on the chapter list (follow-up to task-chapter-list-polish):
1. The list's visual style differs too much from the field guide's — make them consistent.
2. Junction glitch: the folded list has rounded lower corners (radius r), and when the
   list unfolds the dropdown's square top corners protrude past the circle's flat bottom
   edge. Calculate the widening so the rounded lower edges agree exactly with the
   unfolded entries' width.

## Product

- Approved by the request itself. Style direction: mirror the field guide notebook
  (SPEC.md/FieldGuidePage.vue): 1px rule-colored border, .6rem radius, 8px offset
  rule-colored shadow, band-colored monospace header like the guide's spine, dashed
  separators between entries. Deliberately NOT mirrored: the notebook's 1deg rotation
  (would tilt the interactive dropdown text and complicate measurement) — unconfirmed
  assumption, easy to add on request. The "CHAPTERS" label stays uppercase and centered
  with the arrow at the right edge (original feature description).
- Geometry (the requested calculation): a rounded rectangle of width W with corner
  radius r has a flat bottom edge of W − 2r. The dropdown (width Wₙ, centered) must meet
  that flat edge exactly, so W = Wₙ + 2r — widen the folded list by 2r total, r per
  side. With r = .6rem: 0.6rem (9.6px at 16px root) per side, 1.2rem (19.2px) total.
  This refines the previous equal-width rule: folded = entries + 2r, and the junction is
  flush in every regime (natural, summary floor, column cap) because the nav width is
  derived from the details width, not from the measurement.

## Design

- `app/components/ChapterList.vue` only; no template changes.
- Style: `.chapters` border 1px solid var(--rule), box-shadow 8px 8px 0 var(--rule)
  (removed while open, so cap and dropdown don't double-shadow), radius .6rem kept.
  `summary` gets the spine's band background, on-band color, .78rem monospace and
  .8rem 1.2rem padding, with top radii calc(.6rem - 1px) so the band follows the
  border curve (no overflow: hidden — it would clip the absolute dropdown). `nav`
  border 1px solid var(--rule), border-top none, bottom radii .6rem, same shadow;
  `nav a + a` gets the notebook's 1px dashed rule separator.
- Geometry: `.chapters { width: calc(var(--entries-width, 100%) + 1.2rem); min-width:
  min-content; max-width: 100%; }`. The nav is positioned by insets, not by a width
  locked to the details: `left: calc(0.6rem - 1px); right: calc(0.6rem - 1px); width:
  auto` (containing block = details padding box, so the nav's border box is always
  exactly W − 2r, centered — the inset is r minus the 1px border). `syncWidth` measures
  the natural entries width with the nav's inline left/right/width neutralized
  (left 0, right auto, width fit-content) and restores them afterwards.
- Regimes: natural — W = Wₙ + 2r, nav = Wₙ; summary floor — W = min-content, nav
  stretches to W − 2r; column cap — W = column, nav = column − 2r. No-JS/pre-hydration:
  var fallback 100% capped at the column, nav = column − 2r; junction flush throughout.
- Verification: layout.test.mjs — pageBox gains left/right; the equal-width assertions
  become "folded − nav = 2r (±2px)" plus "nav inset = r per side (±2px)"; new computed-
  style assertions lock the style match (border width/color, radius, shadow vs the
  notebook; band background/color/font vs the spine). Screenshots of the real AI post
  and alphabet post, folded and unfolded, junction inspected. Then npm test, lint,
  content:check, test:layout, site:verify. Spec amendments: SPEC.md (style mirror +
  2r widening rule), architecture.md (test descriptions).

- Verified on the real build (root 110%, 1rem ≈ 17.6px): AI post folded 264.53px vs nav
  243.44px; alphabet post (summary floor) 124.38px vs 103.28px — difference 21.09px = 2r
  and inset 10.55px = r per side on both. Summary padding-right is 2rem (not the spine's
  1.2rem) to reserve clearance for the absolute arrow at the floor width. Junction
  screenshots inspected folded and unfolded on both posts.

## Open items

- None. Reviewer approved with no findings, re-measuring all three width regimes on the
  real build. Ready to commit (together with the uncommitted polish round from
  task-chapter-list-polish). chapter_list_feature.md still describes the previous
  equal-width rule — offered to update it at handoff.
