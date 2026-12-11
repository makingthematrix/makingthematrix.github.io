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
content/field-guide.md ─────┤
_posts/ (markdown content) ─┤
                            ├─> Nuxt 4 build ─> static output ─> GitHub Pages
app code & pages ───────────┘        ▲
signals3/ (opaque Scaladoc) ────────┤ copied verbatim into the served tree
fxcalculator/, .well-known/ ────────┘ served byte-exact, untouched
```

- **Build & deploy**: for publication, use a GitHub Actions workflow triggered by pushes to `master` that runs the Nuxt 4 static build and deploys the output to GitHub Pages. Deploy the Nuxt output as a Pages artifact rather than committing it. The checked-in Scaladoc is an input to that artifact. A pull request targeting `master` runs the same `npm run site:verify` check — and uploads and deploys nothing.
- **Serving**: Pages serves generated routes alongside static files that retain their public paths (`/signals3/...`, `/fxcalculator/privacyPolicy.html`, `/.well-known/atproto-did`).

## Where Markdown appears on the website

- [`content/pages/home.md`](content/pages/home.md) — Heading and introduction on the default Docs homepage (`/`). The optional alternative layouts keep their own copy.
- [`content/blog-variants.json`](content/blog-variants.json) — The title, description, header avatar and header name of the blog listing at `/blog/`. One entry is the default; another entry applies when the tags actively filtering the posts equal its `tags` set exactly. On an article page the header avatar and name come from the entry whose `tags` set equals that post's `tags` set, resolved at build time so the prerendered article carries it without JavaScript; a post matching no entry keeps the default header. Title and description render as inline Markdown. This file is not an article.
- [`content/pages/about.md`](content/pages/about.md) — Heading and introduction on the About page (`/about/`).
- [`content/field-guide.md`](content/field-guide.md) — Each list item becomes an entry in the **Field guide** box on the default Docs homepage (`/`), the About page (`/about/`), the blog index (`/blog/`), and every published article. Editing this file changes the box everywhere, not the introductions on those pages.
- [`_posts/`](_posts/) — Each dated `.md` file marked `published: true` supplies a title and date for the **Published articles** list at `/blog/`, newest first. The title and Markdown body appear on the article’s own page. For example, [`2026-03-26-Scala-Learning-Roadmap.md`](_posts/2026-03-26-Scala-Learning-Roadmap.md) appears at `/blog/scala-learning-roadmap/`. Unpublished posts appear nowhere on the site.

Other Markdown files are not website content. `README.md`, `AGENTS.md`, `architecture.md`, `goal-and-requirements.md`, and the `SPEC.md` files are repository documentation. The old `404.md` is unused; the current error page comes from [`app/error.vue`](app/error.vue).

## Modules and edges

- **[nuxt-app]** — the Nuxt application: site shell and pages (home, blog listing and posts, About, 404). Consumes blog content from [blog-content] and the blog variant configuration; produces the static output.
- **[blog-content]** — the build selects only posts marked `published: true` from `_posts/` before passing them to Nuxt Content, the tool that turns Markdown into pages. It owns article rendering. Filtering before this step keeps draft text out of downloadable site data, not just out of the listing. Staging and finished-site verification use the same published-media inventory so a draft’s local illustrations are excluded too; the [blog content contract](_posts/SPEC.md) defines ownership.
- **Field guide** — `content/field-guide.md` is structured navigation, not an article or public route. The build uses Markdown-it to validate the list and extract entries so layout code can number them and identify mistakes by item. No Markdown parser runs in the browser for the guide.
- **[Finished-site verifier](verify/SPEC.md)** — reads the selected post addresses and compares the generated artifact with its source inputs. It checks the served site from outside Nuxt; it neither stages content nor deploys it.
- **[Spec-graph tools](tools/SPEC.md)** — the agent-facing CLI (`node tools/spec.ts`) over the repository's spec graph: ranked section search, grep, node lookup, graph slices, and frontmatter-only spec create/update/delete/validate. Repository tooling, not site content; ThinkRail's task artifacts in `.thinkrail/context/` stay in the graph while its `_work/` scratch copies are ignored.
- **[signals3-docs]** — the generated Scaladoc tree under `signals3/`. Deployment copies the upstream files without passing them through the Nuxt renderer.
- **Verbatim passthrough** — `fxcalculator/privacyPolicy.html` and `.well-known/atproto-did`. Same boundary as [signals3-docs]: byte-exact files the toolchain must not rewrite, so they are specified here rather than per directory.

## Invariants

- The site is fully static; no runtime backend exists or is introduced.
- Passthrough preserves file contents at build time. Only the upstream Scaladoc is governed by the wholesale replacement rule in [signals3-docs](signals3/SPEC.md).
- `.well-known/atproto-did` is served byte-exact at its exact path — the Bluesky handle verification depends on it.
- Module specs are repository documentation, not public files. Exclude them from both rendered pages and copied files.

## Local preview and checks

Run these commands from the repository root. None publishes the site or changes GitHub Pages settings.

| Command | What it does |
| --- | --- |
| `npm run content:check` | Checks saved Markdown and the blog variants file, and shows where each appears and which posts are selected, without building or changing files. |
| `npm run site:verify` | Builds once with the `github_pages` preset, then checks the served pages, local links, article listing, 404 response and copied files. |
| `npm run dev` | Starts a local development server that refreshes as you edit. |
| `npm run post:import -- <dated-wordpress-url> [--tags "programming,scala"] [--language English]` | Previews a WordPress article from any supported blog (makingthematrix, Ostez Vostre Lion, or Pożegnanie Słońca), its labels and its media without writing. Omitted labels default to the source blog’s convention; explicit flags override. Add `--apply` to save an unpublished Markdown draft using the original article date; a Scrawl featured cover becomes the draft’s opening image. Add `--expect <preview-id>` to require the plan, including the labels, to match the preview. See [migration details](_posts/SPEC.md#migrating-a-wordpress-post). |
| `npm run post:publish -- <draft filename> [<more drafts> ...]` | Flips each named draft’s `published` flag to true, then runs one content check and one `npm run site:verify` for the whole batch; reverts every draft to `published: false` if either step fails. |
| `npm run post:new -- "Article title" [--tags "programming,scala"] [--language English]` | Creates an unpublished Markdown draft in `_posts/` using today’s local date. Prints the filename and future blog address; refuses to reuse an address already claimed by another post or draft. |
| `npm run docs:refresh -- <upstream-folder>` | Previews a local Scaladoc replacement. Only `--apply` installs the verified files and removes stale ones while retaining the local spec. |
| `npm run visual:check` | Captures mobile and desktop views from a temporary build for human comparison, and flags layout or loading failures. |
| `npm run test:blog-filters` | Checks the blog tag and language filters and their shareable addresses in Chrome against a disposable site. |
| `npm run test:theme` | Checks the shared theme switch in Chrome against a disposable static build: keyboard switching, saved choices and fallback behavior on ordinary and error pages. |
| `npm run test:dev-edits` | Exercises saved Markdown edits, error recovery and post publication changes against one disposable development server. |
| `npm run test:layout` | Builds a disposable site and measures the field-guide geometry in Chrome: heading-and-directory relationships per page type, full-width article text below the directory, opening images beside it, narrow-screen stacking, and no horizontal overflow. |
| `npm run generate` | Builds the static site in `.output/public/` without starting a server. |
| `npm run preview` | Rebuilds the static site and serves the finished files at <http://localhost:4173/>. |
| `./runLocal.sh` | Prints the local preview address and runs `npm run preview`. |
| `npm run lint` | Checks the site's JavaScript and TypeScript for likely mistakes without building or modifying files. |
| `npm test` | Tests the site, Markdown checker and finished-site verifier with disposable fixtures. |

For both post commands, `--tags` accepts comma-separated tag names (new or existing), and `--language` takes one language name. Each flag is optional: omitting it leaves that field out of the draft header.

Use the finished-site preview to check what a visitor would receive, including an actual 404 response for an unknown address rather than a successful response showing the homepage.

Check links and post order, use a disposable set of posts to check the empty blog, and verify that neither draft pages nor draft text appear in the output. Compare the copied Scaladoc, policy, and verification file with their sources at the expected public paths.
