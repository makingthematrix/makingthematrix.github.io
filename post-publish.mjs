import { readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { postFilenameParts } from './post-inputs.mjs'

const usage = 'Usage: npm run post:publish -- <draft filename in _posts/>'

export function publishPost(root, name, { check = () => 0, verify = () => 0, print = () => {} } = {}) {
  const file = basename(name)
  if (!postFilenameParts(file)) throw new Error(`Expected a dated post filename: ${name}`)
  const path = join(root, '_posts', file)
  const before = readFileSync(path, 'utf8')
  const fence = /^(---\r?\n)([\s\S]*?\r?\n)---(\r?\n|$)/.exec(before)
  if (!fence) throw new Error(`Missing post metadata: ${file}`)
  const lines = fence[2].split('\n')
  const index = lines.findIndex(line => line.trim() === 'published: false')
  if (index === -1) {
    if (lines.some(line => line.trim() === 'published: true')) throw new Error(`Already published: ${file}`)
    throw new Error(`Expected a draft with 'published: false': ${file}`)
  }
  const frontmatter = lines.map((line, at) => at === index ? line.replace('false', 'true') : line).join('\n')
  const after = `${fence[1]}${frontmatter}---${fence[3]}${before.slice(fence[0].length)}`
  writeFileSync(path, after, 'utf8')
  const revert = () => writeFileSync(path, before, 'utf8')
  for (const [label, run] of [['content check', check], ['finished-site verification', verify]]) {
    if (run(root) !== 0) {
      revert()
      throw new Error(`The ${label} failed after publishing ${file}; the draft was reverted to published: false.`)
    }
  }
  print(`Published ${file}. Run npm run preview to see it on the finished site.`)
  return { file }
}

if (import.meta.main) {
  try {
    const [name] = process.argv.slice(2)
    if (!name || process.argv.length > 3) throw new Error(usage)
    const run = (root, command, args) => spawnSync(command, args, { cwd: root, stdio: 'inherit' }).status ?? 1
    publishPost(process.cwd(), name, {
      check: root => run(root, process.execPath, [join(import.meta.dirname, 'content-check.mjs')]),
      verify: root => run(root, 'npm', ['run', 'site:verify']),
    })
  } catch (err) {
    console.error(err.message)
    process.exitCode = 1
  }
}
