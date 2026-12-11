# External links to the three original sites in _posts/ — audit and rewrite plan

Task (user request): go through all blog posts, list external links to makingthematrix.wordpress.com,
zabierzswegolwa.wordpress.com, and farewelltothesun.blog; check every link's source; replace links
whose target is a blog post already migrated to this site with internal links.

Method: WP article permalinks (/YYYY/MM/DD/slug/) and undated WP pages match local posts by
the import convention (_posts/SPEC.md "Migrating a WordPress post": filename = permalink slug,
capitalized; local route = /blog/<slug>/). Undated WP pages imported via the dated-URL technique
match by slug alone. Only links whose target post exists locally AND is published are rewritten.

## Totals

- 619 links in 67 files (excluding _posts/SPEC.md, which mentions the domains as documentation).
- 592 links → migrated published posts: REPLACED with /blog/<slug>/ (+anchor where present).
  - 567 dated article permalinks.
  - 25 undated page links (mkbc, rwbmc, alfabetyczny-indeks-postaci with #a…#z anchors,
    indeks-postaci-chronologicznie).
- 27 links → NOT replaced:
  - 17 category/rower links (trip-series "Strona główna" links) — WP category page, no local
    equivalent post; the trip posts carry tags ["other"].
  - 8 dated-category artifacts:
    - 3 x category/rower written with the post's date prefix (relative-link import artifact).
    - 1 x WP admin URL in 2011-06-15-252.md (.../252/edit.php?post_type=post\&tag=besancon).
    - 4 x WP attachment-page links (jak-schudnac x2, mes-aides gunnm1/gunnm2) — the images are
      already served from /assets/posts/..., the click targets are media pages, not posts.
  - 2 x UUID image link (programming-with-functions-4 line 66) — an image hosted at the WP
    domain (media, not a post).

## Replacement rule

Replace only the URL inside each link; link text and "title" attributes stay untouched.
URL boundary guard: an occurrence counts only when not followed by a word character, so a
permalink that is a prefix of an attachment URL (jak-schudnac, 252/edit.php) is not corrupted.

## Full list

Generated from /tmp/classified-links.json (machine-readable, all 619 rows with file, line,
raw match, verdict, and target). Representative decisions:

- Dzien series cross-links (2011-06-04 … 2011-06-23) → /blog/dzien-N-…/ etc.
- Programming-with-functions series cross-links → /blog/programming-with-functions-N-…/.
- 2009-12-06-Planeta-Malp-Ii-Zemsta-Binarcow.md "tu" → /blog/planeta-malp/ (2009-10-30 post).
- 2011-02-07-Lista-Technik.md → iriminage + shihonage posts.
- 2012-05-21-Mkbc.md → /blog/rwbmc/; 2012-07-07-Rwbmc.md and others → /blog/mkbc/.
- 2024-05-20-Alfabetyczny-Indeks-Postaci.md → /blog/2024-05-20-alfabetyczny-indeks-postaci/#a…#z
  (self-links; the post has ## A … ## Z headings) and → /blog/2024-05-20-indeks-postaci-chronologicznie/.
- 2024-05-20-Indeksy.md → both index posts.
- 2025-01-02-Zycie-W-Paleolicite.md ↔ 2025-02-27-Zycie-W-Neolicite-To-Pulapka.md cross-links.
- French-series cross-links (esperer, marre, aigue, frisotter, cul-cucul, embrasser, combler,
  cuver, pinte-guele, cicatrise, jai-en-marre, mes-aides, ci-tchorzliwi, la-bataille) within
  zabierzswegolwa posts.

## Left as external (all 27, by category)

- category/rower (17 + 3 dated artifacts): no local category page; posts tagged ["other"].
- edit.php admin link (1): import artifact of the author's own admin session link.
- Attachment pages (4): image click targets; images already local under /assets/posts/.
- UUID image (2): media hosted at the WP domain; folder
  assets/posts/programming-with-functions-4-the-unapply-method-and-the-newtype-pattern/ exists,
  but the image link is out of scope for this task (media, not a migrated post).

## Notes

- content/ pages (about.md, home.md, field-guide.md) were checked for the same domains — none.
- _posts/SPEC.md mentions the three domains as import documentation; not edited.
- Verification: npm run content:check + npm test + npm run site:verify (local link and anchor
  checking is exactly what the site verifier does).
