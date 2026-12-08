---
id: blog-content
type: module-design
title: Blog content
status: active
parent: site-architecture
---

## Responsibility

The author's blog posts: markdown files in `_posts/`, each with front matter carrying at least a title and a `published` flag. Posts are pure content — [nuxt-app] owns everything about rendering them.

## Contract

- A post with `published: false` has neither a listing entry nor a public post page. `_posts/SPEC.md` is module documentation, not a post.
- Existing posts carry a Jekyll `layout` field; it does not select the Nuxt layout.

## Allowed dependencies

None — content only.

## Forbidden reaches

- No scripts, build logic, or rendering code; no reaching into [nuxt-app] or any other module.
