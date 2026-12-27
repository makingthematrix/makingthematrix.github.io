---
id: task-programming-field-guide
type: task-spec
status: done
title: "Programming field guide: default on home/About, dedicated on the programming blog view"
parent: nuxt-app
---

## Purpose

The maintainer added `content/field-guide-programming.md` (valid per `content:check`: 5 entries,
`category: programming` header matches the filename). The requirement: the default guide stays on
the home page and About; the programming guide shows when the blog is opened under the programming
category, just like the archeologia and francuski guides.

## Product

- Interview round 1 answers (confirmed by the maintainer):
  1. Mechanism: remove `category: "programming"` from `content/pages/home.md` and
     `content/pages/about.md` (content-only; option A).
  2. Programming articles keep showing the programming guide in their sidebar, like archeologia
     and francuski articles show theirs.
- Verified before the fix (built site + Chromium): `/blog/?category=programming` already showed
  the new guide and archeologia/francuski were unregressed, but home and About showed the
  programming guide because their page metadata carried `category: "programming"` and
  `about.vue`/`docs.vue` pass it to `FieldGuidePage` (the nuxt-app spec's static-page rule).
- Fact checked: removing the category leaves home/About header, tab icon, OG tags and title
  byte-identical — `blog-header.global.ts` `headerFor("programming")` finds no variant
  (blog-variants.json has no programming entry) and returns null, exactly as
  `headerFor(undefined)`; both fall back to the default variant. Confirmed empirically by
  feature-diffing the built HTML before/after.
- Spec tension noted, not amended (out of this task's scope): `architecture.md` says "every other
  page keeps the default" while the nuxt-app spec says a static page's category "resolves the
  field guide like an article's"; the code follows the nuxt-app spec. With option A both
  statements remain accurate descriptions of the built site, so no durable spec changed.

## Design

Content-only change through the existing pipeline (no code change, no reviewer per AGENTS.md):
delete the `category: "programming"` line from `content/pages/home.md` and
`content/pages/about.md`. Home/About then fall back to the default guide; the programming guide
keeps resolving on `/blog/?category=programming` (client-side switch) and on programming
articles (build-time), exactly like the archeologia and francuski guides.

## Open items

- None. Verified after the fix (Chromium against the built site): home, About, `/blog/`, the book
  page and `?category=pozegnanie-slonca` show the default guide; `?category=programming` and
  programming articles show the programming guide; archeologia and francuski views unchanged.
  `content:check` 0 errors, `npm run site:verify` 0 errors, `npm test` 172/172.
- Scratch script `guide-check.mjs` deleted after verification.
- No durable spec amended (nothing durable changed); the spec tension above is reported to the
  maintainer instead.
