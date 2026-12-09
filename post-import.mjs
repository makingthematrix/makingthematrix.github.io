import { createHash } from 'node:crypto'
import { closeSync, constants, copyFileSync, linkSync, lstatSync, mkdirSync, mkdtempDisposableSync, openSync, readdirSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { parseArgs } from 'node:util'
import { postFilenameParts } from './post-inputs.mjs'
import { originalUpload, planArticle, postAddress } from './wordpress-article.mjs'

const usage = 'Usage: npm run post:import -- <dated WordPress URL> [--apply] [--expect <preview ID>]'
const MiB = 1024 * 1024
const cleanLine = s => s.replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, ' ')

async function download(input, request, allowed, limit) {
  let url = new URL(input)
  const signal = AbortSignal.timeout(30000)
  for (let i = 0; i < 5; i++) {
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
      size += chunk.length
      if (size > limit) throw new Error(`Download exceeds the size limit: ${url}`)
      chunks.push(chunk)
    }
    return { bytes: Buffer.concat(chunks), type: res.headers.get('content-type')?.split(';')[0].trim().toLowerCase() }
  }
  throw new Error(`Too many redirects: ${input}`)
}

function checkMedia({ path }, { bytes, type }) {
  const ext = path.split('.').pop().replace('jpg', 'jpeg')
  const head = bytes.subarray(0, 12).toString('latin1')
  const magic = { png: head.startsWith('\x89PNG\r\n\x1a\n'), jpeg: head.startsWith('\xff\xd8\xff'), gif: /^GIF8[79]a/.test(head), webp: head.startsWith('RIFF') && head.endsWith('WEBP'), pdf: head.startsWith('%PDF-') }
  if (!magic[ext] || (type && !['application/octet-stream', ext === 'pdf' ? 'application/pdf' : `image/${ext}`].includes(type))) throw new Error(`Download is not the expected ${ext} file: ${path}`)
}

function directory(parent, name, create = false) {
  const path = join(parent, name)
  const matches = readdirSync(parent).filter(n => n.toLowerCase() === name)
  if (matches.some(n => n !== name)) throw new Error(`Expected exact directory spelling: ${path}`)
  if (!matches.length && !create) return null
  if (!matches.length) mkdirSync(path)
  if (!lstatSync(path).isDirectory()) throw new Error(`Expected a real directory, not a link: ${path}`)
  return path
}

function destinations(root, p, ownsLock = false) {
  const posts = directory(root, '_posts')
  if (!posts) throw new Error('Missing _posts directory.')
  const names = readdirSync(posts)
  if (!ownsLock && names.some(n => n.toLowerCase() === `.post-new-${p.slug}`)) throw new Error(`Another or interrupted draft creation owns ${p.slug}.`)
  const conflict = names.find(name => postFilenameParts(name)?.slug === p.slug)
  if (conflict) throw new Error(`Address already claimed by _posts/${conflict}`)
  const assets = directory(root, 'assets')
  const media = assets && directory(assets, 'posts')
  if (media && readdirSync(media).some(n => n.toLowerCase() === p.slug)) throw new Error(`Media destination exists: ${p.mediaDir}`)
  return posts
}

function install(root, p, temp) {
  const posts = destinations(root, p)
  const lock = join(posts, `.post-new-${p.slug}`)
  const fd = openSync(lock, 'wx')
  const installed = []
  let folder
  try {
    destinations(root, p, true)
    writeFileSync(fd, `---\nlayout: post\ntitle: ${JSON.stringify(p.title)}\npublished: false\n---\n\n${p.markdown}\n`)
    if (p.media.length) {
      const parent = directory(directory(root, 'assets', true), 'posts', true)
      const dest = join(parent, p.slug)
      mkdirSync(dest)
      folder = dest
      for (const { path } of p.media) {
        const target = join(root, path)
        copyFileSync(join(temp, basename(path)), target, constants.COPYFILE_EXCL)
        installed.push(target)
      }
    }
    linkSync(lock, join(posts, p.name))
  } catch (error) {
    for (const file of installed) unlinkSync(file)
    if (folder) rmdirSync(folder)
    throw error
  } finally { closeSync(fd); unlinkSync(lock) }
}

export async function importPost(root, input, { apply = false, expect, request = fetch, print = console.log } = {}) {
  const { url } = postAddress(input)
  const source = await download(url, request, u => postAddress(u).url === url, 4 * MiB)
  if (source.type !== 'text/html') throw new Error('Expected a WordPress HTML document.')
  const p = planArticle(url, source.bytes.toString('utf8'))
  const id = createHash('sha256').update(JSON.stringify(p)).digest('hex')
  const blockers = [...p.blockers]
  try { destinations(root, p) } catch (err) { blockers.push(err.message) }
  if (p.media.length > 100) blockers.push('More than 100 uploads; import manually.')
  const lines = [`Title: ${p.title}`, `Draft: _posts/${p.name}`, `Address if published: ${p.route}`, `First: ${p.first}`, `Last: ${p.last}`, `Copy locally (${p.media.length}):`, ...p.media.map(m => `  ${m.url} → /${m.path}`), `Keep remote (${p.external.length}):`, ...p.external.map(h => `  ${h}`), ...p.warnings.map(w => `Review: ${w}`), ...blockers.map(b => `Blocked: ${b}`), `Preview ID: ${id}`]
  print(lines.map(cleanLine).join('\n'))
  if (!apply) { print('Preview only. Nothing was written.'); return { plan: p, blockers, id } }
  if (blockers.length) throw new Error('Cannot apply this import. Resolve the blockers or migrate manually.')
  if (expect && expect !== id) throw new Error('The article plan differs from the reviewed preview. Preview it again.')
  using temp = mkdtempDisposableSync(join(tmpdir(), 'post-import-'))
  let budget = 128 * MiB
  for (const item of p.media) {
    const result = await download(item.url, request, u => !!originalUpload(u), Math.min(32 * MiB, budget))
    checkMedia(item, result)
    writeFileSync(join(temp.path, basename(item.path)), result.bytes, { flag: 'wx' })
    budget -= result.bytes.length
  }
  install(root, p, temp.path)
  print(`Created unpublished draft: _posts/${p.name}`)
  return { plan: p, blockers, id }
}

if (import.meta.main) {
  try {
    const { values, positionals } = parseArgs({ allowPositionals: true, options: { apply: { type: 'boolean' }, expect: { type: 'string' }, help: { type: 'boolean' } } })
    if (values.help) console.log(usage)
    else {
      if (positionals.length !== 1 || (values.expect !== undefined && (!values.apply || !/^[0-9a-f]{64}$/.test(values.expect)))) throw new Error(usage)
      await importPost(import.meta.dirname, positionals[0], values)
    }
  } catch (err) { console.error(cleanLine(err.message)); process.exitCode = 1 }
}
