---
id: site-verifier
type: module-design
status: draft
title: Finished-site verification
parent: site-architecture
---

## Responsibility

Verify the files visitors would receive, not merely the inputs or the Nuxt development server. The npm command generates once. The verifier itself reads that artifact, serves it on a temporary loopback port, checks it, and stops the server. A failure identifies the affected route or file and exits nonzero.

Check first-party HTML and route payload filenames against the exact output paths for the site pages, error pages and selected articles. This catches files left behind even after their source is deleted. When adding a public page, update the verifier’s route inventory alongside it; a legitimate `404.html` does not make `404/index.html` legitimate.

On the blog index, the listing is the single element with id `published-posts` (the anchor the field guide jumps to; it is present even when the blog is empty). Count its `li` rows in document order; a row links exactly one article with its date, borrowed from nowhere else. The empty blog is the exact paragraph "No posts published yet." inside that region. A listing inside a sidebar or footer is rejected.

A same-page navigation link can use the document the reader already has, even on a 404 page. A resource reference to that same URL must still pass the HTTP status check. A page's `og:image` meta tag is a resource reference like any other: its address, absolute, must exist as a first-party file. If a page’s base URL is malformed or uses `data:` or `javascript:`, report it and resolve links against the document address instead.

## Boundary

Use the build's post selection to identify intended articles. Treat the generated site as a consumer would: check local destinations and HTML fragments from first-party pages, not external sites or browser-executed behavior. Upstream documentation and other passthrough files are checked for fidelity, not edited or recursively link-audited. No publishing, production access, or persistent server.
