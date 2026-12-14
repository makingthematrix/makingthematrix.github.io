import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempDisposableSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import httpServer from 'http-server'
import { populateSiteFixture } from './site-fixture.mjs'
import { openBrowser } from './visual-check.mjs'

const all = ['English writing', 'Polish writing', 'C++ & Scala notes', 'Legacy']
test('readers can share filtered views on a static blog', async t => {
  using fixture = mkdtempDisposableSync(join(tmpdir(), 'site-blog-filters-'))
  populateSiteFixture(fixture.path)
  writeFileSync(join(fixture.path, 'content/field-guide.md'), '- **[Jump to articles](/blog/)**\n  Browse the published list.\n')
  writeFileSync(join(fixture.path, 'content/field-guide-writing.md'), '---\ncategory: writing\n---\n1. **[Writing directory](/blog/?category=writing)**\n   A specialized guide for the writing category\n')
  writeFileSync(join(fixture.path, 'assets/avatars/cup-fixture_1200.jpg'), '<svg><!-- single-file avatar fixture --></svg>')
  writeFileSync(join(fixture.path, 'content/blog-variants.json'), JSON.stringify([
    { title: 'Blog', description: '[Jump to articles](#published-posts) or read [Legacy](/blog/legacy/).', avatar: 'avatar_<width>.png', name: 'makingthematrix', href: '/', default: true },
    { category: 'writing', title: 'Writing notes', description: 'Only the *writing*.', avatar: 'cup-fixture_1200.jpg', name: 'The writer', default: false },
  ]))
  const posts = join(fixture.path, '_posts')
  const fixtures = [
    ['both', all[0], 'category: writing\nlanguage: English'],
    ['polish', all[1], 'category: writing\nlanguage: Polski'],
    ['writing', all[2], 'category: "C++ & Scala"\nlanguage: English'],
    ['legacy', all[3], ''], ['draft', 'Private', 'category: hidden\nlanguage: Secret'],
  ]
  const paths = fixtures.map(([slug, title, fields], i) => {
    const path = join(posts, `2020-01-0${5 - i}-${slug}.md`)
    const date = `2020-01-0${5 - i}`
    writeFileSync(path, `---\nid: "${date}-${slug}"\ndate: "${date}"\nauthor: "maciej-gorywoda"\ntitle: ${title}\npublished: ${slug !== 'draft'}\n${fields}\n---\nArticle.`)
    return path
  })
  const build = () => execFileSync(process.execPath, [join(fixture.path, 'node_modules/nuxt/bin/nuxt.mjs'), 'build', '--preset', 'github_pages'], { cwd: fixture.path, env: { ...process.env, HOME_LAYOUT: 'docs', NUXT_TELEMETRY_DISABLED: '1' }, timeout: 90000, stdio: 'pipe' })
  build()
  const { server } = httpServer.createServer({ root: join(fixture.path, '.output/public'), cache: -1, showDir: 'false' })
  server.listen(0, '127.0.0.1'); await once(server, 'listening')
  t.after(() => server.close())
  const origin = `http://127.0.0.1:${server.address().port}`
  const browser = await openBrowser()
  t.after(() => browser.close())
  async function open(options = {}) {
    const page = await browser.newPage({ viewport: { width: 320, height: 800 }, serviceWorkers: 'block', ...options })
    await page.route(/^https?:/, route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
    return page
  }
  const base = `${origin}/blog/`
  const page = await open()
  const rows = p => p.locator('.posts a').allTextContents()
  async function expectRows(titles) {
    await page.getByRole('status').filter({ hasText: new RegExp(`^${titles.length} articles?$`) }).waitFor()
    for (const name of titles) await page.locator('.posts').getByRole('link', { name, exact: true }).waitFor()
    assert.deepEqual(await rows(page), titles)
  }
  const expectIcon = href => page.waitForFunction(value => globalThis.document.querySelector('link[rel="icon"]')?.getAttribute('href') === value, href)
  const expectHome = href => page.waitForFunction(value => globalThis.document.querySelector('header a.name')?.getAttribute('href') === value, href)
  const expectMeta = (key, value) => page.waitForFunction(([k, v]) => globalThis.document.querySelector(`meta[property="${k}"], meta[name="${k}"]`)?.getAttribute('content') === v, [key, value])
  const expectNoMeta = key => page.waitForFunction(k => !globalThis.document.querySelector(`meta[property="${k}"], meta[name="${k}"]`), key)
  const expectHeading = name => page.getByRole('heading', { level: 1, name, exact: true }).waitFor()

  await page.goto(base); await expectRows(all)
  await expectHeading('Blog')
  await page.getByRole('complementary', { name: 'Site directory' }).getByRole('link', { name: 'Jump to articles', exact: true }).waitFor()
  await expectIcon('/avatars/avatar_40.png')
  await expectHome('/')
  await expectMeta('og:title', 'Blog')
  await expectMeta('og:description', '[Jump to articles](#published-posts) or read [Legacy](/blog/legacy/).')
  await expectMeta('og:image', 'https://makingthematrix.github.io/avatars/avatar_1200.png')
  await expectMeta('og:image:width', '1200')
  await expectMeta('og:type', 'website')
  await expectMeta('twitter:card', 'summary')
  assert.equal(await page.getByRole('combobox').count(), 0)
  assert.equal(await page.getByRole('button', { name: 'Clear filters' }).count(), 0)

  const categoryView = `${base}?category=writing`
  await page.goto(categoryView); await expectRows([all[0], all[1]])
  await expectHeading('Writing notes')
  await page.getByRole('complementary', { name: 'Site directory' }).getByRole('link', { name: 'Writing directory', exact: true }).waitFor()
  await page.locator('header .name').getByText('The writer').waitFor()
  assert.equal(await page.locator('header .name picture').count(), 0)
  assert.match(await page.locator('header .name img').getAttribute('src'), /cup-fixture/)
  await expectIcon('/avatars/cup-fixture_1200.jpg')
  await expectHome('/blog/?category=writing')
  await expectMeta('og:title', 'Writing notes')
  await expectMeta('og:description', 'Only the *writing*.')
  await expectMeta('og:image', 'https://makingthematrix.github.io/avatars/cup-fixture_1200.jpg')
  await expectNoMeta('og:image:width')
  assert.match(await page.title(), /Writing notes/)

  await page.locator('.posts').getByRole('link', { name: all[0], exact: true }).click()
  await page.waitForURL(/\/blog\/both\/$/)
  await page.getByRole('heading', { level: 1, name: all[0], exact: true }).waitFor()
  await page.getByRole('complementary', { name: 'Site directory' }).getByRole('link', { name: 'Writing directory', exact: true }).waitFor()
  assert.match(await page.locator('header .name').textContent(), /The writer/)
  assert.match(await page.locator('header .name img').getAttribute('src'), /cup-fixture/)
  await expectIcon('/avatars/cup-fixture_1200.jpg')
  await expectHome('/blog/?category=writing')
  await expectMeta('og:title', all[0])
  await expectMeta('og:image', 'https://makingthematrix.github.io/avatars/cup-fixture_1200.jpg')
  await expectMeta('og:type', 'article')

  const shared = `${base}?category=${encodeURIComponent('C++ & Scala')}&language=English`
  await page.goto(shared); await expectRows([all[2]])
  await expectHeading('Blog')
  await expectIcon('/avatars/avatar_40.png')
  await expectHome('/')
  await page.goto(categoryView); await expectRows([all[0], all[1]])
  await page.goto(shared); await expectRows([all[2]])
  await page.goBack(); await expectRows([all[0], all[1]])
  await page.goForward(); await expectRows([all[2]])

  await page.goto(`${base}?category=removed`); await expectRows(all)
  await expectHeading('Blog')
  await expectIcon('/avatars/avatar_40.png')
  await expectHome('/')
  await page.goto(`${base}?language=English`); await expectRows([all[0], all[2]])
  await expectHeading('Blog')
  await page.goto(`${base}?category=${encodeURIComponent('C++ & Scala')}&language=Polski`); await expectRows([])
  await page.getByText('No articles match these filters.').waitFor()

  await page.goto(shared)
  await page.getByRole('complementary', { name: 'Site directory' }).getByRole('link', { name: 'Jump to articles', exact: true }).click()
  assert.equal(new URL(page.url()).searchParams.get('category'), 'C++ & Scala')
  assert.equal(new URL(page.url()).hash, '#published-posts')

  await page.goto(`${base}?category=writing#notes%20for%20100%25`); await expectRows([all[0], all[1]])
  assert.equal(new URL(page.url()).hash, '#notes%20for%20100%25')
  const escaped = '#section%3A~%3Atext%3Dpublished'
  await page.goto(`${base}?category=writing${escaped}`); await expectRows([all[0], all[1]])
  assert.equal(await page.evaluate(() => globalThis.location.hash), escaped)
  await page.reload(); await expectRows([all[0], all[1]])
  assert.equal(await page.evaluate(() => globalThis.location.hash), escaped)
  for (const key of ['?category', '%3Fcategory']) {
    await page.goto(`${origin}/blog/?${key}=programming#published%2Dposts`)
    await expectRows(all)
    await expectHeading('Blog')
    assert.equal(new URL(page.url()).hash, '#published%2Dposts')
    assert.equal(new URL(await page.evaluate(() => globalThis.location.href)).searchParams.get('?category'), 'programming')
  }

  const plain = await open({ javaScriptEnabled: false }); await plain.goto(shared)
  assert.deepEqual(await rows(plain), all); assert.equal(await plain.locator('select').count(), 0)
  assert.ok(await plain.getByRole('heading', { name: 'Blog', exact: true }).isVisible())
  assert.equal(await plain.locator('link[rel="icon"]').getAttribute('href'), '/avatars/avatar_40.png')
  assert.equal(await plain.locator('header a.name').getAttribute('href'), '/')
  for (const [slug, title] of fixtures.slice(0, 4)) {
    const link = plain.locator('.posts').getByRole('link', { name: title, exact: true })
    assert.ok(await link.isVisible()); assert.equal(await link.getAttribute('href'), `/blog/${slug}/`)
  }
  await plain.goto(`${base}?category=writing`)
  const plainDirectory = plain.getByRole('complementary', { name: 'Site directory' })
  assert.ok(await plainDirectory.getByRole('link', { name: 'Jump to articles', exact: true }).isVisible())
  assert.equal(await plainDirectory.getByRole('link', { name: 'Writing directory' }).count(), 0)
  await plain.close()
  for (const path of paths.slice(0, 3)) rmSync(path)
  build()
  await page.goto(shared); await expectRows([all[3]])
  await expectHeading('Blog')
  await page.goto(base); await expectRows([all[3]])
  await page.close()
})
