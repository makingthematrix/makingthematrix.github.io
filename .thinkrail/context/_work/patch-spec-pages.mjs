import { readFileSync, writeFileSync } from 'node:fs'

let s = readFileSync('SPEC.md', 'utf8')
const reps = [
  ["On `/blog/` the avatar, name and link follow the active blog-variant entry (below); every other page shows the `default: true` entry's avatar, name and link.",
   "On `/blog/` the avatar, name and link follow the active blog-variant entry (below); a static page's header comes from the entry its metadata `category` selects, resolved at build time like an article page's; every other page shows the `default: true` entry's avatar, name and link."],
  ["The blog listing overrides `og:title` with the active entry's `title`, and an article page overrides `og:title` with the post's title and `og:type` with `article`, so a shared post previews itself while every other page previews the site.",
   "The blog listing overrides `og:title` with the active entry's `title`, an article page overrides `og:title` with the post's title and `og:type` with `article`, and a static page overrides `og:title` with its metadata `title`, so a shared post previews itself while every other page previews the site."],
  ["`og:title` defaults to the header name",
   "`og:title` defaults to the header name (a static page or article overrides it with its own title)"],
]
let failed = 0
for (const [from, to] of reps) {
  const count = s.split(from).length - 1
  if (count !== 1) { console.log(`MISS (${count}): ` + from.slice(0, 60)); failed++ }
  else s = s.replace(from, to)
}
writeFileSync('SPEC.md', s)
console.log(`applied ${reps.length - failed} of ${reps.length}`)
