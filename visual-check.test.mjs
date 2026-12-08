import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempDisposableSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { capture, openBrowser, reserveSet } from './visual-check.mjs'

test('capture sets are exclusive and cannot escape their output directory', () => {
  using temp = mkdtempDisposableSync(join(tmpdir(), 'visual-sets-'))
  const before = reserveSet(temp.path, 'before')
  writeFileSync(join(before, 'home-docs-360.png'), 'original')
  assert.throws(() => reserveSet(temp.path, 'before'), /nothing was overwritten/)
  assert.equal(readFileSync(join(before, 'home-docs-360.png'), 'utf8'), 'original')
  assert.notEqual(before, reserveSet(temp.path, 'after'))
  assert.notEqual(reserveSet(temp.path), reserveSet(temp.path))
  assert.throws(() => reserveSet(temp.path, '../outside'), /--set/)
})

test('captures the requested viewport and identifies overflow and missing page assets', async () => {
  using temp = mkdtempDisposableSync(join(tmpdir(), 'visual-probe-'))
  const server = createServer((req, res) => {
    if (req.url === '/') res.writeHead(200, { 'Content-Type': 'text/html' }).end('<!doctype html><main><h1>Example</h1><div style="width:600px">Wide banner</div><img src="/lost.png"></main>')
    else res.writeHead(404, { 'Content-Type': 'text/html' }).end('<!doctype html><h1>Not found</h1>')
  }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    const origin = `http://127.0.0.1:${server.address().port}`
    const browser = await openBrowser()
    try {
      const small = await capture(browser, origin, temp.path, 'example', '/', 360)
      assert.ok(small.issues.some(issue => issue.startsWith('Horizontal overflow:')), small.issues.join('\n'))
      assert.ok(small.issues.includes('HTTP 404: /lost.png'))
      const large = await capture(browser, origin, temp.path, 'example', '/', 1280)
      assert.deepEqual(large.issues, ['HTTP 404: /lost.png'])
      const png = readFileSync(join(temp.path, large.file))
      assert.equal(png.toString('ascii', 1, 4), 'PNG')
      assert.equal(png.readUInt32BE(16), 1280)
      await assert.rejects(capture(browser, origin, temp.path, 'absent', '/missing/', 360), /HTTP 404/)
    } finally { await browser.close() }
  } finally { await new Promise(resolve => { server.close(resolve); server.closeAllConnections() }) }
})
