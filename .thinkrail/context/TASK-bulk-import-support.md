---
id: task-bulk-import-support
type: task-spec
status: done
title: Importer and publisher support for the bulk Ostez Vostre Lion import
parent: blog-content
---

## Purpose

Import and publish all 119 remaining posts from zabierzswegolwa.wordpress.com. The user asked
whether to improve the scripts first; sampling 18 posts showed the bulk run would hit avoidable
blockers and a per-post publish cost that does not scale.

## Request

Import them all now; editorial sorting happens later once they are on the new site. Improve the
scripts beforehand where it clearly pays.

## Product

- Every one of the 119 posts lands on the site with `tags: ["francuski"]`, `language: "Polish"`
  (the recorded convention supplies them).
- Alt text is deferred: informative images may keep empty alt for now (a content-check warning,
  not an error); the maintainer fills it in the later editorial pass.
- Content must not be silently lost: markup the converter cannot express faithfully still blocks
  the import for manual handling rather than converting by guesswork.

## Design

Sampled across the years, the recurring authored markup is:
- `<table>` (vocabulary posts) — add `table thead tbody tfoot tr td th` to the converter's allowed
  elements; serialize through GFM (`mdast-util-gfm`'s `gfmToMarkdown()`, added as a direct
  dependency), and add `remark-gfm` to the baseline parser of the Nuxt-vs-CommonMark semantics
  check so tables and strikethrough parse the same on both sides. A cell with `colSpan`/`rowSpan`
  greater than 1 blocks the import — GFM tables cannot express spans, and the tested serializer
  silently corrupts them.
- `<del>`/`<ins>` (author's corrections) — `del` converts to GFM strikethrough (`hast-util-to-mdast`
  already maps it); `ins` has no Markdown equivalent, so it unwraps to plain text with a Review
  line so the maintainer can restyle it later.
- YouTube embed `<iframe>` (song posts) — a `www.youtube.com/embed/<id>` src becomes a Markdown
  link to `https://www.youtube.com/watch?v=<id>`, labeled with the iframe's title, with a Review
  line; any other iframe still blocks. Chosen over blocking because the reference is preserved
  and the embed can be restored by hand; ad widgets' scripts are already filtered.
- Batch publish — `post:publish` accepts one or more draft filenames: all are validated, all are
  flipped, then one content check and one finished-site verification run; any failure reverts
  the whole batch. Single-file calls behave exactly as before. A per-post publish runs a full
  build + verify (~35 s each); 119 posts need one.
- The import flow itself is unchanged: each post is imported with `--apply` directly (the printed
  plan is reviewed per post; blockers abort before writing).

## Unconfirmed assumptions

- YouTube links are an acceptable stand-in for the embeds; the maintainer re-embeds or keeps the
  links during the later pass.
- `ins` losing its underline styling is acceptable for now; the Review line keeps it findable.

## Open items
