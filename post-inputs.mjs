import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'yaml'

export const blogPrefix = '/blog'

function postAddress(name) {
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})-([a-z\d]+(?:-[a-z\d]+)*)\.md$/i.exec(name)
  if (!match) throw new Error(`Expected a dated post filename: ${name}`)
  const [, year, month, day, slug] = match
  const date = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
  const parsed = new Date(`${date}T00:00:00Z`)
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) throw new Error(`Invalid date in post filename: ${name}`)
  return { date, slug: slug.toLowerCase() }
}

function metadata(text, name) {
  const parts = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text)
  if (!parts) throw new Error(`Missing post metadata: ${name}`)
  try {
    return { meta: parse(parts[1], { logLevel: 'error' }), bodyOffset: parts[0].length }
  } catch (error) {
    const line = error.linePos?.[0]?.line
    throw new Error(`Invalid YAML metadata${line ? ` (line ${line + 1})` : ''}: ${name}`)
  }
}

export function* inspectPosts(root) {
  const dir = join(root, '_posts')
  const owners = new Map()
  for (const name of readdirSync(dir).sort()) {
    if (name === 'SPEC.md' || !name.endsWith('.md')) continue
    const path = `_posts/${name}`
    let date
    try {
      const address = postAddress(name)
      date = address.date
      const { slug } = address
      if (slug === 'index') throw new Error(`Reserved blog address (index is the listing): ${name}`)
      const text = readFileSync(join(dir, name), 'utf8')
      const { meta, bodyOffset } = metadata(text, name)
      if (meta?.published !== true) {
        const reason = meta?.published === false ? null : meta?.published === undefined ? 'missing published flag' : 'published flag is not a YAML boolean'
        yield { path, date, status: 'unpublished', reason }
        continue
      }
      if (typeof meta.title !== 'string' || !meta.title.trim()) throw new Error(`Missing post title: ${name}`)
      const route = `${blogPrefix}/${slug}/`
      if (owners.has(route)) {
        const first = owners.get(route)
        yield { path, date, status: 'error', conflictsWith: first, message: `Duplicate blog address ${route}: ${first} and ${path}` }
        continue
      }
      owners.set(route, path)
      yield { path, date, route, slug, status: 'selected', title: meta.title, body: text.slice(bodyOffset) }
    } catch (error) {
      yield { path, date, status: 'error', message: error.code ? `Cannot read ${path} (${error.code})` : error.message }
    }
  }
}
