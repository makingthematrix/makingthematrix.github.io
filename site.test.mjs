import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { pathToFileURL } from 'node:url'
import { gunzipSync } from 'node:zlib'
import httpServer from 'http-server'
import { parse as parseYaml } from 'yaml'
import { attr, elements, htmlNodes, text } from './verify/html.mjs'
import { populateSiteFixture } from './site-fixture.mjs'
import { postAuthor, postFilenameParts } from './post-inputs.mjs'
import { preparePosts, prepareSite } from './site-inputs.mjs'
import { parseFieldGuide, parseTaggedFieldGuide } from './field-guide.mjs'
import { wrapContentImages } from './app/utils/content-images.mjs'
import { parsePageBody, parsePageIntro } from './page-intro.mjs'
import { extractChapters } from './app/utils/chapters.mjs'

const identity = name => {
  const { date, slug } = postFilenameParts(name)
  return `id: ${JSON.stringify(`${date}-${slug}`)}\ndate: ${JSON.stringify(date)}\nauthor: ${JSON.stringify(postAuthor)}`
}

test('a specialized field guide declares its category in a header that matches its filename', () => {
  const list = '1. **Label**\n   Description\n'
  const parsed = guide => parseTaggedFieldGuide(guide, 'content/field-guide-francuski.md')
  assert.deepEqual(parsed('---\ncategory: francuski\n---\n' + list), {
    category: 'francuski',
    entries: [{ label: 'Label', descriptionHtml: 'Description' }],
  })
  assert.deepEqual(parsed('---\ncategory: " francuski "\n---\n' + list), { category: 'francuski', entries: [{ label: 'Label', descriptionHtml: 'Description' }] })
  for (const [text, file, issue] of [
    [list, 'content/field-guide-francuski.md', /expected a "category" header/],
    ['---\ntitle: notes\n---\n' + list, 'content/field-guide-francuski.md', /unknown header field "title"/],
    ['---\ncategory: francuski\n---\n' + list, 'content/field-guide-other.md', /the filename must end with the category \(content\/field-guide-francuski\.md\)/],
    ['---\ncategory: ""\n---\n' + list, 'content/field-guide-.md', /"category" must be a non-empty string/],
    ['---\ncategory: " "\n---\n' + list, 'content/field-guide-.md', /"category" must be a non-empty string/],
    ['---\ncategory: [writing]\n---\n' + list, 'content/field-guide-writing.md', /"category" must be a non-empty string/],
  ]) assert.throws(() => parseTaggedFieldGuide(text, file), issue)
})

test('two guides cannot claim one category: the filename rule makes a duplicate claim impossible', t => {
  const dir = siteFixture(t)
  post(dir, '2026-3-1-example.md', 'Example', 'Published body')
  writeFileSync(join(dir, 'content', 'field-guide-shared.md'), '---\ncategory: shared\n---\n1. **Label**\n   Description\n')
  const result = buildSite(dir)
  assert.equal(result.status, 0, result.log)
  writeFileSync(join(dir, 'content', 'field-guide-shared.md'), '---\ncategory: other\n---\n1. **Label**\n   Description\n')
  const mismatch = buildSite(dir)
  assert.notEqual(mismatch.status, 0)
  assert.match(mismatch.log, /field-guide-shared\.md: the filename must end with the category \(content\/field-guide-other\.md\)/)
})

test('the field guide accepts ordered or bulleted entries and preserves their order', () => {
  const expected = [
    { label: 'Plain label.', descriptionHtml: 'A wrapped\ndescription.' },
    { label: 'Blog.', href: '/blog/', descriptionHtml: 'Read <em>this</em>.' },
  ]
  for (const [a, b] of [['1.', '2.'], ['-', '-']]) {
    assert.deepEqual(parseFieldGuide(`${a} **Plain label.**\r\n   A wrapped\r\n   description.\r\n\r\n${b} **[Blog.](/blog/)**\n   Read *this*.`), expected)
  }
})

test('a defined shortcut reference is still a linked guide label', () => {
  assert.deepEqual(parseFieldGuide('- **[Blog]**\n  Text.\n\n[Blog]: /blog/'), [
    { label: 'Blog', href: '/blog/', descriptionHtml: 'Text.' },
  ])
})

test('field-guide validation points to the malformed entry', () => {
  for (const [invalid, reason] of [
    ['Label\n  Description.', /bold label/],
    ['**Label** trailing text\n  Description.', /alone on the first line/],
    ['**Label**', /description on the next line/],
    ['**Label**\n  - nested', /nested blocks/],
    ['**Label**\n  First *paragraph\n\n  another* paragraph.', /one description paragraph/],
    ...['[Blog]', '[Blog][missing]', '[Writing] (/blog/)', '[x](javascript:alert)', '[X]()'].map(label => [`**${label}**\n  Text.`, /bold label/]),
    ['', /bold label/],
  ]) {
    assert.throws(() => parseFieldGuide(`- **Good**\n  Description.\n- ${invalid}`), error =>
      /content\/field-guide\.md: item 2 \(line 3\)/.test(error.message) && reason.test(error.message))
  }
  for (const invalid of ['', 'A paragraph.', '# Heading\n- **Entry**\n  Text.', '- **Entry**\n  Text.\n\n1. **Second list**\n   More.']) {
    assert.throws(() => parseFieldGuide(invalid), /content\/field-guide\.md: expected/)
  }
})

