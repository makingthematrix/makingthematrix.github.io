---
id: home-layouts
type: submodule-design
title: Homepage layouts
status: draft
parent: nuxt-app
---

## Responsibility

Five local Vue layouts present the same personal site. Every design introduces the author and links directly to `/blog/`; the alternative layouts also link `/signals3/` from their own copy, while the Docs homepage links the blog through its field-guide entries and no longer links `/signals3/` directly (the guide entry was removed). Each build includes only the selected Vue layout and its component styles, plus the shared homepage stylesheet containing the palettes. `HOME_LAYOUT` selects it at startup; an unknown value fails the build rather than silently using another design. The one-time random choice, `docs`, is the stable default.

## Design sources

These are adaptations of layout patterns, not installed copies of the upstream starter apps or their artwork. The shortlist comes from the theme research; repository stars and shared-library downloads are not comparable measures of template usage.

- [`docs`](https://github.com/nuxt-ui-templates/docs/blob/main/content/index.md): side-by-side introduction and reference panel; a site directory replaces the upstream configuration example. The Docs layout uses the Docus palette, including on the field-guide panel.
- [`landing`](https://github.com/nuxt-ui-templates/landing/blob/main/app/pages/index.vue): centered dark hero, glow and paired links; a static signal trace replaces motion effects.
- [`portfolio`](https://github.com/nuxt-ui-templates/portfolio/blob/main/app/pages/index.vue): personal introduction, then separate writing and project sections.
- [`saas`](https://github.com/nuxt-ui-templates/saas/blob/main/app/pages/index.vue): accent headline and feature cards, without commercial copy or pricing.
- [`docus`](https://github.com/nuxt-content/docus/blob/main/.starters/default/content/index.md): reader-oriented introduction and three reference sections.

## Boundary

Each layout owns its visual details. Docs reads its introduction from the homepage Markdown source and uses the shared field-guide page component; the alternative layouts retain their own copy. The source map is in [site-architecture](../../architecture.md); the relationship to the blog is documented in [nuxt-app](../../SPEC.md). Switching `HOME_LAYOUT` affects only `/`. No visitor preference, external asset, new content collection, or extra public route is required. The layouts do not read drafts or modify the upstream docs.
