---
id: nuxt-app
type: module-design
title: Nuxt application
status: active
parent: site-architecture
---

## Responsibility

The Nuxt 4 application that renders the site: its shell and layout, and its pages — home, blog listing and post pages (from [blog-content]), About, and 404. It runs as a static build whose output is what GitHub Pages serves (deployed by CI; see [site-architecture]).

## Public surface

The shared header’s home link pairs the avatar with the visible site name, including on error pages. The PNG choice follows the avatar’s displayed size and pixel density (including page zoom), without requiring JavaScript. The site footer links to the About page; the header’s right side carries the theme button.

The theme button at the right of the site header shows the current theme (sun or moon). First visits use the original palette; an explicit choice persists in the reader’s browser. Dark mode uses black bands, a charcoal surface and white text. With no saved choice, the error page retains its native system palette and the switch reflects that palette without saving it. If storage refuses a write, the choice lasts for the current document, including client-side navigation and history restoration. Losing and regaining storage access is not a new choice. Each successful save carries its own identifier so a newer save takes precedence even when the color returns to its previous value. Older, color-only preferences remain readable. Without JavaScript all pages and navigation remain usable.

- The homepage introduces makingthematrix and links to the separate blog and signals3 docs. About gives a short factual introduction, without a placeholder biography or email address.
- `/blog/` lists articles newest first. An empty list shows “No posts published yet.” If the published posts cannot be read, generation must fail rather than publish an empty blog. The date in a post's filename determines its order; the title part determines its address (for example, `2026-03-26-Scala-Learning-Roadmap.md` becomes `/blog/scala-learning-roadmap/`).
- On `/blog/`, a reader may choose one tag and one language. Each dropdown offers the distinct labels of published articles; a post must match both active choices. The `tag` and `language` query parameters make selections shareable and restorable with Back and Forward. Editing or clearing filters preserves unrelated query keys: a first key beginning with literal `?` or encoded `%3F` is distinct from `tag` or `language`. Preserve the browser’s serialized fragment both on filter edits and when Nuxt restores a shared address after loading the static page. Decoding and re-encoding it can turn ordinary escaped text into a browser text-fragment directive. Absent or unrecognized choices do not narrow the list. No matches is distinct from no published posts. Without JavaScript the complete newest-first listing remains usable, without inactive filter controls.
- An article lookup returns 404 only when it succeeds and finds no post. A failed lookup returns 500 and stops generation.
- Old post addresses are not forwarded. Like the retired Wire archive and any other missing address, they return the site's 404 page with the same navigation and layout as other pages and a link home.

## Allowed dependencies

- The page introductions listed in [site-architecture](architecture.md#where-markdown-appears-on-the-website) supply the visible heading and description. They are build inputs, not blog posts or new routes.
- Markdown source inspection shares the build’s required page/guide inventory and post selection rules. It reads the working tree without staging files or exposing private post text in diagnostics; only build preparation may write or prune `.site/posts/`. It also warns — path, line, and count only, never post text — on non-breaking spaces and on images with empty alt text in saved posts, drafts included.
- Blog content from [blog-content], read at build time.
- `content/field-guide.md` supplies the ordered entries for every field-guide box. Their labels, optional links and descriptions belong to that file; the heading, numbers and presentation belong to the component. A guide entry does not link the whole published-posts list: the blog is expected to hold many distinct posts, so each tag gets its own entry linking that tag's filtered view (`/blog/?tag=…`, optionally narrowed further by language). A guide link to the site's blog root, if one appears, still jumps to the local published-post list instead of reloading the page.
- Its own app code, components, and assets. The home route renders the single build-selected [homepage layout](app/home/SPEC.md). The Docs homepage, About page, blog index, and articles share the field-guide page: full-width navigation and footer, Docus colors and typography (Georgia for titles and directory links, system sans-serif for prose, monospace for small labels), a heading beside the site directory, and writing first when the columns stack. On an article the heading spans the full width, the directory floats beside the article body level with its first line, and the article text takes the full width again below the directory, while article images are capped to the width beside the directory so a post opening with a picture lines it up beside the directory instead of below it; the other pages keep the heading beside the directory. The float requires the directory before the body in document order, so keyboard focus and screen-reader order meet the directory between the heading and the text, and on narrow screens focus order diverges from the stacked visual order; this trade-off is accepted for full-width text. On the blog page the directory spans the listing's grid rows, so with an empty or very short list the directory's height, not the lead's, sets where the list starts. The blog and About keep this layout regardless of the homepage choice; error pages keep the ordinary shell.

## Forbidden reaches

- Never modify or post-process `signals3/`, `fxcalculator/`, or `.well-known/` — they are copied into the output verbatim (see [site-architecture]).
- Rendering may execute at build time, but serving a page must not require a runtime backend or collect visitor data.
