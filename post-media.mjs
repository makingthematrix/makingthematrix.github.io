import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { postFilenameParts } from './post-inputs.mjs'

function directory(entries, name, path) {
  const matches = entries.filter(entry => entry.name.toLowerCase() === name)
  const mismatch = matches.find(entry => entry.name !== name)
  if (mismatch) throw new Error(`Media directory spelling ${mismatch.name}: expected ${path}`)
  if (!matches.length) return false
  if (!matches[0].isDirectory()) throw new Error(`Expected a real media directory: ${path}`)
  return true
}

export function* postMedia(root, published, report) {
  const owners = new Map()
  function walk(dir, found) {
    for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
      const file = `${dir}/${entry.name}`
      if (entry.isSymbolicLink()) throw new Error(`Unexpected symlink: ${file}`)
      if (entry.name.startsWith('.') || entry.name === 'SPEC.md') continue
      if (entry.isDirectory()) walk(file, found)
      else if (entry.isFile()) found.push(file)
      else throw new Error(`Expected a regular file: ${file}`)
    }
  }
  let folders
  try {
    for (const name of readdirSync(join(root, '_posts'))) {
      const slug = postFilenameParts(name)?.slug
      if (slug) owners.set(slug, (owners.get(slug) ?? 0) + 1)
    }
    let parent = root
    for (const name of ['assets', 'posts']) {
      const entries = readdirSync(parent, { withFileTypes: true })
      parent = join(parent, name)
      if (!directory(entries, name, parent)) return
    }
    folders = readdirSync(parent, { withFileTypes: true })
  } catch (error) { report(error.message); return }
  for (const slug of published) {
    const dir = `assets/posts/${slug}`
    try {
      if (!directory(folders, slug, dir)) continue
      if (owners.get(slug) !== 1) throw new Error(`Ambiguous post media owner: ${dir}`)
      const found = []
      walk(dir, found)
      yield { dir, files: found }
    } catch (error) { report(error.message) }
  }
}
