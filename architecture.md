---
id: site-architecture
type: architecture-design
title: Site architecture
status: active
parent: site-goal
---

## Target topology

Nuxt generates the website locally for preview. The [GitHub Pages workflow](.github/workflows/deploy-pages.yml) runs the same `npm run site:verify` command as a local pre-push check, then uploads the verified output without rebuilding.

```
content/pages/*.md ─────────┐
content/field-guide*.md ────┤
_posts/ (markdown content) ─┤
                            ├─> Nuxt 4 build ─> static output ─> GitHub Pages
app code & pages ───────────┘        ▲
signals3/ (opaque Scaladoc) ────────┤ copied verbatim into the served tree
fxcalculator/, .well-known/ ────────┘ served byte-exact, untouched
```

- **Build & deploy**: for publication, use a GitHub Actions workflow triggered by pushes to `master` that runs the Nuxt 4 static build and deploys the output to GitHub Pages. Deploy the Nuxt output as a Pages artifact rather than committing it. The checked-in Scaladoc is an input to that artifact. A pull request targeting `master` runs the same `npm run site:verify` check — and uploads and deploys nothing.
- **Serving**: Pages serves generated routes alongside static files that retain their public paths (`/signals3/...`, `/fxcalculator/privacyPolicy.html`, `/.well-known/atproto-did`).

## Where Markdown appears on the website

- [`content/pages/home.md`](content/pages/home.md) — Post-style page metadata (`layout: page`) plus one introduction paragraph on the default Docs homepage (`/`). The metadata `title` is the visible heading, rendered only on wide screens; the optional alternative layouts keep their own copy. The `category` selects the page's header variant and field guide like on an article page.
- [`content/blog-variants.json`](content/blog-variants.json) — The title, description, header avatar, header name and header link of the blog listing at `/blog/`. One entry is the default; another entry applies when the category actively filtering the posts is its `category`. On an article page the header avatar, name and link come from the entry whose `category` equals that post's `category`, resolved at build time so the prerendered article carries it without JavaScript; a post matching no entry keeps the default header. Title and description render as inline Markdown. This file is not an article.
- [`content/pages/about.md`](content/pages/about.md) — Post-style page metadata plus one introduction paragraph on the About page (`/about/`); the `title` is the heading and the `category` selects the header variant and field guide.
- [`content/pages/Pozegnanie-Slonca-Ksiazka.md`](content/pages/Pozegnanie-Slonca-Ksiazka.md) — The book page at `/Pozegnanie-Slonca-Ksiazka`: post-style page metadata plus any Markdown content after it, rendered under the shared field-guide layout with the header and guide the metadata `category` selects (the default when it matches nothing). A full page, not a one-paragraph introduction; the route is fixed, so this file never adds or moves addresses.
- [`content/field-guide*.md`](content/field-guide.md) — Each list item becomes an entry in the **Field guide** box on the default Docs homepage (`/`), the About page (`/about/`), the book page (`/Pozegnanie-Slonca-Ksiazka`), the blog index (`/blog/`), and every published article. `field-guide.md` is the default box; a specialized guide `field-guide-<category>.md` (starting with a `category` header) replaces it on any page whose category is that `category` — an article or a static page resolves from its own category at build time, `/blog/` switches with the active category filter after the page loads, and a page with no category or no matching guide keeps the default. Editing these files changes the box, not the introductions on those pages.
- [`_posts/`](_posts/) — Each dated `.md` file marked `published: true` supplies a title and date for the **Published articles** list at `/blog/`, newest first. Every post's front matter carries the identity fields `id` (the lowercase filename stem), `date` and `author`, required once published. The title and Markdown body appear on the article’s own page. For example, [`2026-03-26-Scala-Learning-Roadmap.md`](_posts/2026-03-26-Scala-Learning-Roadmap.md) appears at `/blog/scala-learning-roadmap/`. Unpublished posts appear nowhere on the site.

