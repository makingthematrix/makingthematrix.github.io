---
id: task-post-identity-fields
type: task-spec
status: done
title: Post identity fields: id, date, author
parent: blog-content
---

## Request

Add three front matter fields to every blog post in `_posts/`:

1. `id` — the last node of the post's identity: the filename stem, lowercase, i.e.
   `<YYYY-MM-DD>-<slug>` (user confirmed "Date + slug" over slug-only). Must be unique across
   the whole website.
2. `date` — the post's creation date, `YYYY-MM-DD`.
3. `author` — `maciej-gorywoda` for all current posts.

## Product (user-confirmed)

- `id` example: `2026-07-30-ekranizacje-iliady-i-odysei` for `2026-07-30-Ekranizacje-Iliady-I-Odysei.md`.
- Every post gets the fields, including the two unpublished drafts.
- New posts created by `post:new` and the WordPress importer emit the fields from the start.

## Design

- **Parser (`post-inputs.mjs`)**: add `id`, `date`, `author` to the recognized field set (so YAML
  merge/duplicate handling covers them). For selected (published) posts they are required:
  - `id` must equal the lowercase filename stem; a mismatch or absence is a build-stopping error.
  - `date` must be the filename date (the filename stays the address source of truth).
  - `author` must be a non-empty string; not constrained to one value.
  - Uniqueness of `id` is not a separate check: the derivation from the filename stem plus the
    existing duplicate-address rejection imply it (two files with the same stem necessarily share
    a `/blog/<slug>/` address). The rule is recorded in the spec instead of dead code.
- **Site staging (`site-inputs.mjs`)**: `preparePosts` passes `id` and `author` through to the
  generated `.site/posts/<slug>.md` front matter alongside the existing `date`, so Nuxt Content
  exposes `meta.id` and `meta.author` for future use. No template changes.
- **Writers**: `createDraft` (post-new) and `installDraft` (imports) write
  `id: "<date>-<slug>"`, `date: "<date>"`, `author: "maciej-gorywoda"` into the draft header
  (quoted, like `title`). The default author lives as a constant in `post-inputs.mjs`
  (`postAuthor`), shared by both writers.
- **Migration**: a one-off script inserts the three fields into all 227 existing headers
  (`id` after `layout`, `date`/`author` after `title`), normalizing the five hand-written
  key-order variants to the same order. The script is not kept.
- **Validation strictness**: fields are required for published posts only; drafts are validated
  when they are published (the existing batch-publish content check catches omissions then).
- **Specs**: `_posts/SPEC.md` contract updated with the three fields and their rules.

## Verification

- Migration: all 227 headers carry the fields; `content:check` green with no new warnings.
- Tests: parser accepts/derives the fields, rejects wrong `id`/`date`/missing fields; draft headers
  (post-new, import) include them; `npm test` (165), lint, spec-graph validate, `test:dev-edits`,
  and `site:verify` (230 pages, 225 articles, 0 errors) all green; theme/layout/blog-filters browser
  suites pass with `VISUAL_CHROME_PATH=/usr/bin/chromium`.
- Reviewer approved after the spec update (first round: request_changes, sole finding f1 — the
  owning `_posts/SPEC.md` contract was stale; addressed by recording the three fields, their rules,
  and the id-uniqueness guarantee, plus a matching line in `architecture.md`).

## Unconfirmed assumptions

- The fields should flow into Nuxt Content's `meta` even though nothing renders them yet —
  otherwise they would be inert header decoration.
- `post-publish`'s line-based `published` flip needs no change (fields sit on other lines).
