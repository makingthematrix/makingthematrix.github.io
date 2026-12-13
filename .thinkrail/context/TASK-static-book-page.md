---
id: task-static-book-page
type: task-spec
status: done
title: Route for the Pozegnanie-Slonca-Ksiazka static page
parent: nuxt-app
---

## Request

The user added `content/pages/Pozegnanie-Slonca-Ksiazka.md` (long-form book page, cut-pasted from
a blog post) and linked to `/Pozegnanie-Slonca-Ksiazka` from the field guides. Nuxt dev failing
was a stale-process sqlite lock, not the links; the real gap is that no route serves the file
(`content:check`: "no page uses this file"). Create the route.

## Design

- New copy-source kind `page`: full Markdown body (level-one heading plus arbitrary block
  content), unlike kind `intro` (heading + single paragraph). Parser `parsePageBody` in
  `page-intro.mjs` returns `{ headingHtml, bodyHtml }`.
- Route `app/pages/Pozegnanie-Slonca-Ksiazka.vue` mirrors `about.vue` (FieldGuidePage, default
  guide) with the body rendered in the `#body` slot, reading layout.
- `content:check` reports kind `page` under a "Static pages" group; the summary gains a count.
- `FieldGuidePage.appRoute` treats the new path as an in-app route so guide links stay
  client-side navigations.
- `verify` needs no change: it discovers routes from generated HTML.

## Acceptance

- `/Pozegnanie-Slonca-Ksiazka` returns 200 and renders the page body; guide links to it resolve.
- `content:check` reports the page as a used source; no unused-file warning.
- npm test, lint, content:check, spec-graph validate, site build/verify all green.
