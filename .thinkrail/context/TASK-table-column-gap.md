---
id: task-table-column-gap
type: task-spec
status: done
title: Space out table columns in prose
parent: nuxt-app
---

## Purpose

Rendered Markdown tables (the two glossaries above all) are cramped: browser-default cells have no
padding, so terms in neighboring columns sit right against each other. The maintainer wants clear
space between terms on the same row in neighboring columns.

## Product

- Confirmed in the request: more space between neighboring columns of the rendered tables. The gap
  is horizontal; vertical row spacing is unchanged (the request names terms "at the same level in
  neighboring columns").
- Scope: one prose-table rule in the shared field-guide styles, so every rendered table in a page
  body (`.guide-body`) gets it — both glossaries plus the 13 other posts with tables — rather than a
  rule scoped to two pages. 15 posts render tables today.

## Design

- `FieldGuidePage.vue` scoped CSS: table cells except the first column get `padding-inline-start`
  (~1rem), so the table's left edge stays flush with the surrounding text while every column
  boundary gains a fixed gap. No borders are drawn; nothing else about table rendering changes.
- Verification: extend `layout.test.mjs` with a fixture post whose body holds a 3-column table;
  assert the measured horizontal gap between adjacent cells in the rendered page. Then lint,
  `npm test`, `test:layout`, and a Chromium measurement of the real glossary pages at 1280/360px
  (gap present, no horizontal overflow), with screenshots for the maintainer.

## Open items

- Amend the nuxt-app spec (prose rendering bullet) after the build verifies.
