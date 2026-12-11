# makingthematrix.github.io

The personal site of makingthematrix. Nuxt 4 turns the pages and published Markdown posts into static files. It does not need a server running Nuxt for readers to visit the finished site.

## Run it on your computer

Use Node.js 24.15 or newer in the 24.x line, or Node.js 26 or newer, with npm. From this directory, run `npm ci` once to install the versions in the lockfile.

- **Check Markdown edits:** `npm run content:check` lists the intended destination for each page introduction, the blog variants file, the shared guide, and each selected post. It reads your saved edits without building, writing files, or publishing. `SELECTED` means selected for the next build, not live on the website. Drafts are normal. Warnings (for example, an unused Markdown file under `content/`) do not stop the check; errors give a nonzero exit code. Use `npm run generate` to check rendering: the source check doesn’t render articles or follow links.
- **While writing:** `npm run dev` starts a local site. Open the address it prints. Editing a post refreshes the blog; there’s no need to edit TypeScript.
- **Test the live editing cycle:** `npm run test:dev-edits` starts Nuxt on localhost with disposable Markdown, not your own drafts. It checks that saved changes appear on the page introductions, the shared guide, and the blog variants file, that a broken guide, introduction or variants file reports an error and recovers after correction, and that publishing, editing and unpublishing a post updates both the blog list and article address. It uses one dev-server session, shuts it down automatically, and exits nonzero if a change never appears. This is a separate check from `npm test`; it checks the HTML served after each save, not automatic refresh in an open browser tab.
- **Verify the finished site:** Run `npm run site:verify` before publishing. This is the same command the GitHub Pages workflow runs before uploading `.output/public`. It builds once with Nuxt’s `github_pages` preset and serves those exact files on a temporary localhost port. It checks local links and HTML anchors, the blog listing and article addresses against published Markdown, the real 404 page, and the names and bytes of the copied Scaladoc, privacy policy, and Bluesky verification files. A failure names the affected route or file and exits nonzero. It stops the server automatically and never deploys. External links, JavaScript behavior, and links *within* upstream Scaladoc are not crawled. If another Nuxt process is using the same checkout — a running `npm run dev`, or a second build — the build step can stop early with `database is locked`, because Nuxt Content's database is held by the other process. That failure says nothing about your site: stop the other process, or wait for it to finish, and run the check again.
- **Browse the finished website yourself:** Run `./runLocal.sh`. It prints the browser address (<http://localhost:4173/>), regenerates the site, and serves the finished files using `npm run preview`. Try a made-up address to see the 404 page. Stop either local server with Ctrl+C.
- **Generate without serving:** `npm run generate`. The website is in `.output/public/`, ready for static hosting. None of these commands publishes it or changes GitHub Pages settings.
- **Check JavaScript and TypeScript:** `npm run lint` reports likely code problems using ESLint and the recommended [typescript-eslint rules](https://typescript-eslint.io/getting-started/). It does not change files or build the site. This check excludes generated files, copied documentation and `.vue` files; it is not a TypeScript type check.
- **Filter the blog:** `/blog/` lists all published posts by default. Choose one tag and/or one language to narrow the list, then copy the address to share it. A post header can use `tags: [programming, scala]` and `language: English`. Without JavaScript, readers still get the full list. `npm run test:blog-filters` checks the filters and shared links in Chrome against a disposable site.
- **Check the theme switch:** `npm run test:theme` uses Chrome and a disposable static build to check keyboard switching, saved choices, and fallback behavior on ordinary and error pages. It uses the same browser setup as `visual:check`.
- **Check the page layouts:** `npm run test:layout` uses Chrome and a disposable static build to measure the field-guide geometry instead of eyeballing screenshots. On article pages it checks that the title spans the full width, the directory sits beside the text level with its first line, a post opening with a picture shows it beside the directory, and the text takes the full width again below the directory. On the Docs homepage, the blog page and About it checks the heading stays beside the directory, and on narrow screens that everything stacks with the writing first. It fails on any page that scrolls sideways. It measures relationships, not pixel-exact rendering, and uses the same browser setup as `visual:check`.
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

Use [`home.md`](content/pages/home.md) for the default homepage and [`about.md`](content/pages/about.md) for the About page. Write a heading, leave a blank line, then write one paragraph. For example:

```markdown
# About

I write about Scala and maintain the *signals3* library.
```

The current homepage uses `===` under its heading instead of `#` at the start. This lets the heading span two source lines: the backslash at the end of the first line puts the next word on a new line on the website. You can replace the whole heading with a single `#` line if you prefer. These files change the text readers see, not the page addresses, browser tab names, or field-guide box.

## Configure the blog page

Edit [`blog-variants.json`](content/blog-variants.json) to change the blog page's title, description, and the avatar and name shown in its header. Each entry in the JSON array has:

- `tags` — the entry applies when the tags used to filter blog posts match these exactly. With the single-tag dropdown this means one tag per entry.
- `title` and `description` — the heading and the paragraph above the article list. Inline Markdown works in both.
- `avatar` — either a pattern like `avatar_<width>.png`, turned into a responsive set from the matching files in `assets/avatars/`, or a single file there, for example `avatar_cup_1200.jpg`.
- `name` — the name beside the avatar in the header.
- `default` — `true` on the entry used when the filters match no other entry, or when no tag is selected. Exactly one entry must have it, with empty `tags`.

```json
[
  {
    "tags": [],
    "title": "Blog",
    "description": "My articles on Scala, my programming projects, and things I’ve learned along the way.",
    "avatar": "avatar_<width>.png",
    "name": "makingthematrix",
    "default": true
  }
]
```

The finished page is prerendered with the default entry; a reader filtering by a tag sees that tag's entry once the page loads. The language filter never selects an entry. Article pages pick their header the same way: a post whose `tags` set equals an entry's `tags` shows that entry's avatar and name, resolved at build time so it appears without JavaScript; a post matching no entry keeps the default header. Only the avatar files the entries reference are copied from `assets/avatars/` into the finished site. `npm run content:check` reports mistakes by entry number without building, and the build fails on the same errors.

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

To add labels, run `npm run post:new -- "Notes on Scala streams" --tags "programming,scala" --language English`. Both flags are optional: omit either to leave its field out. Tags can be new or existing; separate them with commas. Quote a multiword language name.

The filename uses lowercase letters, digits and hyphens. Accents are removed where possible; the title inside the draft keeps its spelling and punctuation. If your title cannot form an ASCII address, create the file by hand with a short ASCII name. For example, `_posts/2026-03-26-Scala-Learning-Roadmap.md` gives the address `/blog/scala-learning-roadmap/`. The file format is:

```markdown
---
title: Scala Learning Roadmap
published: false
---

Write the article here.
```

Set `published: true` to include the article in the next build. Changing it back removes the article from the finished site, not just from the blog listing.

## Migrate a WordPress post

Use one post at a time. The worked example is [the WordPress introduction](https://makingthematrix.wordpress.com/2020/12/08/programming-with-functions-1-introduction/) → [its Markdown draft](_posts/2020-12-08-Programming-With-Functions-1-Introduction.md) and [its four original illustrations](assets/posts/programming-with-functions-1-introduction/). The second supported blog is [se mettre (1)](https://zabierzswegolwa.wordpress.com/2015/12/15/se-mettre-1/) → [its Markdown draft](_posts/2015-12-15-Se-Mettre-1.md) with [its cover](assets/posts/se-mettre-1/). The third is [Czemu nie da się nakręcić idealnych ekranizacji „Iliady” i „Odysei”?](https://farewelltothesun.blog/2026/07/30/ekranizacje-iliady-i-odysei/) → [its Markdown draft](_posts/2026-07-30-Ekranizacje-Iliady-I-Odysei.md) with [its six illustrations](assets/posts/ekranizacje-iliady-i-odysei/).

### Preview and create a draft

From the repository root, give `post:import` a dated URL on **makingthematrix.wordpress.com**, **zabierzswegolwa.wordpress.com** (the Ostez Vostre Lion language blog), or **farewelltothesun.blog** (the Pożegnanie Słońca archaeology blog, on its own domain). Preview fetches the article HTML but downloads no images and writes nothing:

```sh
url='https://makingthematrix.wordpress.com/2020/12/08/programming-with-functions-1-introduction/'
npm run post:import -- "$url" --tags "programming,scala" --language English
```

Both label flags are optional and independent. `--tags` accepts one or more comma-separated names, new or existing. Spaces around names are trimmed and a repeated tag is kept only once. `--language` takes one name for the language of the article; quote a name containing spaces. An omitted flag leaves its field out of the draft rather than guessing a value.

Check **First** and **Last** against the original, then check **Copy locally** and **Keep remote**. For the example above, expect the opening YouTube/Twitter/Medium links, the closing subtitles invitation, four uploads and 18 remote destinations. On the Ostez Vostre Lion blog the Scrawl theme puts the title above the article and sets a featured cover image in the page’s CSS; the importer uses that title and copies the cover in as the draft’s opening image, flagging it for alt text. This article already exists here: seeing its filename and media folder listed as **Blocked** is correct. Do not remove them to try the command.

For a **new, unclaimed** article, review the warnings and run the following with the same URL and labels you previewed. Replace `ID_FROM_PREVIEW` with the printed 64-character ID. The ID is optional, but it pins the converted draft and reference plan shown by the importer. It does not pin the source HTML, WordPress styling or remote media bytes; a change that converts to the same plan can have the same ID.

```sh
npm run post:import -- "$url" --tags "programming,scala" --language English --apply --expect ID_FROM_PREVIEW && npm run content:check
```

`--apply` always creates an unpublished Markdown file. A **Review** line asks for an editorial check (for example, supply alt text); a **Blocked** line prevents creation. The importer recognizes this blog’s article markup and original PNG, JPEG, GIF, WebP and PDF uploads, including linked-only files. It does not download remote images or ordinary external links. A Markdown image has one URL: responsive image variants (`srcset`) and styling may not survive conversion. Compare the rendered images with WordPress even after a clean preview, particularly when the source uses a placeholder. Standalone multiline code examples become fenced Markdown blocks. If an inline example mixes prose and multiline code, the importer asks for review rather than flattening the lines. Tables convert to Markdown (GFM) tables — a cell whose content does not fit one Markdown cell (a spanning cell, a block element, several paragraphs, or content beside its paragraph) blocks the import instead of being corrupted —, `<del>` corrections become strikethrough, and a YouTube embed becomes a link to the video, each flagged for review (`<ins>` corrections are kept as plain text). Unsupported markup such as another kind of iframe, an uncertain original image, or a changed WordPress theme may require manual migration. The importer does not guess the missing content. It limits HTML to 4 MiB and media to 100 files, 32 MiB each and 128 MiB total. Before writing, apply checks that images decode (up to 32 megapixels across frames). Animated PNGs need manual migration: checking the first image does not validate the remaining frames. For a PDF, every page in the document’s page tree must exist and its page counts must agree. It keeps the original bytes; it does not re-encode the files. Failed downloads do not install a partial draft. If an editor changes a destination during installation, the importer reports the conflict. If the importer cannot confirm that a directory is still its own, it leaves it for inspection. If a competing save or directory was moved aside during rollback, the error names the recovery path. Compare it with the destination before removing anything or retrying. The importer never publishes or deploys.

### Manual migration and final checks

Use the steps below when a page needs manual migration. For an automatically imported draft, use them as an editorial checklist, particularly the isolated preview in step 5.

1. **Use the original address to name the file.** From `/2020/12/08/programming-with-functions-1-introduction/`, take `2020-12-08` and capitalize each hyphen-separated word: `_posts/2020-12-08-Programming-With-Functions-1-Introduction.md`. The lowercase final segment (the *slug*) is the future blog address, regardless of date. Check `_posts/` for that slug, including drafts, before creating anything. If another article or media folder already claims it, stop rather than overwrite. Don’t use `post:new` here: it uses today’s date.
2. **Find the authored material in the original page.** In the browser, inspect the article title (`h1.entry-title` on this blog) and its body (`.entry-content`). Note the first and last authored blocks. In the example the first block is a list of YouTube, Twitter and Medium links; the last is the italic invitation to help translate the subtitles. The `atatags-…` ad block comes next. Keep everything authored, including links that appear as icons. Omit the ad, share/rating widgets, related posts, navigation and comments. Other posts may use different markup or have an ad mid-article: confirm the last paragraph visually instead of cutting at the first mention of an ad. A reader-mode copy alone can miss the opening links.
3. **Make an unpublished Markdown copy.** Follow the [existing post format](_posts/2026-03-26-Scala-Learning-Roadmap.md), but use `published: false`. Put the displayed title (punctuation included) in the quoted `title` field, not in a second heading. Convert only the authored body. Preserve its wording, heading hierarchy, lists, quotes, code, intentional line breaks, captions and link destinations. Optional shortcut: save just the selected body as `body.html` outside the repository and run `pandoc -f html -t commonmark --wrap=none body.html -o body.md`. Review the result; do not paste WordPress scripts, styling or share buttons into the post.
4. **Collect the media, including files that are only linked.** Inspect both the image source and the surrounding link. For this blog’s own uploads, download the original file (often `data-orig-file` or the link around a thumbnail), not a resized `?w=…` preview or an HTML attachment page. Open each download to check it. Save it once under `assets/posts/<slug>/`; if different originals have the same filename, give them distinct names. Put only files meant for readers there: the whole folder ships when its post is published. Use regular files, not symlinks. Leave third-party URLs unchanged, including YouTube, Google Drive and externally hosted images. Preserve link versus embed and add useful alt text, especially when a screenshot contains words not repeated in the article.

   For an image that also opens its full-size version, update **both** addresses. Start them with `/` so they work from the nested article page:

   ```markdown
   [![What the diagram shows](/assets/posts/my-post/diagram.png)](/assets/posts/my-post/diagram.png)
   ```

5. **Check the draft and preview publication separately.** Run `npm run content:check` in the main checkout; the new file should say `DRAFT`. Run `npm run site:verify`; neither `/blog/<slug>/` nor `/assets/posts/<slug>/` should exist in `.output/public/`.

   From the main checkout, run `git worktree add --detach ../wordpress-preview HEAD` with a fresh destination. The preview starts with the **committed** files. If the draft or its media has uncommitted changes, copy the current `_posts/<filename>.md` into the preview’s `_posts/`. Then mirror `assets/posts/<slug>/`, **including deletions**: remove that slug’s folder **only in the disposable preview**, then copy the whole folder from the main checkout if it exists there. If it is absent in the main checkout, leave it absent in the preview. Don’t copy over an existing folder: an image deleted locally could survive from `HEAD` and make a broken link pass verification. Alternatively, commit the draft and all its media changes (including deletions) before creating the worktree.

   In **the preview worktree only**, run `npm ci`, set the post to `published: true`, and run `npm run content:check`. Check that the exact article is reported as `SELECTED` before running `npm run site:verify` and `./runLocal.sh`. Open `http://localhost:4173/blog/<slug>/`. Compare the title, date, first and last blocks, headings, links and image order against WordPress. Click the illustrations to check the originals open. The verifier checks local files, not third-party services: check those separately. Stop the server and, from the main checkout, remove the disposable copy with `git worktree remove --force ../wordpress-preview` **only if it contains no work you want to keep**. Publish in the main checkout only when ready.
