import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, mkdtempDisposableSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { deflateSync } from 'node:zlib'
import test from 'node:test'
import httpServer from 'http-server'
import { populateSiteFixture } from './site-fixture.mjs'
import { postAuthor } from './post-inputs.mjs'
import { openBrowser } from './visual-check.mjs'

const widths = [1280, 681, 360]
const desktop = width => width > 680

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let bit = 0; bit < 8; bit++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

function pngChunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  let c = 0xffffffff
  for (const byte of body) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8)
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE((c ^ 0xffffffff) >>> 0)
  return Buffer.concat([length, body, crc])
}

function solidPng(width, height, [red, green, blue]) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 2
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3)])
  for (let x = 0; x < width; x++) {
    row[1 + x * 3] = red
    row[2 + x * 3] = green
    row[3 + x * 3] = blue
  }
  const pixels = Buffer.concat(Array.from({ length: height }, () => row))
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(pixels)),
    pngChunk('IEND', Buffer.alloc(0)),
  ])
}

const post = (name, title, body) => {
  const stem = name.replace(/\.md$/, '')
  return `---\nid: "${stem}"\ndate: "${stem.slice(0, 10)}"\nauthor: "${postAuthor}"\ntitle: ${title}\npublished: true\n---\n\n${body}\n`
}
const filler = count => Array.from({ length: count }, (_, index) =>
  `Paragraph ${index + 1}. This body is long enough on purpose: it has to run past the bottom of the site directory so that later lines sit below it at the full width of the page.`).join('\n\n')

