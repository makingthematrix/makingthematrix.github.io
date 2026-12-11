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

const all = ['Both tags', 'Other language', 'Just writing', 'Legacy']
test('readers can share and clear filters on a static blog', async t => {
  using fixture = mkdtempDisposableSync(join(tmpdir(), 'site-blog-filters-'))
  populateSiteFixture(fixture.path)
  writeFileSync(join(fixture.path, 'content/field-guide.md'), '- **[Jump to articles](/blog/)**\n  Browse the published list.\n')
  writeFileSync(join(fixture.path, 'assets/avatars/cup-fixture_1200.jpg'), '<svg><!-- single-file avatar fixture --></svg>')
  writeFileSync(join(fixture.path, 'content/blog-variants.json'), JSON.stringify([
    { tags: [], title: 'Blog', description: '[Jump to articles](#published-posts) or read [Legacy](/blog/legacy/).', avatar: 'avatar_<width>.png', name: 'makingthematrix', default: true },
    { tags: ['writing'], title: 'Writing notes', description: 'Only the *writing*.', avatar: 'cup-fixture_1200.jpg', name: 'The writer', default: false },
  ]))
  const posts = join(fixture.path, '_posts')
  const fixtures = [
    ['both', all[0], 'tags: [writing, "C++ & Scala"]\nlanguage: English'],
    ['polish', all[1], 'tags: ["C++ & Scala", programming]\nlanguage: Polski'],
    ['writing', all[2], 'tags: [writing]\nlanguage: English'],
    ['legacy', all[3], ''], ['draft', 'Private', 'tags: [hidden]\nlanguage: Secret'],
  ]
  const paths = fixtures.map(([slug, title, fields], i) => {
    const path = join(posts, `2020-01-0${5 - i}-${slug}.md`)
    writeFileSync(path, `---\ntitle: ${title}\npublished: ${slug !== 'draft'}\n${fields}\n---\nArticle.`)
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
  const base = `${origin}/blog/?campaign=test`
  const page = await open()
  const tag = page.getByRole('combobox', { name: 'Tag', exact: true })
  const language = page.getByRole('combobox', { name: 'Language', exact: true })
  const clear = page.getByRole('button', { name: 'Clear filters' })
  const rows = p => p.locator('.posts a').allTextContents()
  async function expectRows(titles) {
    await page.getByRole('status').filter({ hasText: new RegExp(`^${titles.length} articles?$`) }).waitFor()
    for (const name of titles) await page.locator('.posts').getByRole('link', { name, exact: true }).waitFor()
    assert.deepEqual(await rows(page), titles)
  }
  await page.goto(base); await expectRows(all)
  assert.deepEqual(await tag.locator('option').allTextContents(), ['All tags', 'C++ & Scala', 'programming', 'writing'])
  assert.deepEqual(await language.locator('option').allTextContents(), ['All languages', 'English', 'Polski'])
  await tag.selectOption('writing'); await expectRows([all[0], all[2]])
  await tag.selectOption('C++ & Scala'); await expectRows(all.slice(0, 2))
  const tagOnly = page.url()
  await language.selectOption('Polski'); await expectRows([all[1]])
  const shared = page.url()
  assert.equal(new URL(shared).searchParams.get('tag'), 'C++ & Scala')
  assert.equal(new URL(shared).searchParams.get('language'), 'Polski')
  await page.goBack(); await page.waitForURL(tagOnly); await expectRows(all.slice(0, 2))
  assert.equal(await tag.inputValue(), 'C++ & Scala'); assert.equal(await language.inputValue(), '')
  await page.goForward(); await page.waitForURL(shared); await expectRows([all[1]])
  assert.equal(await tag.inputValue(), 'C++ & Scala'); assert.equal(await language.inputValue(), 'Polski')
  const recipient = await open(); await recipient.goto(shared)
  await recipient.getByRole('status').filter({ hasText: /^1 article$/ }).waitFor()
  assert.equal(await recipient.getByRole('combobox', { name: 'Tag', exact: true }).inputValue(), 'C++ & Scala')
  assert.equal(await recipient.getByRole('combobox', { name: 'Language', exact: true }).inputValue(), 'Polski')
  assert.deepEqual(await rows(recipient), [all[1]]); await recipient.close()
  await page.reload(); await expectRows([all[1]])
  await page.getByRole('complementary', { name: 'Site directory' }).getByRole('link', { name: 'Jump to articles', exact: true }).click()
  assert.equal(page.url(), `${shared}#published-posts`)
  await tag.selectOption('writing'); await expectRows([])
  await page.getByText('No articles match these filters.').waitFor()
  await page.goBack(); await expectRows([all[1]])
  await page.goForward(); await expectRows([])
  await clear.click(); await expectRows(all)
  assert.equal(page.url(), `${base}#published-posts`)
  await tag.selectOption('writing'); await expectRows([all[0], all[2]])
  await page.getByRole('heading', { level: 1, name: 'Writing notes' }).waitFor()
  await page.locator('header .name').getByText('The writer').waitFor()
  assert.equal(await page.locator('header .name picture').count(), 0)
  assert.match(await page.locator('header .name img').getAttribute('src'), /cup-fixture/)
  assert.match(await page.title(), /Writing notes/)
  await page.locator('.posts').getByRole('link', { name: all[2], exact: true }).click()
  await page.waitForURL(/\/blog\/writing\/$/)
  await page.getByRole('heading', { level: 1, name: all[2], exact: true }).waitFor()
  assert.match(await page.locator('header .name').textContent(), /The writer/)
  assert.match(await page.locator('header .name img').getAttribute('src'), /cup-fixture/)
  await page.goBack(); await expectRows([all[0], all[2]])
  await page.getByRole('heading', { level: 1, name: 'Writing notes' }).waitFor()
  await language.selectOption('Polski'); await expectRows([])
  await page.getByText('No articles match these filters.').waitFor()
  await page.getByRole('heading', { level: 1, name: 'Writing notes' }).waitFor()
  await clear.click(); await expectRows(all)
  await page.getByRole('heading', { level: 1, name: 'Blog', exact: true }).waitFor()
  assert.match(await page.locator('header .name').textContent(), /makingthematrix/)
  assert.equal(await page.locator('header .name picture').count(), 1)
  await page.locator('.posts').getByRole('link', { name: all[3], exact: true }).click()
  await page.waitForURL(/\/blog\/legacy\/$/)
  await page.getByRole('heading', { level: 1, name: all[3], exact: true }).waitFor()
  assert.match(await page.locator('header .name').textContent(), /makingthematrix/)
  await page.goBack(); await expectRows(all)
  await page.getByRole('heading', { level: 1, name: 'Blog', exact: true }).waitFor()
  await language.selectOption('English'); await expectRows([all[0], all[2]])
  assert.ok(await page.locator('html').evaluate(el => el.scrollWidth <= el.clientWidth))
  await page.goto(`${base}&tag=removed&language=English`); await expectRows([all[0], all[2]])
  assert.equal(await tag.inputValue(), ''); assert.equal(await language.inputValue(), 'English')
  async function expectUnrelatedKey(choice) {
    await tag.waitFor(); assert.equal(await tag.inputValue(), '')
    assert.equal(await language.inputValue(), choice)
    await expectRows(choice ? [all[0], all[2]] : all)
    const url = new URL(await page.evaluate(() => globalThis.location.href))
    assert.equal(url.searchParams.get('?tag'), 'programming'); assert.ok(!url.searchParams.has('tag'))
    assert.equal(url.searchParams.get('language'), choice || null)
    assert.equal(url.hash, '#published%2Dposts')
  }
  for (const key of ['?tag', '%3Ftag']) {
    await page.goto(`${origin}/blog/?${key}=programming#published%2Dposts`); await expectUnrelatedKey('')
    await language.selectOption('English'); await page.waitForURL(url => url.searchParams.has('language'))
    await expectUnrelatedKey('English')
    await page.reload(); await expectUnrelatedKey('English')
    await clear.click(); await page.waitForURL(url => !url.searchParams.has('language'))
    await expectUnrelatedKey('')
    await page.reload(); await expectUnrelatedKey('')
  }
  await page.goto(`${base}#notes%20for%20100%25`); await expectRows(all)
  await language.selectOption('Polski'); await expectRows([all[1]])
  assert.equal(new URL(page.url()).hash, '#notes%20for%20100%25')
  const escaped = '#section%3A~%3Atext%3Dpublished'
  await page.evaluate(hash => { globalThis.location.hash = hash }, escaped)
  await language.selectOption('English'); await expectRows([all[0], all[2]])
  assert.equal(await page.evaluate(() => globalThis.location.hash), escaped)
  await page.reload(); await expectRows([all[0], all[2]])
  assert.equal(await page.evaluate(() => globalThis.location.hash), escaped)
  const plain = await open({ javaScriptEnabled: false }); await plain.goto(shared)
  assert.deepEqual(await rows(plain), all); assert.equal(await plain.locator('select').count(), 0)
  assert.ok(await plain.getByRole('heading', { name: 'Blog', exact: true }).isVisible())
  for (const [slug, title] of fixtures.slice(0, 4)) {
    const link = plain.locator('.posts').getByRole('link', { name: title, exact: true })
    assert.ok(await link.isVisible()); assert.equal(await link.getAttribute('href'), `/blog/${slug}/`)
  }
  await plain.close()
  for (const path of paths.slice(0, 3)) rmSync(path)
  build()
  await page.goto(shared); await expectRows([all[3]])
  assert.equal(await tag.inputValue(), ''); assert.equal(await language.inputValue(), '')
  await clear.click(); await page.waitForURL(base)
  await page.close()
})
