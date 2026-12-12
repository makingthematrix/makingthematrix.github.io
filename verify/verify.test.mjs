import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { verifySite } from './index.mjs'
import { verifyArticles } from './publication.mjs'
import { postAuthor } from '../post-inputs.mjs'

const post = (date, slug, title, body = 'Post.') => `---\nid: "${date}-${slug}"\ndate: "${date}"\nauthor: "${postAuthor}"\npublished: true\ntitle: ${title}\n---\n${body}`

const notFound = '<header><nav aria-label="Main"></nav></header><main><h1>Page not found</h1><a href="/">Home</a></main><footer><a href="/about/">About</a></footer>'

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
  output('blog/index.html', '<h1>Blog</h1><div id="published-posts"><p>No posts published yet.</p></div>')
  output('about/index.html', '<h1>About</h1>')
  output('404.html', notFound)
  for (const [file, data] of [['signals3/index.html', '<base href="http://["><p id="100%">API</p><a href="upstream-only">Untouched</a>'], ['fxcalculator/privacyPolicy.html', 'Policy'], ['.well-known/atproto-did', 'did:example:abc\n']]) {
    write(file, data)
    output(file, data)
  }
  return { root, write, output }
}

test('standalone verifier checks the same artifact and exits nonzero without repairing damage', t => {
  const { root, output } = fixture(t)
  const run = () => spawnSync(process.execPath, [join(import.meta.dirname, 'index.mjs')], {
    cwd: root, encoding: 'utf8', timeout: 10000,
    env: { ...process.env, NODE_USE_ENV_PROXY: '1', HTTP_PROXY: 'http://127.0.0.1:1', NO_PROXY: '' },
  })
  const valid = run()
  assert.equal(valid.status, 0, valid.stdout + valid.stderr)
  assert.match(valid.stdout, /0 errors\./)
  output('about/index.html', '<a href="/lost.html">Lost</a>')
  output('.well-known/atproto-did', 'wrong')
  const invalid = run()
  assert.equal(invalid.status, 1, invalid.stdout + invalid.stderr)
  assert.match(invalid.stderr, /ERROR +\/about\/ → \/lost\.html: HTTP 404/)
  assert.match(invalid.stderr, /ERROR +Changed copied file: \/\.well-known\/atproto-did/)
  assert.match(invalid.stdout, /2 errors\./)
  assert.equal(readFileSync(join(root, '.output/public/.well-known/atproto-did'), 'utf8'), 'wrong')
  assert.equal(readFileSync(join(root, '.output/public/about/index.html'), 'utf8'), '<a href="/lost.html">Lost</a>')
  output('404.html', notFound.replace('href="/"', 'href="https://"'))
  const malformed = run()
  assert.equal(malformed.status, 1)
  assert.match(malformed.stderr, /ERROR +\/404\.html → https:\/\/: Invalid URL/)
  assert.match(malformed.stderr, /ERROR +\/blog\/missing-[^/]+\/ → https:\/\/: Invalid URL/)
  assert.match(malformed.stderr, /ERROR +Changed copied file: \/\.well-known\/atproto-did/)

  output('404.html', '<base href="https://">' + notFound + '<a href="about/">About</a>')
  const invalidBase = run()
  assert.equal(invalidBase.status, 1, invalidBase.stdout + invalidBase.stderr)
  assert.match(invalidBase.stderr, /ERROR +\/404\.html → base href https:\/\/: Invalid URL/)
  assert.match(invalidBase.stderr, /ERROR +\/blog\/missing-[^/]+\/ → base href https:\/\/: Invalid URL/)
  assert.doesNotMatch(invalidBase.stderr, /\/404\.html → about\//)
  assert.match(invalidBase.stderr, /ERROR +\/blog\/missing-[^/]+\/ → about\/: HTTP 404/)
  assert.match(invalidBase.stderr, /ERROR +\/about\/ → \/lost\.html: HTTP 404/)
  assert.match(invalidBase.stderr, /ERROR +Changed copied file: \/\.well-known\/atproto-did/)
  assert.match(invalidBase.stdout, /5 errors\./)
})

test('checks local URLs, responsive images and script-free links without crawling opaque HTML', async t => {
  const { root, output } = fixture(t)
  output('index.html', '<a href="/signals3/">Docs</a><a href="/signals3/#100%">API</a><a href="https://example.invalid/">External</a><meta property="og:image" content="data:image/png;base64,AAAA">')
  assert.deepEqual((await verifySite(root)).errors, [])
  output('index.html', '<noscript><a href="/missing.html">Fallback</a></noscript><picture><source srcset="/none-a.png 2x"><img srcset="data:image/png;base64,AAAA 1x, /none-b.png 2x"></picture><meta property="og:image" content="/none-og.png"><a href="https://makingthematrix.github.io/blog/#absent">Blog</a>')
  const { errors } = await verifySite(root)
  assert.equal(errors.length, 5, errors.join('\n'))
  for (const path of ['/missing.html', '/none-a.png', '/none-b.png', '/none-og.png']) assert.ok(errors.includes(`/ → ${path}: HTTP 404`))
  assert.ok(errors.includes('/ → https://makingthematrix.github.io/blog/#absent: missing HTML anchor'))
})

test('checks responsive image preload candidates without treating other link types as image preloads', async t => {
  const { root, output } = fixture(t)
  output('index.html', '<link rel="PRELOAD" as="IMAGE" imagesrcset="data:image/png;base64,AAAA 1x, /missing.png 2x"><link rel="icon" as="image" imagesrcset="/unused.png 2x"><link rel="preload" as="font" imagesrcset="/unused-font.png 2x">')
  assert.deepEqual((await verifySite(root)).errors, ['/ → /missing.png: HTTP 404'])
})

test('checks the listing and article files against selected posts, including order and stale pages', async t => {
  const { root, write, output } = fixture(t)
  const items = []
  for (const [slug, date] of [['newer', '2026-06-02'], ['older', '2026-05-01']]) {
    write(`_posts/${date}-${slug}.md`, post(date, slug, slug))
    items.push(`<li><time datetime="${date}">${date}</time><a href="/blog/${slug}/">${slug}</a></li>`)
    output(`blog/${slug}/index.html`, `<article><h1>${slug}</h1><time datetime="${date}">${date}</time></article>`)
  }
  write('_posts/2026-06-03-draft.md', '---\npublished: false\n---\nNot selected.')
  const listing = rows => output('blog/index.html', `<ul id="published-posts" class="posts">${rows.join('')}</ul>`)
  listing(items)
  assert.deepEqual((await verifySite(root)).errors, [])
  write('assets/posts/newer/map.png', 'original')
  write('assets/posts/newer/missing.png', 'not copied')
  output('assets/posts/newer/map.png', 'changed')
  output('assets/posts/draft/private.png', 'stale')
  assert.deepEqual((await verifySite(root)).errors, [
    'Changed copied file: /assets/posts/newer/map.png',
    'Missing copied file: /assets/posts/newer/missing.png',
    'Unexpected copied file: /assets/posts/draft/private.png',
  ])
  listing([items[1], items[0], items[0]])
  output('blog/draft/index.html', '<h1>Draft</h1>')
  rmSync(join(root, '.output/public/blog/newer/index.html'))
  output('blog/older/index.html', '<article><h1>Wrong</h1></article>')
  const { errors } = await verifySite(root)
  for (const issue of ['out of order', 'duplicate article listing', 'Unexpected article file: /blog/draft/index.html', 'Missing published article: /blog/newer/', '/blog/older/: article heading or date differs']) assert.ok(errors.some(error => error.includes(issue)), errors.join('\n'))
  listing([items[1].replace('>older</a>', '>Wrong title</a>')])
  const next = await verifySite(root)
  assert.ok(next.errors.includes('/blog/: missing listing entry for /blog/newer/'))
  assert.ok(next.errors.includes('/blog/: listing title or date differs from source for /blog/older/'))
})

test('checks retired routes, orphan article payloads and repeated lists independently of CSS', async t => {
  const { root, write, output } = fixture(t)
  const date = '2026-03-01'
  write(`_posts/${date}-sample.md`, post(date, 'sample', '"Two\\rwords"'))
  write(`_posts/${date}-about.md`, '---\npublished: false\n---\nDraft whose slug matches a site page.')
  output('blog/sample/index.html', `<article><h1>Two\nwords</h1><time datetime="${date}">${date}</time></article>`)
  const row = `<li><time datetime="${date}">${date}</time><a href="/blog/sample/">Two words</a></li>`
  const list = `<ul id="published-posts" class="new-design">${row}</ul>`
  output('blog/index.html', list)
  output('blog/_payload.json', '{}')
  output('blog/sample/_payload.json', '{}')
  assert.deepEqual((await verifySite(root)).errors, [])
  output('sample/index.html', '<article>Retired</article>')
  output('blog/removed/_payload.json', '{"content":"PRIVATE_FIXTURE"}')
  output('blog/index.html', `<ul id="published-posts" class="new-design">${row}${row}</ul>`)
  const { errors } = await verifySite(root)
  assert.deepEqual(errors, ['/blog/: duplicate article listing entry: /blog/sample/', 'Retired article address must return 404: /sample/', 'Unexpected article file: /sample/index.html', 'Unexpected article payload: /blog/removed/_payload.json'])
})

test('rejects retired root HTML and payloads even without a current source or with a reserved slug', async t => {
  const { root, write, output } = fixture(t)
  write('_posts/2026-01-01-404.md', '---\npublished: false\n---\nDraft.')
  write('_posts/2026-01-01-hello-world.md', '---\npublished: false\n---\nDraft.')
  for (const file of ['200.html', '_payload.json', 'about/_payload.json', 'blog/_payload.json']) output(file, '')
  assert.deepEqual((await verifySite(root)).errors, [])
  for (const file of ['removed/index.html', 'deleted.html', '404/index.html', 'about.html', 'hello-world/_payload.json', '404/_payload.json']) output(file, 'PRIVATE_FIXTURE')
  output('.well-known/atproto-did', 'changed')
  const { errors } = await verifySite(root)
  for (const file of ['removed/index.html', 'deleted.html', '404/index.html', 'about.html']) assert.ok(errors.includes(`Unexpected article file: /${file}`), errors.join('\n'))
  for (const file of ['hello-world/_payload.json', '404/_payload.json']) assert.ok(errors.includes(`Unexpected article payload: /${file}`), errors.join('\n'))
  assert.ok(errors.includes('Changed copied file: /.well-known/atproto-did'))
  assert.doesNotMatch(errors.join('\n'), /PRIVATE_FIXTURE/)
})

test('reports a retired-route loader failure and continues probing the remaining routes', async t => {
  const { root, write } = fixture(t)
  for (const slug of ['first', 'second']) write(`_posts/2026-01-01-${slug}.md`, '---\npublished: false\n---\nDraft.')
  const errors = new Set()
  await verifyArticles(root, new Set(), new Map(), errors, async route => {
    if (route === '/first/') throw new Error('no matching output file with this spelling')
    return { status: 200 }
  })
  assert.ok(errors.has('Retired article address /first/: no matching output file with this spelling'))
  assert.ok(errors.has('Retired article address must return 404: /second/'))
})

test('reads a wrapped listing in document order and preserves significant title spaces', async t => {
  const { root, write, output } = fixture(t)
  const date = '2026-02-02'
  write(`_posts/${date}-post.md`, post(date, 'post', 'My post', 'Text.'))
  const time = `<time datetime="${date}">${date}</time>`
  const listing = title => `<main><section><header><h2>Writing</h2></header><div><ul id="published-posts"><li>${time}<a href="/blog/post/">${title}</a></li></ul></div><aside><ul><li>Directory</li></ul></aside><div><h2>Other entries</h2><ul><li>Unrelated</li></ul></div></section></main>`
  const article = title => `<article><h1>${title}</h1>${time}</article>`
  output('blog/index.html', listing(' My\npost '))
  output('blog/post/index.html', article('\tMy post\n'))
  assert.deepEqual((await verifySite(root)).errors, [])
  output('blog/index.html', listing('My post&nbsp;'))
  output('blog/post/index.html', article('&emsp;My post'))
  const { errors } = await verifySite(root)
  assert.deepEqual(errors, ['/blog/: listing title or date differs from source for /blog/post/', '/blog/post/: article heading or date differs from its source'])
})

const listingDate = '<time datetime="2026-03-01">2026-03-01</time>'
const listingEntry = `${listingDate}<a href="/blog/sample/">Sample</a>`
const listingRow = `<ul id="published-posts"><li>${listingEntry}</li></ul>`

for (const [name, html, expected] of [
  ['accepts a listing inside navigation', `<nav aria-label="Articles">${listingRow}</nav><nav aria-labelledby="published-posts-extra"><ul><li>Directory</li></ul></nav>`, []],
  ['rejects a misplaced listing', `<aside>${listingRow}</aside>`, ['misplaced published-posts listing', 'missing listing entry for /blog/sample/']],
  ['rejects a row with two links', `<ul id="published-posts"><li>${listingEntry}<a href="/about/">extra</a></li></ul>`, ['missing listing entry for /blog/sample/', 'unexpected article listing entry: /blog/sample/']],
]) {
  test(name, async t => {
    const { root, write, output } = fixture(t)
    write('_posts/2026-03-01-sample.md', post('2026-03-01', 'sample', 'Sample', 'Text.'))
    output('blog/sample/index.html', `<article><h1>Sample</h1>${listingDate}</article>`)
    output('blog/index.html', `<main>${html}</main>`)
    assert.deepEqual((await verifySite(root)).errors, expected.map(error => `/blog/: ${error}`))
  })
}

test('compares opaque file inventories and bytes, including the policy and DID', async t => {
  const { root, write, output } = fixture(t)
  write('signals3/sub/SPEC.md', 'private')
  write('signals3/.DS_Store', 'excluded')
  write('signals3/sub/api.bin', Buffer.from([0xff, 0x00]))
  output('signals3/sub/api.bin', Buffer.from([0xff, 0x00]))
  assert.deepEqual((await verifySite(root)).errors, [])
  output('signals3/sub/api.bin', Buffer.from([0xfe, 0x00]))
  output('signals3/sub/SPEC.md', 'private')
  output('signals3/old.html', 'stale')
  output('.well-known/atproto-did', 'did:wrong')
  rmSync(join(root, '.output/public/fxcalculator/privacyPolicy.html'))
  const { errors } = await verifySite(root)
  for (const issue of ['Changed copied file: /signals3/sub/api.bin', 'Changed copied file: /.well-known/atproto-did', 'Missing copied file: /fxcalculator/privacyPolicy.html', 'Unexpected copied file: /signals3/sub/SPEC.md', 'Unexpected copied file: /signals3/old.html']) assert.ok(errors.includes(issue), errors.join('\n'))
})

test('checks skip links in the received 404 document and accepts equivalent served navigation routes', async t => {
  const { root, output } = fixture(t)
  const html = notFound.replace('href="/"', 'href="/index.html"').replace('href="/about/"', 'href="/about"')
    .replace('<main>', '<a href="#main">Skip</a><main id="main">')
  output('404.html', html)
  assert.deepEqual((await verifySite(root)).errors, [])
  output('404.html', html.replace('id="main"', 'id="elsewhere"'))
  const { errors } = await verifySite(root)
  assert.equal(errors.length, 2, errors.join('\n'))
  assert.ok(errors.includes('/404.html → #main: missing HTML anchor'))
  assert.match(errors.join('\n'), /\/blog\/missing-[^/]+\/ → #main: missing HTML anchor/)
})

test('requests fragment-only resources even when a navigation link uses the same fragment', async t => {
  const { root, output } = fixture(t)
  const links = '<a href="#brand">Brand</a><img src="#brand">'
  output('404.html', notFound + '<div id="brand"></div>' + links)
  const { errors } = await verifySite(root)
  assert.equal(errors.length, 1, errors.join('\n'))
  assert.match(errors[0], /^\/blog\/missing-[^/]+\/ → #brand: HTTP 404$/)
  output('404.html', notFound + links)
  const broken = (await verifySite(root)).errors.join('\n')
  assert.match(broken, /\/blog\/missing-[^/]+\/ → #brand: missing HTML anchor/)
  assert.match(broken, /\/blog\/missing-[^/]+\/ → #brand: HTTP 404/)
})

test('reports disallowed base schemes and checks fragments against the document address', async t => {
  const { root, output } = fixture(t)
  for (const base of ['data:,unused', 'JaVaScRiPt:void(0)']) {
    output('about/index.html', `<base href="${base}"><a href="#missing">Missing</a>`)
    assert.deepEqual((await verifySite(root)).errors, [
      '/about/ → #missing: missing HTML anchor', `/about/ → base href ${base}: Invalid URL`,
    ])
  }
})

test('collects a malformed 404 base and a bad URL before a working home link alongside other failures', async t => {
  const { root, output } = fixture(t)
  output('about/index.html', '<a href="/absent.html">Absent</a>')
  output('404.html', '<base href="http://[broken-base">' + notFound.replace('<a href="/">', '<a href="http://[">Bad</a><a href="/">'))
  const { errors } = await verifySite(root)
  assert.ok(errors.includes('/about/ → /absent.html: HTTP 404'))
  for (const prefix of ['/404.html', '/blog/missing-']) {
    for (const url of ['http://[broken-base', '→ http://[:']) {
      assert.ok(errors.some(e => e.startsWith(prefix) && e.includes(url)), errors.join('\n'))
    }
  }
  assert.ok(!errors.some(e => e.includes('must show Page not found')))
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