test('the field-guide pages keep their documented geometry', async t => {
  using fixture = mkdtempDisposableSync(join(tmpdir(), 'site-layout-'))
  populateSiteFixture(fixture.path)
  writeFileSync(join(fixture.path, '_posts/2026-02-01-text-led.md'), post('2026-02-01-text-led.md', 'Text led', filler(8)))
  writeFileSync(join(fixture.path, '_posts/2026-02-08-chapters-led.md'),
    post('2026-02-08-chapters-led.md', 'Chapters led', `## Alpha\n\n${filler(2)}\n\n### Alpha sub\n\n${filler(1)}\n\n## Beta\n\n${filler(6)}`))
  writeFileSync(join(fixture.path, '_posts/2026-02-09-letters-led.md'),
    post('2026-02-09-letters-led.md', 'Letters led', `## A\n\n${filler(1)}\n\n## B\n\n${filler(1)}\n\n## C\n\n${filler(6)}`))
  writeFileSync(join(fixture.path, '_posts/2026-02-10-long-titled.md'),
    post('2026-02-10-long-titled.md', 'Long titled', `## Krótka\n\n${filler(1)}\n\n## Datowanie metodą badania racemizacji aminokwasów w zębach zwierząt\n\n${filler(1)}\n\n## AAAABBBBCCCCDDDDEEEEFFFFGGGGHHHHIIIIJJJJKKKKLLLLMMMMNNNN\n\n${filler(6)}`))
  mkdirSync(join(fixture.path, 'assets/posts/image-led'), { recursive: true })
  writeFileSync(join(fixture.path, 'assets/posts/image-led/cover.png'), solidPng(1600, 1200, [110, 82, 48]))
  writeFileSync(join(fixture.path, '_posts/2026-02-02-image-led.md'),
    post('2026-02-02-image-led.md', 'Image led', `![A wide illustration that must sit beside the site directory.](/assets/posts/image-led/cover.png)\n\n${filler(8)}`))
  mkdirSync(join(fixture.path, 'assets/posts/mid-led'), { recursive: true })
  writeFileSync(join(fixture.path, 'assets/posts/mid-led/wide.png'), solidPng(1600, 1200, [46, 82, 110]))
  writeFileSync(join(fixture.path, 'assets/posts/mid-led/small.png'), solidPng(240, 180, [82, 48, 110]))
  writeFileSync(join(fixture.path, '_posts/2026-02-06-mid-led.md'),
    post('2026-02-06-mid-led.md', 'Mid led', `${filler(4)}\n\n![A wide mid-article illustration that must sit below the site directory.](/assets/posts/mid-led/wide.png)\n\n${filler(2)}\n\n![A small mid-article illustration that must sit below the site directory.](/assets/posts/mid-led/small.png)\n\n${filler(2)}`))
  writeFileSync(join(fixture.path, '_posts/2026-02-07-table-led.md'),
    post('2026-02-07-table-led.md', 'Table led', `| alpha | beta | gamma |\n| --- | --- | --- |\n| one | two | three |\n| four | five | six |\n\n${filler(2)}`))
  writeFileSync(join(fixture.path, 'content/pages/Pozegnanie-Slonca-Ksiazka.md'),
    '---\nlayout: page\nid: "Pozegnanie-Slonca-Ksiazka"\ntitle: "Book page"\ndate: "2026-02-06"\nauthor: "maciej-gorywoda"\npublished: true\n---\n\nBook page introduction paragraph.\n\n![A small illustration on a static page.](/assets/posts/mid-led/small.png)\n')
  for (let extra = 3; extra <= 5; extra++) {
    writeFileSync(join(fixture.path, `_posts/2026-02-${String(extra).padStart(2, '0')}-extra-${extra}.md`),
      post(`2026-02-${String(extra).padStart(2, '0')}-extra-${extra}.md`, `Extra ${extra}`, 'A short published post that lengthens the blog listing so its grid rows are not stretched by the spanning directory.'))
  }
  execFileSync(process.execPath, [join(fixture.path, 'node_modules/nuxt/bin/nuxt.mjs'), 'build', '--preset', 'github_pages'],
    { cwd: fixture.path, env: { ...process.env, HOME_LAYOUT: 'docs', NUXT_TELEMETRY_DISABLED: '1' }, timeout: 90000, stdio: 'pipe' })
  const { server } = httpServer.createServer({ root: join(fixture.path, '.output/public'), cache: 0, showDir: 'false' })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const origin = `http://127.0.0.1:${server.address().port}`
  try {
    const browser = await openBrowser()
    const routes = new Map([['home', '/'], ['about', '/about/'], ['blog', '/blog/'], ['book', '/Pozegnanie-Slonca-Ksiazka'], ['text', '/blog/text-led/'], ['image', '/blog/image-led/'], ['mid', '/blog/mid-led/'], ['table', '/blog/table-led/'], ['chapters', '/blog/chapters-led/'], ['letters', '/blog/letters-led/'], ['long', '/blog/long-titled/']])
    const pageBox = (page, sel) => page.evaluate(s => {
      const el = document.querySelector(s)
      if (!el) return null
      const r = el.getBoundingClientRect()
      return { left: r.left + window.scrollX, top: r.top + window.scrollY, right: r.right + window.scrollX, bottom: r.bottom + window.scrollY, width: r.width }
    }, sel)
    async function measure(width, path) {
      const context = await browser.newContext({ viewport: { width, height: 800 }, deviceScaleFactor: 1, serviceWorkers: 'block' })
      await context.route(/^https?:/, route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
      try {
        const page = await context.newPage()
        const response = await page.goto(origin + path, { waitUntil: 'load', timeout: 30000 })
        assert.equal(response?.status(), 200, `${path} at ${width}px did not load`)
        await page.evaluate(() => document.fonts.ready.then(() => true))
        return await page.evaluate(() => {
          const guide = document.querySelector('.field-guide')
          if (!guide) throw new Error('No field-guide section')
          const notebook = guide.querySelector('.notebook')
          if (notebook) notebook.style.transform = 'none'
          const box = el => { if (!el) return null; const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height } }
          // Range rects miss media nested in an inline link, so measure the media boxes too.
          const lines = el => { const range = document.createRange(); range.selectNodeContents(el); const rects = [...range.getClientRects()].map(r => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom })); for (const media of el.querySelectorAll('img, video, iframe')) { const r = media.getBoundingClientRect(); rects.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom }) } return rects }
          const style = document.defaultView.getComputedStyle(guide)
          const frame = guide.getBoundingClientRect()
          const paddingLeft = parseFloat(style.paddingLeft)
          const paddingRight = parseFloat(style.paddingRight)
          return {
            viewport: document.documentElement.clientWidth,
            scroll: document.documentElement.scrollWidth,
            rem: parseFloat(document.defaultView.getComputedStyle(document.documentElement).fontSize),
            content: { left: frame.left + paddingLeft, right: frame.right - paddingRight, width: guide.clientWidth - paddingLeft - paddingRight },
            lead: box(guide.querySelector('.guide-lead')),
            intro: box(guide.querySelector('.guide-lead .intro')),
            body: box(guide.querySelector('.guide-body')),
            notebook: box(notebook),
            chapters: box(guide.querySelector('details.chapters')),
            heading: box(guide.querySelector('h1')),
            image: box(guide.querySelector('.guide-body img')),
            images: [...guide.querySelectorAll('.guide-body img')].map(box),
            tableCells: (() => {
              const cells = [...guide.querySelectorAll('.guide-body tbody tr:first-child td')]
              if (cells.length !== 3) return null
              return cells.map(cell => {
                const rect = cell.getBoundingClientRect()
                const padding = parseFloat(document.defaultView.getComputedStyle(cell).paddingLeft)
                return { left: rect.left, right: rect.right, contentLeft: rect.left + padding }
              })
            })(),
            lines: [...guide.querySelectorAll('.guide-body p')].map(lines),
          }
        })
      } finally { await context.close() }
    }
    try {
      const pages = new Map()
      for (const [name, path] of routes) {
        pages.set(name, new Map())
        for (const width of widths) pages.get(name).set(width, await measure(width, path))
      }

      await t.test('no page scrolls sideways at any width', () => {
        for (const [name, byWidth] of pages) for (const [width, g] of byWidth) {
          assert.ok(g.scroll <= g.viewport + 1, `${name} at ${width}px: ${g.scroll}px of content in ${g.viewport}px`)
        }
      })

      await t.test('the heading stays beside the directory on the home and About pages', () => {
        for (const name of ['home', 'about']) for (const width of widths) {
          const g = pages.get(name).get(width)
          if (desktop(width)) {
            assert.ok(g.notebook.left >= g.lead.right - 1, `${name} at ${width}px: the directory overlaps the heading`)
            assert.ok(g.notebook.left - g.lead.right <= g.content.width / 2, `${name} at ${width}px: the heading is not beside the directory`)
            assert.ok(g.lead.top < g.notebook.bottom - 1 && g.lead.bottom > g.notebook.top + 1, `${name} at ${width}px: the heading and the directory do not share a row`)
          } else {
            assert.ok(g.notebook.top >= g.lead.bottom - 2, `${name} at ${width}px: the directory is not stacked below the heading`)
          }
        }
      })

      await t.test('the blog index keeps the listing beside the directory and the two-rem gap', () => {
        for (const width of widths) {
          const g = pages.get('blog').get(width)
          if (desktop(width)) {
            const gap = g.body.top - g.intro.bottom
            assert.ok(Math.abs(gap - 2 * g.rem) <= 2, `blog at ${width}px: intro-to-listing gap is ${gap.toFixed(1)}px, expected ${2 * g.rem}px (the compensated intro margin)`)
            assert.ok(Math.abs(g.notebook.top - g.lead.top) <= 2, `blog at ${width}px: the directory top is not level with the heading top`)
            assert.ok(g.body.top > g.lead.bottom, `blog at ${width}px: the listing starts inside the heading row`)
            assert.ok(g.body.right <= g.notebook.left - 30, `blog at ${width}px: the listing runs under the directory`)
          } else {
            const gap = g.notebook.top - g.intro.bottom
            assert.ok(gap >= 2 * g.rem - 2, `blog at ${width}px: the directory crowds the intro (${gap.toFixed(1)}px, less than ${2 * g.rem}px)`)
            assert.ok(g.body.top >= g.notebook.bottom - 2, `blog at ${width}px: the listing is not stacked after the directory`)
          }
        }
      })

      await t.test('articles span the full width above a directory beside the body', () => {
        for (const name of ['text', 'image']) for (const width of widths) {
          const g = pages.get(name).get(width)
          assert.ok(Math.abs(g.lead.width - g.content.width) <= 2, `${name} at ${width}px: the title block is ${g.lead.width.toFixed(1)}px wide, not the full ${g.content.width.toFixed(1)}px`)
          assert.ok(Math.abs(g.body.top - g.lead.bottom - 2 * g.rem) <= 2.5, `${name} at ${width}px: title-to-body gap is ${(g.body.top - g.lead.bottom).toFixed(1)}px, not two rem`)
          if (desktop(width)) {
            assert.ok(Math.abs(g.notebook.top - g.body.top) <= 3, `${name} at ${width}px: the directory top is not level with the body top`)
            assert.ok(g.notebook.left >= g.lead.left + g.content.width * 0.6, `${name} at ${width}px: the directory is not on the right of the body`)
          } else {
            assert.ok(g.notebook.top >= g.body.bottom - 2, `${name} at ${width}px: the directory is not stacked after the body`)
          }
        }
      })

      await t.test('article text runs beside the directory and full width below it', () => {
        for (const name of ['text', 'image']) for (const width of [1280, 681]) {
          const g = pages.get(name).get(width)
          const lines = g.lines.flat()
          const beside = lines.filter(line => line.top < g.notebook.bottom - 1)
          const below = lines.filter(line => line.top > g.notebook.bottom - 1)
          assert.ok(beside.length > 0, `${name} at ${width}px: no text line beside the directory`)
          for (const line of beside) {
            assert.ok(line.right <= g.notebook.left - 30, `${name} at ${width}px: a line beside the directory reaches to ${line.right.toFixed(1)}px, under the directory left edge at ${g.notebook.left.toFixed(1)}px`)
          }
          assert.ok(below.length > 0, `${name} at ${width}px: the body never extends below the directory`)
          assert.ok(below.some(line => line.right >= g.notebook.left + 30), `${name} at ${width}px: no line below the directory reaches into its column, so the text is not full width there`)
        }
      })

      await t.test('an article opening with a picture lines it up beside the directory', () => {
        for (const width of [1280, 681]) {
          const g = pages.get('image').get(width)
          assert.ok(g.image, `image at ${width}px: no image rendered`)
          assert.ok(g.image.top < g.notebook.bottom, `image at ${width}px: the picture starts at ${g.image.top.toFixed(1)}px, below the directory bottom at ${g.notebook.bottom.toFixed(1)}px instead of beside it`)
          assert.ok(g.image.right <= g.notebook.left - 30, `image at ${width}px: the picture runs under the directory`)
          assert.ok(g.image.width > 200, `image at ${width}px: the picture rendered ${g.image.width.toFixed(1)}px wide`)
        }
        const g = pages.get('image').get(360)
        assert.ok(g.image, 'image on mobile: no image rendered')
        assert.ok(Math.abs(g.image.width - g.content.width) <= 2, `image on mobile: ${g.image.width.toFixed(1)}px wide, not the full ${g.content.width.toFixed(1)}px`)
        assert.ok(g.image.top > g.lead.bottom, 'image on mobile: the picture is not below the title')
      })

      await t.test('a standalone picture below the directory is centered in the body', () => {
        for (const width of [1280, 681]) {
          const g = pages.get('mid').get(width)
          const [wide, small] = g.images
          assert.ok(wide && small, `mid at ${width}px: expected two pictures, found ${g.images.filter(Boolean).length}`)
          for (const [name, image] of [['wide', wide], ['small', small]]) {
            assert.ok(image.top > g.notebook.bottom, `mid at ${width}px: the ${name} picture starts at ${image.top.toFixed(1)}px, still beside the directory bottom at ${g.notebook.bottom.toFixed(1)}px`)
            const leftGap = image.left - g.content.left
            const rightGap = g.content.right - image.right
            assert.ok(Math.abs(leftGap - rightGap) <= 2, `mid at ${width}px: the ${name} picture is off-center (left gap ${leftGap.toFixed(1)}px, right gap ${rightGap.toFixed(1)}px)`)
          }
          assert.ok(wide.width > 200 && wide.width < g.content.width - 100, `mid at ${width}px: the wide picture is ${wide.width.toFixed(1)}px wide, not capped to the width beside the directory`)
          assert.ok(Math.abs(small.width - 240) <= 1, `mid at ${width}px: the small picture rendered ${small.width.toFixed(1)}px wide, not its natural 240px`)
        }
        const g = pages.get('mid').get(360)
        const small = g.images[1]
        assert.ok(small, 'mid on mobile: no small picture rendered')
        assert.ok(Math.abs((small.left - g.content.left) - (g.content.right - small.right)) <= 2, `mid on mobile: the small picture is off-center (left gap ${(small.left - g.content.left).toFixed(1)}px, right gap ${(g.content.right - small.right).toFixed(1)}px)`)
      })

      await t.test('a standalone picture on a static page is centered in its column', () => {
        for (const width of [1280, 681]) {
          const g = pages.get('book').get(width)
          const image = g.images[0]
          assert.ok(image, `book at ${width}px: no picture rendered`)
          assert.ok(image.top > g.lead.bottom, `book at ${width}px: the picture starts at ${image.top.toFixed(1)}px, not below the heading at ${g.lead.bottom.toFixed(1)}px`)
          const leftGap = image.left - g.body.left
          const rightGap = g.body.right - image.right
          assert.ok(Math.abs(leftGap - rightGap) <= 2, `book at ${width}px: the picture is off-center (left gap ${leftGap.toFixed(1)}px, right gap ${rightGap.toFixed(1)}px)`)
        }
      })

      await t.test('table columns keep space between neighboring terms', () => {
        for (const width of [1280, 681]) {
          const g = pages.get('table').get(width)
          assert.ok(g.tableCells, `table at ${width}px: no three-column table rendered`)
          for (const [index, gap] of [g.tableCells[1].contentLeft - g.tableCells[0].right, g.tableCells[2].contentLeft - g.tableCells[1].right].entries()) {
            assert.ok(gap >= 12, `table at ${width}px: ${gap.toFixed(1)}px between the terms of columns ${index + 1} and ${index + 2}, expected at least 12px`)
          }
        }
      })
      await t.test('the chapter list folds above the field guide and sits at the top of the body on mobile', () => {
        for (const width of [1280, 681]) {
          const g = pages.get('chapters').get(width)
          assert.ok(g.chapters, `chapters at ${width}px: no chapter list rendered`)
          assert.ok(g.chapters.bottom <= g.notebook.top + 2, `chapters at ${width}px: the list ends at ${g.chapters.bottom.toFixed(1)}px, below the field guide top at ${g.notebook.top.toFixed(1)}px instead of above it`)
          assert.ok(g.chapters.width <= g.notebook.width + 2, `chapters at ${width}px: the list is ${g.chapters.width.toFixed(1)}px wide, wider than the field guide at ${g.notebook.width.toFixed(1)}px`)
          assert.ok(g.notebook.top - g.chapters.bottom >= 12, `chapters at ${width}px: only ${(g.notebook.top - g.chapters.bottom).toFixed(1)}px between the list and the field guide, expected at least 12px`)
          assert.ok(Math.abs((g.chapters.left - g.notebook.left) - (g.notebook.right - g.chapters.right)) <= 2, `chapters at ${width}px: the list is not centered over the field guide`)
        }
        const g = pages.get('chapters').get(360)
        assert.ok(g.chapters, 'chapters on mobile: no chapter list rendered')
        assert.ok(g.chapters.bottom <= g.body.top + 2, `chapters on mobile: the list ends at ${g.chapters.bottom.toFixed(1)}px, below the body top at ${g.body.top.toFixed(1)}px instead of above it`)
        assert.ok(g.body.top - g.chapters.bottom >= 12, `chapters on mobile: only ${(g.body.top - g.chapters.bottom).toFixed(1)}px between the list and the body, expected at least 12px`)
        assert.ok(g.notebook.top > g.body.bottom - 2, 'chapters on mobile: the field guide is not below the body')
      })

      await t.test('the chapter list unfolds over the field guide and folds back on click', async () => {
        const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, serviceWorkers: 'block' })
        try {
          const page = await context.newPage()
          await page.goto(origin + '/blog/chapters-led/', { waitUntil: 'load', timeout: 30000 })
          await page.evaluate(() => document.fonts.ready.then(() => true))
          await page.waitForFunction(() => document.querySelector('details.chapters')?.style.getPropertyValue('--entries-width'), null, { timeout: 30000 })
          await page.evaluate(() => { const n = document.querySelector('aside.notebook'); if (n) n.style.transform = 'none' })
          const box = sel => pageBox(page, sel)
          const folded = await box('details.chapters')
          const notebook = await box('aside.notebook')
          assert.ok(folded && folded.bottom <= notebook.top + 2, 'folded: the list is not above the field guide')
          assert.ok(notebook.top - folded.bottom >= 12, `folded: only ${(notebook.top - folded.bottom).toFixed(1)}px between the list and the field guide, expected at least 12px`)
          const style = await page.evaluate(() => {
            const d = window.getComputedStyle(document.querySelector('details.chapters'))
            const n = window.getComputedStyle(document.querySelector('aside.notebook'))
            const s = window.getComputedStyle(document.querySelector('details.chapters summary'))
            const p = window.getComputedStyle(document.querySelector('aside.notebook .spine'))
            return {
              border: d.borderTopWidth === n.borderTopWidth && d.borderTopColor === n.borderTopColor,
              radius: d.borderTopLeftRadius === n.borderTopLeftRadius,
              shadow: d.boxShadow === n.boxShadow,
              band: s.backgroundColor === p.backgroundColor && s.color === p.color && s.fontFamily === p.fontFamily,
            }
          })
          assert.ok(style.border && style.radius && style.shadow && style.band, `style: the chapter list does not match the field guide ${JSON.stringify(style)}`)
          const radius = await page.evaluate(() => 0.6 * parseFloat(window.getComputedStyle(document.documentElement).fontSize))
          await page.click('details.chapters summary')
          const nav = await box('details.chapters nav')
          assert.ok(nav, 'unfolded: no chapter entries rendered')
          assert.ok(nav.top >= folded.bottom - 3, `unfolded: the entries start at ${nav.top.toFixed(1)}px, above the folded line bottom at ${folded.bottom.toFixed(1)}px`)
          assert.ok(nav.bottom > notebook.top, 'unfolded: the entries do not overlay the field guide')
          assert.ok(nav.width <= notebook.width + 2, `unfolded: the entries are ${nav.width.toFixed(1)}px wide, wider than the field guide at ${notebook.width.toFixed(1)}px`)
          assert.ok(Math.abs((folded.width - nav.width) - 2 * radius) <= 2, `unfolded: folded ${folded.width.toFixed(1)}px vs entries ${nav.width.toFixed(1)}px, expected a difference of twice the corner radius (${(2 * radius).toFixed(1)}px)`)
          assert.ok(Math.abs((nav.left - folded.left) - radius) <= 2 && Math.abs((folded.right - nav.right) - radius) <= 2, `unfolded: the entries are not inset by the corner radius (${radius.toFixed(1)}px) on each side`)
          assert.equal(await page.evaluate(() => document.querySelectorAll('details.chapters nav a').length), 3)
          await page.click('details.chapters nav a[href="#beta"]')
          assert.equal(await page.evaluate(() => document.querySelector('details.chapters').open), false, 'click: the list did not fold back')
          assert.equal(await page.evaluate(() => window.location.hash), '#beta', 'click: the address did not move to the chapter')
          await page.click('details.chapters summary')
          await page.keyboard.press('Escape')
          assert.equal(await page.evaluate(() => document.querySelector('details.chapters').open), false, 'escape: the list did not fold back')
          await page.setViewportSize({ width: 360, height: 800 })
          await page.click('details.chapters summary')
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true, 'unfolded on mobile: the page scrolls sideways')
        } finally { await context.close() }
      })

      await t.test('the chapter list keeps one width when the entries are narrower than the CHAPTERS line', async () => {
        const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, serviceWorkers: 'block' })
        try {
          const page = await context.newPage()
          await page.goto(origin + '/blog/letters-led/', { waitUntil: 'load', timeout: 30000 })
          await page.evaluate(() => document.fonts.ready.then(() => true))
          await page.waitForFunction(() => document.querySelector('details.chapters')?.style.getPropertyValue('--entries-width'), null, { timeout: 30000 })
          await page.evaluate(() => { const n = document.querySelector('aside.notebook'); if (n) n.style.transform = 'none' })
          const box = sel => pageBox(page, sel)
          const folded = await box('details.chapters')
          const notebook = await box('aside.notebook')
          await page.click('details.chapters summary')
          const nav = await box('details.chapters nav')
          assert.ok(nav, 'narrow entries: no chapter entries rendered')
          const radius = await page.evaluate(() => 0.6 * parseFloat(window.getComputedStyle(document.documentElement).fontSize))
          assert.ok(Math.abs((folded.width - nav.width) - 2 * radius) <= 2, `narrow entries: folded ${folded.width.toFixed(1)}px vs entries ${nav.width.toFixed(1)}px, expected a difference of twice the corner radius (${(2 * radius).toFixed(1)}px)`)
          assert.ok(folded.width < notebook.width - 2, `narrow entries: the folded list spans ${folded.width.toFixed(1)}px, expected it to shrink below the field guide at ${notebook.width.toFixed(1)}px`)
        } finally { await context.close() }
      })

      await t.test('long chapter titles and unbreakable tokens wrap inside the dropdown instead of overflowing it', async () => {
        const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, serviceWorkers: 'block' })
        try {
          const page = await context.newPage()
          await page.goto(origin + '/blog/long-titled/', { waitUntil: 'load', timeout: 30000 })
          await page.evaluate(() => document.fonts.ready.then(() => true))
          await page.waitForFunction(() => document.querySelector('details.chapters')?.style.getPropertyValue('--entries-width'), null, { timeout: 30000 })
          await page.click('details.chapters summary')
          const entries = await page.evaluate(() => {
            const nav = document.querySelector('details.chapters nav').getBoundingClientRect()
            return [...document.querySelectorAll('details.chapters nav a')].map(a => {
              const r = a.getBoundingClientRect()
              return { left: r.left, right: r.right, height: r.height, navLeft: nav.left, navRight: nav.right }
            })
          })
          for (const entry of entries) {
            assert.ok(entry.left >= entry.navLeft - 1 && entry.right <= entry.navRight + 1, `long titles: an entry spans ${entry.left.toFixed(1)}..${entry.right.toFixed(1)}, outside the dropdown ${entry.navLeft.toFixed(1)}..${entry.navRight.toFixed(1)}`)
          }
          assert.ok(entries[1].height > entries[0].height + 10, `long titles: the long entry did not wrap (heights ${entries[0].height.toFixed(1)} vs ${entries[1].height.toFixed(1)})`)
          assert.ok(entries[2].height > entries[0].height + 10, `unbreakable token: the token entry did not wrap (heights ${entries[0].height.toFixed(1)} vs ${entries[2].height.toFixed(1)})`)
        } finally { await context.close() }
      })
    } finally { await browser.close() }
  } finally { await new Promise(resolve => { server.close(resolve); server.closeAllConnections() }) }
})
