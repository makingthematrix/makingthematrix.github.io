---
id: task-single-category
type: task-spec
status: done
title: Replace tags with a single category
parent: nuxt-app
---

## Purpose

Every post, blog variant and specialized field guide carries exactly one tag today. The maintainer
wants the multi-valued `tags` field replaced by a single-valued `category` field, and the language
parameter dropped from field-guide links.

## Product

- Confirmed decisions:
  - The blog filter address parameter is renamed: filtered views are `/blog/?category=<name>`; old
    `?tag=` addresses show the default view (unrecognized filters already do; no redirects).
  - The `/blog/?language=…` query filter keeps working on the blog page; only the field-guide links
    drop the language parameter. Posts keep the `language` front matter field.
  - `post:new` and `post:import` take `--category <name>` with a single value instead of
    `--tags <comma list>`; per-source-blog import conventions follow (programming / francuski /
    archeologia, language unchanged).
- Scope: 225 post front matters (`tags: [x]` → `category: x`), `content/blog-variants.json`
  (`tags` arrays → `category`, default entry keeps no category and its explicit `href`, one-category
  entries get their link derived as `/blog/?category=…`), the two specialized field guides
  (`tags` header → `category` header, filename rule `field-guide-<category>.md`), the default field
  guide's three links (drop `language`, use `?category=`), and every matching/filtering path that
  compared tag sets (variant headers on `/blog/` and article pages, field-guide resolution,
  neighbour links, blog filtering).
- Not asked, unchanged: post `language` field, the language query filter, addresses of posts.

## Design

- Set-equality matching (`tags.length && tags.every(…)`) becomes string equality
  (`meta.category === entry.category`). A post or variant with a malformed category (missing,
  non-string, empty after trim) is handled like the old malformed tag list: warned and ignored while
  editing, never exposing the value in diagnostics.
- Variants: a non-default entry carries exactly one `category` and must not set `href` (derived as
  `/blog/?category=<category>`); the default entry omits `category` and must set `href`. Duplicate
  categories across entries are rejected. Field-guide specialization: header `category: <name>`,
  filename `content/field-guide-<category>.md`, duplicate claims rejected.
- Verification: update blog-variants/field-guide/post-labels/post-inputs/site/content-check tests,
  `test:blog-filters` (category + language addresses in Chrome), `test:dev-edits` fixture edits;
  then `npm test`, `npm run content:check` on the real content, `npm run site:verify`, lint.

## Open items

- Amend goal-and-requirements (blog capability wording), architecture.md (field guides, blog
  variants documentation, CLI flags, import conventions, test descriptions), blog-content SPEC
  (labels and identity fields), nuxt-app SPEC (filtering, variants, guides, neighbours) after the
  build verifies.
