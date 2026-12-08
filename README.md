# makingthematrix.github.io

The personal site of makingthematrix. Nuxt 4 turns the pages and published Markdown posts into static files. It does not need a server running Nuxt for readers to visit the finished site.

## Run it on your computer

Use Node.js 24.15 or newer in the 24.x line, or Node.js 26 or newer, with npm. From this directory, run `npm ci` once to install the versions in the lockfile.

- **While writing:** `npm run dev` starts a local site. Open the address it prints. Editing a post refreshes the blog; there’s no need to edit TypeScript.
- **Check the finished website:** Run `./runLocal.sh`. It prints the browser address (<http://localhost:4173/>), regenerates the site, and serves the finished files using `npm run preview`. Try a made-up address to see the 404 page. Stop either local server with Ctrl+C.
- **Generate without serving:** `npm run generate`. The website is in `.output/public/`, ready for static hosting. None of these commands publishes it or changes GitHub Pages settings.
- **Run the checks:** `npm test` builds a disposable example site, including published and unpublished posts.

## Compare homepage layouts

The homepage uses **Docs** by default. To see another design, stop the local server and run, for example, `HOME_LAYOUT=portfolio npm run preview`. Use `docs`, `landing`, `portfolio`, `saas`, or `docus`. The same setting works with `npm run dev` and `npm run generate`. Without it, the next run uses Docs again.

These are [local adaptations of five published designs](app/home/SPEC.md), not five separate websites. Changing the homepage layout doesn’t change your posts, their addresses, or the signals3 documentation.

## Write a post

Create a file such as `_posts/2026-03-26-Scala-Learning-Roadmap.md`. The date sets its place in the blog; the words after the date give it the address `/blog/scala-learning-roadmap/`. Start with:

```markdown
---
title: Scala Learning Roadmap
published: false
---

Write the article here.
```

Set `published: true` to include the article in the next build. Changing it back removes the article from the finished site, not just from the blog listing.