function sandbox(t) {
  const dir = mkdtempSync(join(tmpdir(), 'nuxt-site-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  mkdirSync(join(dir, '_posts'))
  return dir
}

function post(dir, name, title, body, published = true) {
  writeFileSync(join(dir, '_posts', name), `---\n${identity(name)}\ntitle: ${JSON.stringify(title)}\npublished: ${published}\n---\n\n${body}\n`)
}

test('stages only valid public filter labels, never arbitrary metadata or draft labels', t => {
  const dir = sandbox(t)
  for (const [slug, fields, published] of [
    ['labelled', 'category: " scala "\nlanguage: " English "\nprivate-note: do-not-copy', true],
    ['legacy', '', true], ['draft', 'category: private-category\nlanguage: PrivateLanguage', false],
    ['invalid', 'category: {private-category: true}\nlanguage: [PrivateLanguage]', true],
  ]) writeFileSync(join(dir, `_posts/2026-03-26-${slug}.md`), `---\ntitle: Post\npublished: ${published}\n${fields}\n${identity(`2026-03-26-${slug}.md`)}\n---\nHello`)
  const warnings = []; t.mock.method(console, 'warn', line => warnings.push(line))
  preparePosts(dir)
  const metadata = slug => parseYaml(readFileSync(join(dir, `.site/posts/${slug}.md`), 'utf8').split('---')[1])
  const plain = slug => ({ id: `2026-03-26-${slug}`, title: 'Post', date: '2026-03-26', author: 'maciej-gorywoda' })
  assert.deepEqual(metadata('labelled'), { ...plain('labelled'), category: 'scala', language: 'English' })
  for (const slug of ['legacy', 'invalid']) assert.deepEqual(metadata(slug), plain(slug))
  assert.equal(existsSync(join(dir, '.site/posts/draft.md')), false)
  assert.equal(warnings.length, 2); assert.doesNotMatch(warnings.join(' '), /private-category|PrivateLanguage/)
})

test('filter labels come from matching YAML keys and successfully resolved strings only', t => {
  const dir = sandbox(t)
  t.mock.method(console, 'warn', () => {})
  for (const [fields, labels] of [
    ['category: public\n!!binary dGFncw==: [unrelated]', { category: 'public' }],
    ['category: ! 2026\nlanguage: ! 123', { category: '2026', language: '123' }],
    ['field: &key language\n*key : English', { language: 'English' }],
    ['field: &key !!binary bGFuZ3VhZ2U=\n*key : private', {}],
    ['category: public\nlanguage: !!seq English', { category: 'public' }],
    ['category: !!seq [scala]\nlanguage: English', { language: 'English' }],
    ['category: [scala, tools]\nlanguage: English', { language: 'English' }],
    ['category: "  "\nlanguage: English', { language: 'English' }],
  ]) {
    writeFileSync(join(dir, '_posts/2026-03-26-post.md'), `---\ntitle: Post\npublished: true\n${fields}\n${identity('2026-03-26-post.md')}\n---\nHello`)
    preparePosts(dir)
    assert.deepEqual(parseYaml(readFileSync(join(dir, '.site/posts/post.md'), 'utf8').split('---')[1]), { id: '2026-03-26-post', title: 'Post', date: '2026-03-26', author: 'maciej-gorywoda', ...labels })
  }
})

test('only typed string field names can select a post or supply its title', t => {
  const dir = sandbox(t)
  const source = join(dir, '_posts/2026-03-26-post.md')
  const staged = join(dir, '.site/posts/post.md')
  const write = fields => writeFileSync(source, `---\n${fields}\n${identity('2026-03-26-post.md')}\n---\nBody`)
  write('key: &k published\n*k : true\ntitle: Public title\n!!binary dGl0bGU=: Private title')
  preparePosts(dir)
  assert.equal(parseYaml(readFileSync(staged, 'utf8').split('---')[1]).title, 'Public title')
  for (const fields of ['published: false\n!!binary cHVibGlzaGVk: true', '!!binary cHVibGlzaGVk: true']) {
    write(`${fields}\ntitle: Private title\ncategory: private\nlanguage: Private`)
    preparePosts(dir)
    assert.equal(existsSync(staged), false)
  }
  write('published: true\n!!binary dGl0bGU=: Private title')
  assert.throws(() => preparePosts(dir), /Missing post title/)
  write('key: &k published\npublished: false\n*k : true\ntitle: Ambiguous')
  assert.throws(() => preparePosts(dir), /Duplicate post metadata field published \(line 4\)/)
  assert.equal(existsSync(staged), false)
})

test('YAML merges supply typed post fields without overriding explicit values or earlier sources', t => {
  const dir = sandbox(t)
  const staged = join(dir, '.site/posts/post.md')
  const warnings = t.mock.method(console, 'warn', () => {})
  const stage = fields => {
    writeFileSync(join(dir, '_posts/2026-03-26-post.md'), `---\n${fields}\n${identity('2026-03-26-post.md')}\n---\nBody`)
    preparePosts(dir)
    return existsSync(staged) ? parseYaml(readFileSync(staged, 'utf8').split('---')[1]) : null
  }
  const plain = { id: '2026-03-26-post', title: 'Example', date: '2026-03-26', author: 'maciej-gorywoda' }
  assert.deepEqual(stage('published: true\n!!merge <<: {title: Example}'), plain)
  assert.deepEqual(stage('!!merge <<: {published: true}\ntitle: Example'), plain)
  const sources = 'key: &key language\nbase: &base {published: true, category: scala, *key : English}\nfirst: &first {title: Example, !!merge <<: *base}\nrest: &rest [*first, {title: Later, category: later, published: false}]\n!!merge <<: *rest'
  assert.deepEqual(stage(sources), { ...plain, category: 'scala', language: 'English' })
  assert.equal(stage(`published: false\n${sources}`), null)
  assert.equal(stage(`${sources}\npublished: false`), null)
  assert.equal(stage('!!merge <<: [{published: false}, {published: true}]\ntitle: Draft'), null)
  for (const key of ['<<', '"<<"']) assert.equal(stage(`${key}: {published: true}\ntitle: Draft`), null)
  assert.equal(stage('!!merge <<: {!!binary cHVibGlzaGVk: true}\ntitle: Draft'), null)
  assert.deepEqual(stage('!!merge <<: [{!!binary dGl0bGU=: Hidden}, {title: Example, published: true}]'), plain)
  assert.equal(warnings.mock.callCount(), 0)
})

test('unfinished posts do not stop editing; publication validates them', t => {
  const dir = sandbox(t)
  post(dir, '2026-3-1-example.md', '', 'unfinished text')
  assert.throws(() => preparePosts(dir), /Missing post title/)
  preparePosts(dir, true)
  assert.deepEqual(readdirSync(join(dir, '.site/posts')), [])
  post(dir, '2026-3-1-example.md', 'Example', 'ready')
  preparePosts(dir)
  assert.deepEqual(readdirSync(join(dir, '.site/posts')), ['example.md'])
})

for (const [name, reason] of [
  ['2026-1-1-index.md', /reserved.*index/i],
  ['2026-1-1-InDeX.md', /reserved.*index/i],
  ['2026-26-03-article.md', /invalid date/i],
  ['2026-02-30-article.md', /invalid date/i],
  ['2026-2-29-article.md', /invalid date/i],
]) {
  test(`rejects ${name} at build time and skips it while editing`, t => {
    const dir = sandbox(t)
    post(dir, name, 'Invalid', 'not an article')
    post(dir, '2024-2-29-index-cards.md', 'Index cards', 'valid leap day')
    assert.throws(() => preparePosts(dir), reason)
    preparePosts(dir, true)
    assert.deepEqual(readdirSync(join(dir, '.site/posts')), ['index-cards.md'])
    assert.match(readFileSync(join(dir, '.site/posts/index-cards.md'), 'utf8'), /2024-02-29/)
  })
}

function siteFixture(t) {
  const dir = sandbox(t)
  populateSiteFixture(dir)
  return dir
}

test('post media follows publication and is removed when the article becomes a draft', t => {
  const dir = siteFixture(t)
  const media = 'assets/posts/example'
  mkdirSync(join(dir, media), { recursive: true })
  const bytes = Buffer.from([0, 10, 255])
  writeFileSync(join(dir, media, 'figure.png'), bytes)
  for (const published of [false, true, false]) {
    post(dir, '2020-12-08-Example.md', 'Example', `![Figure](/${media}/figure.png)`, published)
    prepareSite(dir, false)
    const output = join(dir, '.site/public', media)
    assert.equal(existsSync(output), published)
    if (published) assert.deepEqual(readFileSync(join(output, 'figure.png')), bytes)
  }
})

test('ambiguous media and symlinks cannot expose draft files', t => {
  const dir = siteFixture(t)
  post(dir, '2020-12-08-Live.md', 'Live', 'Hello')
  post(dir, '2021-12-08-live.md', 'Draft', 'Private', false)
  const folder = join(dir, 'assets/posts/live')
  const other = join(dir, 'assets/posts/unpublished')
  mkdirSync(folder, { recursive: true })
  mkdirSync(other)
  writeFileSync(join(folder, 'image.png'), 'image')
  const reject = reason => {
    assert.throws(() => prepareSite(dir, false), reason)
    prepareSite(dir, true)
    assert.equal(existsSync(join(dir, '.site/public/assets/posts/live')), false)
  }
  reject(/Ambiguous post media owner/)
  rmSync(join(dir, '_posts/2021-12-08-live.md'))
  symlinkSync(other, join(folder, 'another'), 'dir')
  reject(/Unexpected symlink/)
  rmSync(folder, { recursive: true })
  symlinkSync(other, folder, 'dir')
  reject(/Expected a real media directory/)
})

test('synthetic fixtures do not import working-tree post media', t => {
  const dir = siteFixture(t)
  assert.ok(!readdirSync(join(dir, 'assets')).some(name => name.toLowerCase() === 'posts'))
})

test('synthetic fixtures reject links in writable app inputs', async t => {
  const source = siteFixture(t)
  const helper = join(source, 'site-fixture.mjs')
  copyFileSync(new URL('./site-fixture.mjs', import.meta.url), helper)
  const { populateSiteFixture: populate } = await import(pathToFileURL(helper))
  const original = join(source, 'original.txt')
  writeFileSync(original, 'untouched')
  for (const file of ['app/pages/index.vue']) {
    const input = join(source, file)
    rmSync(input)
    symlinkSync(original, input)
    const dest = sandbox(t)
    assert.throws(() => populate(dest), /symlink/i)
    assert.equal(existsSync(join(dest, file)), false)
    rmSync(input)
    writeFileSync(input, 'independent')
  }
  assert.equal(readFileSync(original, 'utf8'), 'untouched')
})

test('synthetic fixtures generate their own content instead of copying the working tree', t => {
  const dir = siteFixture(t)
  assert.deepEqual(readdirSync(join(dir, 'content')).sort(), ['blog-variants.json', 'field-guide.md', 'pages'])
  assert.deepEqual(readdirSync(join(dir, 'content/pages')).sort(), ['Pozegnanie-Slonca-Ksiazka.md', 'about.md', 'home.md'])
})

test('media folder spelling must match the lowercase slug, regardless of filesystem', t => {
  const dir = siteFixture(t)
  post(dir, '2020-12-08-Read-Check.md', 'Read check', 'Text')
  const folder = join(dir, 'assets/posts/Read-Check')
  mkdirSync(folder, { recursive: true })
  writeFileSync(join(folder, 'a.png'), 'wrong case')
  assert.throws(() => prepareSite(dir, false), /Read-Check.*read-check/)
  prepareSite(dir, true)
  assert.equal(existsSync(join(dir, '.site/public/assets/posts')), false)
})

test('a failed media copy omits the entire folder without blocking another post in development', t => {
  if (process.getuid?.() === 0 || process.platform === 'win32') return t.skip('requires Unix read permissions for a non-root user')
  const dir = siteFixture(t)
  for (const slug of ['bad', 'good']) {
    post(dir, `2020-12-08-${slug}.md`, slug, 'Text')
    mkdirSync(join(dir, 'assets/posts', slug), { recursive: true })
    writeFileSync(join(dir, 'assets/posts', slug, 'a.png'), slug)
  }
  const unreadable = join(dir, 'assets/posts/bad/z.png')
  writeFileSync(unreadable, 'unreadable')
  chmodSync(unreadable, 0)
  assert.throws(() => prepareSite(dir, false), /EACCES/)
  const warn = t.mock.method(console, 'warn', () => {})
  prepareSite(dir, true)
  assert.match(warn.mock.calls.map(call => call.arguments.join(' ')).join('\n'), /assets\/posts\/bad.*EACCES/)
  assert.equal(existsSync(join(dir, '.site/public/assets/posts/bad')), false)
  assert.equal(readFileSync(join(dir, '.site/public/assets/posts/good/a.png'), 'utf8'), 'good')
})

test('the Pages artifact retains validated media even under Nuxt ignored names', t => {
  const dir = siteFixture(t)
  for (const [slug, file] of [['chart', '-figure.svg'], ['test-results', 'figure.svg']]) {
    post(dir, `2020-12-08-${slug}.md`, slug, `![Figure](/assets/posts/${slug}/${file})`)
    const folder = join(dir, 'assets/posts', slug)
    mkdirSync(folder, { recursive: true })
    writeFileSync(join(folder, file), `<svg><!-- ${slug} --></svg>`)
  }
  const result = buildSite(dir, '', ['build', '--preset', 'github_pages'])
  assert.equal(result.status, 0, result.log)
  for (const file of ['assets/posts/chart/-figure.svg', 'assets/posts/test-results/figure.svg']) {
    assert.deepEqual(readFileSync(join(dir, '.output/public', file)), readFileSync(join(dir, file)))
  }
})

function buildSite(dir, homeLayout = '', args = ['generate']) {
  const run = spawnSync(process.execPath, [join(dir, 'node_modules/nuxt/bin/nuxt.mjs'), ...args], {
    cwd: dir, encoding: 'utf8', timeout: 90_000, env: { ...process.env, HOME_LAYOUT: homeLayout, NUXT_TELEMETRY_DISABLED: '1' },
  })
  if (run.error) throw run.error
  return { status: run.status, log: run.stdout + run.stderr }
}

test('page Markdown edits change the corresponding introductions without creating posts', t => {
  const dir = siteFixture(t)
  const routes = { home: 'index.html', blog: 'blog/index.html', about: 'about/index.html' }
  const pageMeta = (page, title, description) => `---\nlayout: page\nid: "${page}"\ntitle: "${title}"\ndate: "2026-03-26"\nauthor: "maciej-gorywoda"\npublished: true\n---\n\n${description}\n`
  for (const page of ['home', 'about']) {
    writeFileSync(join(dir, `content/pages/${page}.md`), pageMeta(page, `Revised *${page}* title`, `The **${page}** introduction.\n`))
  }
  writeFileSync(join(dir, 'content/blog-variants.json'), JSON.stringify([
    { title: 'Revised *blog* title', description: 'The **blog** introduction.', avatar: 'avatar_<width>.png', name: 'makingthematrix', href: '/', default: true },
  ]))
  const result = buildSite(dir)
  assert.equal(result.status, 0, result.log)
  for (const [page, route] of Object.entries(routes)) {
    const html = readFileSync(join(dir, '.output/public', route), 'utf8')
    assert.equal((html.match(/<h1\b/g) ?? []).length, 1, route)
    assert.equal((html.match(/<p class="intro"/g) ?? []).length, 1, route)
    if (page === 'blog') assert.ok(html.includes('<h1>Revised <em>blog</em> title</h1>'), route)
    else assert.ok(html.includes(`<h1>Revised <em>${page}</em> title</h1>`), route)
    assert.ok(html.includes(`<p class="intro">The <strong>${page}</strong> introduction.</p>`), route)
    if (page === 'blog') assert.match(html, /No posts published yet\./)
  }
  writeFileSync(join(dir, 'content/pages/about.md'), pageMeta('about', 'About', 'Two\n\nparagraphs.\n'))
  const invalid = buildSite(dir)
  assert.notEqual(invalid.status, 0)
  assert.match(invalid.log, /content\/pages\/about\.md: expected one introduction paragraph after the metadata/)
  writeFileSync(join(dir, 'content/pages/about.md'), pageMeta('about', 'About', 'Repaired about introduction.\n'))
  assert.equal(buildSite(dir).status, 0)
  writeFileSync(join(dir, 'content/blog-variants.json'), '[{"category":"fixture"}]')
  const brokenVariants = buildSite(dir)
  assert.notEqual(brokenVariants.status, 0)
  assert.match(brokenVariants.log, /content\/blog-variants\.json: entry 1: missing field "title"/)
})

test('editing the guide updates every directory and invalid entries stop generation', t => {
  const dir = siteFixture(t)
  const file = join(dir, 'content/field-guide.md')
  post(dir, '2026-3-1-fixture.md', 'Fixture', 'Published body')
  writeFileSync(file, '- **[Journal](/blog)**\n  First note.\n- **Plain entry**\n  Second note.\n- **[Archive](https://makingthematrix.github.io/blog/)**\n  Third note.\n')
  const valid = buildSite(dir)
  assert.equal(valid.status, 0, valid.log)
  for (const path of ['index.html', 'about/index.html', 'blog/index.html', 'blog/fixture/index.html']) {
    const directory = readFileSync(join(dir, '.output/public', path), 'utf8').match(/<aside\b[^>]*>[\s\S]*?<\/aside>/)?.[0]
    assert.ok(directory, path)
    assert.match(directory, /01 \/ 03/)
    const texts = tag => [...directory.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'g'))].map(match => match[1].replace(/<[^>]+>/g, '').trim())
    assert.deepEqual(texts('strong'), ['Journal', 'Plain entry', 'Archive'])
    assert.deepEqual(texts('small'), ['First note.', 'Second note.', 'Third note.'])
    const urls = [...directory.matchAll(/href="([^"]+)"/g)].map(match => match[1])
    assert.equal(urls.length, 2)
    for (const url of urls) {
      if (path === 'blog/index.html') assert.match(url, /^(?:\/blog\/?)?#published-posts$/)
      else assert.equal(url, '/blog/')
    }
  }
  writeFileSync(file, '- **Works**\n  A description.\n- **Missing description**\n')
  const invalid = buildSite(dir)
  assert.equal(invalid.status, 1, invalid.log)
  assert.match(invalid.log, /content\/field-guide\.md: item 2 \(line 3\): add a description/)
})

test('a fresh build serves the selected homepage without replacing existing routes', t => {
  const dir = siteFixture(t)
  for (const choice of ['', 'portfolio', 'landing', 'saas', 'docus']) {
    const { status, log } = buildSite(dir, choice)
    assert.equal(status, 0, log)
    const output = join(dir, '.output/public')
    const html = readFileSync(join(output, 'index.html'), 'utf8')
    const main = html.match(/<main>([\s\S]*?)<\/main>/)?.[1]
    assert.ok(main?.includes(`data-layout="${choice || 'docs'}"`), `wrong homepage for ${choice}`)
    assert.ok(main.includes('href="/blog/'), `missing href="/blog/ on ${choice || 'docs'}`)
    if (choice) assert.ok(main.includes('href="/signals3/"'), `missing href="/signals3/" on ${choice}`)
    for (const path of ['blog/index.html', 'about/index.html']) {
      const page = readFileSync(join(output, path), 'utf8')
      assert.match(page, /<aside[^>]*aria-label="Site directory"/)
      assert.doesNotMatch(page, /data-layout="/)
    }
    assert.doesNotMatch(readFileSync(join(output, '404.html'), 'utf8'), /<aside[^>]*aria-label="Site directory"|data-layout="/)
    assert.equal(readFileSync(join(output, 'signals3/index.html'), 'utf8'), 'API docs')
  }
  const invalid = buildSite(dir, 'unknown')
  assert.notEqual(invalid.status, 0)
  assert.match(invalid.log, /Unknown HOME_LAYOUT: unknown/)
})

test('listing and article generation report a failed collection query as 500', t => {
  const dir = siteFixture(t)
  post(dir, '2026-3-1-article.md', 'Article', 'Published body')
  writeFileSync(join(dir, 'app/pages/index.vue'), '<template><a href="/blog/article/">Read article</a></template>')
  const config = join(dir, 'content.config.ts')
  writeFileSync(config, readFileSync(config, 'utf8').replace('posts: defineCollection', 'other: defineCollection'))
  const { status, log } = buildSite(dir)
  assert.equal(status, 1, log)
  assert.match(log, /\/blog\/? \(500 Could not load blog posts\)/)
  assert.match(log, /\/blog\/article\/ \(500 Could not load blog post\)/)
})

test('an article missing from a readable collection still returns 404', t => {
  const dir = siteFixture(t)
  post(dir, '2026-3-1-other.md', 'Other article', 'Published body')
  writeFileSync(join(dir, 'app/pages/index.vue'), '<template><a href="/blog/missing/">Missing article</a></template>')
  const { status, log } = buildSite(dir)
  assert.equal(status, 1, log)
  assert.match(log, /\/blog\/missing\/ \(404 Page not found\)/)
})

test('generated pages, copies, draft exclusion and empty blog', async t => {
  const dir = siteFixture(t)
  const output = join(dir, '.output/public')
  const generate = () => {
    const { status, log } = buildSite(dir)
    assert.equal(status, 0, log)
  }
  post(dir, '2026-3-1-older.md', 'Older article', 'Previously published body')
  const newer = join(dir, '_posts/2026-11-1-newer.md')
  writeFileSync(newer, `---\n!!merge <<: {title: Newer article, published: true, category: RetiredCategory, language: RetiredLanguage}\n${identity('2026-11-1-newer.md')}\n---\nSecond published body`)
  writeFileSync(join(dir, '_posts/2026-12-1-draft.md'), '---\ntitle: Hidden article\npublished: false\n!!binary cHVibGlzaGVk: true\ncategory: VeryPrivateCategory\nlanguage: VeryPrivateLanguage\n---\nNever ship this draft')
  writeFileSync(join(dir, '_posts/2026-10-1-sun.md'), `---\ntitle: Sun article\npublished: true\ncategory: archeologia\nlanguage: Polish\n${identity('2026-10-1-sun.md')}\n---\nArchaeology body`)
  writeFileSync(join(dir, '_posts/2026-9-1-lion.md'), `---\ntitle: Lion article\npublished: true\ncategory: francuski\nlanguage: Polish\n${identity('2026-9-1-lion.md')}\n---\nFrench body`)
  writeFileSync(join(dir, '_posts/2026-8-1-arch-old.md'), `---\ntitle: Old archaeology\npublished: true\ncategory: archeologia\nlanguage: Polish\n${identity('2026-8-1-arch-old.md')}\n---\nOlder archaeology body`)
  writeFileSync(join(dir, '_posts/2026-12-1-arch-newest.md'), `---\ntitle: New archaeology\npublished: true\ncategory: archeologia\nlanguage: Polish\n${identity('2026-12-1-arch-newest.md')}\n---\nNewer archaeology body`)
  writeFileSync(join(dir, 'content/field-guide.md'), '1. **[Book](/Pozegnanie-Slonca-Ksiazka)**\n   The book page\n2. **[Journal](/blog/)**\n   The articles\n')
  writeFileSync(join(dir, 'content/field-guide-francuski.md'), '---\ncategory: francuski\n---\n1. **Lion directory**\n   A specialized guide for the French articles\n')
  writeFileSync(join(dir, 'content/field-guide-archeologia.md'), '---\ncategory: archeologia\n---\n1. **Sun directory**\n   A specialized guide for the archaeology articles\n')
  writeFileSync(join(dir, 'content/pages/Pozegnanie-Slonca-Ksiazka.md'), '---\nlayout: page\nid: "Pozegnanie-Slonca-Ksiazka"\ntitle: "Ksiazka"\ndate: "2026-03-26"\nauthor: "maciej-gorywoda"\npublished: true\ncategory: "pozegnanie-slonca"\n---\n\nBody copy of the book page.\n')
  const variants = [
    { title: 'Fixture blog', description: 'The fixture blog introduction.', previewDescription: 'Fixture preview tagline.', avatar: 'avatar_<width>.png', name: 'Fixture site', href: '/', default: true },
    { category: 'archeologia', title: 'Sun blog', description: 'Sun blog introduction.', avatar: 'sun-fixture_1200.jpg', name: 'Sun name', default: false },
    { category: 'francuski', title: 'Lion blog', description: 'Lion blog introduction.', avatar: 'lion-fixture_1200.jpg', name: 'Lion name', default: false },
    { category: 'pozegnanie-slonca', title: 'Book blog', description: 'Book blog introduction.', avatar: 'sun-fixture_1200.jpg', name: 'Book name', default: false },
  ]
  writeFileSync(join(dir, 'content/blog-variants.json'), JSON.stringify(variants))
  for (const file of ['sun-fixture_1200.jpg', 'lion-fixture_1200.jpg']) writeFileSync(join(dir, 'assets/avatars', file), `<!-- ${file} fixture avatar -->`)
  generate()
  function verifyNoPrivateText(pattern) {
    for (const file of readdirSync(output, { recursive: true, withFileTypes: true })) {
      if (!file.isFile()) continue
      const path = join(file.parentPath, file.name)
      const raw = readFileSync(path, 'utf8')
      const text = file.name === 'sql_dump.txt' ? gunzipSync(Buffer.from(raw, 'base64')).toString() : raw
      assert.doesNotMatch(text, pattern, path)
    }
  }
  const dump = readFileSync(join(output, '__nuxt_content/posts/sql_dump.txt'), 'utf8')
  const sql = gunzipSync(Buffer.from(dump, 'base64')).toString()
  for (const value of ['Second published body', 'RetiredCategory', 'RetiredLanguage']) assert.ok(sql.includes(value))
  verifyNoPrivateText(/Never ship this draft|Hidden article|VeryPrivateCategory|VeryPrivateLanguage/)
  const listing = readFileSync(join(output, 'blog/index.html'), 'utf8')
  assert.match(listing, /href="\/blog\/newer\/"/)
  assert.match(listing, /href="\/blog\/older\/"/)
  assert.match(listing, /Newer article[\s\S]*Older article/)
  const article = readFileSync(join(output, 'blog/newer/index.html'), 'utf8')
  assert.match(article, /Second published body/)
  assert.match(article, /<article[^>]*field-guide/)
  assert.match(article, /<aside[^>]*aria-label="Site directory"/)
  assert.match(article, /<time[^>]*datetime="2026-11-01"/)
  const book = readFileSync(join(output, 'Pozegnanie-Slonca-Ksiazka/index.html'), 'utf8')
  assert.match(book, /<h1>Ksiazka<\/h1>/)
  assert.match(book, /Body copy of the book page\./)
  assert.match(book, /href="\/Pozegnanie-Slonca-Ksiazka"/)
  assert.match(book, /<title>Ksiazka · makingthematrix<\/title>/)
  assert.match(book, /property="og:title" content="Ksiazka"/)
  assert.match(book, /property="og:image" content="https:\/\/makingthematrix\.github\.io\/avatars\/sun-fixture_1200\.jpg"/)
  assert.match(book, /rel="icon"[^>]*href="\/avatars\/sun-fixture_1200\.jpg"/)
  const bookHome = elements(htmlNodes(book).find(n => n.tagName === 'header')).find(n => n.tagName === 'a' && attr(n, 'class')?.split(' ').includes('name'))
  assert.equal(text(bookHome).trim(), 'Book name')
  assert.equal(attr(bookHome, 'href'), '/blog/?category=pozegnanie-slonca')
  for (const path of ['signals3/index.html', 'fxcalculator/privacyPolicy.html', '.well-known/atproto-did']) {
    assert.deepEqual(readFileSync(join(output, path)), readFileSync(join(dir, path)))
  }
  assert.ok(!existsSync(join(output, 'signals3/SPEC.md')))
  const [defaultVariant, variant] = variants
  const sunArticle = readFileSync(join(output, 'blog/sun/index.html'), 'utf8')
  const sunHome = elements(htmlNodes(sunArticle).find(n => n.tagName === 'header')).find(n => n.tagName === 'a' && attr(n, 'class')?.split(' ').includes('name'))
  assert.equal(text(sunHome).trim(), variant.name)
  assert.equal(attr(sunHome, 'href'), '/blog/?category=archeologia')
  assert.equal(attr(elements(sunHome).find(n => n.tagName === 'img'), 'src'), '/avatars/sun-fixture_1200.jpg')
  const lionArticle = readFileSync(join(output, 'blog/lion/index.html'), 'utf8')
  const lionHome = elements(htmlNodes(lionArticle).find(n => n.tagName === 'header')).find(n => n.tagName === 'a' && attr(n, 'class')?.split(' ').includes('name'))
  assert.equal(attr(lionHome, 'href'), '/blog/?category=francuski')
  const articleNav = file => {
    const nav = htmlNodes(readFileSync(join(output, file), 'utf8')).find(n => n.tagName === 'nav' && attr(n, 'aria-label') === 'Previous and next articles')
    return nav ? elements(nav).filter(n => n.tagName === 'a').map(n => `${text(n)}:${attr(n, 'href')}`) : null
  }
  const guideAside = slug => readFileSync(join(output, 'blog', slug, 'index.html'), 'utf8').match(/<aside\b[^>]*>[\s\S]*?<\/aside>/)?.[0]
  assert.match(guideAside('lion'), /Lion directory/)
  assert.doesNotMatch(guideAside('lion'), /Sun directory/)
  assert.match(guideAside('sun'), /Sun directory/)
  assert.doesNotMatch(guideAside('sun'), /Lion directory/)
  assert.doesNotMatch(guideAside('newer'), /Lion directory/)
  assert.doesNotMatch(guideAside('newer'), /Sun directory/)
  assert.deepEqual(articleNav('blog/sun/index.html'), ['<- Previous:/blog/arch-old/', 'Next ->:/blog/arch-newest/'])
  assert.deepEqual(articleNav('blog/arch-old/index.html'), ['Next ->:/blog/sun/'])
  assert.deepEqual(articleNav('blog/arch-newest/index.html'), ['<- Previous:/blog/sun/'])
  assert.equal(articleNav('blog/newer/index.html'), null)
  assert.equal(articleNav('blog/lion/index.html'), null)
  for (const file of ['avatar_40.png', 'avatar_1200.png', 'sun-fixture_1200.jpg', 'lion-fixture_1200.jpg'])
    assert.deepEqual(readFileSync(join(output, 'avatars', file)), readFileSync(join(dir, 'assets/avatars', file)))
  const iconHref = file => {
    const link = htmlNodes(readFileSync(join(output, file), 'utf8')).find(n => n.tagName === 'link' && attr(n, 'rel') === 'icon')
    return link && attr(link, 'href')
  }
  for (const file of ['index.html', 'about/index.html', 'blog/index.html', 'blog/newer/index.html', '404.html'])
    assert.equal(iconHref(file), '/avatars/avatar_40.png', file)
  assert.equal(iconHref('blog/sun/index.html'), '/avatars/sun-fixture_1200.jpg')
  assert.equal(iconHref('blog/lion/index.html'), '/avatars/lion-fixture_1200.jpg')
  const origin = 'https://makingthematrix.github.io'
  const tagline = defaultVariant.previewDescription
  const metaContents = (file, key) =>
    htmlNodes(readFileSync(join(output, file), 'utf8'))
      .filter(n => n.tagName === 'meta' && (attr(n, 'property') === key || attr(n, 'name') === key))
      .map(n => attr(n, 'content'))
  for (const file of ['index.html', 'about/index.html', 'blog/index.html', '404.html']) {
    assert.deepEqual(metaContents(file, 'og:description'), [tagline], file)
    assert.deepEqual(metaContents(file, 'og:image'), [`${origin}/avatars/avatar_1200.png`], file)
    assert.deepEqual(metaContents(file, 'og:image:type'), ['image/png'], file)
    assert.deepEqual(metaContents(file, 'og:image:width'), ['1200'], file)
    assert.deepEqual(metaContents(file, 'og:image:height'), ['1200'], file)
    assert.deepEqual(metaContents(file, 'og:type'), ['website'], file)
    assert.deepEqual(metaContents(file, 'og:site_name'), [defaultVariant.name], file)
    assert.deepEqual(metaContents(file, 'twitter:card'), ['summary'], file)
  }
  assert.deepEqual(metaContents('index.html', 'og:url'), [`${origin}/`], 'index.html')
  assert.deepEqual(metaContents('index.html', 'og:title'), ['making the matrix'], 'index.html')
  assert.deepEqual(metaContents('about/index.html', 'og:url'), [`${origin}/about/`], 'about/index.html')
  assert.deepEqual(metaContents('about/index.html', 'og:title'), ['About'], 'about/index.html')
  assert.deepEqual(metaContents('blog/index.html', 'og:title'), [defaultVariant.title], 'blog/index.html')
  assert.deepEqual(metaContents('404.html', 'og:title'), [defaultVariant.name], '404.html')
  assert.deepEqual(metaContents('blog/index.html', 'og:url'), [`${origin}/blog/`], 'blog/index.html')
  assert.deepEqual(metaContents('blog/newer/index.html', 'og:url'), [`${origin}/blog/newer/`], 'blog/newer/index.html')
  assert.deepEqual(metaContents('404.html', 'og:url'), [`${origin}/404.html`], '404.html')
  assert.deepEqual(metaContents('blog/newer/index.html', 'og:title'), ['Newer article'], 'blog/newer/index.html')
  assert.deepEqual(metaContents('blog/newer/index.html', 'og:type'), ['article'], 'blog/newer/index.html')
  assert.deepEqual(metaContents('blog/newer/index.html', 'og:description'), [tagline], 'blog/newer/index.html')
  assert.deepEqual(metaContents('blog/sun/index.html', 'og:title'), ['Sun article'], 'blog/sun/index.html')
  assert.deepEqual(metaContents('blog/sun/index.html', 'og:type'), ['article'], 'blog/sun/index.html')
  assert.deepEqual(metaContents('blog/sun/index.html', 'og:description'), [variant.description], 'blog/sun/index.html')
  assert.deepEqual(metaContents('blog/sun/index.html', 'og:image'), [`${origin}/avatars/sun-fixture_1200.jpg`], 'blog/sun/index.html')
  assert.deepEqual(metaContents('blog/lion/index.html', 'og:image'), [`${origin}/avatars/lion-fixture_1200.jpg`], 'blog/lion/index.html')
  for (const file of ['index.html', 'about/index.html', 'blog/index.html', 'blog/newer/index.html', '404.html']) {
    const header = htmlNodes(readFileSync(join(output, file), 'utf8')).find(n => n.tagName === 'header')
    const home = elements(header).find(n => n.tagName === 'a' && attr(n, 'class')?.split(' ').includes('name'))
    assert.equal(text(home).trim(), defaultVariant.name, file)
    assert.equal(attr(home, 'href'), defaultVariant.href, file)
    const picture = elements(home).find(n => n.tagName === 'picture')
    const img = elements(picture).find(n => n.tagName === 'img')
    assert.equal(attr(img, 'alt'), '', file)
    const urls = elements(picture).filter(n => n.tagName === 'source').map(n => attr(n, 'srcset'))
    assert.equal(attr(img, 'src'), urls[0], file)
    const originals = [40, 80, 100, 200, 400, 800, 1200]
    assert.equal(urls.length, originals.length, file)
    for (const [i, url] of urls.entries()) {
      assert.ok(url.startsWith('/'), `${file}: ${url}`)
      assert.deepEqual(readFileSync(join(output, url)), readFileSync(join(dir, `assets/avatars/avatar_${originals[i]}.png`)))
    }
  }
  const server = httpServer.createServer({ root: output, showDir: 'false', cache: -1 })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const base = `http://127.0.0.1:${server.server.address().port}`
  for (const path of ['/', '/blog/', '/blog/newer/', '/about/', '/signals3/', '/fxcalculator/privacyPolicy.html', '/.well-known/atproto-did']) {
    assert.equal((await fetch(base + path)).status, 200, path)
  }
  for (const path of ['/newer/', '/blog/draft/', '/Wire%20Android%20Archive', '/missing.html']) {
    const response = await fetch(base + path)
    assert.equal(response.status, 404, path)
    const html = await response.text()
    assert.match(html, /<div class="site"><header>/)
    assert.match(html, /<nav aria-label="Main">/)
    assert.match(html, /<h1>Page not found<\/h1>/)
    assert.match(html, /<a href="\/">Return to the homepage<\/a>/)
    assert.match(html, /<footer>/)
  }
  post(dir, '2026-3-1-older.md', 'Hidden article', 'Private', false)
  writeFileSync(newer, readFileSync(newer, 'utf8').replace('---\n', '---\npublished: false\n'))
  const sunFile = join(dir, '_posts/2026-10-1-sun.md')
  writeFileSync(sunFile, readFileSync(sunFile, 'utf8').replace('published: true', 'published: false'))
  const lionFile = join(dir, '_posts/2026-9-1-lion.md')
  writeFileSync(lionFile, readFileSync(lionFile, 'utf8').replace('published: true', 'published: false'))
  for (const name of ['2026-8-1-arch-old.md', '2026-12-1-arch-newest.md']) {
    const file = join(dir, '_posts', name)
    writeFileSync(file, readFileSync(file, 'utf8').replace('published: true', 'published: false'))
  }
  generate()
  assert.match(readFileSync(join(output, 'blog/index.html'), 'utf8'), /No posts published yet/)
  for (const slug of ['older', 'newer', 'draft', 'sun', 'lion', 'arch-old', 'arch-newest']) assert.ok(!existsSync(join(output, 'blog', slug)))
  verifyNoPrivateText(/Never ship this draft|Previously published body|Second published body|Archaeology body|Older archaeology body|Newer archaeology body|French body|Hidden article|VeryPrivateCategory|VeryPrivateLanguage|RetiredCategory|RetiredLanguage/)
})

test('content images with a local src open their full-resolution file in a new tab', () => {
  const img = (src, props = {}) => ({ type: 'element', tag: 'img', props: { src, alt: 'Alt', ...props }, children: [] })
  const root = (...children) => ({ type: 'root', children })
  const para = (...children) => ({ type: 'element', tag: 'p', props: {}, children })

  const wrapped = wrapContentImages(root(para(img('/assets/posts/x/figure.png'))))
  const anchor = wrapped.children[0].children[0]
  assert.equal(anchor.tag, 'a')
  assert.deepEqual(anchor.props, { href: '/assets/posts/x/figure.png', target: '_blank', rel: 'noopener' })
  assert.equal(anchor.children[0].tag, 'img')
  assert.equal(anchor.children[0].props.alt, 'Alt')

  for (const src of ['https://example.com/x.png', '//cdn.example.com/x.png', 'data:image/png;base64,x']) {
    assert.equal(wrapContentImages(root(para(img(src)))).children[0].children[0].tag, 'img', src)
  }

  const linked = root(para({ type: 'element', tag: 'a', props: { href: '/elsewhere' }, children: [img('/assets/x.png')] }))
  const untouched = wrapContentImages(linked)
  assert.equal(untouched.children[0].children[0].tag, 'a')
  assert.equal(untouched.children[0].children[0].props.href, '/elsewhere')
  assert.equal(untouched.children[0].children[0].children[0].tag, 'img')

  assert.deepEqual(wrapContentImages(wrapped), wrapped)

  const sized = wrapContentImages(root(para(img('/assets/x.png', { width: '200' }))))
  assert.equal(sized.children[0].children[0].children[0].props.width, '200')
})

test('page Markdown bodies link local images to their full-resolution file', () => {
  const page = body => `---\nlayout: page\nid: "x"\ntitle: "X"\ndate: "2026-01-01"\nauthor: "maciej-gorywoda"\npublished: true\n---\n\n${body}\n`
  const local = parsePageBody(page('![Alt](/assets/x.png)'), 'content/pages/x.md').bodyHtml
  assert.match(local, /<a href="\/assets\/x\.png" target="_blank" rel="noopener"><img src="\/assets\/x\.png" alt="Alt"><\/a>/)

  const external = parsePageBody(page('![Alt](https://example.com/x.png)'), 'content/pages/x.md').bodyHtml
  assert.doesNotMatch(external, /<a /)

  const linked = parsePageBody(page('[![Alt](/assets/x.png)](/elsewhere)'), 'content/pages/x.md').bodyHtml
  assert.match(linked, /<a href="\/elsewhere"><img src="\/assets\/x\.png" alt="Alt"><\/a>/)
  assert.doesNotMatch(linked, /target="_blank"/)

  const intro = parsePageIntro(page('See ![Alt](/assets/x.png) here.'), 'content/pages/x.md').introHtml
  assert.match(intro, /<a href="\/assets\/x\.png" target="_blank" rel="noopener"><img src="\/assets\/x\.png" alt="Alt"><\/a>/)
})

test('generated article and book pages link local content images to their files', t => {
  const dir = siteFixture(t)
  mkdirSync(join(dir, 'assets/posts/example'), { recursive: true })
  writeFileSync(join(dir, 'assets/posts/example/figure.png'), 'image')
  post(dir, '2026-01-01-Example.md', 'Example', [
    '![Figure](/assets/posts/example/figure.png)',
    '',
    '[![Linked](/assets/posts/example/figure.png)](/blog/)',
    '',
    '![External](https://example.com/ext.png)',
  ].join('\n'))
  writeFileSync(join(dir, 'content/pages/Pozegnanie-Slonca-Ksiazka.md'), `---\nlayout: page\nid: "Pozegnanie-Slonca-Ksiazka"\ntitle: "Ksiazka"\ndate: "2026-03-26"\nauthor: "${postAuthor}"\npublished: true\n---\n\nBook ![Cover](/assets/posts/example/figure.png) body.\n`)
  const result = buildSite(dir)
  assert.equal(result.status, 0, result.log)
  const output = join(dir, '.output/public')

  const article = htmlNodes(readFileSync(join(output, 'blog/example/index.html'), 'utf8'))
  const body = article.find(n => n.tagName === 'div' && (attr(n, 'class') || '').split(' ').includes('guide-body'))
  const inBody = elements(body)
  const figure = inBody.find(n => n.tagName === 'img' && attr(n, 'src') === '/assets/posts/example/figure.png' && attr(n, 'alt') === 'Figure')
  const anchor = inBody.find(n => n.tagName === 'a' && attr(n, 'href') === '/assets/posts/example/figure.png' && elements(n).includes(figure))
  assert.ok(anchor, 'the article image is wrapped in a link to its file')
  assert.equal(attr(anchor, 'target'), '_blank')
  assert.equal(attr(anchor, 'rel'), 'noopener')

  const linkedAnchors = inBody.filter(n => n.tagName === 'a' && elements(n).some(c => c.tagName === 'img'))
  assert.equal(linkedAnchors.length, 2)
  assert.ok(linkedAnchors.some(n => attr(n, 'href') === '/blog/' && attr(n, 'target') === undefined), 'the hand-linked image keeps its own target')

  const external = inBody.find(n => n.tagName === 'img' && attr(n, 'src') === 'https://example.com/ext.png')
  assert.ok(external)
  assert.ok(!inBody.some(n => n.tagName === 'a' && elements(n).includes(external)), 'the external image stays unlinked')

  const book = htmlNodes(readFileSync(join(output, 'Pozegnanie-Slonca-Ksiazka/index.html'), 'utf8'))
  const cover = book.find(n => n.tagName === 'img' && attr(n, 'src') === '/assets/posts/example/figure.png')
  assert.ok(book.some(n => n.tagName === 'a' && attr(n, 'href') === '/assets/posts/example/figure.png' && attr(n, 'target') === '_blank' && elements(n).includes(cover)), 'the book page image is wrapped')

  assert.ok(existsSync(join(output, 'assets/posts/example/figure.png')))
})

test('generated code blocks highlight each language without changing the surrounding prose', t => {
  const dir = siteFixture(t)
  mkdirSync(join(dir, 'assets/posts/example'), { recursive: true })
  writeFileSync(join(dir, 'assets/posts/example/figure.png'), 'image')
  post(dir, '2026-01-01-Code.md', 'Code', [
    'Paragraph with <kbd>Ctrl</kbd>, `inlineCode` and [an internal link](/blog/).',
    '',
    '## Code heading',
    '',
    '![Figure](/assets/posts/example/figure.png)',
    '',
    '```scala\nval answer = 42\n```',
    '',
    '```java\npublic class Example {}\n```',
    '',
    '```bash\necho "hello"\n```',
    '',
    '```\nplain output\n```',
  ].join('\n'))
  const result = buildSite(dir)
  assert.equal(result.status, 0, result.log)
  const source = readFileSync(join(dir, '.output/public/blog/code/index.html'), 'utf8')
  const nodes = htmlNodes(source)
  const body = nodes.find(n => n.tagName === 'div' && (attr(n, 'class') || '').split(' ').includes('guide-body'))
  const inBody = elements(body)
  const blocks = inBody.filter(n => n.tagName === 'pre')
  assert.deepEqual(blocks.map(n => (attr(n, 'class') || '').match(/language-([^ ]+)/)?.[1]), ['scala', 'java', 'bash', 'text'])
  for (const block of blocks) {
    assert.ok((attr(block, 'class') || '').split(' ').includes('code-block__pre'))
    assert.ok((attr(block.parentNode, 'class') || '').split(' ').includes('code-block'))
  }
  for (const block of blocks.slice(0, 3)) {
    assert.ok((attr(block, 'class') || '').split(' ').includes('shiki'))
    const tokenClasses = new Set(elements(block).filter(n => n.tagName === 'span' && attr(n, 'class') && attr(n, 'class') !== 'line').map(n => attr(n, 'class')))
    assert.ok(tokenClasses.size > 1, 'the grammar produces distinct token classes')
  }
  assert.ok(!(attr(blocks[3], 'class') || '').split(' ').includes('shiki'), 'an untagged output fence stays plain text')
  const copyButtons = inBody.filter(n => n.tagName === 'button' && attr(n, 'aria-label') === 'Copy code to clipboard')
  assert.equal(copyButtons.length, blocks.length)
  for (const button of copyButtons) assert.ok(elements(button).some(n => n.tagName === 'svg'), 'the copy icon is rendered without JavaScript')
  const highlightStyle = nodes.find(n => n.tagName === 'style' && text(n).includes('--shiki-light'))
  assert.ok(highlightStyle && text(highlightStyle).includes('--shiki-dark'))
  assert.doesNotMatch(source, /<Prose[A-Z]/)
  assert.doesNotMatch(source, /ProseKbd|ProseNote/)
  assert.ok(inBody.some(n => n.tagName === 'kbd' && text(n) === 'Ctrl'), 'native HTML keeps its tag instead of resolving to a removed component')
  assert.doesNotMatch(source, /nuxt-ui-colors|--ui-/)
  const root = nodes.find(n => attr(n, 'id') === '__nuxt')
  assert.doesNotMatch(attr(root, 'class') || '', /\bisolate\b/)
  const paragraph = inBody.find(n => n.tagName === 'p' && text(n).includes('Paragraph with'))
  assert.equal(attr(paragraph, 'class'), undefined)
  assert.equal(attr(inBody.find(n => n.tagName === 'code' && text(n) === 'inlineCode'), 'class'), undefined)
  assert.equal(attr(inBody.find(n => n.tagName === 'a' && text(n) === 'an internal link'), 'href'), '/blog/')
  const heading = inBody.find(n => n.tagName === 'h2' && text(n) === 'Code heading')
  assert.equal(attr(heading, 'id'), 'code-heading')
  assert.equal(heading.parentNode.tagName, 'div')
  const image = inBody.find(n => n.tagName === 'img' && attr(n, 'alt') === 'Figure')
  const imageLink = inBody.find(n => n.tagName === 'a' && elements(n).includes(image))
  assert.equal(attr(imageLink, 'target'), '_blank')
  assert.equal(attr(imageLink, 'rel'), 'noopener')
})

test('chapter extraction uses the most frequent level and nests by outline depth', () => {
  const h = (level, id, label = id) => ({ type: 'element', tag: `h${level}`, props: { id }, children: [{ type: 'text', value: label }] })
  const root = (...children) => ({ type: 'root', children })
  const p = () => ({ type: 'element', tag: 'p', props: {}, children: [{ type: 'text', value: 'x' }] })

  assert.deepEqual(extractChapters(root(h(1, 'title'), h(2, 'a'), p(), h(2, 'b'), h(3, 'a1'), h(2, 'c'))), [
    { id: 'a', label: 'a', depth: 0 },
    { id: 'b', label: 'b', depth: 0 },
    { id: 'a1', label: 'a1', depth: 1 },
    { id: 'c', label: 'c', depth: 0 },
  ])

  assert.equal(extractChapters(root(h(2, 'only'))), null)
  assert.equal(extractChapters(root(p(), p())), null)
  assert.equal(extractChapters(root(h(1, 't'), h(2, 'only'))), null)

  assert.deepEqual(extractChapters(root(h(2, 'a'), h(3, 'b'), h(2, 'c'), h(3, 'd'))).map(c => [c.id, c.depth]), [
    ['a', 0], ['b', 1], ['c', 0], ['d', 1],
  ])

  assert.deepEqual(extractChapters(root(h(2, 'a'), h(2, 'b'), h(1, 'x'), h(1, 'y'), h(2, 'c'))).map(c => c.id), ['a', 'b', 'c'])

  assert.deepEqual(extractChapters(root(h(2, 'a'), h(2, 'b'), h(5, 'deep'))), [
    { id: 'a', label: 'a', depth: 0 },
    { id: 'b', label: 'b', depth: 0 },
    { id: 'deep', label: 'deep', depth: 1 },
  ])

  assert.equal(extractChapters(root({ type: 'element', tag: 'h2', props: {}, children: [] }, h(2, 'b'))), null)

  const rich = { type: 'element', tag: 'h2', props: { id: 'rich' }, children: [{ type: 'text', value: 'A ' }, { type: 'element', tag: 'em', props: {}, children: [{ type: 'text', value: 'rich' }] }, { type: 'text', value: ' title' }] }
  assert.deepEqual(extractChapters(root(rich, h(2, 'b')))[0], { id: 'rich', label: 'A rich title', depth: 0 })
})

test('generated articles carry a foldable chapter list matching their headings', t => {
  const dir = siteFixture(t)
  post(dir, '2026-01-01-Chapters.md', 'Chapters', '## Alpha\n\nText one.\n\n### Alpha sub\n\nText two.\n\n## Beta\n\nText three.\n')
  post(dir, '2026-01-02-Single.md', 'Single', '## Only chapter\n\nText.\n')
  post(dir, '2026-01-03-Plain.md', 'Plain', 'No headings here.\n')
  const result = buildSite(dir)
  assert.equal(result.status, 0, result.log)
  const output = join(dir, '.output/public')

  const nodes = htmlNodes(readFileSync(join(output, 'blog/chapters/index.html'), 'utf8'))
  const details = nodes.find(n => n.tagName === 'details' && (attr(n, 'class') || '').split(' ').includes('chapters'))
  assert.ok(details, 'multi-chapter article has the foldable list')
  const summary = elements(details).find(n => n.tagName === 'summary')
  assert.equal(text(summary).trim(), 'CHAPTERS')
  const links = elements(details).filter(n => n.tagName === 'a')
  assert.deepEqual(links.map(n => attr(n, 'href')), ['#alpha', '#alpha-sub', '#beta'])
  assert.deepEqual(links.map(n => text(n).trim()), ['Alpha', 'Alpha sub', 'Beta'])
  const headingIds = nodes.filter(n => /^h[1-6]$/.test(n.tagName)).map(n => attr(n, 'id')).filter(Boolean)
  for (const link of links) assert.ok(headingIds.includes(attr(link, 'href').slice(1)), `missing heading for ${attr(link, 'href')}`)
  const notebook = nodes.find(n => n.tagName === 'aside' && (attr(n, 'class') || '').includes('notebook'))
  assert.ok(nodes.indexOf(details) < nodes.indexOf(notebook), 'the list sits above the field guide')

  for (const slug of ['single', 'plain']) {
    const other = readFileSync(join(output, `blog/${slug}/index.html`), 'utf8')
    assert.ok(!other.includes('class="chapters"'), `${slug} has no chapter list`)
  }
})
