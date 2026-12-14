import { once } from 'node:events'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import httpServer from 'http-server'
import { openBrowser } from '../../../visual-check.mjs'

const here = import.meta.dirname
const root = join(here, '..', '..', '..')

const { server } = httpServer.createServer({ root: join(root, '.output/public'), cache: -1, showDir: 'false' })
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const origin = `http://127.0.0.1:${server.address().port}`
const browser = await openBrowser()
const out = join(here, 'glossary-shots')
mkdirSync(out, { recursive: true })
try {
  for (const route of ['/blog/indeks/', '/blog/indeks-lacinski/']) {
    for (const width of [1280, 360]) {
      const page = await browser.newPage({ viewport: { width, height: 900 }, serviceWorkers: 'block' })
      await page.route(/^https?:/, r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort())
      await page.goto(origin + route, { waitUntil: 'load' })
      const metrics = await page.evaluate(() => {
        const doc = document.documentElement
        const table = document.querySelector('table')
        return {
          overflow: doc.scrollWidth - doc.clientWidth,
          columns: table ? table.querySelectorAll('thead th').length : 0,
          cells: table ? table.querySelectorAll('tbody td').length : 0,
          letters: table ? [...table.querySelectorAll('strong')].map(s => s.textContent).join('') : '',
        }
      })
      const name = `${route.split('/')[2]}-${width}.png`
      await page.screenshot({ path: join(out, name), fullPage: true })
      console.log(`${route} @${width}px: overflow ${metrics.overflow}px, columns ${metrics.columns}, cells ${metrics.cells}, letters ${metrics.letters}`)
      await page.close()
    }
  }
} finally {
  await browser.close()
  await new Promise(resolve => { server.close(resolve); server.closeAllConnections() })
}
console.log('screenshots in', out)
