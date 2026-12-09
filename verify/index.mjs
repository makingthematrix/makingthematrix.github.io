import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { get } from 'node:http'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { unescape } from 'node:querystring'
import httpServer from 'http-server'
import { anchorIds, attr, documentInfo, elements, htmlNodes, isLocal, text } from './html.mjs'
import { filesUnder, isSiteOutput, routeFor } from './files.mjs'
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

async function inspect(root, output, files, origin) {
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
        const file = !p || p.endsWith('/') ? `${p}index.html` : files.has(p) ? p : `${p}.html`
        if (!files.has(file)) throw new Error('no matching output file with this spelling')
        res.route = routeFor(file)
      }
      cache.set(path, res)
      return res
    }
    throw new Error('too many redirects')
  }

  async function checkLinks(route, doc) {
    const destinations = new Map()
    if (doc.invalidBase !== null) errors.add(`${route} → base href ${doc.invalidBase}: Invalid URL`)
    async function check(href, isNavigation) {
      try {
        const target = new URL(href, doc.base)
        if (!isLocal(target)) return
        const fragment = unescape(target.hash.slice(1).split(':~:')[0])
        const needsAnchor = fragment && fragment.toLowerCase() !== 'top'
        let resolvedRoute = route
        let anchors
        if (isNavigation && target.href.startsWith(`${doc.address.href}#`)) {
          if (needsAnchor) anchors = doc.anchors ??= anchorIds(doc.nodes)
        } else {
          const dest = await load(target.pathname + target.search)
          if (dest.status !== 200) throw new Error(`HTTP ${dest.status}`)
          resolvedRoute = dest.route
          if (needsAnchor && dest.body) anchors = dest.anchors ??= anchorIds(htmlNodes(dest.body.toString()))
        }
        if (anchors && !anchors.has(fragment)) throw new Error('missing HTML anchor')
        if (isNavigation) destinations.set(href, resolvedRoute)
      } catch (err) { errors.add(`${route} → ${href}: ${err.message}`) }
    }
    for (const href of doc.navigation) await check(href, true)
    for (const href of doc.resources) await check(href, false)
    return destinations
  }

  const routes = new Set(['/', '/blog/', '/about/', '/404.html'])
  for (const file of files) {
    if (file.endsWith('.html') && isSiteOutput(file)) routes.add(routeFor(file))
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

  async function checkNotFound(path) {
    const missing = await request(origin + path)
    if (missing.status !== 404) errors.add(`${path}: expected HTTP 404, got ${missing.status}`)
    if (!missing.body || !files.has('404.html') || !missing.body.equals(readFileSync(join(output, '404.html')))) errors.add(`${path}: did not serve the generated 404 page`)
    if (!missing.body) return
    const doc = documentInfo(htmlNodes(missing.body.toString()), path)
    const main = doc.nodes.find(n => n.tagName === 'main')
    const nav = doc.nodes.find(n => n.tagName === 'nav' && attr(n, 'aria-label') === 'Main')
    const footer = doc.nodes.find(n => n.tagName === 'footer')
    const destinations = await checkLinks(path, doc)
    const linksTo = (container, route) => container && elements(container).some(n => n.tagName === 'a' && destinations.get(attr(n, 'href')) === route)
    if (!main || !elements(main).some(n => n.tagName === 'h1' && text(n).trim() === 'Page not found') || !linksTo(main, '/')) errors.add(`${path}: 404 page must show Page not found and a link home`)
    if (!nav || !linksTo(footer, '/about/') || !doc.nodes.some(n => n.tagName === 'header')) errors.add(`${path}: 404 page is missing the shared navigation or footer`)
  }
  const missingPath = `/blog/missing-${randomUUID()}/`
  try { await checkNotFound(missingPath) } catch (err) { errors.add(`${missingPath}: ${err.message}`) }
  const articles = await verifyArticles(root, files, pages, errors, load)
  const copies = verifyCopies(root, output, files, errors)
  return { errors: [...errors].sort(), summary: `${pages.size} pages, ${cache.size} local request targets, ${articles} published article${articles === 1 ? '' : 's'}, ${copies} expected copied files` }
}

export async function verifySite(root) {
  const output = join(root, '.output/public')
  const files = filesUnder(output)
  const { server } = httpServer.createServer({ root: output, showDir: 'false', cache: -1 })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    return await inspect(root, output, files, `http://127.0.0.1:${server.address().port}`)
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
