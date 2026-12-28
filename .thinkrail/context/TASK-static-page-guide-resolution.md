---
id: task-static-page-guide-resolution
type: task-spec
status: done
title: "Static pages and dedicated field guides: which resolution rule wins"
parent: nuxt-app
---

## Purpose

Reconcile the contradictory rules for how a static page's metadata `category` affects its field
guide box. Both durable specs currently contain both readings, and the code implements one of
them; the maintainer picked this topic via /brainstorming.

## Product

- The contradiction, exact locations:
  - `architecture.md:28` (home.md bullet): "The `category` selects the page's header variant and
    field guide like on an article page." (resolves reading)
  - `architecture.md:32` (field-guide bullet): "...an article resolves from its own category at
    build time, `/blog/` switches with the active category filter after the page loads, and every
    other page keeps the default." (always-default reading)
  - `SPEC.md:29` (page-introductions bullet): "the `category` selects the header variant, the tab
    icon and the Open Graph image and description at build time through the same route middleware
    that serves article pages, and resolves the field guide like an article's." (resolves)
  - `SPEC.md:33` (field-guide bullet): "...the Docs home, About and error pages always show the
    default." (always-default)
- The code implements the resolves reading: `app/home/docs.vue:6`, `app/pages/about.vue:10` and
  `app/pages/Pozegnanie-Slonca-Ksiazka.vue:10` pass `copy.meta.category` to `FieldGuidePage`.
  Articles (`[slug].vue:40`) and the blog filter (`blog/index.vue:44`) also pass a category —
  those are agreed by every sentence in both specs.
- Current content: home.md and about.md are category-less (last task's fix); the book page carries
  `category: "pozegnanie-slonca"`, which drives its "Farewell to the Sun" header variant.
  Specialized guides exist for archeologia, francuski, programming.
- Further spec inaccuracies found while orienting (to fix during the amendment whatever rule wins):
  - `architecture.md:32` lists where the box appears (Docs home, About, blog index, articles) but
    omits the book page, which does render the box.
  - `SPEC.md:33` says error pages "always show the default", but `app/error.vue` renders no field
    guide box at all (SiteShell only).
- Context from last task: the maintainer chose the content workaround (removing the category from
  home/About) over the code change that would have made static pages always keep the default.
- The decision (interview round 1): concrete scenario — a future
  `content/field-guide-pozegnanie-slonca.md` exists and the book page carries that category.
  What should a reader see on `/Pozegnanie-Slonca-Ksiazka`?
- Round 1 answer (confirmed by the maintainer): **category resolves, like articles** — the book
  page would show the dedicated guide. The current code stays; the specs are amended to state
  this one rule. Home/About remain category-less (their last-task requirement stands: they keep
  the default guide), so no dependent round-2 question is needed.
- Inference-confirmation: confirmed ("Looks right") — code untouched, one rule in both specs,
  book page added to the box's page list, error-page claim dropped, no content changes.
- Amendment scope after a full-text sweep (four prose edits, no code or content changes):
  1. `architecture.md:32` — "every other page keeps the default" → the resolves rule; add the
     book page to the list of pages rendering the box.
  2. `architecture.md:208` (operating manual) — same omission: add the book page to the list.
  3. `architecture.md:228` (operating manual) — "Every other page keeps the default box" → the
     resolves rule.
  4. `SPEC.md:33` — "the Docs home, About and error pages always show the default" → the
     resolves rule plus the fact that error pages render no box at all.

## Design

Prose-only reconciliation; the code already implements the chosen rule, so nothing was built.
One rule now stated consistently in both specs: any page carrying a category — article, static
page, or future page — resolves its field guide from it at build time when a specialized guide
matches and falls back to the default otherwise; `/blog/` switches client-side with the active
filter; error pages render no box. Four prose edits (listed in Product), no code or content
changes, so no build, tests, or reviewer were needed; checks were `spec_validate` plus a
full-text sweep confirming no contradictory sentence remains.

## Open items

- None. All four amendments applied, contradiction sweep clean, spec graph validates, task-spec
  retired as done.
