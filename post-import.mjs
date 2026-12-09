import { createHash } from 'node:crypto'
import { parseArgs } from 'node:util'
import sniffEncoding from 'html-encoding-sniffer'
import { originalUpload, planArticle, postAddress, uploadKey } from './wordpress-article.mjs'
import { conflicts, installDraft } from './draft-install.mjs'
import { checkMedia } from './import-media.mjs'

export { installDraft }
const usage = 'Usage: npm run post:import -- <dated WordPress URL> [--tags <tag1,tag2,...>] [--language <language>] [--apply] [--expect <preview ID>]'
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
    return { url: url.href, bytes: Buffer.concat(chunks), type: header.split(';')[0].trim().toLowerCase(), charset: /;\s*charset\s*=\s*["']?([^;\s"']+)/i.exec(header)?.[1] }
  }
  throw new Error(`Too many redirects: ${input}`)
}

function importLabels(tags, language) {
  const labels = {}
  const valid = value => value.length > 0 && !/[\p{Cc}\u2028\u2029]/u.test(value)
  if (tags !== undefined) {
    const names = tags.split(',').map(tag => tag.trim())
    if (!names.every(valid)) throw new Error('--tags expects comma-separated, nonempty tag names on one line.')
    labels.tags = [...new Set(names)]
  }
  if (language !== undefined) {
    const name = language.trim()
    if (!valid(name) || name.includes(',')) throw new Error('--language expects a single, nonempty language name on one line.')
    labels.language = name
  }
  return labels
}

export async function importPost(root, input, { apply = false, expect, tags, language, request = fetch, print = console.log, signal = new AbortController().signal } = {}) {
  const labels = importLabels(tags, language)
  const { url } = postAddress(input)
  const source = await download(url, request, u => postAddress(u).url === url, 4 * MiB, signal)
  if (source.type !== 'text/html') throw new Error('Expected a WordPress HTML document.')
  const encoding = sniffEncoding(source.bytes, { transportLayerEncodingLabel: source.charset, defaultEncoding: 'UTF-8' })
  const html = new TextDecoder(encoding, { fatal: true }).decode(source.bytes)
  const p = { ...planArticle(url, html, source.url), ...labels }
  const id = createHash('sha256').update(JSON.stringify(p)).digest('hex')
  const blockers = [...p.blockers, ...conflicts(root, p)]
  if (p.media.length > 100) blockers.push('More than 100 uploads; import manually.')
  const lines = [`Title: ${p.title}`, `Draft: _posts/${p.name}`, ...Object.entries(labels).map(([key, value]) => `${key}: ${JSON.stringify(value)}`), `Address if published: ${p.route}`, `First: ${p.first}`, `Last: ${p.last}`, `Copy locally (${p.media.length}):`, ...p.media.map(m => `  ${m.url} → /${m.path}`), `Keep remote (${p.external.length}):`, ...p.external.map(h => `  ${h}`), ...p.warnings.map(w => `Review: ${w}`), ...blockers.map(b => `Blocked: ${b}`), `Preview ID: ${id}`]
  print(lines.map(cleanLine).join('\n'))
  if (!apply) { print('Preview only. Nothing was written.'); return { plan: p, blockers, id } }
  if (blockers.length) throw new Error('Cannot apply this import. Resolve the blockers or migrate manually.')
  if (expect && expect !== id) throw new Error('The article plan differs from the reviewed preview. Preview it again.')
  const downloads = new Map()
  let budget = 128 * MiB
  for (const item of p.media) {
    const result = await download(item.url, request, u => !u.search && !u.hash && uploadKey(originalUpload(u, { allowProxy: false })) === uploadKey(item.url), Math.min(32 * MiB, budget), signal)
    await checkMedia(item, result); downloads.set(item.path, result.bytes); budget -= result.bytes.length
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
    const { values, positionals, tokens } = parseArgs({ allowPositionals: true, tokens: true, options: {
      tags: { type: 'string' }, language: { type: 'string' }, apply: { type: 'boolean' }, expect: { type: 'string' }, help: { type: 'boolean' },
    } })
    if (values.help) console.log(usage)
    else {
      if (positionals.length !== 1 || (values.expect !== undefined && (!values.apply || !/^[0-9a-f]{64}$/.test(values.expect)))) throw new Error(usage)
      for (const name of ['tags', 'language']) {
        if (tokens.filter(t => t.kind === 'option' && t.name === name).length > 1) throw new Error(`Supply --${name} only once.`)
      }
      await importPost(import.meta.dirname, positionals[0], { ...values, signal: stop.signal })
    }
  } catch (err) { console.error(cleanLine(err.message)); process.exitCode = 1 }
  finally { process.off('SIGINT', interrupt); process.off('SIGTERM', interrupt) }
}
