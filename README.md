# makingthematrix.github.io

The personal site of makingthematrix. Nuxt 4 turns the pages and published Markdown posts into static files. It does not need a server running Nuxt for readers to visit the finished site.

## Run it on your computer

Use Node.js 24.15 or newer in the 24.x line, or Node.js 26 or newer, with npm. From this directory, run `npm ci` once to install the versions in the lockfile.

- **Check Markdown edits:** `npm run content:check` lists the intended destination for each page introduction, the shared guide, and each selected post. It reads your saved edits without building, writing files, or publishing. `SELECTED` means selected for the next build, not live on the website. Drafts are normal. Warnings (for example, an unused Markdown file under `content/`) do not stop the check; errors give a nonzero exit code. Use `npm run generate` to check rendering: the source check doesn’t render articles or follow links.
- **While writing:** `npm run dev` starts a local site. Open the address it prints. Editing a post refreshes the blog; there’s no need to edit TypeScript.
- **Test the live editing cycle:** `npm run test:dev-edits` starts Nuxt on localhost with disposable Markdown, not your own drafts. It checks that saved changes appear on the page introductions and shared guide, that a broken guide or introduction reports an error and recovers after correction, and that publishing, editing and unpublishing a post updates both the blog list and article address. It uses one dev-server session, shuts it down automatically, and exits nonzero if a change never appears. This is a separate check from `npm test`; it checks the HTML served after each save, not automatic refresh in an open browser tab.
- **Verify the finished site:** Run `npm run site:verify` before publishing. This is the same command the GitHub Pages workflow runs before uploading `.output/public`. It builds once with Nuxt’s `github_pages` preset and serves those exact files on a temporary localhost port. It checks local links and HTML anchors, the blog listing and article addresses against published Markdown, the real 404 page, and the names and bytes of the copied Scaladoc, privacy policy, and Bluesky verification files. A failure names the affected route or file and exits nonzero. It stops the server automatically and never deploys. External links, JavaScript behavior, and links *within* upstream Scaladoc are not crawled.
- **Browse the finished website yourself:** Run `./runLocal.sh`. It prints the browser address (<http://localhost:4173/>), regenerates the site, and serves the finished files using `npm run preview`. Try a made-up address to see the 404 page. Stop either local server with Ctrl+C.
- **Generate without serving:** `npm run generate`. The website is in `.output/public/`, ready for static hosting. None of these commands publishes it or changes GitHub Pages settings.
- **Check JavaScript and TypeScript:** `npm run lint` reports likely code problems using ESLint and the recommended [typescript-eslint rules](https://typescript-eslint.io/getting-started/). It does not change files or build the site. This check excludes generated files, copied documentation and `.vue` files; it is not a TypeScript type check.
- **Check the theme switch:** `npm run test:theme` uses Chrome and a disposable static build to check keyboard switching, saved choices, and fallback behavior on ordinary and error pages. It uses the same browser setup as `visual:check`.
- **Run the checks:** `npm test` builds a disposable example site, including published and unpublished posts.

## Refresh the signals3 API documentation

Start with a local folder containing the **generated Scaladoc for the intended signals3 release**, not a Git checkout or an archive. Point at the folder containing `index.html` and `scaladoc.version`. First preview the changes:

```sh
npm run docs:refresh -- "/path/to/generated/api"
```

This reads both folders and lists the old and incoming **Scaladoc tool versions** and every file to add, change or remove. It does not write anything. Confirm the source folder and review the removals: a matching tool version does not identify a library release or prove the upstream export is complete. If the plan is correct, run:

```sh
npm run docs:refresh -- "/path/to/generated/api" --apply
```

The command stages and checks the replacement, swaps whole directories, then checks the installed filenames and bytes before discarding the old tree. Stale pages disappear. The site's `signals3/SPEC.md` is retained byte-for-byte; an upstream `SPEC.md` at the root and `.DS_Store` files are not imported. Overlapping folders, links, special files and other hidden entries are rejected. Nothing is fetched, built, committed or deployed. Use `npm run site:verify` separately to check the finished site.

Do not edit either folder during the refresh. If a run is interrupted and `.signals3-refresh/` remains, the command refuses to start another run. First confirm no refresh is running. If `.signals3-refresh/previous/` exists, it holds the original tree: keep it until you have inspected `signals3/`, and restore it if needed. If `signals3/` is missing, rename `previous/` back to `signals3/` before removing the workspace. Never discard the backup just to clear the warning.

## Compare the site before and after a change

With Google Chrome installed, run `npm run visual:check`. It builds a temporary copy of your saved site and captures the Docs homepage, Blog, About and the newest published article (when there is one) at 360 and 1280 pixels wide. For each page you get two full-page PNG files and a gallery to open locally. The check reports horizontal scrolling, a missing heading or a failed page asset; it does not decide which design looks better. It never publishes or replaces your preview build.

For a before-and-after comparison, run these on either side of your edit:

```sh
npm run visual:check -- --set before
npm run visual:check -- --set after
```

Open `.thinkrail/context/visual-check/before/index.html` and `after/index.html` under the same folder. Each set uses the same filenames; an existing set is never overwritten. Without `--set`, each run gets a fresh directory. Add `--all-layouts` to capture the other four homepage designs as well. For a meaningful comparison, use the same computer, browser version and fonts. To use another installed Chromium browser, set `VISUAL_CHROME_PATH` to its executable. No browser is downloaded by the check.

## Compare homepage layouts

The homepage uses **Docs** by default. To see another design, stop the local server and run, for example, `HOME_LAYOUT=portfolio npm run preview`. Use `docs`, `landing`, `portfolio`, `saas`, or `docus`. The same setting works with `npm run dev` and `npm run generate`. Without it, the next run uses Docs again.

These are [local adaptations of five published designs](app/home/SPEC.md), not five separate websites. Changing the homepage layout doesn’t change your posts, their addresses, or the signals3 documentation.

## Edit a page introduction

Use [`home.md`](content/pages/home.md) for the default homepage, [`blog.md`](content/pages/blog.md) for the text above the article list, and [`about.md`](content/pages/about.md) for the About page. Write a heading, leave a blank line, then write one paragraph. For example:

```markdown
# About

I write about Scala and maintain the *signals3* library.
```

The current homepage uses `===` under its heading instead of `#` at the start. This lets the heading span two source lines: the backslash at the end of the first line puts the next word on a new line on the website. You can replace the whole heading with a single `#` line if you prefer. These files change the text readers see, not the page addresses, browser tab names, or field-guide box.

## Edit the field guide

Edit [`content/field-guide.md`](content/field-guide.md) to change the box shared by the Docs homepage, About, the blog index, and each article. Use one numbered list or one bullet list. Put the **bold label** on its own line, then write one indented description paragraph starting on the next line. The label may be a link or just text:

```markdown
- **[Read the blog.](/blog/)**
  Notes for Scala learners.
- **About this guide.**
  A short directory of my writing and projects.
```

Use addresses starting with `/` for pages on this site, or full URLs for other sites. Reorder items by moving their lines together; the box counts and numbers them for you. No blank line, trailing spaces, or `<br>` are needed. Run `./runLocal.sh` to regenerate the site. If an entry is malformed, the build reports its item number and source line.

## Write a post

Run `npm run post:new -- "Notes on Scala streams"`, substituting your own title. It creates one Markdown draft using today’s local date and prints its filename and the address it would have **if published**. The command will not overwrite a file or reuse a blog address already claimed by a published post, a draft, or an unfinished dated file. It does not build or publish anything.

The filename uses lowercase letters, digits and hyphens. Accents are removed where possible; the title inside the draft keeps its spelling and punctuation. If your title cannot form an ASCII address, create the file by hand with a short ASCII name. For example, `_posts/2026-03-26-Scala-Learning-Roadmap.md` gives the address `/blog/scala-learning-roadmap/`. The file format is:

```markdown
---
title: Scala Learning Roadmap
published: false
---

Write the article here.
```

Set `published: true` to include the article in the next build. Changing it back removes the article from the finished site, not just from the blog listing.
