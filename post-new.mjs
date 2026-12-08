import { closeSync, linkSync, lstatSync, openSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { postFilenameParts, postRoute } from './post-inputs.mjs'

const usage = 'Usage: npm run post:new -- "Article title"'

export function createDraft(root, input, today = new Date()) {
  if (/[\p{Cc}\u2028\u2029]/u.test(input)) throw new Error('Use a single-line article title without control characters.')
  const title = input.trim()
  const slug = title.normalize('NFKD').replace(/\p{M}+/gu, '').toLowerCase().match(/[a-z0-9]+/g)?.join('-')
  if (!slug) throw new Error('The title needs a letter or digit that can form an ASCII blog address.')
  const date = [today.getFullYear(), today.getMonth() + 1, today.getDate()].map(n => String(n).padStart(2, '0')).join('-')
  const name = `${date}-${slug}.md`
  if (name.length > 255) throw new Error('The title makes the post filename too long. Use a shorter title.')
  const route = postRoute(slug, name)
  const dir = join(root, '_posts')
  if (!lstatSync(dir).isDirectory()) throw new Error('Expected _posts/ to be a directory, not a file or link.')
  const pending = join(dir, `.post-new-${slug}`)
  let fd
  try { fd = openSync(pending, 'wx') } catch (err) {
    if (err.code === 'EEXIST') throw new Error(`Another or interrupted draft creation owns ${pending}.`, { cause: err })
    throw err
  }
  try {
    const conflict = readdirSync(dir).find(file => postFilenameParts(file)?.slug === slug)
    if (conflict) throw new Error(`Cannot create ${route}: _posts/${conflict} already uses that address.`)
    writeFileSync(fd, `---\ntitle: ${JSON.stringify(title)}\npublished: false\n---\n\nWrite the article here.\n`)
    linkSync(pending, join(dir, name))
  } finally {
    closeSync(fd)
    unlinkSync(pending)
  }
  return { path: `_posts/${name}`, route }
}

if (import.meta.main) {
  try {
    const { values, positionals } = parseArgs({ allowPositionals: true, options: { help: { type: 'boolean' } } })
    if (values.help) console.log(usage)
    else {
      if (positionals.length !== 1) throw new Error(usage)
      const { path, route } = createDraft(import.meta.dirname, positionals[0])
      console.log(`Created unpublished draft: ${path}\nAddress if published: ${route}`)
    }
  } catch (err) { console.error(err.message); process.exitCode = 1 }
}
