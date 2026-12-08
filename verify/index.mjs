import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import httpServer from 'http-server'
import { documentInfo, isLocal } from './html.mjs'
import { filesUnder, routeFor } from './files.mjs'

async function inspect(output, files, origin) {
  const errors = new Set()
  const cache = new Map()
  const pages = new Map()

  async function load(path) {
    if (cache.has(path)) return cache.get(path)
    let url = new URL(origin + path)
    for (let i = 0; i < 6; i++) {
      const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(10000) })
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        await response.body?.cancel()
        url = new URL(response.headers.get('location'), url)
        if (url.origin !== origin) throw new Error('redirect leaves the local server')
        continue
      }
      const result = { status: response.status }
      if (response.ok && response.headers.get('content-type')?.startsWith('text/html')) result.doc = documentInfo(await response.text(), url.pathname)
      else await response.body?.cancel()
      if (response.ok) {
        const p = decodeURIComponent(url.pathname).slice(1)
        const exact = p === '' || p.endsWith('/') ? files.has(`${p}index.html`) : files.has(p) || files.has(`${p}.html`)
        if (!exact) throw new Error('no matching output file with this spelling')
      }
      cache.set(path, result)
      return result
    }
    throw new Error('too many redirects')
  }

  const routes = new Set(['/', '/blog/', '/about/', '/404.html'])
  for (const file of files) {
    if (file.endsWith('.html') && !/^(signals3|fxcalculator|\.well-known|_nuxt)\//.test(file)) routes.add(routeFor(file))
  }
  for (const route of [...routes].sort()) {
    try {
      const { status, doc } = await load(route)
      if (status !== 200 || !doc) throw new Error(`expected an HTML page, got HTTP ${status}`)
      pages.set(route, doc)
      for (const href of doc.links) {
        try {
          const target = new URL(href, doc.base)
          if (!isLocal(target)) continue
          const { status, doc: dest } = await load(target.pathname + target.search)
          if (status !== 200) throw new Error(`HTTP ${status}`)
          const fragment = decodeURIComponent(target.hash.slice(1).split(':~:')[0])
          if (fragment && dest && fragment.toLowerCase() !== 'top' && !dest.anchors.has(fragment)) throw new Error('missing HTML anchor')
        } catch (err) { errors.add(`${route} → ${href}: ${err.message}`) }
      }
    } catch (err) { errors.add(`${route}: ${err.message}`) }
  }

  const missing = await fetch(`${origin}/missing-${randomUUID()}.html`, { redirect: 'manual', signal: AbortSignal.timeout(10000) })
  const body = Buffer.from(await missing.arrayBuffer())
  if (missing.status !== 404) errors.add(`Unknown address: expected HTTP 404, got ${missing.status}`)
  else if (files.has('404.html') && !body.equals(readFileSync(join(output, '404.html')))) errors.add('Unknown address did not serve the generated 404 page')
  return { errors, pages, targets: cache.size }
}

export async function verifySite(root) {
  const output = join(root, '.output/public')
  const files = filesUnder(output)
  const { server } = httpServer.createServer({ root: output, showDir: 'false', cache: -1 })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    const result = await inspect(output, files, `http://127.0.0.1:${server.address().port}`)
    return { errors: [...result.errors].sort(), summary: `${result.pages.size} pages, ${result.targets} local request targets` }
  } finally {
    await new Promise(resolve => { server.close(resolve); server.closeAllConnections() })
  }
}

if (import.meta.main) {
  try {
    const { errors, summary } = await verifySite(process.cwd())
    for (const message of errors) console.error(`ERROR  ${message}`)
    console.log(`Site verification: ${summary}; ${errors.length} errors.`)
    if (errors.length) process.exitCode = 1
  } catch (err) {
    console.error(`Site verification failed: ${err.message}`)
    process.exitCode = 1
  }
}
