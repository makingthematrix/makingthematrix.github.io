---
id: task-page-metadata
type: task-spec
status: done
title: Static pages carry post-style metadata
parent: nuxt-app
---

## Purpose

The maintainer replaced the Markdown headings of the three static pages (home, About, the book
page) with post-style front matter (`layout: page`, id, title, date, author, published, category,
language). The site must use it: the page shows its `title`, and the header and field guide follow
the page's `category`, resolved at build time like article pages.

## Product

- Confirmed decision: the metadata is validated like posts — `layout` must be `page`, `id` must match
  the filename stem, `title`/`date`/`author` present, `published` must be true, `category` and
  `language` optional but validated when present. Malformed metadata fails `content:check` and the
  build with the file named.
- The visible heading (h1), the browser tab title and `og:title` show the metadata `title`. The
  book page's tab title changes from "Pozegnanie Słońca (książka)" to "Pożegnanie Słońca"; the home
  tab from "Home" to "making the matrix".
- The header (avatar, name, link), the tab icon and the Open Graph image/description follow the
  blog-variant entry whose `category` equals the page's `category`, resolved at build time — the
  same rules as article pages. No matching entry keeps the default entry's header: home and About
  (category programming, no entry) keep the making-the-matrix header; the book page
  (pozegnanie-slonca) gets the Farewell-to-the-Sun cup header. The field guide resolves from the
  same category; no specialized guide exists for these categories today, so all three keep the
  default box until one is added.
- Body shape unchanged: home and About keep exactly one introduction paragraph after the front
  matter; the book page keeps any Markdown. Editing these files changes text, not addresses.

## Design

- `page-intro.mjs` grows a front-matter parser (YAML, same env-safe handling as the field guides):
  validated metadata plus the Markdown body. The home page's fixed-title override in `docs.vue`
  disappears — the heading renders the metadata title (real content already says "making the
  matrix"; the wide-screen-only rule stays in CSS).
- Each page component passes its category to `FieldGuidePage` (guide resolution, build time) and sets
  the shared header state from the matching variant in setup — prerendered, no flash, no JavaScript
  needed. The route middleware keeps clearing the header off blog-article paths.
- Verification: page-intro parsing tests, updated fixtures across site-fixture/dev-edits/
  content-check/site/blog-filters/layout tests (they write pages in the old heading format), then
  `npm test`, `content:check`, the browser checks, `site:verify`, lint.

## Open items

- Amend architecture.md (Where-Markdown section, "Editing a page introduction"), nuxt-app SPEC
  (page introductions bullet, public surface) after the build verifies.
