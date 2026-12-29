import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempDisposableSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import httpServer from 'http-server'
import { populateSiteFixture } from './site-fixture.mjs'
import { openBrowser } from './visual-check.mjs'

const button = page => page.getByRole('button', { name: 'Dark theme', exact: true })
const color = (page, selector, property) => page.locator(selector).first().evaluate((el, prop) => el.ownerDocument.defaultView.getComputedStyle(el)[prop], property)
const luminance = rgb => {
  const channels = rgb.match(/[\d.]+/g).slice(0, 3).map(Number).map(value => value / 255).map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4)
  return .2126 * channels[0] + .7152 * channels[1] + .0722 * channels[2]
}
const contrast = (a, b) => {
  const first = luminance(a), second = luminance(b)
  return (Math.max(first, second) + .05) / (Math.min(first, second) + .05)
}

async function checkTheme(page, dark) {
  await page.locator(`button[aria-label="Dark theme"][aria-pressed="${dark}"]:enabled`).waitFor()
  assert.equal(await button(page).locator('circle').count(), dark ? 0 : 1)
  if (dark) {
    assert.equal(await color(page, 'header', 'backgroundColor'), 'rgb(0, 0, 0)')
    assert.equal(await color(page, 'html', 'backgroundColor'), 'rgb(32, 33, 36)')
    assert.equal(await color(page, 'main', 'color'), 'rgb(255, 255, 255)')
  }
}

