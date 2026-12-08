import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { get } from 'node:http'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { unescape } from 'node:querystring'
import httpServer from 'http-server'
import { anchorIds, attr, documentInfo, elements, htmlNodes, isLocal, text } from './html.mjs'
import { filesUnder, routeFor } from './files.mjs'
import { verifyArticles, verifyCopies } from './publication.mjs'

async function request(url) {
  const response = await new Promise((resolve, reject) => {
    get(url, { agent: false, signal: AbortSignal.timeout(10000) }, resolve).on('error', reject)
  })
  const html = /^text\/html\b/i.test(response.headers['content-type'] ?? '')
  const chunks = []
  for await (const chunk of response) if (html) chunks.push(chunk)
  return { status: response.statusCode, location: response.headers.location, body: html ? Buffer.concat(chunks) : null }
}

async function inspect(output, files, origin) {
  const errors = new Set()
  const cache = new Map()
  const pages = new Map()

  async function load(path) {
    if (cache.has(path)) return cache.get(path)
    let url = new URL(origin + path)
    for (let i = 0; i < 6; i++) {
      const res = await request(url)
      if ([301, 302, 303, 307, 308].includes(res.status) && res.location) {
        url = new URL(res.location, url)
        if (url.origin !== origin) throw new Error('redirect leaves the local server')
        continue
      }
      if (res.status === 200) {
        const p = decodeURIComponent(url.pathname).slice(1)
        const exact = p === '' || p.endsWith('/') ? files.has(`${p}index.html`) : files.has(p) || files.has(`${p}.html`)
        if (!exact) throw new Error('no matching output file with this spelling')
      }
      cache.set(path, res)
      return res
    }
    throw new Error('too many redirects')
  }

  async function checkLinks(route, doc) {
    for (const href of doc.links) {
      try {
        const target = new URL(href, doc.base)
        if (!isLocal(target)) continue
        const dest = await load(target.pathname + target.search)
        if (dest.status !== 200) throw new Error(`HTTP ${dest.status}`)
        const fragment = unescape(target.hash.slice(1).split(':~:')[0])
        if (fragment && dest.body && fragment.toLowerCase() !== 'top') {
          dest.anchors ??= anchorIds(htmlNodes(dest.body.toString()))
          if (!dest.anchors.has(fragment)) throw new Error('missing HTML anchor')
        }
      } catch (err) { errors.add(`${route} → ${href}: ${err.message}`) }
    }
  }

  const routes = new Set(['/', '/blog/', '/about/', '/404.html'])
  for (const file of files) {
    if (file.endsWith('.html') && !/^(signals3|fxcalculator|\.well-known|_nuxt)\//.test(file)) routes.add(routeFor(file))
  }
  for (const route of [...routes].sort()) {
    try {
      const { status, body } = await load(route)
      if (status !== 200 || !body) throw new Error(`expected an HTML page, got HTTP ${status}`)
      const doc = documentInfo(htmlNodes(body.toString()), route)
      pages.set(route, doc)
      await checkLinks(route, doc)
    } catch (err) { errors.add(`${route}: ${err.message}`) }
  }

  for (const path of ['/signals3/', '/fxcalculator/privacyPolicy.html', '/.well-known/atproto-did']) {
    try {
      const { status } = await load(path)
      if (status !== 200) errors.add(`${path}: expected HTTP 200, got ${status}`)
    } catch (err) { errors.add(`${path}: ${err.message}`) }
  }

  const path = `/blog/missing-${randomUUID()}/`
  const missing = await request(origin + path)
  if (missing.status !== 404) errors.add(`Unknown address: expected HTTP 404, got ${missing.status}`)
  if (!missing.body || !files.has('404.html') || !missing.body.equals(readFileSync(join(output, '404.html')))) errors.add('Unknown address did not serve the generated 404 page')
  if (missing.body) {
    const doc = documentInfo(htmlNodes(missing.body.toString()), path)
    const main = doc.nodes.find(n => n.tagName === 'main')
    const nav = doc.nodes.find(n => n.tagName === 'nav' && attr(n, 'aria-label') === 'Main')
    const linksTo = (container, route) => container && elements(container).some(n => {
      if (n.tagName !== 'a' || !attr(n, 'href')) return false
      const url = new URL(attr(n, 'href'), doc.base)
      return isLocal(url) && url.pathname === route
    })
    if (!main || !elements(main).some(n => n.tagName === 'h1' && text(n).trim() === 'Page not found') || !linksTo(main, '/')) errors.add('404 page must show Page not found and a link home')
    if (!linksTo(nav, '/about/') || !doc.nodes.some(n => n.tagName === 'header') || !doc.nodes.some(n => n.tagName === 'footer')) errors.add('404 page is missing the shared navigation or footer')
    await checkLinks(path, doc)
  }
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
    const articles = verifyArticles(root, files, result.pages, result.errors)
    const copies = verifyCopies(root, output, files, result.errors)
    return { errors: [...result.errors].sort(), summary: `${result.pages.size} pages, ${result.targets} local request targets, ${articles} published article${articles === 1 ? '' : 's'}, ${copies} expected copied files` }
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
