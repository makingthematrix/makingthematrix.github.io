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
- Both draft commands take their optional tags and content language from the maintainer, not from WordPress or site defaults. Supplied labels are written into the unpublished draft; omitted fields stay absent. For a WordPress import the labels are also part of the reviewed plan.
- Field names are exact YAML strings after resolving aliases. A non-string key cannot stand in for `published`, `title`, `tags` or `language`, even if its text representation matches. Repeating one of those names within a mapping is ambiguous and rejected. A YAML merge (`!!merge <<`) can supply defaults using the same typed fields: the receiving mapping’s own values win regardless of order, then earlier merge sources win over later ones. A plain string key `<<` is not a merge in the default YAML schema.
- Only `published: true` selects a post. Nuxt Content receives the title, the date from the filename, the body and optional filter labels: `tags` (one or more strings) and `language` (one string). Labels must be nonempty after trimming. One invalid member discards the whole tag list; duplicate trimmed tags count once. Other metadata such as Jekyll’s `layout` is not copied. Missing labels do not prevent publication; a malformed filter field is ignored with a warning that does not quote its value.
- Each post may own media files under `assets/posts/<lowercase-post-slug>/`, linked from Markdown as `/assets/posts/<slug>/<filename>`. Only a selected post’s folder is copied into the site. The directory spelling must match exactly, including on case-insensitive filesystems. When a published post has media, its slug must belong to **one dated filename across all posts**, including drafts, incomplete posts and case variants such as `.MD`. A draft with the same slug makes ownership ambiguous even if it does not link an image.
- Use real directories and regular, readable media files. Symlinks at the media root or encountered during traversal are rejected, not followed. Ordinary dotfiles, dot-directories and `SPEC.md` are skipped; skipped directories are not traversed. A media validation or copy failure stops a production build. In development it warns and omits the affected folder in full, not just the bad file; other valid posts’ media remain available. Fixing directory capitalization or restoring read access alone must restore the media. The dev server periodically checks directory entries and file metadata because edit notifications can miss those changes. Production builds use no watcher.
- Post bodies use Nuxt Content’s extended Markdown (MDC). In prose, `:rocket` names a component and `{{ $doc.title }}` inserts the post title. To show either example literally, put it in backticks or a fenced code block.
- Malformed filenames or metadata, missing published titles, and duplicate addresses stop the final build. While writing locally, invalid files are skipped with a warning so an incomplete edit does not take the site down.

## Allowed dependencies

None — content only.

## Forbidden reaches

- No scripts, build logic, or rendering code; no reaching into [nuxt-app] or any other module.
