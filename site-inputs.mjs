import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { parse, stringify } from 'yaml'

function readPost(source, name) {
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})-([a-z\d]+(?:-[a-z\d]+)*)\.md$/i.exec(name)
  if (!match) throw new Error(`Expected a dated post filename: ${name}`)
  const [, year, month, day, slug] = match
  if (slug.toLowerCase() === 'index') throw new Error(`Reserved blog address (index is the listing): ${name}`)
  const date = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
  const parsed = new Date(`${date}T00:00:00Z`)
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new Error(`Invalid date in post filename: ${name}`)
  }
  const text = readFileSync(join(source, name), 'utf8')
  const parts = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text)
  if (!parts) throw new Error(`Missing post metadata: ${name}`)
  const meta = parse(parts[1])
  if (meta?.published !== true) return
  if (typeof meta.title !== 'string' || !meta.title.trim()) throw new Error(`Missing post title: ${name}`)
  return { file: `${slug.toLowerCase()}.md`, text: `---\n${stringify({ title: meta.title, date })}---\n${text.slice(parts[0].length)}` }
}

export function preparePosts(root, dev = false) {
  const source = join(root, '_posts')
  const target = join(root, '.site/posts')
  mkdirSync(target, { recursive: true })
  const posts = new Map()
  for (const name of readdirSync(source)) {
    if (name === 'SPEC.md' || !name.endsWith('.md')) continue
    try {
      const post = readPost(source, name)
      if (!post) continue
      if (posts.has(post.file)) throw new Error(`Duplicate blog address: ${post.file}`)
      posts.set(post.file, post.text)
    } catch (error) {
      if (!dev) throw error
      console.warn(`Skipping ${name}: ${error.message}`)
    }
  }
  for (const name of readdirSync(target)) if (!posts.has(name)) rmSync(join(target, name))
  for (const [name, text] of posts) writeFileSync(join(target, name), text)
}

export function prepareSite(root, dev) {
  preparePosts(root, dev)
  const dest = join(root, '.site/public')
  rmSync(dest, { recursive: true, force: true })
  for (const path of ['signals3', 'fxcalculator/privacyPolicy.html', '.well-known/atproto-did']) {
    cpSync(join(root, path), join(dest, path), {
      recursive: true, filter: file => !['SPEC.md', '.DS_Store'].includes(basename(file)),
    })
  }
}
