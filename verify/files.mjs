import { readdirSync } from 'node:fs'
import { join } from 'node:path'

export function filesUnder(root, skip = () => false) {
  const files = new Set()
  function walk(dir) {
    for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
      if (skip(entry.name)) continue
      const file = dir ? `${dir}/${entry.name}` : entry.name
      if (entry.isDirectory()) walk(file)
      else if (entry.isFile()) files.add(file)
      else throw new Error(`Expected a regular file or directory: ${join(root, file)}`)
    }
  }
  walk('')
  return files
}

export const isSiteOutput = file => !/^(assets\/posts|signals3|fxcalculator|\.well-known|_nuxt)\//.test(file)

export function routeFor(file) {
  const path = '/' + file.split('/').map(encodeURIComponent).join('/')
  return path.replace(/\/index\.html$/, '/')
}
