import assert from 'node:assert/strict'
import test from 'node:test'
import { spawnSync } from 'node:child_process'
import fs, { copyFileSync, linkSync, rmSync, existsSync, mkdirSync, mkdtempDisposableSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { syncBuiltinESMExports } from 'node:module'
import sharp from 'sharp'
import { PDFDocument, PDFName, PDFNumber } from 'pdf-lib'
import { parse as parseYaml } from 'yaml'
import { crc32 } from 'node:zlib'
import { parseMarkdown } from '@nuxtjs/mdc/runtime'
import { importPost, installDraft } from './post-import.mjs'
import { applyBlogConvention } from './post-labels.mjs'
import { inspectPosts, postFilenameParts } from './post-inputs.mjs'
import { planArticle, postAddress } from './wordpress-article.mjs'

const blog = 'https://makingthematrix.wordpress.com'
const url = `${blog}/2020/12/08/functions-part-1/`
const upload = `${blog}/wp-content/uploads/2020/12/map.png`
const lion = 'https://zabierzswegolwa.wordpress.com'
const lesson = `${lion}/2015/12/15/se-mettre-1/`
const cover = `${lion}/wp-content/uploads/2016/03/cover.png`
const scrawl = (body, rule = `background-image: url( ${cover}?w=1406&#038;h=818&#038;crop=1 );\n\t\t\tbackground-size: cover;`) => `<header>Site header</header><style type="text/css" id="scrawl-featured-header">.featured-header-image {\n\t\t\t${rule}\n\t\t}</style><div class="featured-header-image"><h1 class="entry-title"><a id="scroll-to-content" href="#post-107">se mettre (1)</a></h1></div><article id="post-107" class="post-107 post type-post status-publish format-standard has-post-thumbnail hentry tag-francuski"><div class="entry-content">${body}</div></article><footer>Comments</footer>`
const video = 'https://youtu.be/example'
const externalImage = 'https://example.org/screenshot?original=1'
const page = body => `<header>Site header</header><article><h1 class="entry-title">Functions #1:&nbsp;Intro</h1><div class="entry-content">${body}</div></article><footer>Comments</footer>`
const example = page(`<ul><li><a class="wp-block-social-link-anchor" href="${video}"><svg><path/></svg><span>YouTube</span></a></li></ul>
<p>Keep <em>this</em> first.<br>New line</p><div id="atatags-123"><script>Ad</script></div>
<h4>Example</h4><pre><code>val answer = 42</code></pre>
<figure><a href="${upload}"><img src="${upload}?w=300" data-orig-file="${upload}" alt="Map"></a><figcaption>A caption</figcaption></figure>
<p><img src="${externalImage}"></p><p>Closing invitation.</p><div id="jp-post-flair">Share this post</div>`)

const sample = () => sharp({ create: { width: 4, height: 3, channels: 3, background: '#336699' } })
const png = await sample().png().toBuffer()
function fixture() {
  const tmp = mkdtempDisposableSync(join(tmpdir(), 'wp-draft-test-'))
  mkdirSync(join(tmp.path, '_posts')); mkdirSync(join(tmp.path, 'assets'))
  return tmp
}
function setup(html = example, image = () => new Response(png, { headers: { 'content-type': 'image/png' } })) {
  const requests = [], lines = []
  return { requests, lines, options: { print: line => lines.push(line), request: async destination => {
    requests.push(destination)
    if (destination === url) return new Response(html, { headers: { 'content-type': 'text/html' } })
    if (destination.startsWith(`${blog}/wp-content/uploads/`)) return image(destination)
    throw new Error(`Unexpected request: ${destination}`)
  } } }
}

test('preview reads only the article; apply creates a real unpublished draft without fetching external services', async () => {
  using tmp = fixture()
  const { options, requests, lines } = setup()
  const preview = await importPost(tmp.path, url, options)
  assert.deepEqual(requests, [url]); assert.deepEqual(readdirSync(join(tmp.path, '_posts')), []); assert.deepEqual(readdirSync(join(tmp.path, 'assets')), [])
  assert.match(lines.join('\n'), /First:.*YouTube/); assert.match(lines.join('\n'), /Last:.*Closing invitation/)
  await assert.rejects(importPost(tmp.path, url, { ...options, apply: true, expect: 'outdated' }), /differs/)
  await importPost(tmp.path, url, { ...options, apply: true, expect: preview.id })
  assert.deepEqual(requests, [url, url, url, upload]); assert.deepEqual(readFileSync(join(tmp.path, preview.plan.media[0].path)), png)
  assert.equal([...inspectPosts(tmp.path)][0].status, 'unpublished')
  assert.deepEqual(readdirSync(join(tmp.path, '_posts')), [preview.plan.name])
  const file = join(tmp.path, '_posts', preview.plan.name), before = readFileSync(file)
  await assert.rejects(importPost(tmp.path, url, { ...options, apply: true }), /blockers/)
  assert.deepEqual(readFileSync(file), before)
})

function draftHeader(root, name) {
  const text = readFileSync(join(root, '_posts', name), 'utf8')
  return parseYaml(/^---\n([\s\S]*?)\n---\n/.exec(text)[1])
}

function identity(name) {
  const { date, slug } = postFilenameParts(name)
  return { id: `${date}-${slug}`, date, author: 'maciej-gorywoda' }
}

test('imports the optional labels supplied, defaulting omitted ones from the source blog convention', async () => {
  for (const [flags, labels] of [
    [{}, { tags: ['programming'], language: 'English' }],
    [{ tags: ' programming, scala,programming, 2026, true, C# ' }, { tags: ['programming', 'scala', '2026', 'true', 'C#'], language: 'English' }],
    [{ language: ' Português do Brasil ' }, { language: 'Português do Brasil', tags: ['programming'] }],
    [{ tags: 'new: tag, "quoted"', language: 'No' }, { tags: ['new: tag', '"quoted"'], language: 'No' }],
  ]) {
    using tmp = fixture()
    const { options, lines } = setup()
    const preview = await importPost(tmp.path, url, { ...options, ...flags })
    for (const [key, value] of Object.entries(labels)) assert.ok(lines[0].split('\n').includes(`${key}: ${JSON.stringify(value)}`))
    const defaulted = ['tags', 'language'].filter(key => flags[key] === undefined)
    if (defaulted.length) assert.ok(lines[0].split('\n').includes(`Labels applied from the makingthematrix blog's convention: ${defaulted.join(', ')}`))
    assert.deepEqual(readdirSync(join(tmp.path, '_posts')), [])
    await importPost(tmp.path, url, { ...options, ...flags, apply: true, expect: preview.id })
    assert.deepEqual(draftHeader(tmp.path, preview.plan.name), { layout: 'post', ...identity(preview.plan.name), title: preview.plan.title, published: false, ...labels })
  }
})

test('per-blog conventions supply default labels; explicit flags override field by field', () => {
  assert.deepEqual(applyBlogConvention({}, 'makingthematrix'), { labels: { tags: ['programming'], language: 'English' }, defaulted: ['tags', 'language'], recorded: true })
  assert.deepEqual(applyBlogConvention({}, 'zabierzswegolwa'), { labels: { tags: ['francuski'], language: 'Polish' }, defaulted: ['tags', 'language'], recorded: true })
  assert.deepEqual(applyBlogConvention({}, 'farewelltothesun'), { labels: { tags: ['archeologia'], language: 'Polish' }, defaulted: ['tags', 'language'], recorded: true })
  assert.deepEqual(applyBlogConvention({ tags: ['scala'] }, 'makingthematrix'), { labels: { tags: ['scala'], language: 'English' }, defaulted: ['language'], recorded: true })
  assert.deepEqual(applyBlogConvention({ tags: ['notes'], language: 'Polski' }, 'zabierzswegolwa'), { labels: { tags: ['notes'], language: 'Polski' }, defaulted: [], recorded: true })
  assert.deepEqual(applyBlogConvention({}, 'a-future-blog'), { labels: {}, defaulted: [], recorded: false })
})

test('imports from the farewelltothesun.blog custom domain with its convention labels and own-domain uploads', async () => {
  const sun = 'https://farewelltothesun.blog', article = `${sun}/2026/07/30/ekranizacje-iliady-i-odysei/`
  const address = postAddress(article)
  assert.equal(address.name, '2026-07-30-Ekranizacje-Iliady-I-Odysei.md')
  assert.equal(address.slug, 'ekranizacje-iliady-i-odysei')
  for (const origin of ['https://farewelltothesun.wordpress.com', 'http://farewelltothesun.blog']) assert.throws(() => postAddress(article.replace(sun, origin)))
  const cover = `${sun}/wp-content/uploads/2026/07/cover.png`
  const html = page(`<p><img src="https://i0.wp.com/farewelltothesun.blog/wp-content/uploads/2026/07/cover.png?resize=600%2C338" data-orig-file="${cover}" alt="Okładka"></p><p>Ostatni akapit. <a href="https://farewelltothesun.files.wordpress.com/2026/07/other.png">Other</a></p>`)
  using tmp = fixture()
  const requests = [], lines = []
  const options = { print: line => lines.push(line), request: async destination => {
    requests.push(destination)
    if (destination === article) return new Response(html, { headers: { 'content-type': 'text/html' } })
    if (destination === cover) return new Response(png, { headers: { 'content-type': 'image/png' } })
    throw new Error(`Unexpected request: ${destination}`)
  } }
  const preview = await importPost(tmp.path, article, options)
  assert.deepEqual(preview.plan.media, [{ url: cover, path: 'assets/posts/ekranizacje-iliady-i-odysei/cover.png' }])
  assert.match(preview.plan.markdown, /!\[Okładka\]\(\/assets\/posts\/ekranizacje-iliady-i-odysei\/cover\.png\)/)
  assert.match(preview.plan.markdown, /https:\/\/farewelltothesun\.files\.wordpress\.com\/2026\/07\/other\.png/)
  for (const line of ['tags: ["archeologia"]', 'language: "Polish"', "Labels applied from the farewelltothesun blog's convention: tags, language"]) assert.ok(lines[0].split('\n').includes(line))
  await importPost(tmp.path, article, { ...options, apply: true, expect: preview.id })
  assert.deepEqual(requests, [article, article, cover])
  assert.deepEqual(draftHeader(tmp.path, preview.plan.name), { layout: 'post', ...identity(preview.plan.name), title: preview.plan.title, published: false, tags: ['archeologia'], language: 'Polish' })
})

test('preview ID pins normalized tags and language before media downloads or writes', async () => {
  using tmp = fixture()
  const { options, requests } = setup()
  const flags = { tags: 'programming,scala', language: 'English' }
  const preview = await importPost(tmp.path, url, { ...options, ...flags })
  for (const changes of [{ tags: 'scala' }, { language: 'Polski' }, { tags: undefined }]) {
    await assert.rejects(importPost(tmp.path, url, { ...options, ...flags, ...changes, apply: true, expect: preview.id }), /differs/)
  }
  const same = await importPost(tmp.path, url, { ...options, ...flags, language: undefined })
  assert.equal(same.id, preview.id)
  assert.ok(requests.every(destination => destination === url))
  assert.deepEqual(readdirSync(join(tmp.path, '_posts')), [])
  await importPost(tmp.path, url, { ...options, tags: ' programming, scala,scala ', language: ' English ', apply: true, expect: preview.id })
})

test('invalid import labels fail before any fetch or write', async () => {
  using tmp = fixture()
  const { options, requests } = setup()
  for (const [key, invalid] of Object.entries({ tags: ['', 'a,,b', ',scala', 'a, ', 'a\nb'], language: [' ', 'English,Polski', 'English\nPolski'] })) {
    for (const value of invalid) await assert.rejects(importPost(tmp.path, url, { ...options, [key]: value, apply: true }), new RegExp(`--${key}`))
  }
  assert.deepEqual(requests, []); assert.deepEqual(readdirSync(join(tmp.path, '_posts')), [])
})

test('a later bad download or redirect leaves no draft or partial media folder', async () => {
  using tmp = fixture()
  for (const failure of [() => new Response('<html>Not an image</html>'), () => new Response(png, { status: 404 }), () => Response.redirect(externalImage)]) {
    const { options, requests } = setup(page(`<img src="${upload}"><img src="${upload.replace('map.png', 'other.png')}">`), u => u === upload ? new Response(png) : failure())
    await assert.rejects(importPost(tmp.path, url, { ...options, apply: true }), /expected|download|Refusing/i)
    assert.equal(requests.length, 3); assert.deepEqual(readdirSync(join(tmp.path, '_posts')), []); assert.deepEqual(readdirSync(join(tmp.path, 'assets')), [])
  }
})

test('redirects cannot substitute resized, different or truncated uploads', async () => {
  using tmp = fixture()
  for (const reply of [Response.redirect(`https://i0.wp.com/${new URL(upload).host}${new URL(upload).pathname}`), Response.redirect(upload + '?w=30'), Response.redirect(upload.replace('map.png', 'other.png')), new Response(png.subarray(0, 8), { headers: { 'content-type': 'image/png' } })]) {
    const { options } = setup(example, () => reply)
    await assert.rejects(importPost(tmp.path, url, { ...options, apply: true }), /Refusing|complete png/)
    assert.deepEqual(readdirSync(join(tmp.path, '_posts')), [])
  }
})

test('uses the final document URL and declared charset when planning', async () => {
  using tmp = fixture()
  const html = page('<a href="notes.pdf">Café</a>')
  const request = async dest => dest === url ? Response.redirect(url.slice(0, -1)) : new Response(Buffer.from(html, 'latin1'), { headers: { 'content-type': 'text/html; charset=windows-1252' } })
  const { plan } = await importPost(tmp.path, url, { request, print: () => {} })
  assert.match(plan.markdown, /Café/); assert.deepEqual(plan.external, [`${blog}/2020/12/08/notes.pdf`])
  await assert.rejects(importPost(tmp.path, url, { request: async () => new Response(Buffer.from([0xff]), { headers: { 'content-type': 'text/html' } }) }), /encoded data/)
})

test('non-breaking spaces become standard spaces in every imported text', () => {
  const html = `<p>Foo&nbsp;bar\u00a0baz</p><pre><code>a\u00a0b</code></pre><figure><img src="${upload}" alt="map\u00a0of\u00a0Paris"></figure>`
  const p = planArticle(url, page(html))
  assert.ok(!p.markdown.includes('\u00a0'), p.markdown)
  assert.match(p.markdown, /Foo bar baz/)
  assert.match(p.markdown, /```\na b\n```/)
  assert.match(p.markdown, /map of Paris/)
})

test('installation failure cleans owned directories and never removes a competing edit', () => {
  for (const collision of ['none', 'replaced', 'edited']) {
    using tmp = fixture()
    const p = planArticle(url, example), file = join(tmp.path, p.media[0].path)
    const commit = (lock, target) => {
      if (collision === 'replaced') rmSync(file)
      if (collision !== 'none') writeFileSync(file, 'maintainer image')
      writeFileSync(target, 'maintainer post'); linkSync(lock, target)
    }
    assert.throws(() => installDraft(tmp.path, p, new Map([[p.media[0].path, png]]), commit), collision === 'none' ? /EEXIST/ : /preserved changed/)
    assert.deepEqual(readdirSync(join(tmp.path, '_posts')), [p.name]); assert.equal(readFileSync(join(tmp.path, '_posts', p.name), 'utf8'), 'maintainer post')
    if (collision === 'none') assert.deepEqual(readdirSync(join(tmp.path, 'assets')), [])
    else assert.equal(readFileSync(file, 'utf8'), 'maintainer image')
  }
})

test('interruption during downloads leaves no destination and all independent conflicts are visible', async () => {
  using tmp = fixture()
  const stop = new AbortController()
  const { options } = setup(example, () => { stop.abort(new Error('interrupted')); return new Response(png) })
  await assert.rejects(importPost(tmp.path, url, { ...options, apply: true, signal: stop.signal }), /interrupted/)
  assert.deepEqual(readdirSync(join(tmp.path, '_posts')), []); assert.deepEqual(readdirSync(join(tmp.path, 'assets')), [])
  mkdirSync(join(tmp.path, 'assets/posts/functions-part-1'), { recursive: true })
  for (const f of ['.post-new-functions-part-1', '2025-01-02-Functions-Part-1.md']) writeFileSync(join(tmp.path, '_posts', f), 'existing')
  const result = await importPost(tmp.path, url, setup().options)
  assert.equal(result.blockers.length, 3)
})

test('CLI receiving SIGINT during final installation leaves a complete import, not a stranded lock', () => {
  using tmp = fixture()
  for (const f of ['post-import.mjs', 'post-labels.mjs', 'draft-install.mjs', 'import-media.mjs', 'wordpress-article.mjs', 'wordpress-source.mjs', 'post-inputs.mjs', 'srcset.mjs']) copyFileSync(join(import.meta.dirname, f), join(tmp.path, f))
  symlinkSync(join(import.meta.dirname, 'node_modules'), join(tmp.path, 'node_modules'), 'dir')
  const html = page(`<img src="${upload}"><img src="${upload.replace('map.png', 'other.png')}">`)
  writeFileSync(join(tmp.path, 'offline.mjs'), `import fs from 'node:fs'; import {syncBuiltinESMExports} from 'node:module';
    globalThis.fetch = async url => url === ${JSON.stringify(url)} ? new Response(${JSON.stringify(html)}, {headers:{'content-type':'text/html'}}) : new Response(Buffer.from('${png.toString('base64')}', 'base64'));
    const write = fs.writeFileSync; let count = 0; fs.writeFileSync = (...args) => { const result = write(...args); if(++count === 2) process.kill(process.pid, 'SIGINT'); return result }; syncBuiltinESMExports();`)
  const run = spawnSync(process.execPath, ['--import', './offline.mjs', 'post-import.mjs', url, '--tags', 'programming,scala', '--language', 'English', '--apply'], { cwd: tmp.path, encoding: 'utf8', timeout: 10000 })
  assert.deepEqual(readdirSync(join(tmp.path, '_posts')), ['2020-12-08-Functions-Part-1.md'], run.stderr)
  const header = draftHeader(tmp.path, '2020-12-08-Functions-Part-1.md')
  assert.deepEqual(header.tags, ['programming', 'scala']); assert.equal(header.language, 'English')
  for (const file of ['map.png', 'other.png']) assert.deepEqual(readFileSync(join(tmp.path, 'assets/posts/functions-part-1', file)), png)
})

test('finalization rejects a changed lock, missing illustration or newly restored dated owner', () => {
  for (const change of ['lock', 'media', 'owner']) {
    using tmp = fixture()
    const p = planArticle(url, example), posts = join(tmp.path, '_posts'), lock = join(posts, '.post-new-'+p.slug)
    const other = '2025-01-01-Functions-Part-1.md', replacement = '---\npublished: true\n---\nNot the import'
    const commit = (source, target) => {
      if (change === 'lock') { rmSync(lock); writeFileSync(lock, replacement) }
      if (change === 'media') rmSync(join(tmp.path, p.media[0].path))
      if (change === 'owner') writeFileSync(join(posts, other), replacement)
      linkSync(source, target)
      assert.match(readFileSync(target, 'utf8'), /published: false/)
    }
    assert.throws(() => installDraft(tmp.path, p, new Map([[p.media[0].path, png]]), commit), /changed|claimed/)
    assert.deepEqual(readdirSync(posts), change === 'owner' ? [other] : change === 'lock' ? ['.post-new-'+p.slug] : [])
    if (change !== 'media') assert.equal(readFileSync(change === 'lock' ? lock : join(posts, other), 'utf8'), replacement)
    assert.deepEqual(readdirSync(join(tmp.path, 'assets')), [])
  }
})

test('rollback never unlinks an atomic save made while it checks the removed candidate', t => {
  using tmp = fixture()
  const p = planArticle(url, example), path = join(tmp.path, p.media[0].path)
  const read = fs.readFileSync
  let failing = false, saved = false
  t.mock.method(fs, 'readFileSync', (...args) => {
    const bytes = read(...args)
    if (failing && !saved && bytes.equals(png)) {
      saved = true; writeFileSync(path+'.tmp', 'atomic editor save'); fs.renameSync(path+'.tmp', path)
    }
    return bytes
  })
  syncBuiltinESMExports()
  try {
    assert.throws(() => installDraft(tmp.path, p, new Map([[p.media[0].path, png]]), () => { failing = true; throw new Error('forced rollback') }), /forced rollback/)
  } finally { t.mock.restoreAll(); syncBuiltinESMExports() }
  assert.ok(saved); assert.equal(readFileSync(path, 'utf8'), 'atomic editor save'); assert.deepEqual(readdirSync(join(tmp.path, '_posts')), [])
})

test('rollback keeps both editor versions if a changed candidate cannot be restored exclusively', t => {
  using tmp = fixture()
  const p = planArticle(url, example), file = join(tmp.path, p.media[0].path), rename = fs.renameSync
  let recovery
  t.mock.method(fs, 'renameSync', (from, to) => {
    if (from === file) {
      writeFileSync(file+'.tmp', 'first editor save'); rename(file+'.tmp', file)
      rename(file, to); recovery = to; writeFileSync(file, 'later editor save')
    } else rename(from, to)
  })
  syncBuiltinESMExports()
  try {
    assert.throws(() => installDraft(tmp.path, p, new Map([[p.media[0].path, png]]), () => { throw new Error('rollback') }), err => recovery && err.message.includes(recovery))
  } finally { t.mock.restoreAll(); syncBuiltinESMExports() }
  assert.equal(readFileSync(recovery, 'utf8'), 'first editor save'); assert.equal(readFileSync(file, 'utf8'), 'later editor save'); assert.deepEqual(readdirSync(join(tmp.path, '_posts')), [])
})

test('a close failure cleans earlier staged images, directories and the lock', t => {
  using tmp = fixture()
  const p = planArticle(url, page(`<img src="${upload}"><img src="${upload.replace('map', 'other')}">`))
  const close = fs.closeSync
  let count = 0
  t.mock.method(fs, 'closeSync', fd => { close(fd); if (++count === 4) throw new Error('injected close failure') })
  syncBuiltinESMExports()
  try {
    assert.throws(() => installDraft(tmp.path, p, new Map(p.media.map(m => [m.path, png]))), /injected close failure/)
  } finally { t.mock.restoreAll(); syncBuiltinESMExports() }
  assert.deepEqual(readdirSync(join(tmp.path, '_posts')), []); assert.deepEqual(readdirSync(join(tmp.path, 'assets')), [])
})

function intercept(t, method, hook, action) {
  const original = fs[method]
  t.mock.method(fs, method, (...args) => hook(original, ...args)); syncBuiltinESMExports()
  try { return action() } finally { t.mock.restoreAll(); syncBuiltinESMExports() }
}

const oneImage = planArticle(url, example)
const installImage = (root, commit) => installDraft(root, oneImage, new Map([[oneImage.media[0].path, png]]), commit)

test('rollback does not traverse a moved media subtree through its replacement symlink', () => {
  for (const relative of [oneImage.mediaDir, 'assets/posts', 'assets']) {
    using tmp = fixture(), outside = fixture()
    const dir = join(tmp.path, relative), moved = join(outside.path, 'moved')
    assert.throws(() => installImage(tmp.path, (src, dst) => {
      fs.renameSync(dir, moved); symlinkSync(moved, dir, 'dir'); linkSync(src, dst)
    }), /Directory changed/)
    assert.deepEqual(readFileSync(join(moved, oneImage.media[0].path.slice(relative.length + 1))), png)
    assert.deepEqual(readdirSync(join(tmp.path, '_posts')), []); assert.ok(fs.lstatSync(dir).isSymbolicLink())
  }
})

test('final listing requires the dated post under its exact filename', t => {
  using tmp = fixture()
  const posts = join(tmp.path, '_posts'), target = join(posts, oneImage.name)
  let linked = false, checkedToken = false, removed = false
  const read = fs.readFileSync
  t.mock.method(fs, 'readFileSync', (...args) => {
    const bytes = read(...args)
    if (linked && /^[0-9a-f-]{36}$/.test(bytes.toString())) checkedToken = true
    return bytes
  })
  intercept(t, 'readdirSync', (list, path, ...args) => {
    if (checkedToken && !removed && path === posts) { rmSync(target); removed = true }
    return list(path, ...args)
  }, () => assert.throws(() => installImage(tmp.path, (src, dst) => { linkSync(src, dst); linked = true }), /Missing or changed/))
  assert.ok(removed); assert.deepEqual(readdirSync(posts), []); assert.deepEqual(readdirSync(join(tmp.path, 'assets')), [])
})

test('unexpected or differently spelled attachments survive a rejected final inventory', () => {
  for (const change of ['extra', 'case']) {
    using tmp = fixture()
    const dir = join(tmp.path, oneImage.mediaDir), name = change === 'extra' ? 'extra.png' : 'Map.png'
    assert.throws(() => installImage(tmp.path, (src, dst) => {
      if (change === 'extra') writeFileSync(join(dir, name), png)
      else fs.renameSync(join(dir, 'map.png'), join(dir, name))
      linkSync(src, dst)
    }), /inventory changed|Missing or changed/)
    assert.deepEqual(readdirSync(dir), [name]); assert.deepEqual(readFileSync(join(dir, name)), png); assert.deepEqual(readdirSync(join(tmp.path, '_posts')), [])
  }
})

test('directory rollback captures before deleting and reports a replacement by its recovery name', t => {
  using tmp = fixture()
  const dir = join(tmp.path, oneImage.mediaDir)
  let held, identity
  intercept(t, 'renameSync', (rename, src, dst) => {
    if (src === dir) {
      fs.rmdirSync(dir); mkdirSync(dir); identity = fs.lstatSync(dir).ino; held = dst
    }
    return rename(src, dst)
  }, () => assert.throws(() => installImage(tmp.path, () => { throw new Error('rollback') }), err => held && err.message.includes(held)))
  assert.equal(fs.lstatSync(held).ino, identity); assert.deepEqual(readdirSync(join(tmp.path, '_posts')), [])
})

test('an unknown identity immediately after mkdir identifies the exact directory needing recovery', t => {
  using tmp = fixture()
  const dir = join(tmp.path, oneImage.mediaDir)
  let fault = true
  intercept(t, 'lstatSync', (stat, path, ...args) => {
    if (path === dir && fault && existsSync(dir)) { fault = false; throw new Error('injected EIO') }
    return stat(path, ...args)
  }, () => assert.throws(() => installImage(tmp.path), err => err.message.includes(`ownership unknown: ${dir}`)))
  assert.deepEqual(readdirSync(dir), []); assert.deepEqual(readdirSync(join(tmp.path, '_posts')), [])
  fs.rmdirSync(dir); installImage(tmp.path); assert.deepEqual(readdirSync(dir), ['map.png'])
})

test('a successor lock acquired after capture does not turn a successful import into failure', t => {
  using tmp = fixture()
  const lock = join(tmp.path, '_posts', '.post-new-'+oneImage.slug)
  intercept(t, 'renameSync', (rename, src, dst) => {
    rename(src, dst); if (src === lock) writeFileSync(lock, 'next writer', { flag: 'wx' })
  }, () => installImage(tmp.path))
  assert.equal(readFileSync(lock, 'utf8'), 'next writer'); assert.deepEqual([...inspectPosts(tmp.path)].map(p => p.status), ['unpublished'])
})

test('40 images under a 40-descriptor limit roll back cleanly and retry successfully', { skip: process.platform === 'win32' }, () => {
  using tmp = fixture()
  const p = planArticle(url, page(Array.from({length:40}, (_,i) => `<img src="${upload.replace('map', i)}">`).join('')))
  const script = `import assert from 'node:assert/strict'; import {installDraft} from ${JSON.stringify(new URL('./draft-install.mjs', import.meta.url).href)}; const p=${JSON.stringify(p)}, d=new Map(p.media.map(m=>[m.path,Buffer.from('test')])); assert.throws(()=>installDraft(process.cwd(),p,d,()=>{throw Error('retry import')}),/retry import/); installDraft(process.cwd(),p,d)`
  const run = spawnSync('sh', ['-c','ulimit -n 40 && exec "$@"','sh',process.execPath,'--input-type=module','-e',script], { cwd: tmp.path, encoding: 'utf8' })
  assert.equal(run.status, 0, run.stderr); assert.equal(readdirSync(join(tmp.path, p.mediaDir)).length, 40)
})

test('BOM overrides HTTP, HTTP overrides meta, and meta alone preserves legacy article text', async () => {
  using tmp = fixture()
  for (const [meta, codec, bom, header] of [['windows-1252','utf8','\ufeff','windows-1252'],['utf-8','latin1','','windows-1252'],['windows-1252','latin1','','']]) {
    const bytes = Buffer.from(`${bom}<meta charset="${meta}">`+page('<p>Café</p>'), codec)
    const result = await importPost(tmp.path, url, { print: () => {}, request: () => new Response(bytes, {headers:{'content-type':'text/html'+(header ? '; charset='+header : '')}}) })
    assert.equal(result.plan.markdown, 'Café')
  }
})

test('ISO-2022-JP declared by HTTP or meta imports Japanese text, not ASCII escape codes', async () => {
  for (const meta of [false, true]) {
    using tmp = fixture()
    const japanese = Buffer.from('1b2442467c4b5c386c1b2842','hex').toString('latin1')
    const html = (meta ? '<meta charset="iso-2022-jp">' : '') + page(`<p>${japanese}</p>`)
    const request = () => new Response(Buffer.from(html,'latin1'), {headers:{'content-type': meta ? 'text/html' : 'text/html; charset=ISO-2022-JP'}})
    const { plan } = await importPost(tmp.path, url, { apply:true, request, print:()=>{} })
    assert.equal(plan.markdown, '日本語'); assert.ok(readFileSync(join(tmp.path, '_posts', plan.name), 'utf8').includes('日本語'))
  }
})

test('direct upload aliases share one download and click target without allowing optimizer redirects', async () => {
  using tmp = fixture()
  const alias = upload.replace(`${blog}/wp-content/uploads`, 'https://makingthematrix.files.wordpress.com')
  const requests = [], html = page(`<a href="${alias}"><img src="${upload}" alt="Map"></a>`)
  const {plan} = await importPost(tmp.path, url, {apply:true, print:()=>{}, request: dest => {
    requests.push(dest); return dest === url ? new Response(html,{headers:{'content-type':'text/html'}}) : dest === alias ? Response.redirect(upload) : new Response(png)
  }})
  assert.deepEqual(requests, [url,alias,upload]); assert.equal(plan.media.length, 1); assert.equal(plan.markdown, `[![Map](/${plan.media[0].path})](/${plan.media[0].path})`)
})

test('a mixed-case optimizer hostname and percent-escape case variants identify one original', async () => {
  using tmp = fixture()
  const direct = cover.replace('cover.png', 'caf%C3%A9.png')
  const alias = direct.replace('.wordpress.com/wp-content/uploads', '.files.wordpress.com').replace('%C3%A9', '%c3%a9')
  const proxy = direct.replace(lion, 'https://i1.wp.com/ZabierzSwegoLwa.FILES.wordpress.com').replace('/wp-content/uploads', '')
  const html = page(`<a href="${alias}"><img src="${proxy}?w=200" alt="Test"></a>`), calls = []
  const { plan } = await importPost(tmp.path, lesson, {apply:true, print:()=>{}, request: dest => {
    calls.push(dest)
    return dest === lesson ? new Response(html, {headers:{'content-type':'text/html'}}) : dest === alias ? Response.redirect(direct) : new Response(png)
  }})
  assert.deepEqual(calls, [lesson, alias, direct]); assert.equal(plan.media.length, 1)
  assert.equal(plan.markdown, `[![Test](/${plan.media[0].path})](/${plan.media[0].path})`)
})

test('both supported blogs copy only their own uploads and refuse cross-blog redirects', async () => {
  for (const [article, local, remote] of [[lesson, cover, upload], [url, upload, cover]]) {
    using tmp = fixture()
    const alias = local.replace('.wordpress.com/wp-content/uploads/', '.files.wordpress.com/')
    const proxy = local.replace('https://', 'https://i0.wp.com/') + '?w=200'
    const html = page(`<img src="${remote}" alt="External"><a href="${alias}"><img src="${proxy}" alt="Local"></a>`)
    const p = planArticle(article, html)
    assert.deepEqual(p.blockers, []); assert.deepEqual(p.external, [remote]); assert.deepEqual(p.media.map(m => m.url), [alias])
    for (const redirectArticle of [true, false]) {
      const calls = []
      await assert.rejects(importPost(tmp.path, article, {apply:true, print:()=>{}, request: dest => {
        calls.push(dest)
        if (redirectArticle) return Response.redirect(article.replace(new URL(article).host, new URL(remote).host))
        return dest === article ? new Response(html, {headers:{'content-type':'text/html'}}) : Response.redirect(local.replace(new URL(local).host, new URL(remote).host))
      }}), /Refusing redirect/)
      assert.deepEqual(calls, redirectArticle ? [article] : [article, alias])
      assert.deepEqual(readdirSync(join(tmp.path, '_posts')), [])
    }
  }
  for (const origin of ['http://zabierzswegolwa.wordpress.com','https://zabierzswegolwa.wordpress.com.example.org','https://user@zabierzswegolwa.wordpress.com','https://other.wordpress.com']) assert.throws(() => postAddress(lesson.replace(lion, origin)))
})

test('the Scrawl featured title and background illustration become the draft opening', async () => {
  using tmp = fixture()
  const html = scrawl('<blockquote><p><strong>Transpercé</strong> par une épée, il <strong>s&rsquo;est mis à crier</strong>.</p></blockquote><p style="text-align:justify;">Słowo.</p>')
  const request = async dest => dest === lesson ? new Response(html, { headers: { 'content-type': 'text/html' } }) : new Response(png)
  const { plan, id } = await importPost(tmp.path, lesson, { print: () => {}, request })
  assert.equal(plan.title, 'se mettre (1)'); assert.equal(plan.name, '2015-12-15-Se-Mettre-1.md')
  assert.match(plan.first, /blockquote.*Transpercé/); assert.match(plan.last, /Słowo/)
  assert.deepEqual(plan.media.map(m => m.path), ['assets/posts/se-mettre-1/cover.png'])
  assert.ok(plan.markdown.startsWith(`![](/assets/posts/se-mettre-1/cover.png)\n\n> **Transpercé** par une épée, il **s’est mis à crier**.`))
  assert.ok(plan.warnings.some(w => /Add alt text.*se-mettre-1/.test(w)))
  await importPost(tmp.path, lesson, { apply: true, expect: id, print: () => {}, request })
  const draft = readFileSync(join(tmp.path, '_posts/2015-12-15-Se-Mettre-1.md'), 'utf8')
  assert.match(draft, /^---\nlayout: post\nid: "2015-12-15-se-mettre-1"\ntitle: "se mettre \(1\)"\ndate: "2015-12-15"\nauthor: "maciej-gorywoda"\npublished: false\ntags: \["francuski"\]\nlanguage: "Polish"\n---\n\n!\[\]\(\/assets\/posts\/se-mettre-1\/cover\.png\)/)
  assert.deepEqual(readFileSync(join(tmp.path, 'assets/posts/se-mettre-1/cover.png')), png)
})

test('featured illustrations are localized only when unambiguous and usable', () => {
  for (const [rule, check] of [
    [`background-image: url( ${cover} ); background-image: url( ${cover.replace('cover', 'other')} );`, p => { assert.match(p.blockers.join(' '), /several background images/); assert.deepEqual(p.media, []) }],
    [`background-image: url( ${lion}/wp-content/uploads/2016/03/notes.txt );`, p => { assert.match(p.blockers.join(' '), /Unsupported upload/); assert.deepEqual(p.media, []) }],
    [`background-image: url( https://example.org/painting.png );`, p => {
      assert.deepEqual(p.blockers, []); assert.deepEqual(p.media, [])
      assert.ok(p.markdown.startsWith('![](https://example.org/painting.png)'))
      assert.ok(p.warnings.some(w => /featured illustration kept at its remote address/.test(w)))
    }],
    [`BACKGROUND-IMAGE: URL( "${cover}?w=2" );`, p => {
      assert.deepEqual(p.blockers, []); assert.deepEqual(p.media.map(m => m.path), ['assets/posts/se-mettre-1/cover.png'])
      assert.ok(p.markdown.startsWith('![](/assets/posts/se-mettre-1/cover.png)'))
    }],
    [`background-size: cover;`, p => { assert.deepEqual(p.blockers, []); assert.deepEqual(p.media, []); assert.ok(p.markdown.startsWith('Słowo.')) }],
  ]) {
    const p = planArticle(lesson, scrawl('<p>Słowo.</p>', rule))
    assert.equal(p.title, 'se mettre (1)')
    check(p)
  }
  const plain = planArticle(`${lion}/2019/05/25/fleur-de-lis/`, '<header>Site header</header><article id="post-8710"><header><h1 class="entry-title">Fleur de lis</h1></header><div class="entry-content"><p>Plain.</p></div></article><footer>Comments</footer>')
  assert.equal(plain.title, 'Fleur de lis'); assert.deepEqual(plain.media, []); assert.ok(plain.markdown.startsWith('Plain.'))
  assert.throws(() => planArticle(lesson, scrawl('<p>Słowo.</p>').replace('<header>Site header</header>', '<header>Site header<h1 class="entry-title">Duplicate</h1></header>')), /Expected one article title; found 2/)
})

test('apply checks readable media and rejects corrupt records before installing anything', async () => {
  const pdf = await PDFDocument.create(); pdf.addPage([100,100]).drawText('Map')
  const good = { png, jpg:await sample().jpeg().toBuffer(), webp:await sample().webp().toBuffer(), gif:await sample().gif().toBuffer(), pdf:await pdf.save() }
  const badPng = Buffer.from(png); badPng[badPng.indexOf('IDAT')+4] ^= 1
  const emptyWebp = Buffer.alloc(30); emptyWebp.write('RIFF'); emptyWebp.writeUInt32LE(22,4); emptyWebp.write('WEBPVP8X',8); emptyWebp.writeUInt32LE(10,16)
  const bad = { png:badPng, jpg:Buffer.from([255,216,255,218,255,217]), webp:emptyWebp, gif:Buffer.from('GIF89a;'), pdf:Buffer.from('%PDF-1.7\nstartxref\n0\n%%EOF') }
  for (const ext of Object.keys(good)) {
    using tmp = fixture()
    const html = page(`<a href="${upload.replace('.png','.'+ext)}">Download map</a>`)
    await assert.rejects(importPost(tmp.path, url, { ...setup(html, () => new Response(bad[ext])).options, apply:true }), /expected complete/)
    assert.deepEqual(readdirSync(join(tmp.path, '_posts')), []); assert.deepEqual(readdirSync(join(tmp.path, 'assets')), [])
    const {plan} = await importPost(tmp.path, url, { ...setup(html, () => new Response(good[ext])).options, apply:true })
    assert.deepEqual(readFileSync(join(tmp.path, plan.media[0].path)), Buffer.from(good[ext]))
  }
})

test('animated PNG with valid container CRCs is not admitted on its static first frame', async () => {
  using tmp = fixture()
  function chunk(name, data) {
    const out = Buffer.alloc(data.length + 12); out.writeUInt32BE(data.length); out.write(name, 4); data.copy(out, 8); out.writeUInt32BE(crc32(out.subarray(4, -4)), out.length - 4); return out
  }
  const info = Buffer.alloc(8); info.writeUInt32BE(2)
  const frame = Buffer.alloc(26); frame.writeUInt32BE(4,4); frame.writeUInt32BE(3,8)
  const next = Buffer.from(frame); next.writeUInt32BE(1)
  const broken = Buffer.from([0,0,0,2,255])
  const animated = Buffer.concat([png.subarray(0,33), chunk('acTL',info), chunk('fcTL',frame), png.subarray(33,-12), chunk('fcTL',next), chunk('fdAT',broken), png.subarray(-12)])
  await assert.rejects(importPost(tmp.path, url, { ...setup(example, () => new Response(animated)).options, apply:true }), /animated PNG manually/)
  assert.deepEqual(readdirSync(join(tmp.path, '_posts')), []); assert.deepEqual(readdirSync(join(tmp.path, 'assets')), [])
})

test('all PDF page references must resolve and each declared count must match the leaves', async () => {
  for (const change of ['dangling', 'count', 'valid']) {
    using tmp = fixture()
    const doc = await PDFDocument.create(); doc.addPage(); const second = doc.addPage()
    if (change === 'dangling') doc.context.delete(second.ref)
    if (change === 'count') doc.catalog.Pages().set(PDFName.of('Count'), PDFNumber.of(1))
    const bytes = await doc.save({addDefaultPage:false}), html = page(`<a href="${upload.replace('.png','.pdf')}">Two pages</a>`)
    const run = importPost(tmp.path, url, { ...setup(html, () => new Response(bytes)).options, apply:true })
    if (change === 'valid') { const {plan} = await run; assert.deepEqual(readFileSync(join(tmp.path, plan.media[0].path)), Buffer.from(bytes)) }
    else { await assert.rejects(run, /complete pdf/); assert.deepEqual(readdirSync(join(tmp.path, '_posts')), []); assert.deepEqual(readdirSync(join(tmp.path, 'assets')), []) }
  }
})

test('never adopts existing media, follows a linked parent, or ignores a dated filename collision', async () => {
  for (const kind of ['existing', 'linked', 'slug', 'lock']) {
    using tmp = fixture()
    const media = join(tmp.path, 'assets/posts')
    if (kind === 'linked') symlinkSync(join(tmp.path, '_posts'), media, 'dir')
    if (kind === 'existing') mkdirSync(join(media, 'Functions-Part-1'), { recursive: true })
    if (kind === 'slug') writeFileSync(join(tmp.path, '_posts/2014-01-01-FUNCTIONS-Part-1.MD'), 'private')
    if (kind === 'lock') writeFileSync(join(tmp.path, '_posts/.post-new-functions-part-1'), 'someone else')
    const { options } = setup()
    await assert.rejects(importPost(tmp.path, url, { ...options, apply: true }), /blockers|EEXIST/)
    assert.equal(existsSync(join(tmp.path, '_posts/2020-12-08-Functions-Part-1.md')), false)
    if (kind === 'lock') assert.equal(readFileSync(join(tmp.path, '_posts/.post-new-functions-part-1'), 'utf8'), 'someone else')
  }
})

test('plans one dated draft from authored blocks, preserving references and mid-article content', () => {
  const p = planArticle(url, example)
  assert.equal(p.title, 'Functions #1: Intro')
  assert.equal(p.name, '2020-12-08-Functions-Part-1.md')
  assert.equal(p.route, '/blog/functions-part-1/')
  assert.match(p.first, /YouTube/); assert.match(p.last, /Closing invitation/)
  const path = 'assets/posts/functions-part-1/map.png'
  assert.deepEqual(p.media, [{ url: upload, path }]); assert.deepEqual(p.external, [video, externalImage])
  assert.ok(p.markdown.includes(`[![Map](/${path})](/${path})`))
  assert.match(p.markdown, /Keep \*this\* first\.\\\nNew line/)
  assert.match(p.markdown, /## Example/); assert.match(p.markdown, /```\nval answer = 42\n```/)
  assert.match(p.markdown, /A caption/); assert.doesNotMatch(p.markdown, /Site header|Comments|Share this post|atatags|\bAd\b/)
  assert.deepEqual(p.blockers, []); assert.match(p.warnings.join('\n'), /alt text/)
})

test('reports authored source boundaries even when their content needs manual migration', () => {
  const p = planArticle(url, page('<iframe src="https://example.org/"></iframe><p>Middle</p><aside>Last note</aside>'))
  assert.match(p.first, /iframe/); assert.match(p.last, /aside.*Last note/); assert.equal(p.blockers.length, 2)
})

test('prefers known originals over placeholders and proxy thumbnails', () => {
  const small = upload.replace('map.png', 'map-300x200.png').replace('https://', 'https://i0.wp.com/')
  for (const img of [`<a href="${upload}"><img src="${small}"></a>`, `<img src="data:image/gif;base64,AA" data-orig-file="${upload}">`, `<img src="${small}" srcset="${small} 300w, ${upload} 800w">`]) {
    const p = planArticle(url, page(img)); assert.deepEqual(p.blockers, []); assert.deepEqual(p.media.map(m => m.url), [upload])
  }
  assert.match(planArticle(url, page(`<img src="${small}">`)).blockers.join(' '), /thumbnail/)
})

test('honors HTML base, canonical identity and inline title spacing', () => {
  const p = planArticle(url, '<base href="https://example.org/"><link rel="canonical" href="/different/">' + page('<img src="/wp-content/uploads/2020/12/map.png">').replace('Functions #1:&nbsp;Intro', '<em>Scala</em>’s<br>type system'))
  assert.equal(p.title, 'Scala’s type system'); assert.match(p.blockers.join(' '), /Canonical/); assert.deepEqual(p.media, []); assert.deepEqual(p.external, ['https://example.org/wp-content/uploads/2020/12/map.png'])
})

test('flags lossy HTML and Nuxt-only syntax outside code', () => {
  const p = planArticle(url, page(`<p>:rocket {{ $doc.title }}</p><pre><a href="${upload}">map</a></pre><p hidden><img src="${upload}"></p><ol reversed start="3"><li value="3">item</li></ol>`))
  for (const kind of ['syntax', 'inside code', 'hidden', 'numbering']) assert.match(p.blockers.join(' '), new RegExp(kind))
  assert.deepEqual(p.media, []); assert.doesNotMatch(p.markdown, /map.png/)
  assert.deepEqual(planArticle(url, page('<pre>:rocket {{ $doc.title }}</pre>')).blockers, [])
})

test('source boundaries and excerpts exclude nested widgets but retain unsupported authored blocks', () => {
  const p = planArticle(url, page('<div><span class="sharedaddy">Top share</span></div><aside>Opening note</aside><p>Closing<span class="sharedaddy">Share</span></p><div> <div class="sharedaddy">Share</div></div>'))
  assert.equal(p.first, '<aside> Opening note'); assert.equal(p.last, '<p> Closing'); assert.match(p.blockers.join(' '), /aside/)
})

test('uses identifiable responsive originals ahead of a placeholder; blocks ambiguity', () => {
  const p = planArticle(url, page(`<img src="/placeholder.gif" srcset="${upload} 1x">`))
  assert.deepEqual(p.blockers, []); assert.deepEqual(p.media.map(m => m.url), [upload]); assert.deepEqual(p.external, [])
  assert.match(planArticle(url, page(`<img src="/placeholder.gif" srcset="${upload} 1x, ${upload.replace('map.png','different.png')} 2x">`)).blockers.join(' '), /responsive/)
})

test('clicking a migrated WordPress thumbnail opens the same original as the inline image', () => {
  const small = upload.replace('map.png', 'map-300x200.png')
  const p = planArticle(url, page(`<a href="${small}"><img data-orig-file="${upload}" src="${small}" alt="Map"></a>`))
  assert.deepEqual(p.blockers, []); assert.deepEqual(p.media.map(m => m.url), [upload]); assert.equal(p.markdown, `[![Map](/${p.media[0].path})](/${p.media[0].path})`)
})

test('visible prose and image labels must survive the Nuxt MDC grammar; code stays literal', () => {
  for (const html of ['<p>CSS (:hover)</p>', `<img src="${externalImage}" alt="A :rocket map">`, '<p>::alert</p><p>Body</p><p>::</p>']) {
    assert.match(planArticle(url, page(html)).blockers.join(' '), /syntax/)
  }
  assert.deepEqual(planArticle(url, page('<p><code>CSS (:hover)</code></p><pre>::alert\nA :rocket map\n::</pre>')).blockers, [])
})

test('alphabetic, Roman and negative ordered list markers need editorial review', () => {
  for (const attr of ['type="A"','type="i"','start="-2"']) assert.match(planArticle(url, page(`<ol ${attr}><li>Example</li></ol>`)).blockers.join(' '), /numbering/)
  assert.deepEqual(planArticle(url, page('<ol type="1" start="3"><li>Example</li></ol>')).blockers, [])
})

test('visibility applies to selected containers, ancestors, and title descendants', () => {
  const source = page(`<p>Prose</p><img src="${upload}">`)
  for (const html of [source.replace('class="entry-content"','hidden class="entry-content"'), '<main hidden>'+source+'</main>']) {
    const p = planArticle(url, html); assert.match(p.blockers.join(' '), /hidden/); assert.deepEqual(p.media, []); assert.equal(p.markdown, '')
  }
  const p = planArticle(url, source.replace('Intro</h1>', 'Intro<span hidden>Secret</span></h1>'))
  assert.equal(p.title, 'Functions #1: Intro'); assert.match(p.blockers.join(' '), /hidden/)
})

test('canonical tokens ignore case and the first base with href wins, even when empty or invalid', () => {
  const article = page('<img src="/wp-content/uploads/2020/12/map.png">')
  assert.match(planArticle(url, '<link rel="alternate Canonical" href="/another-post/">'+article).blockers.join(' '), /Canonical/)
  for (const href of ['', 'https://', 'data:text/plain,hello']) {
    const p = planArticle(url, `<base href="${href}"><base href="https://example.org/">`+article)
    assert.deepEqual(p.media.map(m => m.url), [upload]); if (href) assert.match(p.blockers.join(' '), /base/)
  }
})

test('counts lost reference occurrences even if the destination survives elsewhere', () => {
  const lost = 'https://example.org/only-in-dropped-paragraph'
  const repeated = `<a href="${video}">Video</a><img src="${upload}">`
  for (const ref of [`<img src="${upload}">`, `<a href="${video}">Video</a>`]) {
    const duplicate = planArticle(url, page(`<p>${ref}</p><p data-mdast="ignore">${ref}</p>`))
    assert.match(duplicate.blockers.join(' '), /reference occurrences/)
  }
  const p = planArticle(url, page(`<p>${repeated}</p><p data-mdast="ignore">${repeated}<a href="${lost}">Lost link</a></p>`))
  assert.match(p.blockers.join(' '), /reference/i); assert.deepEqual(p.external, [video]); assert.deepEqual(p.media.map(m => m.url), [upload])
})

test('planner checks emoji transforms, accepting GFM syntax as baseline, including newly generated links', () => {
  assert.match(planArticle(url, page('<p>:+1:</p>')).blockers.join(' '), /syntax/)
  assert.deepEqual(planArticle(url, page('<code>:+1:</code>')).blockers, [])
  assert.deepEqual(planArticle(url, page('<p>Write ~~old~~ here</p>')).blockers, [])
  const p = planArticle(url, page('<p>Write ~~old~~ at www.example.org :+1:.</p>'))
  assert.deepEqual(p.external, ['http://www.example.org']); assert.match(p.blockers.join(' '), /reference/)
})

test('WordPress code paragraphs render as individual fenced examples with their authored lines', async () => {
  const html = '<p>Before <code>filter</code>.</p>' +
    '<p>\n  <code>for (cat in cats) {<br>  if (black(cat)) add(cat)<br>}</code>\n</p>' +
    '<p><code>val names =&nbsp;</code><br>  <code>cats.map(_.name)<br><br>val kept = cats.collect {<br>  case c =&gt; c.name<br>}</code></p>' +
    '<p><code>example:\n<span>\t</span>```\n:+1: {{ $doc.title }}<br></code></p><p>After.</p>'
  const p = planArticle(url, page(html)); assert.deepEqual(p.blockers, [])
  const { body } = await parseMarkdown(p.markdown)
  assert.deepEqual(body.children.map(n => n.tag), ['p', 'pre', 'pre', 'pre', 'p'])
  assert.deepEqual(body.children.filter(n => n.tag === 'pre').map(n => n.children[0].children[0].value), [
    'for (cat in cats) {\n  if (black(cat)) add(cat)\n}\n',
    'val names = \n  cats.map(_.name)\n\nval kept = cats.collect {\n  case c => c.name\n}\n',
    'example:\n    ```\n:+1: {{ $doc.title }}\n\n',
  ])
  assert.ok(p.markdown.includes('example:\n\t```\n'))
  assert.match(p.markdown, /^Before `filter`\./)
})

test('multiline examples stay inside list items; existing pre blocks and inline code keep their form', async () => {
  const html = '<pre><code class="language-scala">val x = 1</code></pre><ul><li><code>first()</code><br>  <code>second()</code></li></ul><p><code>end()</code></p>'
  const plan = planArticle(url, page(html)); assert.deepEqual(plan.blockers, [])
  const { body } = await parseMarkdown(plan.markdown)
  assert.deepEqual(body.children.map(n => n.tag), ['pre','ul','p'])
  assert.equal(body.children[0].props.language, 'scala')
  const [li] = body.children[1].children; assert.equal(li.tag, 'li'); assert.equal(li.children[0].props.code, 'first()\n  second()\n')
  assert.equal(body.children[2].children[0].tag, 'code')
})

test('ambiguous multiline inline code blocks apply without swallowing adjacent prose or links', async () => {
  using tmp = fixture()
  const html = page(`<p>Run <code>first()<br>  next()</code>; <a href="${video}">see why</a>.</p>`)
  const preview = await importPost(tmp.path, url, setup(html).options)
  assert.match(preview.blockers.join(' '), /multiline code/i); assert.deepEqual(preview.plan.external, [video])
  await assert.rejects(importPost(tmp.path, url, { ...setup(html).options, apply:true }), /blockers/)
  assert.deepEqual(readdirSync(join(tmp.path, '_posts')), [])
})

test('whitespace-only formatting preserves word boundaries and preformatted indentation', () => {
  const p = planArticle(url, page('<p>Read<span> </span>this</p><pre><code>if ok:\n<span>    </span>run()</code></pre>'))
  assert.deepEqual(p.blockers, []); assert.match(p.markdown, /Read this/); assert.ok(p.markdown.includes('if ok:\n    run()'))
})

test('empty numbered items and per-item Roman markers cannot disappear before validation', () => {
  for (const li of ['<li value="8"></li>', '<li type="I">First</li>']) {
    const p = planArticle(url, page(`<ol>${li}<li>Next</li></ol>`)); assert.match(p.blockers.join(' '), /numbering/)
  }
  const p = planArticle(url, page('<ol><li></li><li>Next</li></ol>')); assert.deepEqual(p.blockers, []); assert.match(p.markdown, /^1\.\s*\n1\. Next$/)
})

test('widget-only formatting wrappers do not extend the source boundary', () => {
  const widget = '<p><strong><em><span class="sharedaddy">Share</span></em></strong></p>'
  const p = planArticle(url, page(widget+'<p>End</p>'+widget)); assert.deepEqual(p.blockers, []); assert.equal(p.first, '<p> End'); assert.equal(p.last, p.first)
})

test('widgets cannot supply article containers or make the real title and body ambiguous', () => {
  const fake = '<aside id="jp-relatedposts"><h1 class="entry-title">Fake</h1><div class="entry-content">Related post</div></aside>'
  assert.throws(() => planArticle(url, `<article><h1 class="entry-title">Title</h1>${fake}</article>`), /article/)
  const p = planArticle(url, page('<p>Real body</p>').replace('</article>', fake+'</article>')); assert.deepEqual(p.blockers, []); assert.equal(p.title, 'Functions #1: Intro'); assert.equal(p.markdown, 'Real body')
})

test('invalid srcset descriptors block image selection instead of replacing the visible fallback', () => {
  for (const set of [`${upload} invalid`, `${upload} 1x 300w`, `${upload} 0w`, `${upload} 1x, ${upload} 1x`]) {
    const p = planArticle(url, page(`<img src="${externalImage}" srcset="${set}">`)); assert.match(p.blockers.join(' '), /descriptor/); assert.deepEqual(p.media, [])
  }
})

test('responsive variants must agree with a non-placeholder external fallback', () => {
  const remote = 'https://example.org/map.png'
  for (const attrs of [`srcset="${upload} 2x"`, `data-src="${upload}"`, `srcset="${remote} 1x" data-srcset="${upload} 2x"`]) {
    const p = planArticle(url, page(`<img src="${remote}" ${attrs}>`)); assert.match(p.blockers.join(' '), /responsive/); assert.deepEqual(p.media, [])
  }
  const valid = planArticle(url, page(`<img src="${remote}" srcset="${remote.replace('.png','-300x200.png')} 2x">`)); assert.deepEqual(valid.blockers, []); assert.deepEqual(valid.external, [remote]); assert.deepEqual(valid.media, [])
})

test('thumbnail crop fragments require review rather than silently pointing at the uncropped original', () => {
  const small = upload.replace('.png', '-300x200.png'), p = planArticle(url, page(`<a href="${small}#xywh=10,10,40,40"><img src="${small}" data-orig-file="${upload}"></a>`))
  assert.match(p.blockers.join(' '), /fragment/)
})

test('two items at the largest CommonMark list start remain separate numbered items', () => {
  const p = planArticle(url, page('<ol start="999999999"><li>First</li><li>Next</li></ol>'))
  assert.deepEqual(p.blockers, []); assert.equal(p.markdown, '999999999. First\n999999999. Next')
})

test('recognizes owned CDN images and linked-only attachments, disambiguates names', () => {
  const p = planArticle(url, page(`<img src="https://i0.wp.com/makingthematrix.wordpress.com/wp-content/uploads/2020/12/map.png?w=200"><a href="/wp-content/uploads/2011/03/Map.png">Other</a><a href="https://makingthematrix.files.wordpress.com/2020/12/notes.pdf#page=3">Notes</a>`))
  assert.deepEqual(p.media.map(m => m.path.split('/').pop()), ['map.png', 'Map-2.png', 'notes.pdf'])
  assert.match(p.markdown, /notes\.pdf#page=3/)
})

test('a citation converts to an emphasized attribution line, keeping its links', () => {
  const p = planArticle(url, page('<figure><blockquote><p>Quote words.</p><cite><a href="https://example.org/src.pdf">„Odyseja” w tłum. Lucjana Siemieńskiego</a></cite></blockquote></figure><p>End.</p>'))
  assert.deepEqual(p.blockers, [])
  assert.match(p.markdown, />\s*\*\[„Odyseja” w tłum\. Lucjana Siemieńskiego\]\(https:\/\/example\.org\/src\.pdf\)\*/)
})

test('tables, corrections and YouTube embeds convert without losing content', () => {
  const p = planArticle(url, page(`<table><thead><tr><th>Français</th><th>Polski</th></tr></thead><tbody><tr><td>faire</td><td><a href="https://example.org/x">zrobić</a></td></tr></tbody></table><p>a nie: <del><em>kazał swoich jeńców zjeść</em></del> oraz <ins>nowa wersja</ins>.</p><p><iframe title="YouTube video player" src="https://www.youtube.com/embed/mgfyVxtNMxU?version=3&amp;rel=1"></iframe></p>`))
  assert.deepEqual(p.blockers, [])
  assert.match(p.markdown, /^\| Français \| Polski.*\|$/m)
  assert.match(p.markdown, /\| faire\s+\| \[zrobić\]\(https:\/\/example\.org\/x\)\s+\|$/m)
  assert.match(p.markdown, /~~\*kazał swoich jeńców zjeść\*~~ oraz nowa wersja\./)
  assert.match(p.markdown, /\[YouTube video player\]\(https:\/\/www\.youtube\.com\/watch\?v=mgfyVxtNMxU\)/)
  assert.ok(p.warnings.includes('Review an <ins> correction kept as plain text.'))
  assert.ok(p.warnings.some(w => /Review an embedded video kept as a link: https:\/\/www\.youtube\.com\/watch\?v=mgfyVxtNMxU/.test(w)))
})

test('table cells spanning several rows or columns block instead of corrupting the table', () => {
  const p = planArticle(url, page('<table><tbody><tr><td colspan="2">wide</td></tr></tbody></table>'))
  assert.match(p.blockers.join('\n'), /spanning several/)
})

test('table cells with block-level content or several paragraphs block instead of corrupting the table', () => {
  for (const cell of ['<h3>Heading</h3>', '<ul><li>item</li></ul>', '<div><ul><li>item</li></ul></div>', '<p>one</p><p>two</p>', '<blockquote>quote</blockquote>', '<pre><code>val x = 1</code></pre>', '<div>one</div><div>two</div>', '<hr>', 'intro<p>one</p>', '<p><img src="/wp-content/uploads/2020/12/map.png" alt="Map"></p><p>Flickr: author</p>']) {
    const p = planArticle(url, page(`<table><tbody><tr><td>${cell}</td></tr></tbody></table>`))
    assert.match(p.blockers.join('\n'), /block element, several paragraphs, or content beside/, cell)
  }
})

test('a table cell with one paragraph and line breaks converts cleanly', () => {
  const p = planArticle(url, page('<table><thead><tr><th>Français</th></tr></thead><tbody><tr><td><p>faire<br>ou faire</p><p></p></td></tr></tbody></table>'))
  assert.deepEqual(p.blockers, [])
  assert.match(p.markdown, /^\| Français\s*\|$/m)
  assert.match(p.markdown, /\| faire ou faire\s*\|$/m)
})

test('the planner blocks malformed percent escapes in link URLs before they can break a build', () => {
  for (const href of ['https://example.org/ma%B3p', 'https://example.org/x?mot=r%E2ler', 'https://example.org/100%zz']) {
    const p = planArticle(url, page(`<a href="${href}">link</a>`))
    assert.match(p.blockers.join('\n'), /malformed percent escape/, href)
  }
  const good = planArticle(url, page('<a href="https://example.org/ma%C5%82p">link</a>'))
  assert.deepEqual(good.blockers, [])
})

test('truly empty anchors are dropped without blocking the import', () => {
  const p = planArticle(url, page('<p>Text <a></a> and <a class="sd-link-color"></a> more.</p>'))
  assert.deepEqual(p.blockers, [])
  assert.equal(p.markdown, 'Text and more.')
})

test('an href-less anchor wrapping an iframe is not silently dropped', () => {
  const p = planArticle(url, page('<p>Before <a><iframe src="https://www.youtube.com/embed/x"></iframe></a> after.</p>'))
  assert.match(p.blockers.join('\n'), /Anchor has no destination/)
})

test('the syntax-difference blocker also names an emoticon inside an image alt', () => {
  const p = planArticle(url, page('<p><img src="https://example.org/x.png" alt=":D"></p>'))
  assert.match(p.blockers.join('\n'), /syntax changes this draft \(a image node differs from a image node around ":D"\)/)
})

test('the syntax-difference blocker names the offending Markdown', () => {
  const p = planArticle(url, page('<p>zajebisty francuski akcent :D) jak w starym dowcipie.</p>'))
  assert.match(p.blockers.join('\n'), /syntax changes this draft \(a text node differs around "[^"]*akcent :D\)[^"]*" versus "[^"]*akcent "\)/)
})

test('an iframe that is not a YouTube embed still blocks the import', () => {
  const p = planArticle(url, page('<iframe src="https://example.org/embed/x"></iframe>'))
  assert.match(p.blockers.join('\n'), /<iframe>/)
})

test('requires an unambiguous page and flags unsupported content rather than silently dropping it', () => {
  for (const input of [url.replace('wordpress.com', 'example.com'), url.replace('12/08','02/30'), url.replace('functions-part-1', 'index')]) assert.throws(() => postAddress(input))
  for (const html of ['no article', example + example]) assert.throws(() => planArticle(url, html), /Expected one article/)
  const p = planArticle(url, page('<p>Text</p><iframe src="https://example.org/embed/example"></iframe><a href="javascript:void(0)">Bad</a>'))
  assert.match(p.blockers.join('\n'), /iframe/); assert.match(p.blockers.join('\n'), /protocol/)
})
