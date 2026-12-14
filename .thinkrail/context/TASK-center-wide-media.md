---
id: task-center-wide-media
type: task-spec
status: done
title: Center full-width pictures and videos
parent: nuxt-app
---

## Purpose

Standalone pictures and videos in blog posts and static pages are flush left today; the maintainer
wants them centered within the width they have.

## Product

- Request: in all blog posts and static pages, a picture or video that appears as a block of its own
  (alone in its paragraph, possibly wrapped in its link) is centered in the available width instead
  of aligned to the left. Confirmed decisions:
  - Article pages keep the current image width cap (the width beside the field-guide directory);
    pictures below the directory are centered at that width, not stretched to the full body width.
  - Every standalone picture or video is centered, small ones included.
- Scope: pages built from Markdown bodies — article pages and the book page (`.guide-body`), plus
  the guide-lead intro paragraphs of the Docs homepage and About for consistency. The opening
  picture of an article still lines up beside the directory (existing nuxt-app invariant); when it
  fills the shortened line box nothing visibly changes.
- Empty/error states: none specific. Works without JavaScript (pure CSS). Mobile (<680px) images
  already fill the width, so centering is invisible there.

## Design

- Pure CSS in `FieldGuidePage.vue`: center the inline content of a paragraph whose only child is an
  `img`, `video`, or `iframe` (directly or through a single link). `text-align: center` on the
  paragraph keeps the image inline, so a picture beside the floating directory still flows in the
  shortened line box (no overlap with the float); below the directory the same paragraph is full
  width and the picture centers in it. Rejected: `display: block; margin-inline: auto` on the media
  element — a block box resolves its auto margins against the full body width and would slide a
  beside-directory picture under the float.
- Verification: extend `layout.test.mjs` with a fixture post whose standalone picture sits below
  the directory (wide and small) and a book-page fixture with a picture; assert equal left/right
  margins against the content width, and that the opening-picture geometry is unchanged.
  `npm run test:layout` and `npm run lint`; before/after `npm run visual:check` for human review.

## Open items

- Amend `nuxt-app` SPEC (article-image rule) and the `test:layout` description in `architecture.md`
  after the build verifies.
