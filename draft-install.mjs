import { randomUUID } from 'node:crypto'
import { closeSync, fstatSync, linkSync, lstatSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, renameSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { postFilenameParts } from './post-inputs.mjs'

function directory(parent, name, create) {
  const path = join(parent, name)
  const matches = readdirSync(parent).filter(n => n.toLowerCase() === name)
  if (matches.some(n => n !== name)) throw new Error(`Expected exact directory spelling: ${path}`)
  if (!matches.length && !create) return null
  if (!matches.length) create(path)
  if (!lstatSync(path).isDirectory()) throw new Error(`Expected a real directory, not a link: ${path}`)
  return path
}

export function conflicts(root, p, { lock, mediaDir, dated } = {}) {
  const issues = []
  try {
    const posts = directory(root, '_posts')
    if (!posts) throw new Error('Missing _posts directory.')
    for (const name of readdirSync(posts)) {
      if (name !== lock && name.toLowerCase() === `.post-new-${p.slug}`) issues.push(`Another or interrupted draft creation owns ${p.slug}.`)
      if (name !== dated && postFilenameParts(name)?.slug === p.slug) issues.push(`Address already claimed by _posts/${name}`)
    }
  } catch (err) { issues.push(err.message) }
  try {
    const assets = directory(root, 'assets'), media = assets && directory(assets, 'posts')
    if (media && readdirSync(media).some(n => n !== mediaDir && n.toLowerCase() === p.slug)) issues.push(`Media destination exists: ${p.mediaDir}`)
  } catch (err) { issues.push(err.message) }
  return issues
}

const stat = path => lstatSync(path, { throwIfNoEntry: false })
const same = (a, b) => a && b && a.dev === b.dev && a.ino === b.ino

export function installDraft(root, p, downloads, commit = linkSync) {
  const posts = join(root, '_posts'), lockName = `.post-new-${p.slug}`
  const dirs = [], installed = [], problems = []
  let locked, postStage, mediaStage, failure, committed = false
  function check(owned) {
    const issues = conflicts(root, p, owned)
    if (issues.length) throw new Error(issues.join('; '))
  }
  function make(path) { mkdirSync(path); dirs.push({ path, stat: stat(path) }) }
  function workspace(parent) {
    return { dir: mkdtempSync(join(parent, '.post-import-')), sources: [] }
  }
  function stage({ dir, sources }, bytes) {
    const path = join(dir, randomUUID()), fd = openSync(path, 'wx')
    sources.push(path)
    try { writeFileSync(fd, bytes); return { source: path, dir, stat: fstatSync(fd), bytes } }
    finally {
      try { closeSync(fd) } catch (error) { problems.push(`Closing ${path}: ${error.message}`) }
    }
  }
  function install(entry, path, link = linkSync) {
    if (problems.length) throw new Error('Cannot install staged file.')
    link(entry.source, path)
    return { ...entry, path }
  }
  function verify(entry) {
    if (!readFileSync(entry.source).equals(entry.bytes) || !same(stat(entry.path), entry.stat)) throw new Error(`Missing or changed during import: ${entry.path}`)
  }
  function remove(entry) {
    const current = stat(entry.path)
    if (!current) return
    if (!same(current, entry.stat)) throw new Error(`preserved changed path: ${entry.path}`)
    const held = join(entry.dir, randomUUID())
    renameSync(entry.path, held)
    try {
      if (!same(stat(held), entry.stat) || !readFileSync(held).equals(entry.bytes)) throw new Error(`preserved changed path: ${entry.path}`)
    } catch (error) {
      try { linkSync(held, entry.path) } catch (restore) { throw new Error(`preserved changed path at ${held}; cannot restore ${entry.path}: ${restore.message}`, { cause: restore }) }
      unlinkSync(held); throw error
    }
    unlinkSync(held)
    if (stat(entry.path)) throw new Error(`preserved changed path: ${entry.path}`)
  }
  function cleanup(action) { try { action() } catch (err) { problems.push(err.message) } }
  try {
    check()
    postStage = workspace(posts)
    locked = install(stage(postStage, Buffer.from(randomUUID())), join(posts, lockName))
    const draft = stage(postStage, Buffer.from(`---\nlayout: post\ntitle: ${JSON.stringify(p.title)}\npublished: false\n---\n\n${p.markdown}\n`))
    check({ lock: lockName })
    if (p.media.length) {
      const parent = directory(directory(root, 'assets', make), 'posts', make)
      mediaStage = workspace(parent)
      make(join(parent, p.slug))
      for (const { path } of p.media) installed.push(install(stage(mediaStage, downloads.get(path)), join(root, path)))
    }
    function finalize(dated) {
      for (const dir of dirs) if (!same(stat(dir.path), dir.stat)) throw new Error(`Directory changed during import: ${dir.path}`)
      for (const entry of installed) verify(entry)
      verify(locked)
      check({ lock: lockName, mediaDir: p.media.length ? p.slug : undefined, dated })
    }
    finalize()
    installed.push(install(draft, join(posts, p.name), commit))
    finalize(p.name)
    committed = true
  } catch (err) { failure = err }
  if (!committed) for (const entry of installed.reverse()) cleanup(() => remove(entry))
  function clear(work) {
    if (!work) return
    for (const path of work.sources) cleanup(() => unlinkSync(path))
    cleanup(() => rmdirSync(work.dir))
  }
  clear(mediaStage)
  if (!committed) for (const dir of dirs.reverse()) cleanup(() => {
    if (same(stat(dir.path), dir.stat)) rmdirSync(dir.path)
  })
  if (locked) cleanup(() => remove(locked))
  clear(postStage)
  if (problems.length) throw new Error([failure?.message || 'Import finished', ...problems].join('; '), { cause: failure })
  if (failure) throw failure
}
