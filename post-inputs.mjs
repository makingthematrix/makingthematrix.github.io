import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { isNode, LineCounter, parseDocument, visit } from 'yaml'

export const blogPrefix = '/blog'

export function postFilenameParts(name) {
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})-([a-z\d]+(?:-[a-z\d]+)*)\.md$/i.exec(name)
  if (!match) return null
  const [, year, month, day, slug] = match
  return { date: `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`, slug: slug.toLowerCase() }
}

export function postRoute(slug, name) {
  if (slug === 'index') throw new Error(`Reserved blog address (index is the listing): ${name}`)
  return `${blogPrefix}/${slug}/`
}

function toMetadata(doc, onFirstStringifiedKey) {
  let first = true
  visit(doc, { Pair(_, { key }) {
    if (!isNode(key)) return
    const stringify = key.toString.bind(key)
    key.toString = (...args) => {
      if (!first || !args[0]?.inStringifyKey) return stringify(...args)
      first = false
      const result = stringify(...args)
      onFirstStringifiedKey(key)
      return result
    }
  } })
  return doc.toJS()
}

function metadata(text, name, warnings) {
  const parts = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text)
  if (!parts) throw new Error(`Missing post metadata: ${name}`)
  const { LOG_STREAM, LOG_TOKENS } = process.env
  const lines = new LineCounter()
  const location = range => range ? ` (line ${lines.linePos(range[0]).line + 1})` : ''
  try {
    delete process.env.LOG_STREAM
    delete process.env.LOG_TOKENS
    const doc = parseDocument(parts[1], { logLevel: 'error', prettyErrors: false, lineCounter: lines })
    for (const issue of doc.warnings) warnings.push(`YAML ${issue.code}${location(issue.pos)}`)
    if (doc.errors.length) throw doc.errors[0]
    const meta = toMetadata(doc, key => {
      warnings.push(`YAML key converted to a string${location(key.range)}`)
    })
    return { meta, bodyOffset: parts[0].length }
  } catch (error) {
    // eslint-disable-next-line preserve-caught-error -- The parser error can contain private draft text.
    throw new Error(`Invalid YAML metadata${location(error.pos)}: ${name}`)
  } finally {
    if (LOG_STREAM !== undefined) process.env.LOG_STREAM = LOG_STREAM
    if (LOG_TOKENS !== undefined) process.env.LOG_TOKENS = LOG_TOKENS
  }
}

function filterMetadata(meta, warnings) {
  const labels = {}
  if (Object.hasOwn(meta, 'tags')) {
    if (Array.isArray(meta.tags) && meta.tags.every(tag => typeof tag === 'string' && tag.trim())) {
      labels.tags = [...new Set(meta.tags.map(tag => tag.trim()))]
    } else warnings.push('Ignoring tags: expected a list of non-empty strings')
  }
  if (Object.hasOwn(meta, 'language')) {
    if (typeof meta.language === 'string' && meta.language.trim()) labels.language = meta.language.trim()
    else warnings.push('Ignoring language: expected a non-empty string')
  }
  return labels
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
      const address = postFilenameParts(name)
      if (!address) throw new Error(`Expected a dated post filename: ${name}`)
      const parsed = new Date(`${address.date}T00:00:00Z`)
      if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== address.date) throw new Error(`Invalid date in post filename: ${name}`)
      date = address.date
      const { slug } = address
      const route = postRoute(slug, name)
      const source = join(dir, name)
      if (!statSync(source).isFile()) throw new Error(`Expected a regular file: ${name}`)
      const text = readFileSync(source, 'utf8')
      const { meta, bodyOffset } = metadata(text, name, warnings)
      if (meta?.published !== true) {
        const reason = meta?.published === false ? null : meta?.published === undefined ? 'missing published flag' : 'published flag is not a YAML boolean'
        yield { path, date, slug, warnings, status: 'unpublished', reason }
        continue
      }
      if (typeof meta.title !== 'string' || !meta.title.trim()) throw new Error(`Missing post title: ${name}`)
      if (owners.has(route)) {
        const first = owners.get(route)
        yield { path, date, warnings, status: 'error', conflictsWith: first, message: `Duplicate blog address ${route}: ${first} and ${path}` }
        continue
      }
      owners.set(route, path)
      yield { path, date, warnings, route, slug, status: 'selected', title: meta.title, ...filterMetadata(meta, warnings), body: text.slice(bodyOffset) }
    } catch (error) {
      yield { path, date, warnings, status: 'error', message: error.code ? `Cannot read ${path} (${error.code})` : error.message }
    }
  }
}
