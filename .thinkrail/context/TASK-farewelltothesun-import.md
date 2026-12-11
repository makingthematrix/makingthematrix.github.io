---
id: task-farewelltothesun-import
type: task-spec
status: done
title: Import from farewelltothesun.blog
parent: blog-content
---

## Purpose

Import https://farewelltothesun.blog/2026/07/30/ekranizacje-iliady-i-odysei/ as a blog post.
The source is new — `farewelltothesun.blog` — and its posts carry the convention
`tags: ["archeologia"]`, `language: "Polish"`.

## Request

The user named the article URL and the per-source convention. "Blog posts from this source
will have…" implies the convention applies to future imports too, so the source belongs in
the importer's registry rather than a one-off manual migration.

## Product

- Posts imported from `farewelltothesun.blog` default to `tags: ["archeologia"]` and
  `language: "Polish"` when the flags are omitted; explicit `--tags`/`--language` override
  field by field, as with the two existing sources.
- The article is imported as an unpublished draft with the original publication date
  (2026-07-30) and address `/blog/ekranizacje-iliady-i-odysei/`, following the established
  preview → review → apply flow.

## Design

- `farewelltothesun.blog` is a WordPress.com blog behind a custom domain (generator meta
  "WordPress.com", Scrawl theme). Its pages use the standard `article`/`entry-title`/`entry-content`
  markup, so the existing converter applies, and the Scrawl featured-cover logic copies the page's
  cover as the draft's opening image. Uploads are served from
  `https://farewelltothesun.blog/wp-content/uploads/…` (plus the Photon proxy
  `i0.wp.com/farewelltothesun.blog/…`); no `*.files.wordpress.com` host appears. The registry entry
  therefore keeps `host` = the custom domain and has no separate files host — chosen over guessing
  the underlying `*.files.wordpress.com` subdomain, which the site never references.
- Extend `wordpress-source.mjs` (source registry, `postAddress` permalink validation, error
  message) and `post-labels.mjs` (convention map) with the third source, under the registry name
  `farewelltothesun`.
- The article's `<cite>` attribution (inside the opening verse quote) blocked the import as
  unsupported markup. `cite` is a benign semantic element whose children still pass inspection, so
  the converter now accepts it and maps it to an emphasized line, preserving the citation styling
  and its links.
- Import via the standard preview → review → `--apply --expect` flow; editorial pass fills in
  Polish alt text and converts the `<pre class="wp-block-verse">` Rzeź Troi quote from a fenced
  code block to an emphasized blockquote matching the article's other verse quotes.
- Update `_posts/SPEC.md` (supported sources, conventions, Scrawl blogs, cite behavior),
  `architecture.md` (post:import row), and `README.md` (Migrate a WordPress post).
- The user's concurrent edit to `content/blog-variants.json` (default name "making the matrix",
  plus prepared `francuski` and `archeologia` variants) flows into the site fixture and made
  `site.test.mjs`'s hardcoded header-name assertion stale; the assertion now derives the expected
  name from the fixture's own default variant entry.

## Unconfirmed assumptions

- Registry name `farewelltothesun` (only used in convention lookup and preview messages).
- No `*.files.wordpress.com` upload host needs accepting for this blog; if a future article
  references one, the importer will flag the upload as remote rather than mis-copying it.
- Alt text for `100_historycznosc_troi.jpg` and `37_patroclus.png` is generic (their content could
  not be verified from here); the maintainer should refine it before publishing. The other four
  describe the featured cover, the Dapur relief, the Odyssey journey map, and Trautmann's
  "Burning of Troy".

## Open items

