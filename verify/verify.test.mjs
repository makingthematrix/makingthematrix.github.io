import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { verifySite } from './index.mjs'

const notFound = '<header><nav aria-label="Main"><a href="/about/">About</a></nav></header><main><h1>Page not found</h1><a href="/">Home</a></main><footer>Footer</footer>'

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'site-verify-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  function write(file, data) {
    mkdirSync(dirname(join(root, file)), { recursive: true })
    writeFileSync(join(root, file), data)
  }
  const output = (file, data) => write(`.output/public/${file}`, data)
  mkdirSync(join(root, '_posts'))
  output('index.html', '<a href="https://makingthematrix.github.io/blog/#published-posts">Blog</a><a href="https://example.invalid/">External</a>')
  output('blog/index.html', '<h1>Blog</h1><h2 id="published-posts">Published articles</h2><p>No posts published yet.</p>')
  output('about/index.html', '<h1>About</h1>')
  output('404.html', notFound)
  for (const [file, data] of [['signals3/index.html', '<base href="http://["><p id="100%">API</p><a href="upstream-only">Untouched</a>'], ['fxcalculator/privacyPolicy.html', 'Policy'], ['.well-known/atproto-did', 'did:example:abc\n']]) {
    write(file, data)
    output(file, data)
  }
  return { root, write, output }
}

test('checks local URLs, responsive images and script-free links without crawling opaque HTML', async t => {
  const { root, output } = fixture(t)
  output('index.html', '<a href="/signals3/">Docs</a><a href="/signals3/#100%">API</a><a href="https://example.invalid/">External</a>')
  assert.deepEqual((await verifySite(root)).errors, [])
  output('index.html', '<noscript><a href="/missing.html">Fallback</a></noscript><picture><source srcset="/none-a.png 2x"><img srcset="data:image/png;base64,AAAA 1x, /none-b.png 2x"></picture><a href="https://makingthematrix.github.io/blog/#absent">Blog</a>')
  const { errors } = await verifySite(root)
  assert.equal(errors.length, 4, errors.join('\n'))
  for (const path of ['/missing.html', '/none-a.png', '/none-b.png']) assert.ok(errors.includes(`/ → ${path}: HTTP 404`))
  assert.ok(errors.includes('/ → https://makingthematrix.github.io/blog/#absent: missing HTML anchor'))
})

test('checks not-found content and resolves its links at the nested missing address', async t => {
  const { root, output } = fixture(t)
  output('404.html', '<h1>Blog</h1>')
  let result = await verifySite(root)
  assert.match(result.errors.join('\n'), /404 page must show Page not found/)
  assert.match(result.errors.join('\n'), /missing the shared navigation/)
  output('404.html', notFound.replace('href="/"', 'href="index.html"'))
  result = await verifySite(root)
  assert.match(result.errors.join('\n'), /\/blog\/missing-.*\/ → index\.html: HTTP 404/)
})
