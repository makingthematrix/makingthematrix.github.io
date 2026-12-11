# makingthematrix.github.io

The source of [makingthematrix.github.io](https://makingthematrix.github.io), the personal website of makingthematrix. Nuxt 4 turns the pages and the Markdown posts into static files; GitHub Pages serves the result. Nothing runs on a server, and the site collects no visitor data.

## What is on the website

- **The blog** — articles on Scala and on maintaining the signals3 library, plus selected writing migrated from [my WordPress blog](https://makingthematrix.wordpress.com/) and two Polish-language blogs. Posts can be narrowed by tag and language at <https://makingthematrix.github.io/blog/>.
- **signals3 API documentation** — the Scaladoc of the [signals3](https://github.com/makingthematrix/signals3) library, hosted under [/signals3/](https://makingthematrix.github.io/signals3/) and replaced wholesale on each library release.
- **An About page** and the **privacy policy of the Fx Calculator** mobile app.

## What is in this repository

```
_posts/     blog posts as dated Markdown files; posts marked published: true appear on the site
content/    the homepage and About introductions, the shared field guide, the blog-variant configuration
app/        the Nuxt application: pages, components, and the five homepage layouts
assets/     post media and header avatars
signals3/   the generated Scaladoc tree, copied into the site verbatim
fxcalculator/, .well-known/   files served byte-exact, untouched by the toolchain
tools/, verify/               the spec-graph CLI and the finished-site verifier
```

Blog posts are ordinary Markdown with a small front-matter header:

```markdown
---
title: Scala Learning Roadmap
published: false
---

Write the article here.
```

Setting `published: true` includes the article in the next build.

## How it is built and published

A GitHub Actions workflow builds the site on every push to `master`, runs the same verification a maintainer runs locally, and uploads the checked output to GitHub Pages. The checked-in Scaladoc and the other passthrough files are inputs to that build; the generated site itself is never committed.

## For maintainers

The project is managed with Spec-Driven Development. [goal-and-requirements.md](goal-and-requirements.md) records the goal and scope of the site, and [architecture.md](architecture.md) holds the architecture together with the full operating manual: running the site locally, checking edits, writing and importing posts, refreshing the signals3 documentation, and publishing.

To look around locally, use Node.js 24.15 or newer in the 24.x line, or Node.js 26 or newer, with npm:

```sh
npm ci
npm run dev
```

`npm run dev` starts a local site that refreshes as you edit the Markdown. Every other command and procedure is described in [architecture.md](architecture.md).
