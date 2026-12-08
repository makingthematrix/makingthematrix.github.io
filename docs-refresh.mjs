import { createHash } from 'node:crypto'
import { constants, copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'

const spec = 'SPEC.md'
const versionFile = 'scaladoc.version'
const help = 'npm run docs:refresh -- <upstream-folder> [--apply]\nDry run by default. --apply replaces signals3/ only after staging and checking the new files.'

function directory(path) {
  if (!lstatSync(path).isDirectory()) throw new Error(`Expected a directory, not a link or file: ${path}`)
  return realpathSync(path)
}

function contains(parent, child) {
  const root = statSync(parent, { bigint: true })
  for (let path = child; ; path = dirname(path)) {
    const entry = statSync(path, { bigint: true })
    if (entry.ino === root.ino && entry.dev === root.dev) return true
    if (path === dirname(path)) return false
  }
}

function inventory(dir, upstream = false) {
  const files = new Map()
  function walk(prefix) {
    for (const entry of readdirSync(join(dir, prefix), { withFileTypes: true })) {
      const name = prefix + entry.name
      if (!entry.isDirectory() && !entry.isFile()) throw new Error(`Refusing link or special file: ${name}`)
      if (entry.name === '.DS_Store' && entry.isFile() && upstream) continue
      // eslint-disable-next-line no-control-regex -- Reject ASCII control characters in upstream filenames.
      if ((entry.name.startsWith('.') && entry.name !== '.DS_Store') || /[\x00-\x1f\x7f]/.test(entry.name)) throw new Error(`Unexpected hidden or control-character name: ${JSON.stringify(name)}`)
      if (name.toLowerCase() === 'spec.md') {
        if (name !== spec || !entry.isFile()) throw new Error(`Reserved repository path: ${name}`)
        if (upstream) continue
      }
      if (entry.isDirectory()) walk(`${name}/`)
      else files.set(name, createHash('sha256').update(readFileSync(join(dir, name))).digest('hex'))
    }
  }
  walk('')
  return files
}

function changes(from, to) {
  const result = []
  for (const name of [...new Set([...from.keys(), ...to.keys()])].sort()) {
    if (from.get(name) !== to.get(name)) result.push([!from.has(name) ? 'ADD' : !to.has(name) ? 'REMOVE' : 'CHANGE', name])
  }
  return result
}

function checkTree(dir, expected, upstream = false) {
  const difference = changes(expected, inventory(dir, upstream))[0]
  if (difference) throw new Error(`Verification failed at ${dir}: ${difference.join(' ')}`)
}

function version(dir, files) {
  if (!files.has('index.html') || !statSync(join(dir, 'index.html')).size || !files.has(versionFile)) throw new Error(`Expected index.html and ${versionFile} in ${dir}`)
  const value = readFileSync(join(dir, versionFile), 'utf8').trim()
  if (!/^\d+[\w.+-]*$/.test(value)) throw new Error(`Invalid Scaladoc version in ${join(dir, versionFile)}`)
  return value
}

export function installTree(target, work, checkOld, checkNew) {
  const staged = join(work, 'new')
  const backup = join(work, 'previous')
  renameSync(target, backup)
  let installed = false
  try {
    checkOld(backup)
    renameSync(staged, target)
    installed = true
    checkNew(target)
  } catch (error) {
    try {
      if (installed) renameSync(target, staged)
      renameSync(backup, target)
    } catch (restore) {
      throw new Error(`${error.message}; rollback failed: ${restore.message}. Previous tree retained at ${backup}`, { cause: restore })
    }
    throw error
  }
}

export function refreshDocs(root, folder, apply, report = console.log) {
  const work = join(root, '.signals3-refresh')
  if (existsSync(work)) throw new Error(`Refresh workspace already exists: ${work}. Check for an active or interrupted refresh.`)
  const target = directory(join(root, 'signals3'))
  const source = directory(resolve(folder))
  if (contains(source, target) || contains(target, source)) throw new Error('The upstream folder and signals3/ must not overlap.')
  const before = inventory(target)
  if (!before.has(spec)) throw new Error(`Missing repository-owned ${join(target, spec)}`)
  const incoming = inventory(source, true)
  const expected = new Map(incoming).set(spec, before.get(spec))
  const diff = changes(before, expected)
  report(`${apply ? 'Apply' : 'Dry run'}: ${source} → ${target}`)
  report(`Scaladoc version: ${version(target, before)} → ${version(source, incoming)}`)
  for (const [action, name] of diff) report(`${action}  ${name}`)
  report(`${diff.length} file change(s); ${incoming.size} upstream files; preserve signals3/${spec}.`)
  if (!apply || !diff.length) return

  mkdirSync(work, { mode: 0o700 })
  let verified = false
  try {
    const stage = join(work, 'new')
    mkdirSync(stage)
    for (const name of expected.keys()) {
      const file = join(stage, name)
      mkdirSync(dirname(file), { recursive: true })
      copyFileSync(join(name === spec ? target : source, name), file, constants.COPYFILE_EXCL)
    }
    checkTree(stage, expected)
    checkTree(source, incoming, true)
    installTree(target, work, dir => checkTree(dir, before), dir => checkTree(dir, expected))
    verified = true
  } finally {
    if (verified || !existsSync(join(work, 'previous'))) rmSync(work, { recursive: true, force: true })
  }
  report('Installed and verified all upstream file paths and bytes, including removal of stale files. Local SPEC.md preserved.')
}

if (import.meta.main) {
  try {
    const { values, positionals } = parseArgs({ allowPositionals: true, options: { apply: { type: 'boolean' }, 'dry-run': { type: 'boolean' }, help: { type: 'boolean' } } })
    if (values.help) console.log(help)
    else {
      if (positionals.length !== 1 || !positionals[0] || (values.apply && values['dry-run'])) throw new Error(help)
      refreshDocs(import.meta.dirname, positionals[0], values.apply)
    }
  } catch (err) { console.error(`Docs refresh failed: ${err.message}`); process.exitCode = 1 }
}
