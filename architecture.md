---
id: site-architecture
type: architecture-design
title: Site architecture
status: active
parent: site-goal
---

## Target topology

Nuxt generates the website locally. GitHub Actions deployment below is the target for publication; no deployment workflow is configured yet.

```
content/field-guide.md ─────┐
_posts/ (markdown content) ─┤
                            ├─> Nuxt 4 build ─> static output ─> GitHub Pages
app code & pages ───────────┘        ▲
signals3/ (opaque Scaladoc) ────────┤ copied verbatim into the served tree
fxcalculator/, .well-known/ ────────┘ served byte-exact, untouched
```

- **Build & deploy**: for publication, use a GitHub Actions workflow triggered by pushes to `master` that runs the Nuxt 4 static build and deploys the output to GitHub Pages. Deploy the Nuxt output as a Pages artifact rather than committing it. The checked-in Scaladoc is an input to that artifact.
- **Serving**: Pages serves generated routes alongside static files that retain their public paths (`/signals3/...`, `/fxcalculator/privacyPolicy.html`, `/.well-known/atproto-did`).

## Modules and edges

- **[nuxt-app]** — the Nuxt application: site shell and pages (home, blog listing and posts, About, 404). Consumes blog content from [blog-content]; produces the static output.
- **[blog-content]** — the build selects only posts marked `published: true` from `_posts/` before passing them to Nuxt Content, the tool that turns Markdown into pages. It owns article rendering. Filtering before this step keeps draft text out of downloadable site data, not just out of the listing.
- **Field guide** — `content/field-guide.md` is structured navigation, not an article or public route. The build uses Markdown-it to validate the list and extract entries so layout code can number them and identify mistakes by item. No Markdown parser runs in the browser for the guide.
- **[signals3-docs]** — the generated Scaladoc tree under `signals3/`. Deployment copies the upstream files without passing them through the Nuxt renderer.
- **Verbatim passthrough** — `fxcalculator/privacyPolicy.html` and `.well-known/atproto-did`. Same boundary as [signals3-docs]: byte-exact files the toolchain must not rewrite, so they are specified here rather than per directory.

## Invariants

- The site is fully static; no runtime backend exists or is introduced.
- Passthrough preserves file contents at build time. Only the upstream Scaladoc is governed by the wholesale replacement rule in [signals3-docs](signals3/SPEC.md).
- `.well-known/atproto-did` is served byte-exact at its exact path — the Bluesky handle verification depends on it.
- Module specs are repository documentation, not public files. Exclude them from both rendered pages and copied files.

## Local preview and checks

Document two local commands: one shows edits as the author writes; the other builds and serves the finished files. Neither deploys or changes GitHub Pages settings. Use the finished files to check what a visitor would receive, including the actual 404 response for an unknown address rather than a successful response showing the homepage.

Check links and post order, use a disposable set of posts to check the empty blog, and verify that neither draft pages nor draft text appear in the output. Compare the copied Scaladoc, policy, and verification file with their sources at the expected public paths.
