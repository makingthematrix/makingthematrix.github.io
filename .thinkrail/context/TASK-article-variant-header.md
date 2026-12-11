---
id: task-article-variant-header
type: task-spec
status: done
title: Variant header on article pages
parent: nuxt-app
---

## Purpose

An article whose tags match a blog-variant entry shows that entry's avatar and name in the
site header — e.g. the `["archeologia"]` post shows the cup avatar and "Farewell to the
Sun" — instead of always showing the default header.

## Request

The user opened `/blog/ekranizacje-iliady-i-odysei/` and saw the default icon and name;
they want the post's variant header there. Today variants apply only to the `/blog/`
listing (per the original variants task); article pages always show the `default: true`
entry.

## Product

- On an article page, the header avatar and name come from the variant entry whose `tags`
  set equals the post's `tags` set exactly — mirroring the listing's documented rule.
- No match (unknown tags, several tags, or no tags) → the default entry, as today.
- The document title stays the post's own title; the article's overline and heading are
  unchanged. Only the shared header's avatar and name follow the variant.
- The correct header is in the prerendered HTML: it is resolved from the post's front
  matter at build time, so it works without JavaScript and does not flash on load.

## Design

- The page component cannot supply the header for the prerendered article: `SiteShell`
  renders before the page's setup runs, so a page-level `useState('blog-header')`
  assignment would miss the static HTML. A global route middleware
  (`app/middleware/blog-header.global.ts`) runs before every render instead:
  - on `/blog/<slug>/` it awaits the post's tags (the same `useAsyncData` key as the
    article page, so the query is shared, not duplicated) and sets the header override
    to the matching variant or null;
  - on every other route it clears the override, so leaving an article restores the
    default header; the `/blog/` listing keeps its own client-side override logic.
- Rejected alternative: resolving in `SiteShell` itself — it would need a route watcher
  and a collection query in the shell, duplicating the middleware's logic for no gain.

## Unconfirmed assumptions

- Exact tag-set equality also means a `["francuski"]` post now shows the fleur-de-lis
  header and "Ostez Vostre Lion" name, and posts with tags that match no entry (e.g.
  `["programming"]`) keep the default header. Assumed to be the coherent intent since
  the variants were prepared per source blog.

## Open items
