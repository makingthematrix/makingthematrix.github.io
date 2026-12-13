import { spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { cpSync, mkdirSync, mkdtempDisposableSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { parseArgs } from 'node:util'
import httpServer from 'http-server'
import { chromium } from 'playwright-core'
import { inspectPosts } from './post-inputs.mjs'
import { copyNuxtProject } from './site-fixture.mjs'

const root = import.meta.dirname
const widths = [360, 1280]
const height = 800
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')

export function reserveSet(parent, name) {
  if (name !== undefined && !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(name)) throw new Error('Use 1–64 letters, digits, hyphens or underscores for --set, starting with a letter or digit.')
  mkdirSync(parent, { recursive: true })
  if (name === undefined) return mkdtempSync(join(parent, 'capture-'))
  const path = join(parent, name)
  try { mkdirSync(path) } catch (err) {
    if (err.code === 'EEXIST') throw new Error(`Capture set already exists: ${path}. Choose a new --set name; nothing was overwritten.`, { cause: err })
    throw err
  }
  return path
}

export async function openBrowser(options = {}) {
  const executablePath = process.env.VISUAL_CHROME_PATH
  try { return await chromium.launch({ ...options, ...(executablePath ? { executablePath } : { channel: 'chrome' }) }) } catch (err) {
    throw new Error(`Cannot start Chrome. Install Google Chrome or set VISUAL_CHROME_PATH to a Chromium executable.\n${err.message}`, { cause: err })
  }
}

export async function capture(browser, origin, out, name, path, width, layout) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, locale: 'en-US', timezoneId: 'UTC', colorScheme: 'light', reducedMotion: 'reduce', serviceWorkers: 'block' })
  const issues = new Set()
  const file = `${name}-${width}.png`
  try {
    await page.route(/^https?:/, route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
    const resource = req => ['document', 'stylesheet', 'image', 'font', 'script'].includes(req.resourceType())
    page.on('requestfailed', req => { if (resource(req)) issues.add(`Failed ${req.resourceType()}: ${req.url()}`) })
    page.on('response', res => { if (resource(res.request()) && res.status() >= 400) issues.add(`HTTP ${res.status()}: ${new URL(res.url()).pathname}`) })
    const response = await page.goto(origin + path, { waitUntil: 'load', timeout: 30000 })
    if (response?.status() !== 200 || page.url() !== origin + path) throw new Error(`Expected ${path}, got ${page.url()} (HTTP ${response?.status()})`)
    await page.evaluate(() => document.fonts.ready.then(() => true))
    if (!await page.locator('main h1, main .intro').first().isVisible()) issues.add('No visible main heading or introduction')
    if (layout && !await page.locator(`main [data-layout="${layout}"]`).isVisible()) issues.add(`Expected the ${layout} homepage`)
    const dimensions = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, content: document.documentElement.scrollWidth }))
    if (dimensions.content > dimensions.viewport) issues.add(`Horizontal overflow: ${dimensions.content}px of content in ${dimensions.viewport}px`)
    await page.screenshot({ path: join(out, file), fullPage: true, animations: 'disabled', timeout: 30000 })
    return { path, width, file, issues: [...issues] }
  } catch (err) { throw new Error(`${name} (${path}, ${width}px): ${err.message}`, { cause: err }) }
  finally { await page.close() }
}

function gallery(out, entries, version, note) {
  const figures = entries.map(({ path, width, file, issues }) => `<figure><figcaption>${escape(file)} · ${escape(path)} at ${width}px</figcaption>${issues.map(issue => `<p>${escape(issue)}</p>`).join('')}<img alt="${escape(file)}" src="data:image/png;base64,${readFileSync(join(out, file)).toString('base64')}"></figure>`)
  writeFileSync(join(out, 'index.html'), `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Visual check: ${escape(basename(out))}</title><style>body{font:16px system-ui;max-width:1500px;margin:2rem auto;padding:0 1rem}main{display:grid;grid-template-columns:minmax(0,360fr) minmax(0,1280fr);gap:1rem}figure{margin:0}figcaption{padding:.5rem 0}img{width:100%;border:1px solid #aaa;box-sizing:border-box}figure p{color:#921717}@media(max-width:700px){main{grid-template-columns:1fr}}</style><h1>Visual check: ${escape(basename(out))}</h1><p>Chrome ${escape(version)} · ${escape(process.platform)} · ${widths.join(' / ')} × ${height} CSS pixels · full page · scale 1</p>${note ? `<p>${escape(note)}</p>` : ''}<main>${figures.join('\n')}</main></html>`)
}

async function run() {
  const { values } = parseArgs({ options: { set: { type: 'string' }, 'all-layouts': { type: 'boolean' }, help: { type: 'boolean' } } })
  if (values.help) { console.log('npm run visual:check -- [--set before] [--all-layouts]\nOutputs: .thinkrail/context/visual-check/<set>/ (existing sets are never replaced).'); return }
  const out = reserveSet(join(root, '.thinkrail/context/visual-check'), values.set)
  console.log(`Capture set: ${out}`)
  using project = mkdtempDisposableSync(join(tmpdir(), 'site-visual-'))
  const dir = project.path
  copyNuxtProject(dir)
  for (const path of ['content', '_posts', 'signals3', 'fxcalculator', '.well-known']) cpSync(join(root, path), join(dir, path), { recursive: true })
  const article = [...inspectPosts(dir)].filter(p => p.status === 'selected').sort((a, b) => b.date.localeCompare(a.date) || a.route.localeCompare(b.route))[0]?.route
  const note = article ? '' : 'No published articles: article capture skipped.'
  if (note) console.log(note)
  const entries = []
  const browser = await openBrowser()
  try {
    for (const layout of values['all-layouts'] ? ['docs', 'landing', 'portfolio', 'saas', 'docus'] : ['docs']) {
      const build = spawnSync(process.execPath, [join(dir, 'node_modules/nuxt/bin/nuxt.mjs'), 'generate'], { cwd: dir, timeout: 120000, encoding: 'utf8', env: { ...process.env, HOME_LAYOUT: layout, NUXT_TELEMETRY_DISABLED: '1' } })
      if (build.error || build.status !== 0) throw new Error(`${layout} build failed: ${build.error?.message ?? build.stderr + build.stdout}`)
      const { server } = httpServer.createServer({ root: join(dir, '.output/public'), cache: -1, showDir: 'false' })
      server.listen(0, '127.0.0.1')
      await once(server, 'listening')
      try {
        const origin = `http://127.0.0.1:${server.address().port}`
        const routes = [[`home-${layout}`, '/']]
        if (layout === 'docs') {
          routes.push(['blog', '/blog/'], ['about', '/about/'])
          if (article) routes.push(['article', article])
        }
        for (const [name, path] of routes) for (const width of widths) {
          const entry = await capture(browser, origin, out, name, path, width, path === '/' ? layout : null)
          entries.push(entry)
          console.log(`${entry.file} ← ${path}${entry.issues.length ? `: ${entry.issues.join('; ')}` : ''}`)
        }
      } finally { await new Promise(resolve => { server.close(resolve); server.closeAllConnections() }) }
    }
    gallery(out, entries, browser.version(), note)
    console.log(`Open ${join(out, 'index.html')} to compare the ${entries.length} screenshots.`)
    if (entries.some(entry => entry.issues.length)) throw new Error('Layout or loading problems found; see the flagged screenshots.')
  } finally { await browser.close() }
}

if (import.meta.main) run().catch(err => { console.error(err.message); process.exitCode = 1 })