test('the shared theme switch works on generated pages with and without a stored preference', async t => {
  using fixture = mkdtempDisposableSync(join(tmpdir(), 'site-themes-'))
  populateSiteFixture(fixture.path)
  writeFileSync(join(fixture.path, '_posts/2026-02-01-example.md'), `---\nid: "2026-02-01-example"\ndate: "2026-02-01"\nauthor: "maciej-gorywoda"\npublished: true\ntitle: Example\n---\nExample article with \`inlineCode\`.\n\n\`\`\`scala\nval answer = 42\nval long = "${'x'.repeat(200)}"\n\`\`\`\n`)
  writeFileSync(join(fixture.path, 'app/pages/quota.vue'), '<template><h1>Quota fixture</h1><ClientOnly><NuxtLink to="/blog/missing/">Missing article</NuxtLink></ClientOnly></template>')
  execFileSync(process.execPath, [join(fixture.path, 'node_modules/nuxt/bin/nuxt.mjs'), 'build', '--preset', 'github_pages'], { cwd: fixture.path, env: { ...process.env, HOME_LAYOUT: 'docs', NUXT_TELEMETRY_DISABLED: '1' }, timeout: 90000, stdio: 'pipe' })
  const { server } = httpServer.createServer({ root: join(fixture.path, '.output/public'), cache: 0, showDir: 'false' })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const origin = `http://127.0.0.1:${server.address().port}`
  try {
    const browser = await openBrowser({ ignoreDefaultArgs: ['--disable-back-forward-cache'] })
    async function newContext(options = {}) {
      const context = await browser.newContext({ serviceWorkers: 'block', ...options })
      await context.route(/^https?:/, route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
      return context
    }
    try {
      await t.test('light by default; keyboard, navigation, reload, other tabs, error page and return to light', async () => {
        const context = await newContext({ colorScheme: 'dark', viewport: { width: 320, height: 800 } })
        const page = await context.newPage()
        await page.goto(origin)
        await checkTheme(page, false)
        const initial = await color(page, '.site', 'backgroundColor')
        assert.equal(initial, 'rgb(248, 245, 236)')
        const atRight = () => button(page).evaluate(btn => {
          const header = btn.closest('header')
          const padding = parseFloat(header.ownerDocument.defaultView.getComputedStyle(header).paddingRight)
          return Math.abs(header.getBoundingClientRect().right - padding - btn.getBoundingClientRect().right) < 1
        })
        assert.ok(await atRight(), 'button remains at the right edge on narrow Home')
        await page.locator('header a.name').focus()
        await page.keyboard.press('Tab')
        assert.ok(await button(page).evaluate(btn => btn === btn.ownerDocument.activeElement))
        await page.keyboard.press('Space')
        await checkTheme(page, true)
        assert.equal(await color(page, '.site', 'backgroundColor'), 'rgb(32, 33, 36)')
        await page.locator('footer').getByRole('link', { name: 'About' }).click()
        await page.waitForURL('**/about/')
        await checkTheme(page, true)
        const second = await context.newPage()
        await second.goto(`${origin}/blog/example/`)
        await checkTheme(second, true)
        await second.reload()
        await checkTheme(second, true)
        assert.equal((await page.goto(`${origin}/nested/missing/`)).status(), 404)
        await checkTheme(page, true)
        assert.ok(await atRight(), 'button remains at the right edge on narrow 404')
        await button(page).press('Enter')
        await checkTheme(page, false)
        await checkTheme(second, false)
        assert.equal(await color(second, '.site', 'backgroundColor'), initial)
        assert.equal(await color(page, 'html', 'colorScheme'), 'light')
        await page.goto(origin)
        assert.equal(await color(page, '.site', 'backgroundColor'), initial)
        await context.close()
      })
      await t.test('uses the current stored choice at hydration and ignores stale event values', async () => {
        const context = await newContext()
        const other = await context.newPage()
        await other.goto(origin)
        await checkTheme(other, false)
        const page = await context.newPage()
        const { promise, resolve } = Promise.withResolvers()
        await page.route(/\/_nuxt\/[^/]+\.js(?:\?|$)/, async route => { await promise; await route.fallback() })
        try {
          await page.goto(origin, { waitUntil: 'commit' })
          await page.locator('button[disabled]').waitFor({ state: 'attached' })
          await button(other).click()
        } finally { resolve() }
        await checkTheme(page, true)
        await page.evaluate(() => globalThis.dispatchEvent(new globalThis.StorageEvent('storage', { key: 'makingthematrix:theme', newValue: 'light', storageArea: globalThis.localStorage })))
        await checkTheme(page, true)
        await context.close()
      })
      await t.test('an unconfigured error page follows the system until the first explicit choice', async () => {
        const context = await newContext({ colorScheme: 'dark' })
        const page = await context.newPage()
        assert.equal((await page.goto(`${origin}/missing/`)).status(), 404)
        const nativeToggle = pressed => page.locator(`button[aria-label="Dark theme"][aria-pressed="${pressed}"]:enabled`).waitFor({ timeout: 4000 })
        await nativeToggle(true)
        assert.equal(await button(page).locator('circle').count(), 0)
        assert.equal(await color(page, 'html', 'colorScheme'), 'light dark')
        assert.equal(await page.evaluate(() => globalThis.localStorage.length), 0)
        await page.emulateMedia({ colorScheme: 'light' })
        await nativeToggle(false)
        await page.emulateMedia({ colorScheme: 'dark' })
        await nativeToggle(true)
        await button(page).click()
        await checkTheme(page, false)
        assert.equal(await color(page, 'html', 'colorScheme'), 'light')
        await page.reload()
        await checkTheme(page, false)
        assert.equal(await color(page, 'html', 'colorScheme'), 'light')
        await context.close()
      })
      await t.test('a failed write survives a same-document error-shell remount but yields to a newer saved choice', async () => {
        const context = await newContext({ colorScheme: 'light' })
        const page = await context.newPage()
        await page.addInitScript(() => {
          globalThis.Storage.prototype.setItem = () => { throw new DOMException('Storage full', 'QuotaExceededError') }
        })
        await page.goto(`${origin}/quota/`)
        await checkTheme(page, false)
        await button(page).click()
        await checkTheme(page, true)
        assert.equal(await page.evaluate(() => globalThis.localStorage.getItem('makingthematrix:theme')), null)
        const firstDocument = await page.evaluateHandle(() => globalThis.document)
        await page.getByRole('link', { name: 'Missing article' }).click()
        await page.getByRole('heading', { name: 'Page not found' }).waitFor()
        assert.ok(await firstDocument.evaluate(doc => doc === globalThis.document))
        assert.equal(await button(page).getAttribute('aria-pressed'), 'true')
        await checkTheme(page, true)
        const other = await context.newPage()
        await other.goto(origin)
        await other.evaluate(() => globalThis.localStorage.setItem('makingthematrix:theme', 'light'))
        await checkTheme(page, false)
        assert.equal(await color(page, 'html', 'colorScheme'), 'light')
        await context.close()
      })
      await t.test('restoring storage access does not undo a choice against an unchanged saved theme', async () => {
        const context = await newContext({ storageState: { cookies: [], origins: [{ origin, localStorage: [{ name: 'makingthematrix:theme', value: 'dark' }] }] } })
        try {
          const page = await context.newPage()
          await page.goto(`${origin}/quota/`)
          await checkTheme(page, true)
          await page.evaluate(() => {
            const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
            globalThis.restoreStorage = () => Object.defineProperty(globalThis, 'localStorage', descriptor)
            Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new DOMException('Blocked', 'SecurityError') } })
          })
          await button(page).click()
          await checkTheme(page, false)
          await page.evaluate(() => globalThis.restoreStorage())
          await page.getByRole('link', { name: 'Missing article' }).click()
          await page.getByRole('heading', { name: 'Page not found' }).waitFor()
          assert.equal(await button(page).getAttribute('aria-pressed'), 'false')
          assert.equal(await color(page, 'html', 'colorScheme'), 'light')
          assert.equal(await page.evaluate(() => globalThis.localStorage.getItem('makingthematrix:theme')), 'dark')
        } finally { await context.close() }
      })
      await t.test('Back restores an unsaved choice only until another tab saves a newer one, even the original color', async () => {
        const context = await newContext()
        try {
          const other = await context.newPage()
          await other.goto(origin)
          await button(other).click()
          await button(other).click()
          const page = await context.newPage()
          await page.goto(origin)
          await checkTheme(page, false)
          await page.evaluate(() => {
            globalThis.Storage.prototype.setItem = () => { throw new DOMException('Full', 'QuotaExceededError') }
            globalThis.addEventListener('pageshow', event => { globalThis.restoredFromCache = event.persisted })
          })
          await button(page).click()
          await checkTheme(page, true)
          await page.goto(`${origin}/about/`)
          await page.goBack({ waitUntil: 'commit' })
          await page.waitForFunction(() => globalThis.restoredFromCache === true, null, { timeout: 4000 })
          await checkTheme(page, true)
          await page.evaluate(() => { globalThis.restoredFromCache = false })
          await page.goto(`${origin}/about/`)
          await button(other).click()
          await checkTheme(other, true)
          await button(other).click()
          await checkTheme(other, false)
          await page.goBack({ waitUntil: 'commit' })
          await page.waitForFunction(() => globalThis.restoredFromCache === true, null, { timeout: 4000 })
          await page.locator('button[aria-pressed="false"]:enabled').waitFor({ timeout: 4000 })
          assert.equal(await color(page, '.site', 'backgroundColor'), 'rgb(248, 245, 236)')
        } finally { await context.close() }
      })
      await t.test('restores the saved palette before Vue loads', async () => {
        const context = await newContext({ storageState: { cookies: [], origins: [{ origin, localStorage: [{ name: 'makingthematrix:theme', value: 'dark' }] }] } })
        await context.route(/\/_nuxt\/[^/]+\.js(?:\?|$)/, route => route.abort())
        const page = await context.newPage()
        await page.goto(`${origin}/blog/`)
        assert.equal(await color(page, '.site', 'backgroundColor'), 'rgb(32, 33, 36)')
        await context.close()
      })
      await t.test('code blocks keep their colors, copy action and overflow inside the block in both themes', async () => {
        const context = await newContext({ viewport: { width: 320, height: 800 }, permissions: ['clipboard-read', 'clipboard-write'] })
        try {
          const page = await context.newPage()
          await page.goto(`${origin}/blog/example/`)
          await page.evaluate(() => globalThis.document.fonts.ready.then(() => true))
          const pre = page.locator('pre.language-scala')
          await pre.waitFor()
          const inlineMetrics = () => page.locator('.guide-body p code').evaluate(code => {
            const style = code.ownerDocument.defaultView.getComputedStyle(code)
            return { background: style.backgroundColor, borderWidth: style.borderWidth, padding: style.padding }
          })
          const originalInline = { background: 'rgba(0, 0, 0, 0)', borderWidth: '0px', padding: '0px' }
          assert.deepEqual(await inlineMetrics(), originalInline)
          const metrics = () => pre.evaluate(pre => {
            const view = pre.ownerDocument.defaultView
            const style = view.getComputedStyle(pre)
            return {
              pageBackground: view.getComputedStyle(globalThis.document.querySelector('.site')).backgroundColor,
              codeBackground: style.backgroundColor,
              overflowX: style.overflowX,
              whiteSpace: style.whiteSpace,
              tokens: [...pre.querySelectorAll('code span span')].slice(0, 8).map(span => view.getComputedStyle(span).color),
              viewport: globalThis.document.documentElement.clientWidth,
              content: globalThis.document.documentElement.scrollWidth,
              preClient: pre.clientWidth,
              preScroll: pre.scrollWidth,
            }
          })
          const light = await metrics()
          assert.equal(light.pageBackground, 'rgb(248, 245, 236)')
          assert.equal(light.codeBackground, 'rgb(231, 221, 199)')
          assert.equal(light.overflowX, 'auto')
          assert.equal(light.whiteSpace, 'pre')
          assert.ok(new Set(light.tokens).size > 1)
          for (const token of new Set(light.tokens)) assert.ok(contrast(token, light.codeBackground) >= 4.5, `${token} has insufficient contrast`)
          assert.ok(light.preScroll > light.preClient, 'the long line scrolls inside the pre')
          assert.ok(light.content <= light.viewport, 'the long line does not scroll the page')
          const copy = page.getByRole('button', { name: 'Copy code to clipboard', exact: true })
          const copyBox = await copy.boundingBox()
          const preBox = await pre.boundingBox()
          assert.ok(copyBox.y + copyBox.height <= preBox.y, 'the copy button does not cover code')
          await copy.focus()
          assert.equal(await copy.evaluate(button => button.ownerDocument.defaultView.getComputedStyle(button).outlineStyle), 'solid')
          const beforeIcon = await copy.innerHTML()
          await page.keyboard.press('Enter')
          await page.waitForFunction(before => globalThis.document.querySelector('.code-block__copy')?.innerHTML !== before, beforeIcon)
          assert.equal(await page.evaluate(() => globalThis.navigator.clipboard.readText()), await pre.textContent())
          await button(page).click()
          await page.locator('html.dark').waitFor()
          const dark = await metrics()
          assert.equal(dark.pageBackground, 'rgb(32, 33, 36)')
          assert.equal(dark.codeBackground, 'rgb(16, 17, 20)')
          assert.notDeepEqual(dark.tokens, light.tokens)
          for (const token of new Set(dark.tokens)) assert.ok(contrast(token, dark.codeBackground) >= 4.5, `${token} has insufficient contrast`)
          assert.ok(dark.content <= dark.viewport)
          assert.deepEqual(await inlineMetrics(), originalInline)
        } finally { await context.close() }
      })
      await t.test('blocked storage still allows switching; without scripts the header has no dead control', async () => {
        const blocked = await newContext()
        const page = await blocked.newPage()
        await page.addInitScript(() => Object.defineProperty(globalThis, 'localStorage', { get() { throw new Error('Storage blocked') } }))
        await page.goto(origin)
        await checkTheme(page, false)
        await button(page).click()
        await checkTheme(page, true)
        await button(page).click()
        await checkTheme(page, false)
        await blocked.close()
        const noScript = await newContext({ javaScriptEnabled: false, colorScheme: 'dark' })
        const plain = await noScript.newPage()
        await plain.goto(origin)
        assert.equal(await button(plain).count(), 0)
        assert.equal(await plain.locator('footer').getByRole('link', { name: 'About' }).isVisible(), true)
        await plain.goto(`${origin}/missing/`)
        assert.equal(await color(plain, 'html', 'colorScheme'), 'light dark')
        await noScript.close()
      })
    } finally { await browser.close() }
  } finally { await new Promise(resolve => { server.close(resolve); server.closeAllConnections() }) }
})
