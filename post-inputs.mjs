import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { isAlias, isCollection, isScalar, LineCounter, parseDocument, visit } from 'yaml'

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

function firstStringifiedKey(doc) {
  let key
  visit(doc, { Pair(_, pair, path) {
    const parentTag = path.at(-1)?.tag
    if (parentTag === 'tag:yaml.org,2002:set' || parentTag === 'tag:yaml.org,2002:omap') return
    const target = isAlias(pair.key) ? pair.key.resolve(doc) : pair.key
    if (isCollection(target) || (isScalar(target) && target.value !== null && typeof target.value === 'object')) {
      key = pair.key
      return visit.BREAK
    }
  } })
  return key
}

function metadata(text, name, warnings) {
  const parts = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text)
  if (!parts) throw new Error(`Missing post metadata: ${name}`)
  const { LOG_STREAM, LOG_TOKENS } = process.env
  const lines = new LineCounter()
  const location = issue => issue?.pos ? ` (line ${lines.linePos(issue.pos[0]).line + 1})` : ''
  try {
    delete process.env.LOG_STREAM
    delete process.env.LOG_TOKENS
    const doc = parseDocument(parts[1], { logLevel: 'error', prettyErrors: false, lineCounter: lines })
    for (const issue of doc.warnings) warnings.push(`YAML ${issue.code}${location(issue)}`)
    if (doc.errors.length) throw doc.errors[0]
    const meta = doc.toJS()
    const key = firstStringifiedKey(doc)
    if (key) warnings.push(`YAML key converted to a string (line ${lines.linePos(key.range[0]).line + 1})`)
    return { meta, bodyOffset: parts[0].length }
  } catch (error) {
    throw new Error(`Invalid YAML metadata${location(error)}: ${name}`)
  } finally {
    if (LOG_STREAM !== undefined) process.env.LOG_STREAM = LOG_STREAM
    if (LOG_TOKENS !== undefined) process.env.LOG_TOKENS = LOG_TOKENS
  }
}

export function* inspectPosts(root) {
  const dir = join(root, '_posts')
  const owners = new Map()
  for (const name of readdirSync(dir).sort()) {
    if (name === 'SPEC.md' || !name.endsWith('.md')) continue
    const path = `_posts/${name}`
    let date
    const warnings = []
    try {
      const address = postAddress(name)
      date = address.date
      const { slug } = address
      if (slug === 'index') throw new Error(`Reserved blog address (index is the listing): ${name}`)
      const source = join(dir, name)
      if (!statSync(source).isFile()) throw new Error(`Expected a regular file: ${name}`)
      const text = readFileSync(source, 'utf8')
      const { meta, bodyOffset } = metadata(text, name, warnings)
      if (meta?.published !== true) {
        const reason = meta?.published === false ? null : meta?.published === undefined ? 'missing published flag' : 'published flag is not a YAML boolean'
        yield { path, date, warnings, status: 'unpublished', reason }
        continue
      }
      if (typeof meta.title !== 'string' || !meta.title.trim()) throw new Error(`Missing post title: ${name}`)
      const route = `${blogPrefix}/${slug}/`
      if (owners.has(route)) {
        const first = owners.get(route)
        yield { path, date, warnings, status: 'error', conflictsWith: first, message: `Duplicate blog address ${route}: ${first} and ${path}` }
        continue
      }
      owners.set(route, path)
      yield { path, date, warnings, route, slug, status: 'selected', title: meta.title, body: text.slice(bodyOffset) }
    } catch (error) {
      yield { path, date, warnings, status: 'error', message: error.code ? `Cannot read ${path} (${error.code})` : error.message }
    }
  }
}
