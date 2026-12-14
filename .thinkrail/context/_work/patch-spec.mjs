import { readFileSync, writeFileSync } from 'node:fs'

const s = readFileSync('SPEC.md', 'utf8')
const reps = [
  ["an entry with exactly one tag links to that tag\u2019s filtered blog view (`/blog/?tag=\u2026`), and the default entry links to its explicit `href`",
   "a category entry links to that category\u2019s filtered blog view (`/blog/?category=\u2026`), and the default entry links to its explicit `href`"],
  ["`/blog/` swaps it together with the header when the active tag changes.",
   "`/blog/` swaps it together with the header when the active category changes."],
  ["An entry applies when the set of tags actively filtering the posts equals its `tags` set exactly; no filter, an unrecognized tag, or a language-only filter shows the `default: true` entry, and the language filter never selects an entry.",
   "An entry applies when the category actively filtering the posts equals its `category`; no filter, an unrecognized category, or a language-only filter shows the `default: true` entry, and the language filter never selects an entry."],
  ["or an article page with the entry whose `tags` set equals that post's `tags` set. The article header resolves at build time from the post's front matter (a global route middleware awaits the post and sets the same header override), so the prerendered article carries it without JavaScript and without a flash after hydration; a post whose tags match no entry keeps the default header, as do the document title and the article's own heading.",
   "or an article page with the entry whose `category` equals that post's `category`. The article header resolves at build time from the post's front matter (a global route middleware awaits the post and sets the same header override), so the prerendered article carries it without JavaScript and without a flash after hydration; a post whose category matches no entry keeps the default header, as do the document title and the article's own heading."],
  ["Each entry carries `tags`, `title`, `description`, `avatar`, `name` and `default`, plus the header link target: derived from the single tag for one-tag entries (`/blog/?tag=\u2026`, and an explicit `href` on such an entry is rejected), or the explicit `href` field, required on entries without exactly one tag and constrained to a site-internal address starting with `/`;",
   "Each entry carries `title`, `description`, `avatar`, `name` and `default`, plus the header link target: derived from the category for category entries (`/blog/?category=\u2026`, and an explicit `href` on such an entry is rejected), or the explicit `href` field, required on the default entry and constrained to a site-internal address starting with `/`; every non-default entry carries exactly one `category`."],
  ["Schema violations, zero or several defaults, a default with tags, an entry without tags, duplicate tag sets, and avatar patterns or files with no match fail with the entry number, stopping generation rather than serving a broken header.",
   "Schema violations, zero or several defaults, a default entry with a `category`, a category entry without one, duplicate categories, and avatar patterns or files with no match fail with the entry number, stopping generation rather than serving a broken header."],
  ["specialized guides `content/field-guide-<tags joined by a hyphen>.md` \u2014 discovered next to it, each starting with a `tags` header whose non-empty string tags (no repeats, trimmed) must agree with the filename \u2014 replace it for matching pages: a page whose `tags` set equals a specialized guide's `tags` set exactly shows that guide; no tags, an unknown tag set, or no matching guide falls back to the default.",
   "specialized guides `content/field-guide-<category>.md` \u2014 discovered next to it, each starting with a `category` header whose non-empty string must agree with the filename \u2014 replace it for matching pages: a page whose category equals a specialized guide's `category` shows that guide; no category, an unknown category, or no matching guide falls back to the default."],
  ["An article resolves its guide from the post's `tags` at build time, so the prerendered article carries it without JavaScript; `/blog/` resolves the active tag filter client-side after hydration like the header variant (the prerendered page carries the default); the Docs home, About and error pages always show the default. Two guides claiming the same tag set, a header/filename mismatch, or a malformed list stop the build and fail `content:check`.",
   "An article resolves its guide from the post's `category` at build time, so the prerendered article carries it without JavaScript; `/blog/` resolves the active category filter client-side after hydration like the header variant (the prerendered page carries the default); the Docs home, About and error pages always show the default. A header/filename mismatch or a malformed list stops the build and fails `content:check`; the filename rule makes a duplicate category claim impossible."],
  ["so each tag gets its own entry linking that tag's filtered view (`/blog/?tag=\u2026`, optionally narrowed further by language)",
   "so each category gets its own entry linking that category's filtered view (`/blog/?category=\u2026`, optionally narrowed further by language)"],
]
let out = s
let failed = 0
for (const [from, to] of reps) {
  const count = out.split(from).length - 1
  if (count !== 1) { console.log(`MISS (${count}): ` + from.slice(0, 70)); failed++ }
  else out = out.replace(from, to)
}
writeFileSync('SPEC.md', out)
console.log(`applied ${reps.length - failed} of ${reps.length}`)
