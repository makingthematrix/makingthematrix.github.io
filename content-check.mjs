import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { copySourcesFor, defaultGuideSource, fixedCopySources } from './copy-sources.mjs'
import { blogPrefix, inspectPosts } from './post-inputs.mjs'

function sourcesForReport(root) {
  try {
    return copySourcesFor(root)
  } catch {
    // The content scan itself failed; the default-guide row reports the missing source.
    return [...fixedCopySources, defaultGuideSource]
  }
}

function counted(n, one, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`
}

function exactSource(root, file) {
  let dir = root
  for (const part of file.split('/')) {
    if (!readdirSync(dir).includes(part)) return null
    dir = join(dir, part)
  }
  return dir
}

function inspectCopy(root) {
  return sourcesForReport(root).map(({ file, kind, destination, parse }) => {
    const group = kind === 'intro' ? 'Page introductions' : kind === 'page' ? 'Static pages' : kind === 'variants' ? 'Blog variants' : 'Shared directory'
    try {
      const source = exactSource(root, file)
      if (!source) throw new Error('missing required source')
      if (!statSync(source).isFile()) throw new Error('expected a regular file')
      const value = parse(readFileSync(source, 'utf8'), file)
      const detail = kind === 'intro' || kind === 'page' ? destination
        : kind === 'variants' ? `${counted(value.length, 'variant')} for ${destination}`
        : kind === 'tagged-guide' ? `${counted(value.entries.length, 'entry', 'entries')} for tags [${value.tags.join(', ')}] on ${destination}`
        : `${counted(value.length, 'entry', 'entries')} on ${destination}`
      return { group, status: 'OK', path: file, detail }
    } catch (error) {
      const issue = error.code ? `cannot read file (${error.code})` : error.message.replace(`${file}: `, '')
      return { group, status: 'ERROR', path: file, detail: `${issue}; intended for ${destination}` }
    }
  })
}

function unusedMarkdown(root, sources, dir = 'content') {
  const group = 'Other content'
  let entries
  try {
    entries = readdirSync(join(root, dir), { withFileTypes: true })
  } catch (error) {
    return [{ group, status: 'ERROR', path: dir, detail: `cannot inspect directory (${error.code})` }]
  }
  return entries.flatMap(entry => {
    const path = `${dir}/${entry.name}`
    if (entry.isDirectory()) return ['.git', 'node_modules', '.site', '.nuxt', '.output'].includes(entry.name) ? [] : unusedMarkdown(root, sources, path)
    if (/\.md$/i.test(entry.name) && entry.name !== 'SPEC.md' && !sources.some(source => source.file === path)) {
      return [{ group, status: 'WARN', path, detail: 'no page uses this file' }]
    }
    return []
  }).sort((a, b) => compare(a.path, b.path))
}

function compare(a, b) {
  return a < b ? -1 : a > b ? 1 : 0
}

function contentWarnings(root, path) {
  let text
  try {
    text = readFileSync(join(root, path), 'utf8')
  } catch {
    return []
  }
  const warnings = []
  const lines = text.split('\n')
  let first = 0, count = 0
  for (const [index, line] of lines.entries()) {
    const found = line.split('\u00a0').length - 1
    if (found) {
      first ||= index + 1
      count += found
    }
  }
  if (count) warnings.push(`non-breaking space (line ${first}, ${count} occurrence${count === 1 ? '' : 's'})`)
  for (const [index, line] of lines.entries()) {
    if (/!\[\]\(/.test(line)) warnings.push(`image with empty alt text (line ${index + 1})`)
  }
  return warnings
}

function postRows(root) {
  const rows = []
  const conflicts = new Set()
  try {
    for (const post of inspectPosts(root)) {
      const add = (status, detail) => rows.push({ group: 'Posts', path: post.path, date: post.date ?? '', status, detail })
      if (post.status === 'selected') add('SELECTED', `${post.route} + listing at ${blogPrefix}/`)
      else if (post.status === 'unpublished') add(post.reason ? 'SKIPPED' : 'DRAFT', post.reason ? `not selected: ${post.reason}; only published: true selects a post` : 'not published')
      else {
        if (post.conflictsWith) conflicts.add(post.conflictsWith)
        add('ERROR', post.message)
      }
      for (const warning of post.warnings) add('WARN', warning)
      if (post.status !== 'error') for (const warning of contentWarnings(root, post.path)) add('WARN', warning)
    }
  } catch (error) {
    rows.push({ group: 'Posts', path: '_posts/', date: '', status: 'ERROR', detail: `cannot inspect posts (${error.code ?? 'read failed'})` })
  }
  return rows.filter(row => row.status !== 'SELECTED' || !conflicts.has(row.path))
    .sort((a, b) => compare(b.date, a.date) || compare(a.path, b.path))
}

function report(rows) {
  let previous
  for (const { group, status, path, detail } of rows) {
    if (group !== previous) console.log(`${previous ? '\n' : ''}${group}`)
    console.log(`  ${status.padEnd(8)} ${path} → ${detail}`)
    previous = group
  }
  const count = (status, group) => rows.filter(row => row.status === status && (!group || row.group === group)).length
  const errors = count('ERROR')
  const summary = [counted(count('OK', 'Page introductions'), 'introduction'), counted(count('OK', 'Static pages'), 'static page'), counted(count('OK', 'Blog variants'), 'variant file'), counted(count('OK', 'Shared directory'), 'directory', 'directories'), `${counted(count('SELECTED'), 'post')} selected`, counted(count('DRAFT'), 'draft')]
  if (count('SKIPPED')) summary.push(`${count('SKIPPED')} otherwise not selected`)
  summary.push(counted(count('WARN'), 'warning'), counted(errors, 'error'))
  console.log(`\n${summary.join(' · ')}`)
  return errors ? 1 : 0
}

const root = process.cwd()
const sources = sourcesForReport(root)
process.exitCode = report([...inspectCopy(root), ...postRows(root), ...unusedMarkdown(root, sources)])
