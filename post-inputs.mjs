import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { isAlias, isMap, isNode, isScalar, isSeq, LineCounter, parseDocument, visit } from 'yaml'

export const blogPrefix = '/blog'

export const postAuthor = 'maciej-gorywoda'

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

function validateYamlConversion(doc, onFirstStringifiedKey) {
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
  doc.toJS()
}

class DuplicatePostField extends Error {
  constructor(key, range) {
    super(`Duplicate post metadata field ${key}`)
    this.pos = range
  }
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
    validateYamlConversion(doc, key => {
      warnings.push(`YAML key converted to a string${location(key.range)}`)
    })
    return { meta: postFields(doc, warnings), bodyOffset: parts[0].length }
  } catch (error) {
    const reason = error instanceof DuplicatePostField ? error.message : 'Invalid YAML metadata'
    // eslint-disable-next-line preserve-caught-error -- The parser error can contain private draft text.
    throw new Error(`${reason}${location(error.pos)}: ${name}`)
  } finally {
    if (LOG_STREAM !== undefined) process.env.LOG_STREAM = LOG_STREAM
    if (LOG_TOKENS !== undefined) process.env.LOG_TOKENS = LOG_TOKENS
  }
}

const postKeys = new Set(['published', 'title', 'tags', 'language', 'id', 'date', 'author'])
const yamlType = (node, type) => !node.tag || node.tag === `tag:yaml.org,2002:${type}` || (type === 'str' && node.tag === '!')
const yamlString = node => isScalar(node) && typeof node.value === 'string' && yamlType(node, 'str') ? node.value : undefined

function inheritedPostFields(root, resolve) {
  const fields = new Map()
  const visited = new Set()
  function collect(map) {
    if (!isMap(map) || !yamlType(map, 'map')) throw new Error('Expected YAML merge mapping')
    if (visited.has(map)) return
    visited.add(map)
    const own = new Set()
    const sources = []
    for (const { key, value } of map.items) {
      if (isScalar(key) && typeof key.value === 'symbol' && key.value.description === '<<') {
        const source = resolve(value)
        if (isSeq(source) && yamlType(source, 'seq')) {
          for (const item of source.items) sources.push(resolve(item))
        } else sources.push(source)
        continue
      }
      const field = yamlString(resolve(key))
      if (!postKeys.has(field)) continue
      if (own.has(field)) throw new DuplicatePostField(field, key.range)
      own.add(field)
      if (!fields.has(field)) fields.set(field, resolve(value))
    }
    for (const source of sources) collect(source)
  }
  collect(root)
  return fields
}

function postFields(doc, warnings) {
  if (!isMap(doc.contents) || !yamlType(doc.contents, 'map')) return {}
  const resolve = node => isAlias(node) ? node.resolve(doc) : node
  const fields = inheritedPostFields(doc.contents, resolve)
  if (!fields.has('published')) return {}
  const flag = fields.get('published')
  const published = isScalar(flag) && yamlType(flag, 'bool') && typeof flag.value === 'boolean' ? flag.value : null
  if (published !== true) return { published }

  const meta = { published, title: yamlString(fields.get('title')) }
  for (const field of ['id', 'date', 'author']) {
    const value = yamlString(fields.get(field))
    if (value !== undefined) meta[field] = value.trim()
  }
  if (fields.has('tags')) {
    const seq = fields.get('tags')
    const tags = isSeq(seq) && yamlType(seq, 'seq') && seq.items.map(item => yamlString(resolve(item))?.trim())
    if (tags && tags.length && tags.every(Boolean)) meta.tags = [...new Set(tags)]
    else warnings.push('Ignoring tags: expected a list of non-empty strings')
  }
  if (fields.has('language')) {
    const language = yamlString(fields.get('language'))?.trim()
    if (language) meta.language = language
    else warnings.push('Ignoring language: expected a non-empty string')
  }
  return meta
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
      if (meta.published !== true) {
        const reason = meta.published === false ? null : meta.published === undefined ? 'missing published flag' : 'published flag is not a YAML boolean'
        yield { path, date, slug, warnings, status: 'unpublished', reason }
        continue
      }
      if (typeof meta.title !== 'string' || !meta.title.trim()) throw new Error(`Missing post title: ${name}`)
      if (meta.id !== `${date}-${slug}`) throw new Error(`Expected post id "${date}-${slug}" (the filename stem) in ${name}`)
      if (meta.date !== date) throw new Error(`Expected post date "${date}" (the filename date) in ${name}`)
      if (!meta.author) throw new Error(`Missing post author: ${name}`)
      if (owners.has(route)) {
        const first = owners.get(route)
        yield { path, date, warnings, status: 'error', conflictsWith: first, message: `Duplicate blog address ${route}: ${first} and ${path}` }
        continue
      }
      owners.set(route, path)
      yield { path, date, warnings, route, slug, status: 'selected', id: meta.id, author: meta.author, title: meta.title, tags: meta.tags, language: meta.language, body: text.slice(bodyOffset) }
    } catch (error) {
      yield { path, date, warnings, status: 'error', message: error.code ? `Cannot read ${path} (${error.code})` : error.message }
    }
  }
}
