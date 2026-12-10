---
id: task-blog-tag-variants
type: task-spec
title: Per-tag blog page variants
status: done
parent: nuxt-app
---

## Request

A JSON configuration file specifies the replaceable elements of the `/blog/` listing page: `tags`
(applies when the tags actively filtering the posts match this set exactly), `title` (now "Blog"),
`description` (now "My articles on…"), `avatar` (header icon, now the `avatar_<width>.png` set),
`name` (header name, now "makingthematrix"), and `default` (true on the entry used when the filter
tags match no other entry, or no filter is active).

## Product

- Confirmed: variant selection depends **only on the tag filter**; the language filter never
  changes title/description/avatar/name.
- Confirmed: `avatar` accepts either a responsive set pattern (`avatar_<width>.png` — files under
  `assets/` named by width) or a single image file (`avatar_cup_1200.jpg` exists as an intended
  variant image).
- Confirmed: **exact set equality** — an entry applies only when the set of tags actively filtering
  equals the entry's `tags`. With the single-tag dropdown, non-default entries carry exactly one
  tag; multi-tag entries match nothing today but stay legal for a future multi-tag UI.
- Confirmed: **JSON owns all entries including the default**; `content/pages/blog.md` is retired
  from the blog page and deleted. README and specs updated accordingly.
- No match (unrecognized tag, or no filter) → the `default: true` entry. The prerendered page shows
  the default entry; variants resolve client-side after hydration, like the filter controls.
- Scope: `/blog/` listing only — article pages, home, About, and error pages keep today's header.

## Design

- **`content/blog-variants.json`** — top-level array of entries. Shipped with the default entry
  only (today's values); variant entries are added by editing the file.
- **`blog-variants.mjs`** (root, next to `page-intro.mjs`) — `parseBlogVariants(source, file, assets)`:
  validates the schema (required fields, string types, non-empty arrays/strings, exactly one
  `default: true`, no duplicate tag sets, non-default entries need tags), renders `title` and
  `description` as inline markdown (parity with the retired `blog.md` intro), and resolves `avatar`
  against the `assets/` file listing: a `<width>` placeholder picks the matching files sorted by
  width; otherwise the value must name an existing file. Errors name the offending entry.
- **`copy-sources.mjs`** — `content/pages/blog.md` entry replaced by
  `{ file: 'content/blog-variants.json', kind: 'variants', ... }` so the same parse feeds both the
  Vite build transform and `content:check`; the file is watched in dev. `content-check.mjs` gets a
  group label for the new kind. Alternatives rejected: importing raw JSON in the page (no
  `content:check` coverage, no build-time validation); keeping `blog.md` as the default source
  (two sources for one page).
- **App** — `app/pages/blog/index.vue` imports the parsed variants, resolves the active one with the
  existing validated-tag/`interactive` gating, renders it through `PageIntro` (same
  `{headingHtml, introHtml}` shape), and publishes `{avatar spec, name}` to `SiteShell` via
  `useState` (cleared on unmount). `SiteShell.vue` takes its site-wide default avatar and name
  from the config's `default: true` entry, so no second copy of the defaults exists. `useHead`
  title follows the active variant. The page imports the JSON as `blog-variants.json?parsed`:
  the query keeps Nuxt's builtin JSON plugin from re-parsing the transformed module, and a
  `.nuxtignore` whitelist entry (`!content/blog-variants.json`) lets Nuxt's dev watcher restart on
  edits like the other copy sources.
- **Avatar delivery** — build preparation (`site-inputs.mjs`) copies only the avatar files the
  entries reference from `assets/` into the served `/avatars/` directory (the same staged-input
  boundary as post media), refreshed on the dev poll; unreferenced files in `assets/` never ship.
  Alternatives rejected: an eager `import.meta.glob` of `assets/` (bundles every file there,
  including scratch images, into every build).
- **Tests** — `blog-variants.test.mjs` for the parse (added to `npm test`); `content-check.test.mjs`,
  `blog-filters.test.mjs`, and `dev-edits.mjs` fixtures move from `blog.md` to the JSON.
  Verification: `npm run content:check`, `npm test`, `npm run test:blog-filters`,
  `npm run test:dev-edits`, `npm run site:verify`, `npm run lint`.

## Assumptions

- Document title (browser tab) follows the visible variant title; the title template stays.
- The "Makingthematrix / Writing" overline and the field guide are not part of the variant.
- `avatar_cup_1200.jpg` is not wired to any tag yet; adding a variant entry is a file edit.

## Deferred

- A `language` field on entries (per-language variants) — not wanted now; the matching rule above
  leaves room for it later.
