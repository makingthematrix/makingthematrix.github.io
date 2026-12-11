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
- Both draft commands take their optional tags and content language from the maintainer, not from WordPress or site defaults. Supplied labels are written into the unpublished draft. For a WordPress import the labels are also part of the reviewed plan, and the maintainer's per-source-blog convention supplies defaults for omitted fields: makingthematrix → `tags: ["programming"]`, `language: "English"`; zabierzswegolwa → `tags: ["francuski"]`, `language: "Polish"`; farewelltothesun → `tags: ["archeologia"]`, `language: "Polish"`. Explicit flags override the convention field by field; a source blog with no recorded convention leaves omitted fields absent, with a preview hint that adding them changes the plan. Publish with `npm run post:publish -- <file> [<file> …]`: every named draft is flipped to `published: true`, then one content check and one finished-site verification run for the whole batch; if either fails, every draft in the batch is reverted to `published: false`.
- Field names are exact YAML strings after resolving aliases. A non-string key cannot stand in for `published`, `title`, `tags` or `language`, even if its text representation matches. Repeating one of those names within a mapping is ambiguous and rejected. A YAML merge (`!!merge <<`) can supply defaults using the same typed fields: the receiving mapping’s own values win regardless of order, then earlier merge sources win over later ones. A plain string key `<<` is not a merge in the default YAML schema.
- Only `published: true` selects a post. Nuxt Content receives the title, the date from the filename, the body and optional filter labels: `tags` (one or more strings) and `language` (one string). Labels must be nonempty after trimming. One invalid member discards the whole tag list; duplicate trimmed tags count once. Other metadata such as Jekyll’s `layout` is not copied. Missing labels do not prevent publication; a malformed filter field is ignored with a warning that does not quote its value.
- Each post may own media files under `assets/posts/<lowercase-post-slug>/`, linked from Markdown as `/assets/posts/<slug>/<filename>`. Only a selected post’s folder is copied into the site. The directory spelling must match exactly, including on case-insensitive filesystems. When a published post has media, its slug must belong to **one dated filename across all posts**, including drafts, incomplete posts and case variants such as `.MD`. A draft with the same slug makes ownership ambiguous even if it does not link an image.
- Use real directories and regular, readable media files. Symlinks at the media root or encountered during traversal are rejected, not followed. Ordinary dotfiles, dot-directories and `SPEC.md` are skipped; skipped directories are not traversed. A media validation or copy failure stops a production build. In development it warns and omits the affected folder in full, not just the bad file; other valid posts’ media remain available. Fixing directory capitalization or restoring read access alone must restore the media. The dev server periodically checks directory entries and file metadata because edit notifications can miss those changes. Production builds use no watcher.
- Post bodies use Nuxt Content’s extended Markdown (MDC). In prose, `:rocket` names a component and `{{ $doc.title }}` inserts the post title. To show either example literally, put it in backticks or a fenced code block.
- Malformed filenames or metadata, missing published titles, and duplicate addresses stop the final build. While writing locally, invalid files are skipped with a warning so an incomplete edit does not take the site down.

## Migrating a WordPress post

Use the WordPress permalink for the filename and the displayed article title for the reader. For example, `/2020/12/08/programming-with-functions-1-introduction/` became [`2020-12-08-Programming-With-Functions-1-Introduction.md`](2020-12-08-Programming-With-Functions-1-Introduction.md): the date is the original publication date, not the migration date, and each word from the slug is capitalized. The title `Programming with Functions #1: Introduction` goes in front matter, punctuation intact. The page already renders it as a heading, so do not repeat it in the body. Start the migration with `published: false`.

The importer accepts dated permalinks from makingthematrix.wordpress.com, zabierzswegolwa.wordpress.com, and farewelltothesun.blog (a WordPress.com blog on its own domain, whose uploads it serves from that domain rather than a `files.wordpress.com` host). Each import copies only uploads owned by the blog the article comes from; the other blogs’ files stay remote. On the Scrawl theme (Ostez Vostre Lion and Pożegnanie Słońca) the article title may sit above the `<article>` element and a featured cover image is declared in the page’s CSS rather than the body: the importer reads that title and copies the cover in as the draft’s opening image, adding a review line for its alt text. A `<cite>` attribution converts to an emphasized line, keeping its links. Tables convert to Markdown (GFM) tables — a cell whose content does not fit one Markdown cell (a spanning cell, a block element, several paragraphs, or content beside its paragraph) blocks the import instead of being corrupted —, `<del>` corrections become strikethrough, `<ins>` corrections are kept as plain text, and a YouTube embed becomes a link to the video; the last two add a review line. An ambiguous or unusable cover image blocks the import instead of guessing. Imported text replaces non-breaking spaces (U+00A0) with standard spaces — in prose, attributes, and code blocks alike, so a copied code example compiles.

Identify the first and last *authored* blocks in the original page before converting the body to Markdown. In the introduction, reader mode missed the opening YouTube, Twitter and Medium links. Those belonged to the article, as did the final invitation to translate the subtitles; the ad and sharing controls that followed did not. Preserve the wording, section order, emphasis, intentional line breaks and link destinations. A converter can transcribe the selected HTML, but it cannot decide what the author meant to include.

For each embedded or linked file, check who hosts the original. The four WordPress illustrations were clickable previews: each full-size PNG was saved once under `assets/posts/programming-with-functions-1-introduction/`, and both the inline image and its click target were pointed to that local file. Third-party media stayed at its original URL. For the externally hosted tweet screenshot, the alt text gives the author and the words in the image so readers do not need to see it to follow the argument.

Check both outcomes: the draft build must omit the article and its media; an isolated published preview must reproduce them. Compare the rendered body with WordPress, including the opening and closing blocks, links and image order, and check that clicking each local illustration opens the original bytes. The [migration procedure](../README.md#migrate-a-wordpress-post) gives the commands for doing this without publishing the working draft.

## Allowed dependencies

None — content only.

## Forbidden reaches

- No scripts, build logic, or rendering code; no reaching into [nuxt-app] or any other module.
