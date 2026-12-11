---
id: task-importer-hardening
type: task-spec
status: done
title: Importer hardening from the migration review
parent: blog-content
---

## Purpose

The session's post-mortem (user-requested) found five obstacle classes. The user approved the
top three plus documentation; the `--html` import flag and the `--as <slug>` rename option were
deferred as follow-ups.

## Design (user-approved)

1. **Percent-escape validation** (two publish-time site-wide failures today: `r%E2ler`,
   `ma%B3p` — both crash the site's MDC parser at build time, killing the whole batch publish).
   `reference()` now runs `decodeURIComponent(url.href)` and blocks with
   "Review a link with a malformed percent escape: <url>". One bad link can no longer brick a build.
2. **The syntax-difference blocker names the offending Markdown.** The semantics check now walks
   the two trees and reports the first divergence with a window around the differing character —
   in practice the ASCII emoticon (`:D`, `:P`) MDC reads as an inline component — instead of the
   generic message that required a separate debugger each time (6 posts today).
3. **Truly empty anchors (no href, no text, no image) are dropped silently** — three posts today
   blocked only on `<a></a>` artifacts. Anchors with a destination but no label still block.
4. **The bulk-migration recipes are documented in `_posts/SPEC.md`**: static pages as posts via
   the dated-URL technique with `article:published_time`, deliberate renames of claimed addresses,
   corrupt-at-source media removal, and the recurring author-artifact repairs — so future
   maintenance no longer reinvents the scratch-transform pattern.

## Verification

New tests: malformed escapes block (3 shapes, incl. both real-world URLs) and valid escapes pass;
empty anchors drop cleanly with the text preserved; the syntax blocker names the emoticon window.
npm test (160), lint, spec-graph validate all green.

## Unconfirmed assumptions

- Silent dropping of empty anchors is preferred over a warning line (they are invisible artifacts;
  a warning per anchor would be noise in bulk runs).

## Open items

- Deferred follow-ups: a `--html <file>` import flag and an `--as <slug>` rename option.
