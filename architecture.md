---
id: site-architecture
type: architecture-design
title: Site architecture
status: active
parent: site-goal
---

## Target topology

This is the contract for the Nuxt rebuild, not a description of an existing deployment.

```
_posts/ (markdown content) ─┐
                            ├─> Nuxt 4 build ─> static output ─> GitHub Pages
app code & pages ───────────┘        ▲
signals3/ (opaque Scaladoc) ────────┤ copied verbatim into the served tree
fxcalculator/, .well-known/ ────────┘ served byte-exact, untouched
```

- **Build & deploy**: pushing to `master` triggers a GitHub Actions workflow that runs the Nuxt 4 static build and deploys the output to GitHub Pages. Deploy the Nuxt output as a Pages artifact rather than committing it. The checked-in Scaladoc is an input to that artifact.
- **Serving**: Pages serves generated routes alongside static files that retain their public paths (`/signals3/...`, `/fxcalculator/privacyPolicy.html`, `/.well-known/atproto-did`).

## Modules and edges

- **[nuxt-app]** — the Nuxt application: site shell and pages (home, blog listing and posts, About, 404). Consumes blog content from [blog-content]; produces the static output.
- **[blog-content]** — markdown posts in `_posts/`. Feeds [nuxt-app]; contains no rendering logic of its own.
- **[signals3-docs]** — the generated Scaladoc tree under `signals3/`. Deployment copies the upstream files without passing them through the Nuxt renderer.
- **Verbatim passthrough** — `fxcalculator/privacyPolicy.html` and `.well-known/atproto-did`. Same boundary as [signals3-docs]: byte-exact files the toolchain must not rewrite, so they are specified here rather than per directory.

## Invariants

- The site is fully static; no runtime backend exists or is introduced.
- Passthrough preserves file contents at build time. Only the upstream Scaladoc is governed by the wholesale replacement rule in [signals3-docs](signals3/SPEC.md).
- `.well-known/atproto-did` is served byte-exact at its exact path — the Bluesky handle verification depends on it.
- Posts marked unpublished in their front matter are never rendered.
