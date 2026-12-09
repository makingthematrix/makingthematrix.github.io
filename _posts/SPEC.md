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
- Name articles `YYYY-MM-DD-title-words.md` using a real calendar date (single-digit months and days also work). The title part uses letters, digits, and hyphens; it must be unique among published posts regardless of case. `index` in any capitalization is reserved for the blog listing. Keep unrelated Markdown outside `_posts/`.
- The draft-creation command is deliberately stricter than publication: it reserves an address across all dated filenames, including drafts and incomplete files, without reading their contents. It never chooses a different address silently or publishes the new file.
- Only `published: true` selects a post. Nuxt Content receives the title, the date from the filename, and the body, not other metadata such as Jekyll’s `layout`.
- Each post may own media files under `assets/posts/<lowercase-post-slug>/`, linked from Markdown as `/assets/posts/<slug>/<filename>`. Only a selected post’s folder is copied into the site. Do not depend on a different article being published to supply your media.
- Post bodies use Nuxt Content’s extended Markdown (MDC). In prose, `:rocket` names a component and `{{ $doc.title }}` inserts the post title. To show either example literally, put it in backticks or a fenced code block.
- Malformed filenames or metadata, missing published titles, and duplicate addresses stop the final build. While writing locally, invalid files are skipped with a warning so an incomplete edit does not take the site down.

## Allowed dependencies

None — content only.

## Forbidden reaches

- No scripts, build logic, or rendering code; no reaching into [nuxt-app] or any other module.
