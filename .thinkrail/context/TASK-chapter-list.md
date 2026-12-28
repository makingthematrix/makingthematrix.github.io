---
id: task-chapter-list
type: task-spec
status: done
title: "Floating foldable chapter list for multi-chapter pages"
parent: nuxt-app
---

## Purpose

Request (chapter_list_feature.md, maintainer-authored): on any page or blog post generated from a
Markdown file with more than one top-level chapter, show a floating, foldable chapter list —
folded to a circled "CHAPTERS" line with a down arrow, positioned right of the first content
line directly above the field guide; unfolded on click, listing chapter titles with subchapters
indented 4 whitespaces per level, width shrink-to-fit capped at the field guide width with
ellipsis; clicking a title folds the list and scrolls to the chapter; clicking the top entry
folds only. The author flags one complication themselves: top-level chapters do not necessarily
use `#`; the top-level header size must be detected per file.

## Product

- Oriented facts (surveyed all 229 content files + code):
  - 178 of 229 files have no headings at all — the feature would never appear on them.
  - Of the 51 with headings, ~50 use h2+ as their top level (the author's complication is the
    norm). Trigger counts: >1 heading at the smallest level used → 26 files; at the most frequent
    level → 30 files. The heuristics disagree on real files.
  - The newest post (2026-12-27-On-writing-good-code-with-AI.md) is the ambiguous case: one `#`
    (duplicating the front-matter title) + ten `##` sections. Smallest-level/first-heading
    heuristics → 1 chapter → no list; most-frequent-level → 10 chapters → list.
  - The book page has zero headings → never triggers; it also renders through a different
    pipeline (page-intro.mjs markdown-it → v-html) whose headings would get no ids without new
    code, while articles (Nuxt Content) get ids automatically.
  - Heading ids preserve diacritics (id="początki-…"), so chapter hrefs are percent-encoded; the
    verifier unescapes fragments before anchor checks (verify/index.mjs:56). Ids must reuse the
    renderer's slugger.
  - Duplicate heading texts occur (the author manually numbers "Ad 1.", "Ad 2." in rugby-union) —
    duplicate ids would make scroll targets ambiguous.
  - No sticky/fixed header exists, so fragment scrolls do not hide headings.
  - Site invariants that constrain the design: no-JS usability; a11y-aware verification; mixed
    PL/FR/EN content under one document language; layout.test.mjs measures line geometry via
    Range rects (last task's anchor-wrap lesson: DOM changes perturb measurements).
  - Existing chrome is English on all posts ("Field guide", "Previous/Next", "All articles"), so
    a hardcoded "CHAPTERS" label is consistent with the site.
- Open decisions (interview round 1): the top-level detection heuristic; the scope (articles only
  vs also static pages).
- Round 1 answers (confirmed by the maintainer):
  1. Heuristic: **most frequent heading level** marks top-level chapters; singleton headings at
     other levels (like the AI post's lone `#`) are treated as titles/dividers, not listed as
     chapters. Consequence: ~30 posts get lists; the AI post gets its 10-section list.
  2. Scope: **articles only**. Static pages are out (the book page has no headings and renders
     through a different pipeline whose headings would need id generation).

## Design

Technical phase, after two empirical checks against the installed @nuxtjs/mdc parser:
heading ids live in the AST props (`{"id":"first-chapter"}`) and duplicate heading texts are
deduped by the parser (`first-chapter`, `first-chapter-1`) — so hrefs reuse props.id verbatim
and duplicate scroll targets are already unambiguous. Built HTML confirms headings render as
`<h2 id="…">text</h2>` with no self-link anchors.

1. Extraction — new `app/utils/chapters.mjs` (pure, unit-testable from root tests, same pattern
   as content-images.mjs). Input: the hast root after decompressTree (same input ContentBody
   uses). Collect heading elements (h1–h6) in document order with props.id and text content.
   Top level = most frequent level (ties broken by the smaller level number). Fewer than 2
   headings at the top level → no list. Tree building: stack-based outline; top-level headings
   start chapters; deeper headings nest under the nearest preceding shallower heading, depth =
   stack length (skipped levels indent one step, per the confirmed product rule). Output: flat
   list of { id, label, depth } in document order.
2. Wiring — `app/pages/blog/[slug].vue` computes the list from post.body (decompressTree +
   extractChapters, memoized computed) and renders `<ChapterList>` into a new optional named
   slot of FieldGuidePage. FieldGuidePage wraps the slot content and the aside.notebook in one
   right-floated `.margin-column` wrapper (the float/grid placement moves from .notebook to the
   wrapper; the notebook inside becomes static). Rejected: an independent float inside the body
   (source order puts the notebook float first, so the list would land below it); build-time
   extraction in preparePosts (pollutes the content staging boundary); a module hook at parse
   time (internal APIs).
3. Component — new `app/components/ChapterList.vue`: `<details>` + `<summary>` (the circled
   "CHAPTERS" line with a theme-aware arrow via currentColor; summary marker hidden), containing
   a nav of `<a :href="'#' + id">` links, indentation by depth in rem, `width: fit-content;
   max-width: 100%` of the wrapper, labels nowrap + text-overflow ellipsis, border in palette
   vars (--ink) instead of literal black/white. JS enhancement onMounted: link click closes the
   details (native fragment scroll proceeds), Escape closes and returns focus to the summary,
   click outside closes. Without JS the details still folds natively and links still scroll —
   the list just stays open after navigation. Scroll = native fragment jump (no smooth-scroll
   JS; no fixed header exists so no scroll-margin needed).
4. Verification — unit tests in site.test.mjs importing app/utils/chapters.mjs (mode + ties,
   singleton dividers, trigger threshold, skipped levels, AI-post-shaped fixture); fixture-build
   test (multi-chapter post → prerendered details with hrefs matching heading ids; single-chapter
   and heading-less posts → no list); layout.test.mjs fixtures for folded/unfolded geometry and
   no-sideways-scroll at 360px, with all existing geometry assertions staying green through the
   FieldGuidePage wrapper refactor; then npm test, lint, site:verify, test:layout, and a
   before/after visual:check.
5. Spec amendments at step 9 — nuxt-app SPEC gains the chapter-list rule (trigger, heuristic,
   placement, interaction, no-JS behavior); _posts/SPEC.md notes that heading levels now feed
   navigation (content contract implication); architecture.md command index updated if test
   descriptions change.
6. Rejected alternatives — JS-only foldable (violates the no-JS invariant); smooth-scroll JS
   (native jump keeps no-JS parity and respects reduced-motion); replicating the slugger
   (props.id already carries renderer ids).
7. Decisions requested with design approval (edges the product answers did not cover):
   a. Headings at levels *smaller* than the top level are always dividers — never listed, never
      nesting — regardless of count (the product answer covered only singletons).
   b. Mode ties break toward the smaller level number.
   c. Mobile (<680px): the folded list moves to the top of the article body (wrapper becomes
      display:contents, list order -1, notebook keeps order 10 at the bottom) — recommended,
      since a chapter list stacked at the bottom is useless for navigation; alternative: keep it
      with the notebook at the bottom.
   d. `<summary>` substitutes for the confirmed "button with aria-expanded" — native equivalent
      semantics (keyboard-operable, expanded state exposed), required for the no-JS baseline.
   e. Indentation step value is a styling detail (proposal: 1.25rem per depth).

## Open items

- Review delivered to the maintainer: complications, suggestions, and the round-1 questions
  (heuristic, scope). Further rounds per their answers; then design, confirmation, build.
