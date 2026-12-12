import { randomUUID } from 'node:crypto'
import { closeSync, fstatSync, linkSync, lstatSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, renameSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { labelLines } from './post-labels.mjs'
import { postAuthor, postFilenameParts } from './post-inputs.mjs'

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
    const names = readdirSync(posts)
    for (const expected of [lock, dated]) if (expected && !names.includes(expected)) issues.push(`Missing or changed during import: _posts/${expected}`)
    for (const name of names) {
      if (name !== lock && name.toLowerCase() === `.post-new-${p.slug}`) issues.push(`Another or interrupted draft creation owns ${p.slug}.`)
      if (name !== dated && postFilenameParts(name)?.slug === p.slug) issues.push(`Address already claimed by _posts/${name}`)
    }
  } catch (err) { issues.push(err.message) }
  try {
    const assets = directory(root, 'assets'), media = assets && directory(assets, 'posts')
    const names = media ? readdirSync(media) : []
    if (names.some(n => n !== mediaDir && n.toLowerCase() === p.slug)) issues.push(`Media destination exists: ${p.mediaDir}`)
    if (mediaDir) {
      if (!names.includes(mediaDir)) issues.push(`Missing or changed during import: ${p.mediaDir}`)
      else {
        const entries = readdirSync(directory(media, mediaDir))
        const planned = new Set(p.media.map(item => basename(item.path)))
        if (entries.length !== planned.size || entries.some(name => !planned.has(name))) issues.push(`Media inventory changed during import: ${p.mediaDir}`)
      }
    }
  } catch (err) { issues.push(err.message) }
  return issues
}

const stat = path => lstatSync(path, { throwIfNoEntry: false })
const same = (a, b) => a && b && a.dev === b.dev && a.ino === b.ino

