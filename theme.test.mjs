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

async function checkTheme(page, dark) {
  await page.locator(`button[aria-label="Dark theme"][aria-pressed="${dark}"]:enabled`).waitFor()
  assert.equal(await button(page).locator('circle').count(), dark ? 0 : 1)
  if (dark) {
    assert.equal(await color(page, 'header', 'backgroundColor'), 'rgb(0, 0, 0)')
    assert.equal(await color(page, 'html', 'backgroundColor'), 'rgb(32, 33, 36)')
    assert.equal(await color(page, 'main h1', 'color'), 'rgb(255, 255, 255)')
  }
}

test('the shared theme switch works on generated pages with and without a stored preference', async t => {
  using fixture = mkdtempDisposableSync(join(tmpdir(), 'site-themes-'))
  populateSiteFixture(fixture.path)
  writeFileSync(join(fixture.path, '_posts/2026-02-01-example.md'), '---\npublished: true\ntitle: Example\n---\nExample article.\n')
  execFileSync(process.execPath, [join(fixture.path, 'node_modules/nuxt/bin/nuxt.mjs'), 'build', '--preset', 'github_pages'], { cwd: fixture.path, env: { ...process.env, HOME_LAYOUT: 'docs', NUXT_TELEMETRY_DISABLED: '1' }, timeout: 90000, stdio: 'pipe' })
  const { server } = httpServer.createServer({ root: join(fixture.path, '.output/public'), cache: -1, showDir: 'false' })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const origin = `http://127.0.0.1:${server.address().port}`
  try {
    const browser = await openBrowser()
    try {
      await t.test('light by default; keyboard, navigation, reload, other tabs, error page and return to light', async () => {
        const context = await browser.newContext({ colorScheme: 'dark', viewport: { width: 360, height: 800 } })
        const page = await context.newPage()
        await page.goto(origin)
        await checkTheme(page, false)
        const initial = await color(page, '.site', 'backgroundColor')
        assert.equal(initial, 'rgb(248, 245, 236)')
        await button(page).focus()
        await page.keyboard.press('Space')
        await checkTheme(page, true)
        assert.equal(await color(page, '.site', 'backgroundColor'), 'rgb(32, 33, 36)')
        await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'About' }).click()
        await page.waitForURL('**/about/')
        await checkTheme(page, true)
        const second = await context.newPage()
        await second.goto(`${origin}/blog/example/`)
        await checkTheme(second, true)
        await second.reload()
        await checkTheme(second, true)
        assert.equal((await page.goto(`${origin}/nested/missing/`)).status(), 404)
        await checkTheme(page, true)
        await button(page).press('Enter')
        await checkTheme(page, false)
        await checkTheme(second, false)
        await page.goto(origin)
        assert.equal(await color(page, '.site', 'backgroundColor'), initial)
        await context.close()
      })
      await t.test('restores the saved palette before Vue loads', async () => {
        const context = await browser.newContext({ storageState: { cookies: [], origins: [{ origin, localStorage: [{ name: 'makingthematrix:theme', value: 'dark' }] }] } })
        await context.route(/\/_nuxt\/[^/]+\.js(?:\?|$)/, route => route.abort())
        const page = await context.newPage()
        await page.goto(`${origin}/blog/`)
        assert.equal(await color(page, '.site', 'backgroundColor'), 'rgb(32, 33, 36)')
        await context.close()
      })
      await t.test('blocked storage still allows switching; without scripts the header has no dead control', async () => {
        const page = await browser.newPage()
        await page.addInitScript(() => Object.defineProperty(globalThis, 'localStorage', { get() { throw new Error('Storage blocked') } }))
        await page.goto(origin)
        await checkTheme(page, false)
        await button(page).click()
        await checkTheme(page, true)
        await button(page).click()
        await checkTheme(page, false)
        await page.close()
        const plain = await browser.newPage({ javaScriptEnabled: false })
        await plain.goto(origin)
        assert.equal(await button(plain).count(), 0)
        assert.equal(await plain.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'About' }).isVisible(), true)
        await plain.close()
      })
    } finally { await browser.close() }
  } finally { await new Promise(resolve => { server.close(resolve); server.closeAllConnections() }) }
})
