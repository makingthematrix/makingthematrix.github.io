---
id: task-image-click-full-resolution
type: task-spec
status: done
title: Content images open full resolution on click
parent: nuxt-app
---

## Purpose

Embedded content images on generated pages are not clickable today: clicking a picture in an
article does nothing unless the author hand-wrapped it in a link (the raw-HTML convention in
blog-content). The maintainer wants clicking an embedded image or gif to open the full-resolution
file, as a standing rule of page generation recorded in the durable specs.

## Product

- Request: clicking an embedded image or gif on a generated page opens the image/gif at full
  resolution, as a new rule for generating pages from content.
- Settled by existing specs, not re-asked:
  - The full-size view opens in a new tab (`target="_blank" rel="noopener"`) — the recorded
    blog-content convention for click-to-open-full-size images.
  - The links must be in the prerendered HTML — the site works without JavaScript (nuxt-app
    invariant), so no client-side script wrapping.
  - Images already wrapped in a link keep their existing target; the rule only adds links where
    clicking today does nothing.
  - The link target is the image's own src: content images carry no srcset (checked all of
    `_posts/`), and migrated local files are the full-resolution originals.
- Facts looked up:
  - Articles render through Nuxt Content (`ContentRenderer`, MDC AST, `img` → `ProseImg`); the
    book page and the home/About introductions render through a separate markdown-it pipeline
    (`page-intro.mjs`, `html: false`, `v-html`). No single shared renderer.
  - Existing posts contain external images: 16px WordPress smiley gifs, Facebook emoji, a resized
    Wikipedia thumbnail (291px), a googleusercontent quote image.
  - Many existing posts already hand-link images (`[![...](src)](src)`); several use raw HTML
    `<a ...><img ...></a>` with fixed widths.
  - No images exist in `content/pages/*.md` today (book page, home, About).
- Interview round 1 answers (confirmed by the maintainer):
  - Page scope: all Markdown pages — articles, the book page, and the home/About introductions.
  - External images: local (site-internal `/...`) images only; external images stay untouched.
  - Retroactivity: site-wide — every unlinked local image in existing posts becomes clickable on
    the next build.

## Design

One recorded rule, two render pipelines (articles use Nuxt Content; the book page and
introductions use the markdown-it pipeline in `page-intro.mjs` — no shared choke point exists).

- Rule: every content image with a site-internal src (`/` but not `//`) that is not already
  inside a link is wrapped in a link to its own file, `target="_blank" rel="noopener"`, resolved
  at build time so the prerendered HTML carries it (no JavaScript). External images and
  already-linked images are untouched. No visual styling changes.
- Article pipeline: new `app/components/ContentBody.vue` wraps `ContentRenderer` (its only usage,
  in `app/pages/blog/[slug].vue`). It converts the stored minimark body with `decompressTree`
  from `@nuxt/content/runtime` (already a direct dependency — no new package), transforms the
  tree with the pure, copy-on-write, idempotent `wrapContentImages` in new
  `app/utils/content-images.mjs`, and passes the transformed root to `ContentRenderer`, which
  accepts an already-converted tree. Raw HTML `<img>` in posts are AST `img` nodes too, so they
  are covered; images inside raw or Markdown links are skipped by the ancestor check.
- Book page + introductions: a markdown-it core rule in `page-intro.mjs` (the pipeline owner)
  splices `link_open`/`link_close` tokens around local, unlinked `image` tokens, tracking link
  depth so `[![...](src)](href)` is never double-wrapped. Verified against the installed
  markdown-it: local wrapped, external untouched, linked untouched. `html: false` there means no
  raw HTML images exist on this pipeline.
- Rejected alternatives: client-side JS wrapping (violates the no-JavaScript invariant);
  `ProseImg`/`ProseA` component overrides (`ProseImg` cannot see its parent, and overriding
  `ProseA` re-implements link rendering site-wide); a module hook at content parse time
  (internal APIs); HTML string post-processing (fragile, risks the passthrough trees);
  authoring-time wrapping in the importer (rejected by the site-wide answer); importing
  `minimark` directly (avoided via `@nuxt/content/runtime`'s `decompressTree`).
- Verification: unit tests in `site.test.mjs` for `wrapContentImages` and for
  `parsePageBody`/`parsePageIntro` (local wrapped, external and already-linked untouched,
  idempotency); one fixture-build test asserting the article and book-page HTML carry the
  anchors and the media shipped. Then `npm test`, `npm run lint`, `npm run site:verify` on the
  real site, and inspection of the real post's generated HTML. `npm run test:layout` if Chrome
  is available (geometry should be unchanged: the anchor is inline and the existing CSS already
  centers `a > img`).
- Deferrals: no content uses `<picture>` today; if one appears, the wrap should target the
  picture, not the img inside it. Field-guide and blog-variant chrome is out of scope (not page
  bodies).

## Open items

- None. Built and verified: `npm test` 172/172 (run piped — the process-tool TTY colorizes build
  logs and breaks two log-regex tests, an environment artifact, not a code failure), `npm run lint`
  clean, `npm run site:verify` 0 errors, `npm run test:layout` 10/10, and the real generated post
  carries the anchors on all three images with no nested anchors site-wide.
- Test amendment: wrapping an image in an inline anchor changes what `Range.getClientRects()`
  reports for a media-only paragraph (the anchor's font-sized inline box at the baseline replaces
  the image box), which broke `layout.test.mjs`'s line measurement while the visual geometry stayed
  byte-identical. The `lines` helper now unions Range rects with descendant media boxes
  (`img, video, iframe`); verified 10/10 against both the old and the new code, so the measurement
  is not over-fit to this change.
- Durable specs amended: `SPEC.md` (nuxt-app rendering rule), `_posts/SPEC.md` (raw-HTML contract
  narrowed), `architecture.md` (migration manual no longer requires hand-linking local images).
- Deferred, recorded in the nuxt-app spec: `<picture>` in content does not exist today; if one
  appears, the link should wrap the picture.
