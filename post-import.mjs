import { createHash } from 'node:crypto'
import { closeSync, fstatSync, linkSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { postFilenameParts } from './post-inputs.mjs'
import { originalUpload, planArticle, postAddress } from './wordpress-article.mjs'

const usage = 'Usage: npm run post:import -- <dated WordPress URL> [--apply] [--expect <preview ID>]'
const MiB = 1024 * 1024
const cleanLine = s => s.replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, ' ')

async function download(input, request, allowed, limit, interrupt) {
  let url = new URL(input)
  const signal = AbortSignal.any([interrupt, AbortSignal.timeout(30000)])
  for (let i = 0; i < 5; i++) {
    signal.throwIfAborted()
    if (url.protocol !== 'https:' || !allowed(url)) throw new Error(`Refusing redirect or destination: ${url}`)
    const res = await request(url.href, { redirect: 'manual', signal })
    if ([301, 302, 303, 307, 308].includes(res.status) && res.headers.has('location')) {
      await res.body?.cancel(); url = new URL(res.headers.get('location'), url); continue
    }
    if (res.status !== 200 || !res.body || Number(res.headers.get('content-length')) > limit) {
      await res.body?.cancel(); throw new Error(`Cannot download ${url} (HTTP ${res.status}, expected a file within the size limit).`)
    }
    let size = 0
    const chunks = []
    for await (const chunk of res.body) {
      signal.throwIfAborted(); size += chunk.length
      if (size > limit) throw new Error(`Download exceeds the size limit: ${url}`)
      chunks.push(chunk)
    }
    const header = res.headers.get('content-type') || ''
    return { url: url.href, bytes: Buffer.concat(chunks), type: header.split(';')[0].trim().toLowerCase(), charset: /;\s*charset\s*=\s*["']?([^;\s"']+)/i.exec(header)?.[1] || 'utf-8' }
  }
  throw new Error(`Too many redirects: ${input}`)
}

function completePng(bytes) {
  if (bytes.length < 45 || bytes.toString('hex', 0, 8) !== '89504e470d0a1a0a' || bytes.readUInt32BE(8) !== 13 || bytes.toString('ascii', 12, 16) !== 'IHDR') return false
  let data = false
  for (let i = 8; i + 12 <= bytes.length;) {
    const size = bytes.readUInt32BE(i), kind = bytes.toString('ascii', i + 4, i + 8)
    i += 12 + size
    if (kind === 'IDAT' && size) data = true
    if (kind === 'IEND') return data && size === 0 && i === bytes.length
  }
  return false
}
function checkMedia({ path }, { bytes, type }) {
  const ext = path.split('.').pop().replace('jpg', 'jpeg')
  const head = bytes.subarray(0, 12).toString('latin1')
  const looksComplete = {
    png: () => completePng(bytes), jpeg: () => head.startsWith('\xff\xd8\xff') && bytes.includes(Buffer.from([255, 218])) && bytes.subarray(-2).toString('hex') === 'ffd9',
    gif: () => /^GIF8[79]a/.test(head) && bytes.length > 24 && bytes.includes(0x2c, 13) && bytes.at(-1) === 0x3b,
    webp: () => head.startsWith('RIFF') && head.endsWith('WEBP') && bytes.length >= 30 && bytes.readUInt32LE(4) === bytes.length - 8 && ['VP8 ', 'VP8L', 'VP8X'].includes(bytes.toString('ascii', 12, 16)),
    pdf: () => head.startsWith('%PDF-') && /%%EOF\s*$/.test(bytes.subarray(-1024).toString('latin1')),
  }
  if (!looksComplete[ext]?.() || (type && !['application/octet-stream', ext === 'pdf' ? 'application/pdf' : `image/${ext}`].includes(type))) throw new Error(`Download is not the expected complete ${ext} file: ${path}`)
}

function sameUpload(u, planned) {
  const identity = raw => originalUpload(raw)?.replace('https://makingthematrix.files.wordpress.com/', 'https://makingthematrix.wordpress.com/wp-content/uploads/')
  return !u.search && !u.hash && identity(u) === identity(planned)
}

function directory(parent, name, create) {
  const path = join(parent, name)
  const matches = readdirSync(parent).filter(n => n.toLowerCase() === name)
  if (matches.some(n => n !== name)) throw new Error(`Expected exact directory spelling: ${path}`)
  if (!matches.length && !create) return null
  if (!matches.length) create(path)
  if (!lstatSync(path).isDirectory()) throw new Error(`Expected a real directory, not a link: ${path}`)
  return path
}

function conflicts(root, p, ownsLock = false) {
  const issues = []
  try {
    const posts = directory(root, '_posts')
    if (!posts) throw new Error('Missing _posts directory.')
    for (const name of readdirSync(posts)) {
      if (!ownsLock && name.toLowerCase() === `.post-new-${p.slug}`) issues.push(`Another or interrupted draft creation owns ${p.slug}.`)
      if (postFilenameParts(name)?.slug === p.slug) issues.push(`Address already claimed by _posts/${name}`)
    }
  } catch (err) { issues.push(err.message) }
  try {
    const assets = directory(root, 'assets'), media = assets && directory(assets, 'posts')
    if (media && readdirSync(media).some(n => n.toLowerCase() === p.slug)) issues.push(`Media destination exists: ${p.mediaDir}`)
  } catch (err) { issues.push(err.message) }
  return issues
}

export function installDraft(root, p, downloads, commit = linkSync) {
  const posts = join(root, '_posts'), lock = join(posts, `.post-new-${p.slug}`)
  const dirs = [], files = [], preserved = []
  function make(path) { mkdirSync(path); dirs.push({ path, stat: lstatSync(path) }) }
  function create(path, bytes) {
    const fd = openSync(path, 'wx+')
    const entry = { path, bytes, fd, stat: fstatSync(fd) }
    files.push(entry)
    try { writeFileSync(fd, bytes) } catch (error) { entry.bytes = bytes.subarray(0, fstatSync(fd).size); throw error }
  }
  function remove(entry) {
    const { path, stat, bytes } = entry
    const now = lstatSync(path, { throwIfNoEntry: false })
    if (!now) return
    if (now.dev !== stat.dev || now.ino !== stat.ino || (bytes ? !readFileSync(path).equals(bytes) : readdirSync(path).length)) { preserved.push(path); return }
    if (bytes) unlinkSync(path); else rmdirSync(path)
  }
  let committed = false, failure
  try {
    const issues = conflicts(root, p)
    if (issues.length) throw new Error(issues.join('; '))
    create(lock, Buffer.from(`---\nlayout: post\ntitle: ${JSON.stringify(p.title)}\npublished: false\n---\n\n${p.markdown}\n`))
    const lockedIssues = conflicts(root, p, true)
    if (lockedIssues.length) throw new Error(lockedIssues.join('; '))
    if (p.media.length) {
      const parent = directory(directory(root, 'assets', make), 'posts', make)
      make(join(parent, p.slug))
      for (const { path } of p.media) create(join(root, path), downloads.get(path))
    }
    commit(lock, join(posts, p.name)); committed = true
  } catch (error) { failure = error }
  for (const entry of [...files].reverse()) {
    try { if (!committed || entry.path === lock) remove(entry) } catch { preserved.push(entry.path) }
    finally { closeSync(entry.fd) }
  }
  if (!committed) for (const entry of dirs.reverse()) { try { remove(entry) } catch { preserved.push(entry.path) } }
  if (preserved.length) throw new Error(`${failure?.message ?? 'Import finished'}; preserved changed or non-empty paths: ${preserved.join(', ')}`, { cause: failure })
  if (failure) throw failure
}

export async function importPost(root, input, { apply = false, expect, request = fetch, print = console.log, signal = new AbortController().signal } = {}) {
  const { url } = postAddress(input)
  const source = await download(url, request, u => postAddress(u).url === url, 4 * MiB, signal)
  if (source.type !== 'text/html') throw new Error('Expected a WordPress HTML document.')
  const html = new TextDecoder(source.charset, { fatal: true }).decode(source.bytes)
  const p = planArticle(url, html, source.url)
  const id = createHash('sha256').update(JSON.stringify(p)).digest('hex')
  const blockers = [...p.blockers, ...conflicts(root, p)]
  if (p.media.length > 100) blockers.push('More than 100 uploads; import manually.')
  const lines = [`Title: ${p.title}`, `Draft: _posts/${p.name}`, `Address if published: ${p.route}`, `First: ${p.first}`, `Last: ${p.last}`, `Copy locally (${p.media.length}):`, ...p.media.map(m => `  ${m.url} → /${m.path}`), `Keep remote (${p.external.length}):`, ...p.external.map(h => `  ${h}`), ...p.warnings.map(w => `Review: ${w}`), ...blockers.map(b => `Blocked: ${b}`), `Preview ID: ${id}`]
  print(lines.map(cleanLine).join('\n'))
  if (!apply) { print('Preview only. Nothing was written.'); return { plan: p, blockers, id } }
  if (blockers.length) throw new Error('Cannot apply this import. Resolve the blockers or migrate manually.')
  if (expect && expect !== id) throw new Error('The article plan differs from the reviewed preview. Preview it again.')
  const downloads = new Map()
  let budget = 128 * MiB
  for (const item of p.media) {
    const result = await download(item.url, request, u => sameUpload(u, item.url), Math.min(32 * MiB, budget), signal)
    checkMedia(item, result); downloads.set(item.path, result.bytes); budget -= result.bytes.length
  }
  signal.throwIfAborted()
  installDraft(root, p, downloads)
  print(`Created unpublished draft: _posts/${p.name}`)
  return { plan: p, blockers, id }
}

if (import.meta.main) {
  const stop = new AbortController(), interrupt = () => stop.abort(new Error('Import interrupted.'))
  process.on('SIGINT', interrupt); process.on('SIGTERM', interrupt)
  try {
    const { values, positionals } = parseArgs({ allowPositionals: true, options: { apply: { type: 'boolean' }, expect: { type: 'string' }, help: { type: 'boolean' } } })
    if (values.help) console.log(usage)
    else {
      if (positionals.length !== 1 || (values.expect !== undefined && (!values.apply || !/^[0-9a-f]{64}$/.test(values.expect)))) throw new Error(usage)
      await importPost(import.meta.dirname, positionals[0], { ...values, signal: stop.signal })
    }
  } catch (err) { console.error(cleanLine(err.message)); process.exitCode = 1 }
  finally { process.off('SIGINT', interrupt); process.off('SIGTERM', interrupt) }
}