export function installDraft(root, p, downloads, commit = linkSync) {
  root = resolve(root)
  const posts = join(root, '_posts'), lockName = `.post-new-${p.slug}`
  const dirs = [], identities = new Map(), handles = [], installed = [], problems = []
  let locked, postStage, mediaStage, failure, committed = false
  function check(owned) {
    const issues = conflicts(root, p, owned)
    if (issues.length) throw new Error(issues.join('; '))
  }
  function remember(path) {
    const info = stat(path)
    if (!info?.isDirectory()) throw new Error(`Expected a real directory: ${path}`)
    identities.set(path, info)
  }
  function guard(path) {
    if (!identities.has(path)) throw new Error(`Untracked directory: ${path}`)
    if (path !== root) {
      guard(dirname(path))
      if (!readdirSync(dirname(path)).includes(basename(path))) throw new Error(`Directory changed during import: ${path}`)
    }
    if (!same(stat(path), identities.get(path))) throw new Error(`Directory changed during import: ${path}`)
  }
  function make(path) {
    guard(dirname(path)); mkdirSync(path); dirs.push(path)
    remember(path)
    const fd = openSync(path, 'r'); handles.push(fd)
    if (!same(fstatSync(fd), identities.get(path))) throw new Error(`Directory changed during import: ${path}`)
  }
  function mediaParent(parent, name) {
    guard(parent)
    const path = directory(parent, name, make)
    if (!identities.has(path)) remember(path)
    guard(path); return path
  }
  function workspace(parent) {
    guard(parent)
    const dir = mkdtempSync(join(parent, '.post-import-'))
    try { remember(dir) } catch (cause) { throw new Error(`Inspect private staging directory before retry: ${dir}`, { cause }) }
    return { dir, sources: [] }
  }
  function stage({ dir, sources }, bytes) {
    guard(dir)
    const path = join(dir, randomUUID()), fd = openSync(path, 'wx')
    sources.push(path)
    try { writeFileSync(fd, bytes); return { source: path, dir, stat: fstatSync(fd), bytes } }
    finally {
      try { closeSync(fd) } catch (error) { problems.push(`Closing ${path}: ${error.message}`) }
    }
  }
  function install(entry, path, link = linkSync) {
    if (problems.length) throw new Error('Cannot install staged file.')
    guard(entry.dir); guard(dirname(path))
    link(entry.source, path)
    return { ...entry, path }
  }
  function verify(entry) {
    guard(entry.dir); guard(dirname(entry.path))
    if (!readFileSync(entry.source).equals(entry.bytes) || !same(stat(entry.path), entry.stat)) throw new Error(`Missing or changed during import: ${entry.path}`)
  }
  function remove(entry) {
    const parent = dirname(entry.path)
    guard(parent)
    const names = readdirSync(parent), name = basename(entry.path)
    if (!names.includes(name)) {
      if (names.some(n => n.toLowerCase() === name.toLowerCase())) throw new Error(`preserved changed spelling: ${entry.path}`)
      return
    }
    const current = stat(entry.path)
    if (!same(current, entry.stat)) throw new Error(`preserved changed path: ${entry.path}`)
    const held = join(entry.dir, randomUUID())
    guard(parent); guard(entry.dir); renameSync(entry.path, held)
    try { guard(parent); guard(entry.dir) } catch (cause) { throw new Error(`Parent changed during capture; inspect ${held} before retry`, { cause }) }
    try {
      if (!same(stat(held), entry.stat) || !readFileSync(held).equals(entry.bytes)) throw new Error(`preserved changed path: ${entry.path}`)
    } catch (error) {
      guard(parent); guard(entry.dir)
      try { linkSync(held, entry.path) } catch (restore) { throw new Error(`preserved changed path at ${held}; cannot restore ${entry.path}: ${restore.message}`, { cause: restore }) }
      unlinkSync(held); throw error
    }
    guard(entry.dir); unlinkSync(held)
    if (entry !== locked) {
      guard(parent)
      if (stat(entry.path)) throw new Error(`preserved changed path: ${entry.path}`)
    }
  }
  function cleanup(action) { try { action() } catch (err) { problems.push(err.message) } }
  try {
    remember(root); check(); remember(posts)
    postStage = workspace(posts)
    locked = install(stage(postStage, Buffer.from(randomUUID())), join(posts, lockName))
    const address = postFilenameParts(p.name)
    const header = ['---', 'layout: post', `id: ${JSON.stringify(`${address.date}-${p.slug}`)}`, `title: ${JSON.stringify(p.title)}`, `date: ${JSON.stringify(address.date)}`, `author: ${JSON.stringify(postAuthor)}`, 'published: false', ...labelLines(p)]
    const draft = stage(postStage, Buffer.from(`${header.join('\n')}\n---\n\n${p.markdown}\n`))
    check({ lock: lockName })
    if (p.media.length) {
      const parent = mediaParent(mediaParent(root, 'assets'), 'posts')
      mediaStage = workspace(parent)
      make(join(parent, p.slug))
      for (const { path } of p.media) installed.push(install(stage(mediaStage, downloads.get(path)), join(root, path)))
    }
    function finalize(dated) {
      for (const dir of dirs) guard(dir)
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
  function removeDir(path) {
    if (!identities.has(path)) throw new Error(`Inspect created directory before retry; ownership unknown: ${path}`)
    guard(path)
    if (readdirSync(path).length) throw new Error(`preserved changed or non-empty directory: ${path}`)
    const parent = dirname(path), held = join(parent, `.post-import-${randomUUID()}`)
    renameSync(path, held)
    guard(parent)
    if (!same(stat(held), identities.get(path))) throw new Error(`Directory replaced during rollback; inspect ${held} (formerly ${path})`)
    try { rmdirSync(held) } catch (cause) { throw new Error(`Inspect captured directory ${held} (formerly ${path}): ${cause.message}`, { cause }) }
    if (stat(path)) throw new Error(`preserved changed directory: ${path}`)
  }
  function clear(work) {
    if (!work) return
    for (const path of work.sources) cleanup(() => { guard(work.dir); unlinkSync(path) })
    cleanup(() => removeDir(work.dir))
  }
  clear(mediaStage)
  if (!committed) for (const dir of dirs.reverse()) cleanup(() => removeDir(dir))
  if (locked) cleanup(() => remove(locked))
  clear(postStage)
  for (const fd of handles) cleanup(() => closeSync(fd))
  if (problems.length) throw new Error([failure?.message || 'Import finished', ...problems].join('; '), { cause: failure })
  if (failure) throw failure
}
