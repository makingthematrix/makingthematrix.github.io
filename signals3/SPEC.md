---
id: signals3-docs
type: module-design
title: signals3 API documentation hosting
status: active
parent: site-architecture
---

## Responsibility

Hosting the Scaladoc of the [signals3](https://github.com/makingthematrix/signals3) library under `/signals3/`, so the library's published API documentation is reachable from the personal site.

## Boundary

The hosted files are **opaque generated output** from the signals3 documentation build:

- Replace the upstream output as a unit on release. `signals3/SPEC.md` belongs to this repository, not to Scaladoc: preserve it on refresh and exclude it from the deployed tree.
- It is never hand-edited, even for small fixes — fixes belong in the signals3 repo and arrive with the next copy.
- The Nuxt toolchain must not process, rewrite, or break its internal links (see [nuxt-app]'s forbidden reaches and [site-architecture]'s invariants).

## Allowed dependencies

One-directional: produced by the signals3 repo's build, consumed by this site's deploy. Nothing in this site depends into the tree's internals.
