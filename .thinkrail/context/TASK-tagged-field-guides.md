---
id: task-tagged-field-guides
type: task-spec
status: done
title: Tag-controlled field guides
parent: nuxt-app
---

## Request

The field guide is controlled by the "tags" value. `content/field-guide.md` stays the default
(no tags, or no specialized guide for those tags). Next to it, in `content/`, specialized guides
are discovered with filenames ending in the tags joined by a hyphen (e.g.
`field-guide-archeologia.md`); each starts with a header holding `tags`. A page whose tags match
shows that guide instead of the default. For now, create copies of the default for `francuski` and
`archeologia`.

## Product (user-requested)

- Specialized guide file: `content/field-guide-<tags joined by '-'>.md`, front matter
  `tags: [tag, ...]`; the suffix must agree with the header tags. The rest parses with the same
  list rules as the default guide.
- Matching mirrors the blog-variants rule the user defined earlier: exact set equality between
  the page's tags and the guide's `tags`; anything else (no tags, unknown tag set) falls back to
  the default.
- Page wiring (assumed, mirrors the approved header-variant behavior):
  - Article pages: the post's `tags` (baked into the prerendered HTML, like the article header).
  - `/blog/`: the active tag filter (client-side switch after hydration, like the header variant;
    the prerendered page carries the default).
  - Docs home, About, error pages: always the default.
- New files: `content/field-guide-francuski.md`, `content/field-guide-archeologia.md` — exact
  copies of the default list plus the `tags` header.

## Design

- `field-guide.mjs` gains `parseTaggedFieldGuide(source, file)`: YAML front matter (yaml package)
  must hold `tags` — non-empty array of non-empty strings, no duplicates; the filename must equal
  `field-guide-${tags.join('-')}.md`; the remainder parses with `parseFieldGuide`'s list rules.
  Returns `{ tags, entries }`. The default file keeps `parseFieldGuide` (array output, no header).
- `copy-sources.mjs` gains `guideSources(root)` — scans `<root>/content/` for
  `/^field-guide(-…)?\.md$/` (default required, `field-guide.md`) — and `copySourcesFor(root)`
  (intros + variants + guides). `copySources` stays the module-relative list for `nuxt.config.ts`
  (the config sits at the project root in the real repo and in every test fixture alike), so the
  Vite transform and watch list pick up every discovered guide automatically.
- `content-check.mjs` switches to `copySourcesFor(process.cwd())` so the check validates the
  checked root's own guide files (fixtures keep working regardless of the real repo's content).
  A specialized guide reports its entries and tags; a bad header, filename mismatch, or invalid
  list is an ERROR, like the other copy sources.
- `FieldGuidePage.vue` imports all guide modules with `import.meta.glob` (eager, default export),
  normalizes the default to `{ tags: [], entries }`, takes a `tags` prop, and selects the guide by
  exact set equality, falling back to the default. The spine count follows the selected guide.
- `app/pages/blog/[slug].vue` passes `:tags="post.meta.tags ?? []"`; `app/pages/blog/index.vue`
  passes `:tags="activeTags"`; the other pages pass nothing.

## Verification

- Unit: `parseTaggedFieldGuide` accepts a valid guide (tags trimmed), rejects a filename/tags
  mismatch, empty or non-list tags, unknown header fields, repeated tags.
- content-check: discovers a specialized guide from the checked root (fixture-provided), errors on
  invalid ones; real repo reports 3 guide files, 0 errors.
- Build: an article with matching tags shows the specialized guide in its prerendered HTML; a
  tags-less article and Docs home/About keep the default; `/blog/?tag=…` switches client-side
  (browser suite); the no-JS page keeps the default; two guides claiming the same tag set fail the
  build.
- npm test (169), lint, spec-graph validate, content:check, dev-edits, theme/layout/blog-filters in
  Chromium, and site:verify (230 pages, 225 articles, 0 errors) green; reviewer approved after the
  spec updates (first round findings: stale specs in SPEC.md/architecture.md — addressed; untrimmed
  guide tags — trimmed like blog-variants; duplicate tag sets across guides — rejected at the one
  place all guides meet, the FieldGuidePage module setup, failing the build).

## Unconfirmed assumptions

- `/blog/` switches the guide client-side with the active tag filter, mirroring the header
  variant — the request says "the tags value specified for the given webpage" and the header on
  the same page already behaves this way.
- The default `field-guide.md` stays headerless (the request calls it "the current file" turning
  into the default; a tags header on it would be meaningless).