Other Markdown files are not website content. `README.md`, `AGENTS.md`, `architecture.md`, `goal-and-requirements.md`, and the `SPEC.md` files are repository documentation. `README.md` is the repository's front page for the human reader — what the site is, what the repository contains, and where to look further — and carries no operating instructions; maintainer-facing commands and procedures live in this document's [operating manual](#operating-manual). The old `404.md` is unused; the current error page comes from [`app/error.vue`](app/error.vue).

## Modules and edges

- **[nuxt-app]** — the Nuxt application: site shell and pages (home, blog listing and posts, About, 404). Consumes blog content from [blog-content] and the blog variant configuration; produces the static output.
- **[blog-content]** — the build selects only posts marked `published: true` from `_posts/` before passing them to Nuxt Content, the tool that turns Markdown into pages. It owns article rendering. Filtering before this step keeps draft text out of downloadable site data, not just out of the listing. Staging and finished-site verification use the same published-media inventory so a draft’s local illustrations are excluded too; the [blog content contract](_posts/SPEC.md) defines ownership.
- **Field guide** — `content/field-guide.md` plus any specialized `content/field-guide-<category>.md` files are structured navigation, not articles or public routes. The build discovers the specialized files next to the default one, validates their `category` header (a non-empty string that agrees with the filename) and the shared list rules; the filename rule itself makes a duplicate category claim impossible. Markdown-it validates the list and extracts entries so layout code can number them and identify mistakes by item. No Markdown parser runs in the browser for the guide.
- **[Finished-site verifier](verify/SPEC.md)** — reads the selected post addresses and compares the generated artifact with its source inputs. It checks the served site from outside Nuxt; it neither stages content nor deploys it.
- **[Spec-graph tools](tools/SPEC.md)** — the agent-facing CLI (`node tools/spec.ts`) over the repository's spec graph: ranked section search, grep, node lookup, graph slices, and frontmatter-only spec create/update/delete/validate. Repository tooling, not site content; ThinkRail's task artifacts in `.thinkrail/context/` stay in the graph while its `_work/` scratch copies are ignored.
- **[signals3-docs]** — the generated Scaladoc tree under `signals3/`. Deployment copies the upstream files without passing them through the Nuxt renderer.
- **Verbatim passthrough** — `fxcalculator/privacyPolicy.html` and `.well-known/atproto-did`. Same boundary as [signals3-docs]: byte-exact files the toolchain must not rewrite, so they are specified here rather than per directory.

## Invariants

- The site is fully static; no runtime backend exists or is introduced.
- Passthrough preserves file contents at build time. Only the upstream Scaladoc is governed by the wholesale replacement rule in [signals3-docs](signals3/SPEC.md).
- `.well-known/atproto-did` is served byte-exact at its exact path — the Bluesky handle verification depends on it.
- Module specs are repository documentation, not public files. Exclude them from both rendered pages and copied files.

## Operating manual

Everything in this section is for the maintainer of the site, not for the human reader of the repository. Run all commands from the repository root. None publishes the site or changes GitHub Pages settings. Use Node.js 24.15 or newer in the 24.x line, or Node.js 26 or newer, with npm; run `npm ci` once to install the versions in the lockfile.

### Command index

| Command | What it does |
| --- | --- |
| `npm run content:check` | Checks saved Markdown and the blog variants file, and shows where each appears and which posts are selected, without building or changing files. |
| `npm run site:verify` | Builds once with the `github_pages` preset, then checks the served pages, local links, article listing, 404 response and copied files. |
| `npm run dev` | Starts a local development server that refreshes as you edit. |
| `npm run post:import -- <dated-wordpress-url> [--category "programming"] [--language English]` | Previews a WordPress article from any supported blog (makingthematrix, Ostez Vostre Lion, or Pożegnanie Słońca), its labels and its media without writing. Omitted labels default to the source blog’s convention; explicit flags override. Add `--apply` to save an unpublished Markdown draft using the original article date; a Scrawl featured cover becomes the draft’s opening image. Add `--expect <preview-id>` to require the plan, including the labels, to match the preview. See [migrating a WordPress post](#migrating-a-wordpress-post). |
| `npm run post:publish -- <draft filename> [<more drafts> ...]` | Flips each named draft’s `published` flag to true, then runs one content check and one `npm run site:verify` for the whole batch; reverts every draft to `published: false` if either step fails. |
| `npm run post:new -- "Article title" [--category "programming"] [--language English]` | Creates an unpublished Markdown draft in `_posts/` using today’s local date. Prints the filename and future blog address; refuses to reuse an address already claimed by another post or draft. |
| `npm run docs:refresh -- <upstream-folder>` | Previews a local Scaladoc replacement. Only `--apply` installs the verified files and removes stale ones while retaining the local spec. |
| `npm run visual:check` | Captures mobile and desktop views from a temporary build for human comparison, and flags layout or loading failures. |
| `npm run test:blog-filters` | Checks the blog's shared category and language views and their addresses in Chrome against a disposable site. |
| `npm run test:theme` | Checks the shared theme switch and code-block presentation in Chrome against a disposable static build: keyboard switching, saved choices and fallback behavior on ordinary and error pages, plus contrasting code surfaces, syntax colors, clipboard copying and narrow-screen overflow. |
| `npm run test:dev-edits` | Exercises saved Markdown edits, error recovery and post publication changes against one disposable development server. |
| `npm run test:layout` | Builds a disposable site and measures the field-guide geometry in Chrome: heading-and-directory relationships per page type, full-width article text below the directory, opening images beside it, centered standalone pictures, chapter-list placement, spacing, field-guide-matched style and radius-matched width above the field guide, narrow-screen stacking, and no horizontal overflow. |
| `npm run generate` | Builds the static site in `.output/public/` without starting a server. |
| `npm run preview` | Rebuilds the static site and serves the finished files at <http://localhost:4173/>. |
| `./runLocal.sh` | Prints the local preview address and runs `npm run preview`. |
| `npm run lint` | Checks the site's JavaScript and TypeScript for likely mistakes without building or modifying files. |
| `npm test` | Tests the site, Markdown checker and finished-site verifier with disposable fixtures. |

The disposable fixtures generate their own synthetic Markdown and configuration instead of importing your working-tree pages, guides, variants or posts: site content changes often, so tests never assert on it. Whether the real content is valid is `content:check`'s job, not the test suite's.

For both post commands, `--category` takes one category name (new or existing), and `--language` takes one language name. Each flag is optional: omitting it leaves that field out of the draft header.

### Checking Markdown edits

`npm run content:check` lists the intended destination for each page introduction, static page, the blog variants file, the shared guide, and each selected post. It reads your saved edits without building, writing files, or publishing. `SELECTED` means selected for the next build, not live on the website. Drafts are normal. Warnings — for example, an unused Markdown file under `content/` — do not stop the check; errors give a nonzero exit code. The source check does not render articles or follow links; use `npm run generate` to check rendering.

### Writing with a live preview

`npm run dev` starts a local site; open the address it prints. Editing a post refreshes the blog; there is no need to edit TypeScript. The dev server holds Nuxt Content's database (`.data/content/contents.sqlite`) for the whole checkout, so run only one dev server per checkout.

Two situations call for restarting the server rather than debugging it:

- **`database is locked` on every request, or on startup.** An older `nuxt dev` process — possibly from a previous session, possibly no longer listening on any port — still holds the database lock. Look for leftover Nuxt processes (`ps aux | grep nuxt`), stop them all, and start one clean server. A server that returns this error never recovers on its own.
- **After changing what the build reads at startup.** `copy-sources.mjs`, `nuxt.config.ts` and the page components' Markdown imports are wired once at startup; after editing them (or pulling changes that touch them), restart the dev server so new copy sources, watch entries and routes appear.

### Verifying the finished site

Run `npm run site:verify` before publishing. This is the same command the GitHub Pages workflow runs before uploading `.output/public`. It builds once with Nuxt’s `github_pages` preset and serves those exact files on a temporary localhost port. It checks local links and HTML anchors, the blog listing and article addresses against published Markdown, the real 404 page, and the names and bytes of the copied Scaladoc, privacy policy, and Bluesky verification files. A failure names the affected route or file and exits nonzero. It stops the server automatically and never deploys. External links, JavaScript behavior, and links *within* upstream Scaladoc are not crawled.

If another Nuxt process is using the same checkout — a running `npm run dev`, or a second build — the build step can stop early with `database is locked`, because Nuxt Content's database (`.data/content/contents.sqlite`) is held by the other process. That failure says nothing about your site. The reliable procedure: stop the dev server before running `npm run site:verify` and start it again afterwards; waiting for the lock to clear on its own is unreliable, because a live dev server re-takes the database whenever watched files change.

Use the finished-site preview to check what a visitor would receive, including an actual 404 response for an unknown address rather than a successful response showing the homepage. Check links and post order, use a disposable set of posts to check the empty blog, and verify that neither draft pages nor draft text appear in the output. Compare the copied Scaladoc, policy, and verification file with their sources at the expected public paths.

### Browsing and building the finished site

`./runLocal.sh` prints the browser address (<http://localhost:4173/>), regenerates the site, and serves the finished files using `npm run preview`. Try a made-up address to see the 404 page. Stop either local server with Ctrl+C. `npm run generate` builds the static site in `.output/public/`, ready for static hosting, without starting a server.

### Lint and tests

`npm run lint` reports likely code problems using ESLint and the recommended [typescript-eslint rules](https://typescript-eslint.io/getting-started/). It does not change files or build the site. It excludes generated files, copied documentation and `.vue` files; it is not a TypeScript type check.

`npm test` builds a disposable example site, including published and unpublished posts. The browser-based checks need Google Chrome installed:

- `npm run test:dev-edits` starts Nuxt on localhost with disposable Markdown, not your own drafts. It checks that saved changes appear on the page introductions, the shared guide, and the blog variants file, that a broken guide, introduction or variants file reports an error and recovers after correction, and that publishing, editing and unpublishing a post updates both the blog list and article address. It uses one dev-server session, shuts it down automatically, and exits nonzero if a change never appears. This is a separate check from `npm test`; it checks the HTML served after each save, not automatic refresh in an open browser tab.
- `npm run test:blog-filters` checks the blog's shared category and language views in Chrome against a disposable site.
- `npm run test:theme` checks the shared theme switch in Chrome against a disposable static build: keyboard switching, saved choices and fallback behavior on ordinary and error pages. It also checks light/dark code surfaces and syntax colors, keyboard clipboard copying, separation between the copy button and code, and containment of long-line overflow at mobile width. It uses the same browser setup as `visual:check`.
- `npm run test:layout` uses Chrome and a disposable static build to measure the field-guide geometry instead of eyeballing screenshots. On article pages it checks that the title spans the full width, the directory sits beside the text level with its first line, a post opening with a picture shows it beside the directory, the text takes the full width again below the directory, and a standalone picture below the directory is centered in the body. On the Docs homepage, the blog page and About it checks the heading stays beside the directory, and on narrow screens that everything stacks with the writing first. It also checks that a multi-chapter article's foldable chapter list sits centered above the field guide with a gap, matches the guide's border, radius, shadow and header band, unfolds over it inset by exactly the corner radius per side, and folds back on click. It fails on any page that scrolls sideways. It measures relationships, not pixel-exact rendering, and uses the same browser setup as `visual:check`.

### Refreshing the signals3 API documentation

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

### Comparing the site before and after a change

With Google Chrome installed, run `npm run visual:check`. It builds a temporary copy of your saved site and captures the Docs homepage, Blog, About and the newest published article (when there is one) at 360 and 1280 pixels wide. For each page you get two full-page PNG files and a gallery to open locally. The check reports horizontal scrolling, a missing heading or a failed page asset; it does not decide which design looks better. It never publishes or replaces your preview build.

For a before-and-after comparison, run these on either side of your edit:

```sh
npm run visual:check -- --set before
npm run visual:check -- --set after
```

Open `.thinkrail/context/visual-check/before/index.html` and `after/index.html` under the same folder. Each set uses the same filenames; an existing set is never overwritten. Without `--set`, each run gets a fresh directory. Add `--all-layouts` to capture the other four homepage designs as well. For a meaningful comparison, use the same computer, browser version and fonts. To use another installed Chromium browser, set `VISUAL_CHROME_PATH` to its executable. No browser is downloaded by the check.

### Trying the other homepage layouts

The homepage uses **Docs** by default. To see another design, stop the local server and run, for example, `HOME_LAYOUT=portfolio npm run preview`. Use `docs`, `landing`, `portfolio`, `saas`, or `docus`. The same setting works with `npm run dev` and `npm run generate`. Without it, the next run uses Docs again.

These are [local adaptations of five published designs](app/home/SPEC.md), not five separate websites. Changing the homepage layout doesn’t change your posts, their addresses, or the signals3 documentation.

### Editing a page introduction

Use [`home.md`](content/pages/home.md) for the default homepage and [`about.md`](content/pages/about.md) for the About page. Each page file starts with post-style metadata between `---` markers — `layout: page`, the `id` (the filename stem), the `title`, the `date`, the `author`, `published: true`, and optional `category` and `language` — followed by one introduction paragraph. For example:

```markdown
---
layout: page
id: "about"
title: "About"
date: "2026-12-14"
author: "maciej-gorywoda"
published: true
category: "programming"
language: "English"
---

I write about Scala and maintain the *signals3* library.
```

The metadata is validated like a post's: a wrong id, a missing field, or `published: false` fails `content:check` and the build with the file named. The `title` is the page's heading, its browser tab title and its social-preview title; the `category` selects the header variant and the field guide exactly like on an article page (no matching variant or specialized guide keeps the defaults). These files change the text readers see, not the page addresses or the field-guide box's own content.

[Pozegnanie-Slonca-Ksiazka.md](content/pages/Pozegnanie-Slonca-Ksiazka.md) follows the same metadata rule, but any amount of Markdown may follow it — paragraphs, lists, links — and all of it renders on `/Pozegnanie-Slonca-Ksiazka`. An empty body, or a body that is not a single paragraph on the homepage or About, fails the check like malformed metadata.

### Configuring the blog page

Edit [`blog-variants.json`](content/blog-variants.json) to change the blog page's title, description, the avatar and name shown in its header, and the target that header link points at. Each entry in the JSON array has:

- `category` — the entry applies when the category used to filter blog posts equals this string. Only the default entry omits it.
- `title` and `description` — the heading and the paragraph above the article list. Inline Markdown works in both.
- `avatar` — either a pattern like `avatar_<width>.png`, turned into a responsive set from the matching files in `assets/avatars/`, or a single file there, for example `avatar_cup_1200.jpg`.
- `name` — the name beside the avatar in the header.
- `href` — the target of the header link, required on the default entry (which has no category to derive it from); it must be a site-internal address starting with `/`. A category entry must not set it: its header link is derived as `/blog/?category=<category>` automatically.
- `default` — `true` on the entry used when the filters match no other entry, or when no category is selected. Exactly one entry must have it, with no `category`.

```json
[
  {
    "title": "Blog",
    "description": "My articles on Scala, my programming projects, and things I’ve learned along the way.",
    "avatar": "avatar_<width>.png",
    "name": "makingthematrix",
    "href": "/blog/?category=programming",
    "default": true
  }
]
```

The finished page is prerendered with the default entry; a reader arriving at a category-filtered address (`/blog/?category=…`, from a header or field-guide link) sees that category's entry once the page loads. The language parameter never selects an entry. Article pages pick their header the same way: a post whose `category` equals an entry's `category` shows that entry's avatar and name, resolved at build time so it appears without JavaScript; a post matching no entry keeps the default header. Only the avatar files the entries reference are copied from `assets/avatars/` into the finished site. `npm run content:check` reports mistakes by entry number without building, and the build fails on the same errors.

### Editing the field guide

Edit [`content/field-guide.md`](content/field-guide.md) to change the box shared by the Docs homepage, About, the book page, the blog index, and each article. Use one numbered list or one bullet list. Put the **bold label** on its own line, then write one indented description paragraph starting on the next line. The label may be a link or just text:

```markdown
- **[Read the blog.](/blog/)**
  Notes for Scala learners.
- **About this guide.**
  A short directory of my writing and projects.
```

Use addresses starting with `/` for pages on this site, or full URLs for other sites. Reorder items by moving their lines together; the box counts and numbers them for you. No blank line, trailing spaces, or `<br>` are needed. Run `./runLocal.sh` to regenerate the site. If an entry is malformed, the build reports its item number and source line.

To show a different box for one category, copy the default file to `content/field-guide-<category>.md` (e.g. [`field-guide-archeologia.md`](content/field-guide-archeologia.md)) and start it with a header naming the category before the list:

```markdown
---
category: archeologia
---
1. **[Read the blog.](/blog/)** …
```

A page whose category equals the header's `category` shows that guide instead of the default: an article or a static page resolves from its own category when the site is generated, and `/blog/` switches after a reader filters by that category. A page with no category or no matching specialized guide keeps the default box. The filename must end with the header's category — the rule makes a duplicate claim impossible — and `npm run content:check` and the build report a mismatch.

### Writing a post

Run `npm run post:new -- "Notes on Scala streams"`, substituting your own title. It creates one Markdown draft using today’s local date and prints its filename and the address it would have **if published**. The command will not overwrite a file or reuse a blog address already claimed by a published post, a draft, or an unfinished dated file. It does not build or publish anything.

To add labels, run `npm run post:new -- "Notes on Scala streams" --category "programming" --language English`. Both flags are optional: omit either to leave its field out. The category can be new or existing. Quote a multiword language name.

The filename uses lowercase letters, digits and hyphens. Accents are removed where possible; the title inside the draft keeps its spelling and punctuation. If your title cannot form an ASCII address, create the file by hand with a short ASCII name. For example, `_posts/2026-03-26-Scala-Learning-Roadmap.md` gives the address `/blog/scala-learning-roadmap/`. The file format is:

```markdown
---
title: Scala Learning Roadmap
published: false
---

Write the article here.
```

Set `published: true` to include the article in the next build. Changing it back removes the article from the finished site, not just from the blog listing.

### Migrating a WordPress post

Use one post at a time. The worked example is [the WordPress introduction](https://makingthematrix.wordpress.com/2020/12/08/programming-with-functions-1-introduction/) → [its Markdown draft](_posts/2020-12-08-Programming-With-Functions-1-Introduction.md) and [its four original illustrations](assets/posts/programming-with-functions-1-introduction/). The second supported blog is [se mettre (1)](https://zabierzswegolwa.wordpress.com/2015/12/15/se-mettre-1/) → [its Markdown draft](_posts/2015-12-15-Se-Mettre-1.md) with [its cover](assets/posts/se-mettre-1/). The third is [Czemu nie da się nakręcić idealnych ekranizacji „Iliady” i „Odysei”?](https://farewelltothesun.blog/2026/07/30/ekranizacje-iliady-i-odysei/) → [its Markdown draft](_posts/2026-07-30-Ekranizacje-Iliady-I-Odysei.md) with [its six illustrations](assets/posts/ekranizacje-iliady-i-odysei/).

#### Preview and create a draft

From the repository root, give `post:import` a dated URL on **makingthematrix.wordpress.com**, **zabierzswegolwa.wordpress.com** (the Ostez Vostre Lion language blog), or **farewelltothesun.blog** (the Pożegnanie Słońca archaeology blog, on its own domain). Preview fetches the article HTML but downloads no images and writes nothing:

```sh
url='https://makingthematrix.wordpress.com/2020/12/08/programming-with-functions-1-introduction/'
npm run post:import -- "$url" --category "programming" --language English
```

Both label flags are optional and independent. `--category` takes one name for the category of the article; quote a name containing spaces. `--language` takes one name for the language of the article; quote a name containing spaces. An omitted flag leaves its field out of the draft rather than guessing a value.

Check **First** and **Last** against the original, then check **Copy locally** and **Keep remote**. For the example above, expect the opening YouTube/Twitter/Medium links, the closing subtitles invitation, four uploads and 18 remote destinations. On the Ostez Vostre Lion blog the Scrawl theme puts the title above the article and sets a featured cover image in the page’s CSS; the importer uses that title and copies the cover in as the draft’s opening image, flagging it for alt text. This article already exists here: seeing its filename and media folder listed as **Blocked** is correct. Do not remove them to try the command.

For a **new, unclaimed** article, review the warnings and run the following with the same URL and labels you previewed. Replace `ID_FROM_PREVIEW` with the printed 64-character ID. The ID is optional, but it pins the converted draft and reference plan shown by the importer. It does not pin the source HTML, WordPress styling or remote media bytes; a change that converts to the same plan can have the same ID.

```sh
npm run post:import -- "$url" --category "programming" --language English --apply --expect ID_FROM_PREVIEW && npm run content:check
```

`--apply` always creates an unpublished Markdown file. A **Review** line asks for an editorial check (for example, supply alt text); a **Blocked** line prevents creation. The importer recognizes this blog’s article markup and original PNG, JPEG, GIF, WebP and PDF uploads, including linked-only files. It does not download remote images or ordinary external links. A Markdown image has one URL: responsive image variants (`srcset`) and styling may not survive conversion. Compare the rendered images with WordPress even after a clean preview, particularly when the source uses a placeholder. Standalone multiline code examples become fenced Markdown blocks. If an inline example mixes prose and multiline code, the importer asks for review rather than flattening the lines. Tables convert to Markdown (GFM) tables — a cell whose content does not fit one Markdown cell (a spanning cell, a block element, several paragraphs, or content beside its paragraph) blocks the import instead of being corrupted —, `<del>` corrections become strikethrough, and a YouTube embed becomes a link to the video, each flagged for review (`<ins>` corrections are kept as plain text). Unsupported markup such as another kind of iframe, an uncertain original image, or a changed WordPress theme may require manual migration. The importer does not guess the missing content. It limits HTML to 4 MiB and media to 100 files, 32 MiB each and 128 MiB total. Before writing, apply checks that images decode (up to 32 megapixels across frames). Animated PNGs need manual migration: checking the first image does not validate the remaining frames. For a PDF, every page in the document’s page tree must exist and its page counts must agree. It keeps the original bytes; it does not re-encode the files. Failed downloads do not install a partial draft. If an editor changes a destination during installation, the importer reports the conflict. If the importer cannot confirm that a directory is still its own, it leaves it for inspection. If a competing save or directory was moved aside during rollback, the error names the recovery path. Compare it with the destination before removing anything or retrying. The importer never publishes or deploys.

#### Manual migration and final checks

Use the steps below when a page needs manual migration. For an automatically imported draft, use them as an editorial checklist, particularly the isolated preview in step 5.

1. **Use the original address to name the file.** From `/2020/12/08/programming-with-functions-1-introduction/`, take `2020-12-08` and capitalize each hyphen-separated word: `_posts/2020-12-08-Programming-With-Functions-1-Introduction.md`. The lowercase final segment (the *slug*) is the future blog address, regardless of date. Check `_posts/` for that slug, including drafts, before creating anything. If another article or media folder already claims it, stop rather than overwrite. Don’t use `post:new` here: it uses today’s date.
2. **Find the authored material in the original page.** In the browser, inspect the article title (`h1.entry-title` on this blog) and its body (`.entry-content`). Note the first and last authored blocks. In the example the first block is a list of YouTube, Twitter and Medium links; the last is the italic invitation to help translate the subtitles. The `atatags-…` ad block comes next. Keep everything authored, including links that appear as icons. Omit the ad, share/rating widgets, related posts, navigation and comments. Other posts may use different markup or have an ad mid-article: confirm the last paragraph visually instead of cutting at the first mention of an ad. A reader-mode copy alone can miss the opening links.
3. **Make an unpublished Markdown copy.** Follow the [existing post format](_posts/2026-03-26-Scala-Learning-Roadmap.md), but use `published: false`. Put the displayed title (punctuation included) in the quoted `title` field, not in a second heading. Convert only the authored body. Preserve its wording, heading hierarchy, lists, quotes, code, intentional line breaks, captions and link destinations. Optional shortcut: save just the selected body as `body.html` outside the repository and run `pandoc -f html -t commonmark --wrap=none body.html -o body.md`. Review the result; do not paste WordPress scripts, styling or share buttons into the post.
4. **Collect the media, including files that are only linked.** Inspect both the image source and the surrounding link. For this blog’s own uploads, download the original file (often `data-orig-file` or the link around a thumbnail), not a resized `?w=…` preview or an HTML attachment page. Open each download to check it. Save it once under `assets/posts/<slug>/`; if different originals have the same filename, give them distinct names. Put only files meant for readers there: the whole folder ships when its post is published. Use regular files, not symlinks. Leave third-party URLs unchanged, including YouTube, Google Drive and externally hosted images. Preserve link versus embed and add useful alt text, especially when a screenshot contains words not repeated in the article.

   A saved local image opens its own file — the full-resolution original — in a new tab when clicked, automatically (the rendering rule in [nuxt-app](SPEC.md)); the Markdown needs no link for that. Write the linked-image form only when the click target differs from the embedded file, as with a preserved external preview that links to its full-size original:

   ```markdown
   [![What the diagram shows](https://example.com/preview.png)](https://example.com/full.png)
   ```

5. **Check the draft and preview publication separately.** Run `npm run content:check` in the main checkout; the new file should say `DRAFT`. Run `npm run site:verify`; neither `/blog/<slug>/` nor `/assets/posts/<slug>/` should exist in `.output/public/`.

   From the main checkout, run `git worktree add --detach ../wordpress-preview HEAD` with a fresh destination. The preview starts with the **committed** files. If the draft or its media has uncommitted changes, copy the current `_posts/<filename>.md` into the preview’s `_posts/`. Then mirror `assets/posts/<slug>/`, **including deletions**: remove that slug’s folder **only in the disposable preview**, then copy the whole folder from the main checkout if it exists there. If it is absent in the main checkout, leave it absent in the preview. Don’t copy over an existing folder: an image deleted locally could survive from `HEAD` and make a broken link pass verification. Alternatively, commit the draft and all its media changes (including deletions) before creating the worktree.

   In **the preview worktree only**, run `npm ci`, set the post to `published: true`, and run `npm run content:check`. Check that the exact article is reported as `SELECTED` before running `npm run site:verify` and `./runLocal.sh`. Open `http://localhost:4173/blog/<slug>/`. Compare the title, date, first and last blocks, headings, links and image order against WordPress. Click the illustrations to check the originals open. The verifier checks local files, not third-party services: check those separately. Stop the server and, from the main checkout, remove the disposable copy with `git worktree remove --force ../wordpress-preview` **only if it contains no work you want to keep**. Publish in the main checkout only when ready.
