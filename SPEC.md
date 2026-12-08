---
id: nuxt-app
type: module-design
title: Nuxt application
status: active
parent: site-architecture
---

## Responsibility

The Nuxt 4 application that renders the site: its shell and layout, and its pages — home, blog listing and post pages (from [blog-content]), About, and 404. It runs as a static build whose output is what GitHub Pages serves (deployed by CI; see [site-architecture]).

## Public surface

The static output tree, consumed by GitHub Pages — nothing else.

## Allowed dependencies

- Blog content from [blog-content], read at build time.
- Its own app code, components, and assets.

## Forbidden reaches

- Never modify or post-process `signals3/`, `fxcalculator/`, or `.well-known/` — they are copied into the output verbatim (see [site-architecture]).
- Rendering may execute at build time, but serving a page must not require a runtime backend or collect visitor data.
