import { lstatSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { postFilenameParts } from './post-inputs.mjs'

export function postMedia(root, published, report) {
  const files = []
  const owners = new Map()
  for (const name of readdirSync(join(root, '_posts'))) {
    const slug = postFilenameParts(name)?.slug
    if (slug) owners.set(slug, (owners.get(slug) ?? 0) + 1)
  }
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
  for (const dir of ['assets', 'assets/posts']) {
    const stat = lstatSync(join(root, dir), { throwIfNoEntry: false })
    if (!stat) return files
    if (!stat.isDirectory()) { report(`Expected a real media directory: ${dir}`); return files }
  }
  for (const slug of published) {
    const dir = `assets/posts/${slug}`
    try {
      const stat = lstatSync(join(root, dir), { throwIfNoEntry: false })
      if (!stat) continue
      if (!stat.isDirectory()) throw new Error(`Expected a real media directory: ${dir}`)
      if (owners.get(slug) !== 1) throw new Error(`Ambiguous post media owner: ${dir}`)
      const found = []
      walk(dir, found)
      for (const file of found) files.push(file)
    } catch (error) { report(error.message) }
  }
  return files
}
