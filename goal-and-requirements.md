---
id: site-goal
type: goal-and-requirements
title: makingthematrix.github.io — goal and requirements
status: active
---

## Goal

Give makingthematrix a place to publish writing and a stable home for project documentation and app policies at `makingthematrix.github.io`. These requirements govern the Nuxt 4 rebuild.

## Audience

The author himself (the primary writer and maintainer) and incidental visitors: readers of the blog (largely the Scala community), users of the signals3 library consulting its API docs, and users of the Fx Calculator mobile app looking for its privacy policy.

## Capabilities

- **Blog** — the author writes and updates posts in Markdown in `_posts/`, without editing TypeScript. Readers see only published articles and can share a list narrowed by category and language. The blog page's title, description and header follow a per-category variant configuration in `content/blog-variants.json`, with a default for unfiltered views.
- **Local preview** — the maintainer can try the whole site on their computer, including the blog, project docs, privacy policy, and missing-page response, without publishing anything.
- **signals3 API documentation** — the Scaladoc of the signals3 library, hosted under `/signals3/`, regenerated wholesale on each signals3 release (see [signals3-docs]).
- **Sub-pages** — an About page, the Fx Calculator privacy policy served under `/fxcalculator/`, and the site's own 404 page.
- **Bluesky identity verification** — `.well-known/atproto-did` is served byte-exact at that exact path.
- **Static delivery** — the site is fully static: a Nuxt 4 build produces the output that GitHub Pages serves, deployed by CI on push.

## Non-goals

- The **Wire Android Archive** page — retired. Its content is not migrated to the new site (git history preserves it).
- A runtime backend or visitor data collection. The site must work as static output.

## Principles

- Explain Nuxt and TypeScript choices in plain language. Assume no expertise in either: say what a choice changes for the reader or maintainer.
- The site is managed with Spec-Driven Development: durable intent, decisions, and invariants live in the spec graph ([[site-architecture]] and module specs), not in code comments.
