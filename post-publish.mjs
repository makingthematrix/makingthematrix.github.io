import { readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { postFilenameParts } from './post-inputs.mjs'

const usage = 'Usage: npm run post:publish -- <draft filename in _posts/> [<more drafts> ...]'

function flippedDraft(root, file) {
  if (!postFilenameParts(file)) throw new Error(`Expected a dated post filename: ${file}`)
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
  return { file, path, before, after: `${fence[1]}${frontmatter}---${fence[3]}${before.slice(fence[0].length)}` }
}

export function publishPosts(root, names, { check = () => 0, verify = () => 0, print = () => {} } = {}) {
  if (!names.length) throw new Error(usage)
  const drafts = names.map(name => flippedDraft(root, basename(name)))
  for (const draft of drafts) writeFileSync(draft.path, draft.after, 'utf8')
  const revert = () => { for (const draft of drafts) writeFileSync(draft.path, draft.before, 'utf8') }
  for (const [label, run] of [['content check', check], ['finished-site verification', verify]]) {
    if (run(root) !== 0) {
      revert()
      throw new Error(`The ${label} failed after publishing ${drafts.map(draft => draft.file).join(', ')}; every draft was reverted to published: false.`)
    }
  }
  for (const draft of drafts) print(`Published ${draft.file}. Run npm run preview to see it on the finished site.`)
  return { files: drafts.map(draft => draft.file) }
}

export function publishPost(root, name, options = {}) {
  const { files } = publishPosts(root, [name], options)
  return { file: files[0] }
}

if (import.meta.main) {
  try {
    const names = process.argv.slice(2)
    if (!names.length) throw new Error(usage)
    const run = (root, command, args) => spawnSync(command, args, { cwd: root, stdio: 'inherit' }).status ?? 1
    publishPosts(process.cwd(), names, {
      check: root => run(root, process.execPath, [join(import.meta.dirname, 'content-check.mjs')]),
      verify: root => run(root, 'npm', ['run', 'site:verify']),
      print: message => console.log(message),
    })
  } catch (err) {
    console.error(err.message)
    process.exitCode = 1
  }
}
