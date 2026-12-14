import { chromium } from 'playwright-core'

const posts = [
  '/blog/taufer-und-migration/',
  '/blog/maculer-tricher-trahir-21/',
  '/blog/ci-tchorzliwi-francuzi-ktorzy-podbili-anglie/',
  '/blog/culottes-pantalon-40/',
  '/blog/fleur-de-lis/',
  '/blog/dauphin-nageoire-53/',
  '/blog/frisotter-bambocher-inebranlablement-31/',
]

const browser = await chromium.launch({ executablePath: process.env.VISUAL_CHROME_PATH })
for (const route of posts) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  await page.goto('http://localhost:3000' + route, { waitUntil: 'load' })
  const info = await page.evaluate(() => {
    const el = document.querySelector('.guide-body img[src$="/80blogow.png"]')
    if (!el) return null
    const link = el.closest('a')
    const r = el.getBoundingClientRect()
    const body = document.querySelector('.guide-body').getBoundingClientRect()
    const paragraph = el.closest('p')
    return {
      renderedWidth: Math.round(r.width),
      naturalWidth: el.naturalWidth,
      alt: el.alt,
      linkHref: link?.getAttribute('href'),
      linkTarget: link?.getAttribute('target'),
      linkRel: link?.getAttribute('rel'),
      centered: Math.abs((r.left - body.left) - (body.right - r.right)) <= 3,
      paragraphChildren: paragraph ? [...paragraph.childNodes].map(n => n.nodeType === 3 ? 'text' : n.nodeName).join(',') : null,
    }
  })
  console.log(route, JSON.stringify(info))
  await page.close()
}
await browser.close()
