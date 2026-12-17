---
id: task-justified-text
type: task-spec
status: done
title: Justified text on blog and static pages
parent: nuxt-app
---

## Purpose

Blog and static pages currently render text content left-aligned. The maintainer wants prose
justified within the width of its view.

## Product

- Justified applies to prose only: article bodies, the book page body, and the page
  introductions (Docs homepage lead, About lead, blog lead paragraph). Confirmed with the
  maintainer: the blog listing rows (post titles with dates) and the field-guide directory
  box stay left-aligned.
- Plain `text-align: justify`, no hyphenation and no mobile exception. Confirmed: wider
  inter-word gaps on narrow screens are accepted; the site's mixed Polish/French/English
  content makes `hyphens: auto` unreliable (the document language is not per-post).

## Design

- All in-scope prose flows through `FieldGuidePage.vue`'s two content regions, so the rule
  lives there: `.guide-lead` and `.guide-body` get `text-align: justify`. Text alignment
  inherits into the slotted content; no per-page changes for article, About, book page, or
  the Docs homepage lead.
- The blog listing sits inside `.guide-body`, so `blog/index.vue` resets
  `#published-posts` to `text-align: left` in its own scoped styles — the listing is that
  page's content and stays out of the shared component.
- Standalone pictures/videos/iframes keep their inline centering: the existing
  `text-align: center` rules on media-only paragraphs are more specific and already override
  the inherited justify.
- The error page and the field-guide notebook are untouched.

## Verification

- `npm run visual:check` before/after sets to compare the Docs homepage, blog, About, and
  the newest article at 360 and 1280 px.
- `npm run test:layout` confirms the geometry is unchanged.
