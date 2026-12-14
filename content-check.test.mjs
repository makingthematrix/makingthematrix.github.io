import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { postAuthor, postFilenameParts } from './post-inputs.mjs'
import { preparePosts } from './site-inputs.mjs'

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'markdown-check-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  mkdirSync(join(root, '_posts'))
  mkdirSync(join(root, 'content/pages'), { recursive: true })
  for (const page of ['home', 'about']) writeFileSync(join(root, `content/pages/${page}.md`), `---\nlayout: page\nid: "${page}"\ntitle: "${page}"\ndate: "2026-03-26"\nauthor: "maciej-gorywoda"\npublished: true\n---\n\nIntro.`)
  writeFileSync(join(root, 'content/pages/Pozegnanie-Slonca-Ksiazka.md'), `---\nlayout: page\nid: "Pozegnanie-Slonca-Ksiazka"\ntitle: "Ksiazka"\ndate: "2026-03-26"\nauthor: "maciej-gorywoda"\npublished: true\n---\n\nBody copy.`)
  writeFileSync(join(root, 'content/blog-variants.json'), JSON.stringify([
    { title: 'blog', description: 'Intro.', avatar: 'avatar_<width>.png', name: 'makingthematrix', href: '/', default: true },
  ]))
  writeFileSync(join(root, 'content/field-guide.md'), '- **[Writing](/blog/)**\n  Articles.')
  return root
}

function post(root, name, metadata) {
  const { date, slug } = postFilenameParts(`${name}.md`)
  const identity = /^published: true(?:\r?\n|$)/.test(metadata)
    ? `\nid: ${JSON.stringify(`${date}-${slug}`)}\ndate: ${JSON.stringify(date)}\nauthor: ${JSON.stringify(postAuthor)}`
    : ''
  writeFileSync(join(root, '_posts', `${name}.md`), `---\n${metadata}${identity}\n---\nPRIVATE_FIXTURE_BODY`)
}

function check(root, status) {
  const before = snapshot(root)
  const run = spawnSync(process.execPath, [join(import.meta.dirname, 'content-check.mjs')], {
    cwd: root, encoding: 'utf8', timeout: 10_000, env: { ...process.env, HOME_LAYOUT: 'portfolio', LOG_STREAM: '0', LOG_TOKENS: '1' },
  })
  if (run.error) throw run.error
  assert.doesNotMatch(run.stdout + run.stderr, /PRIVATE_FIXTURE/)
  assert.equal(run.status, status, run.stdout + run.stderr)
  assert.deepEqual(snapshot(root), before)
  return run.stdout
}

function snapshot(dir) {
  return readdirSync(dir, { recursive: true }).sort().map(path => {
    const file = join(dir, path)
    const stat = statSync(file, { bigint: true })
    return [path, stat.mtimeNs, stat.isFile() ? readFileSync(file) : null]
  })
}

test('checks current Markdown without creating, updating or pruning files', t => {
  const root = fixture(t)
  post(root, '2026-2-1-sample', 'published: false')
  const first = check(root, 0)
  assert.match(first, /home\.md → \/ \(Docs homepage only\)/)
  assert.match(first, /blog-variants\.json → 1 variant for \/blog\/ \(title, description and header\)/)
  assert.match(first, /about\.md → \/about\//)
  assert.match(first, /Pozegnanie-Slonca-Ksiazka\.md → \/Pozegnanie-Slonca-Ksiazka/)
  assert.match(first, /1 entry on Docs home, About, blog index and articles/)
  assert.match(first, /0 posts selected · 1 draft · 0 warnings · 0 errors/)
  for (const dir of ['.site/posts', '.nuxt', '.output/public']) {
    mkdirSync(join(root, dir), { recursive: true })
    writeFileSync(join(root, dir, 'sentinel.md'), 'unrelated existing data')
  }
  post(root, '2026-2-1-sample', 'published: true\ntitle: New article')
  post(root, '2026-2-2-next', 'published: false')
  writeFileSync(join(root, 'content/field-guide.md'), '- **First**\n  Text.\n- **Second**\n  Text.')
  const second = check(root, 0)
  assert.match(second, /DRAFT +_posts\/2026-2-2-next.md → not published/)
  assert.match(second, /1 post selected · 1 draft · 0 warnings · 0 errors/)
  assert.match(second, /SELECTED +_posts\/2026-2-1-sample.md → \/blog\/sample\/ \+ listing at \/blog\//)
  assert.match(second, /2 entries on/)
  preparePosts(root)
  assert.deepEqual(readdirSync(join(root, '.site/posts')), ['sample.md'])
})

test('reports unused sources, missing exact paths, guide errors and collisions together', t => {
  const root = fixture(t)
  mkdirSync(join(root, 'content/unused'))
  writeFileSync(join(root, 'content/unused/orphan.md'), 'unused')
  for (const path of ['content/unused/SPEC.md', '_posts/SPEC.md', 'README.md', '404.md']) writeFileSync(join(root, path), 'documentation')
  const warning = check(root, 0)
  assert.match(warning, /WARN +content\/unused\/orphan.md/)
  assert.doesNotMatch(warning, /SPEC\.md|README\.md|404\.md/)
  assert.match(warning, /1 warning · 0 errors/)
  renameSync(join(root, 'content/pages/about.md'), join(root, 'content/pages/temp'))
  renameSync(join(root, 'content/pages/temp'), join(root, 'content/pages/About.md'))
  writeFileSync(join(root, 'content/field-guide.md'), '- **First**\n  Text.\n- **Second**')
  for (const name of ['2026-3-1-Test', '2026-3-2-test']) post(root, name, 'published: true\ntitle: Published')
  const errors = check(root, 1)
  assert.match(errors, /ERROR +content\/pages\/about.md.*missing required source.*\/about\//)
  assert.match(errors, /WARN +content\/pages\/About.md/)
  assert.match(errors, /ERROR +content\/field-guide.md.*item 2 \(line 3\).*Docs home, About, blog index and articles/)
  assert.match(errors, /Duplicate blog address \/blog\/test\/: _posts\/2026-3-1-Test.md and _posts\/2026-3-2-test.md/)
  assert.doesNotMatch(errors, /SELECTED/)
  assert.match(errors, /2 warnings · 3 errors/)
  assert.throws(() => preparePosts(root), /Duplicate blog address \/blog\/test\//)
})

test('one invalid source fails the check even without any warnings', t => {
  const root = fixture(t)
  writeFileSync(join(root, 'content/pages/home.md'), '# Missing intro')
  const result = check(root, 1)
  assert.match(result, /ERROR +content\/pages\/home.md.*Docs homepage only/)
  assert.match(result, /0 warnings · 1 error\n/)
})

test('static pages need validated metadata and body content', t => {
  const root = fixture(t)
  const page = (metadata, body) => writeFileSync(join(root, 'content/pages/Pozegnanie-Slonca-Ksiazka.md'), `---\n${metadata}\n---\n\n${body}`)
  const metadata = id => `layout: page\nid: "${id}"\ntitle: "Ksiazka"\ndate: "2026-03-26"\nauthor: "maciej-gorywoda"\npublished: true`
  page('layout: post\nid: "Pozegnanie-Slonca-Ksiazka"\ntitle: "Ksiazka"\ndate: "2026-03-26"\nauthor: "maciej-gorywoda"\npublished: true', 'Body.')
  assert.match(check(root, 1), /ERROR +content\/pages\/Pozegnanie-Slonca-Ksiazka\.md → "layout" must be "page"; intended for \/Pozegnanie-Slonca-Ksiazka/)
  page(metadata('home'), 'Body.')
  assert.match(check(root, 1), /ERROR +content\/pages\/Pozegnanie-Slonca-Ksiazka\.md → "id" must be the filename stem \("Pozegnanie-Slonca-Ksiazka"\); intended for \/Pozegnanie-Slonca-Ksiazka/)
  page(`${metadata('Pozegnanie-Slonca-Ksiazka')}\ncategory: ""`, 'Body.')
  assert.match(check(root, 1), /ERROR +content\/pages\/Pozegnanie-Slonca-Ksiazka\.md → "category" must be a non-empty string; intended for \/Pozegnanie-Slonca-Ksiazka/)
  page(metadata('Pozegnanie-Slonca-Ksiazka').replace('published: true', 'published: false'), 'Body.')
  assert.match(check(root, 1), /ERROR +content\/pages\/Pozegnanie-Slonca-Ksiazka\.md → "published" must be true; intended for \/Pozegnanie-Slonca-Ksiazka/)
  page(metadata('Pozegnanie-Slonca-Ksiazka'), '')
  assert.match(check(root, 1), /ERROR +content\/pages\/Pozegnanie-Slonca-Ksiazka\.md → expected content after the metadata; intended for \/Pozegnanie-Slonca-Ksiazka/)
  page(metadata('Pozegnanie-Slonca-Ksiazka'), 'Body copy.')
  assert.match(check(root, 0), /0 errors/)
})

test('reports an invalid blog variants file without building', t => {
  const root = fixture(t)
  writeFileSync(join(root, 'content/blog-variants.json'), JSON.stringify([
    { title: 'Blog', description: 'Intro.', avatar: 'avatar_<width>.png', name: 'makingthematrix', href: '/', default: true },
    { category: 'writing', title: 'Writing', description: 'Notes.', avatar: 'ghost.png', name: 'mm', default: false },
  ]))
  const result = check(root, 1)
  assert.match(result, /ERROR +content\/blog-variants\.json → entry 2: "avatar" names no file in assets\/avatars\/ \(found "ghost\.png"\); intended for \/blog\/ \(title, description and header\)/)
  assert.match(result, /2 introductions · 1 static page · 0 variant files · 1 directory · 0 posts selected · 0 drafts · 0 warnings · 1 error\n/)
})

test('reports stringified YAML keys once per post without printing the keys', t => {
  const root = fixture(t)
  post(root, '2026-1-1-draft', 'published: false\n[PRIVATE_FIXTURE_KEY]: one\n[second]: two')
  post(root, '2026-1-2-selected', 'published: true\ntitle: Article\nkey: &key {private: PRIVATE_FIXTURE_KEY}\nnested:\n  *key : three')
  post(root, '2026-1-3-values', 'published: false\ncategory: [PRIVATE_FIXTURE_VALUE]\nlabels: !!set { [one]: null }')
  const report = check(root, 0)
  assert.match(report, /1 post selected · 2 drafts · 2 warnings · 0 errors/)
  const warnings = report.split('\n').filter(line => line.startsWith('  WARN'))
  assert.match(warnings[0], /selected\.md.*YAML key converted to a string \(line 6\)$/)
  assert.match(warnings[1], /draft\.md.*YAML key converted to a string \(line 3\)$/)
  const warn = t.mock.method(console, 'warn', () => {})
  preparePosts(root)
  assert.deepEqual(warn.mock.calls.map(call => call.arguments), [
    ['_posts/2026-1-1-draft.md: YAML key converted to a string (line 3)'],
    ['_posts/2026-1-2-selected.md: YAML key converted to a string (line 6)'],
  ])
  assert.deepEqual(readdirSync(join(root, '.site/posts')), ['selected.md'])
})

test('identifies a duplicate recognized field by its second key line without exposing the value', t => {
  const root = fixture(t)
  post(root, '2026-1-1-draft', 'key: &key published\npublished: false\n*key : PRIVATE_FIXTURE_VALUE')
  assert.match(check(root, 1), /Duplicate post metadata field published \(line 4\)/)
})

test('a selected post needs id, date and author fields that match its filename', t => {
  const root = fixture(t)
  const raw = (name, metadata) => writeFileSync(join(root, '_posts', `${name}.md`), `---\n${metadata}\n---\nArticle.`)
  const fields = id => `published: true\ntitle: Article\nid: ${JSON.stringify(id)}\ndate: "2026-04-01"\nauthor: "maciej-gorywoda"`
  raw('2026-4-1-sample', 'published: true\ntitle: Article')
  assert.match(check(root, 1), /ERROR +_posts\/2026-4-1-sample\.md → Expected post id "2026-04-01-sample" \(the filename stem\) in 2026-4-1-sample\.md/)
  raw('2026-4-1-sample', fields('2026-04-01-other'))
  assert.match(check(root, 1), /ERROR +_posts\/2026-4-1-sample\.md → Expected post id "2026-04-01-sample" \(the filename stem\) in 2026-4-1-sample\.md/)
  raw('2026-4-1-sample', 'published: true\ntitle: Article\nid: "2026-04-01-sample"\nauthor: "maciej-gorywoda"')
  assert.match(check(root, 1), /ERROR +_posts\/2026-4-1-sample\.md → Expected post date "2026-04-01" \(the filename date\) in 2026-4-1-sample\.md/)
  raw('2026-4-1-sample', 'published: true\ntitle: Article\nid: "2026-04-01-sample"\ndate: "2026-04-02"\nauthor: "maciej-gorywoda"')
  assert.match(check(root, 1), /ERROR +_posts\/2026-4-1-sample\.md → Expected post date "2026-04-01" \(the filename date\) in 2026-4-1-sample\.md/)
  raw('2026-4-1-sample', 'published: true\ntitle: Article\nid: "2026-04-01-sample"\ndate: "2026-04-01"\nauthor: ""')
  assert.match(check(root, 1), /ERROR +_posts\/2026-4-1-sample\.md → Missing post author: 2026-4-1-sample\.md/)
  raw('2026-4-1-sample', fields('2026-04-01-sample'))
  assert.match(check(root, 0), /1 post selected · 0 drafts · 0 warnings · 0 errors/)
})

test('specialized field guides are discovered and validated like the default', t => {
  const root = fixture(t)
  const guide = source => writeFileSync(join(root, 'content/field-guide-writing.md'), source)
  guide('---\ncategory: writing\n---\n1. **Label**\n   Description\n')
  const found = check(root, 0)
  assert.match(found, /OK +content\/field-guide-writing\.md → 1 entry for category writing on Docs home, About, blog index and articles/)
  assert.match(found, /2 introductions · 1 static page · 1 variant file · 2 directories · 0 posts selected · 0 drafts · 0 warnings · 0 errors\n/)
  rmSync(join(root, 'content/field-guide.md'))
  const missing = check(root, 1)
  assert.match(missing, /ERROR +content\/field-guide\.md → missing required source; intended for Docs home, About, blog index and articles/)
  for (const [source, issue] of [
    ['---\ncategory: other\n---\n1. **Label**\n   Description\n', /the filename must end with the category \(content\/field-guide-other\.md\)/],
    ['1. **Label**\n   Description\n', /expected a "category" header before the guide list/],
    ['---\ncategory: ""\n---\n1. **Label**\n   Description\n', /"category" must be a non-empty string/],
  ]) {
    writeFileSync(join(root, 'content/field-guide.md'), '- **Label**\n  Description\n')
    guide(source)
    assert.match(check(root, 1), new RegExp(`ERROR +content/field-guide-writing\\.md → ${issue.source}; intended for Docs home, About, blog index and articles`))
  }
})

test('warns for actual key conversions before alias failures and in fallback mappings', t => {
  const root = fixture(t)
  post(root, '2026-1-1-fallback', 'published: true\ntitle: Article\nitems: !!omap { [PRIVATE_FIXTURE_KEY]: value }')
  post(root, '2026-1-2-late-error', '[PRIVATE_FIXTURE_KEY]: *PRIVATE_FIXTURE_MISSING')
  post(root, '2026-1-3-early-error', 'first: *PRIVATE_FIXTURE_MISSING\n[PRIVATE_FIXTURE_KEY]: value')
  post(root, '2026-1-4-ordered', 'published: false\nitems: !!omap [ { [PRIVATE_FIXTURE_KEY]: value } ]')
  const report = check(root, 1)
  const warningRows = report.split('\n').filter(line => line.startsWith('  WARN'))
  assert.deepEqual(warningRows.map(line => line.trim().replace(/^WARN +/, '')), [
    '_posts/2026-1-2-late-error.md → YAML key converted to a string (line 2)',
    '_posts/2026-1-1-fallback.md → YAML BAD_COLLECTION_TYPE (line 4)',
    '_posts/2026-1-1-fallback.md → YAML key converted to a string (line 4)',
  ])
  assert.match(report, /1 post selected · 1 draft · 3 warnings · 2 errors/)
  const warn = t.mock.method(console, 'warn', () => {})
  assert.throws(() => preparePosts(root), /Invalid YAML metadata: 2026-1-2-late-error.md/)
  assert.deepEqual(warn.mock.calls.map(call => call.arguments), [
    ['_posts/2026-1-1-fallback.md: YAML BAD_COLLECTION_TYPE (line 4)'],
    ['_posts/2026-1-1-fallback.md: YAML key converted to a string (line 4)'],
    ['_posts/2026-1-2-late-error.md: YAML key converted to a string (line 2)'],
  ])
})

test('agrees with build selection, sorts by calendar date and never prints YAML excerpts', t => {
  const root = fixture(t)
  post(root, '2026-2-1-Same', 'published: false')
  post(root, '2026-11-1-same', 'published: false')
  post(root, '2026-11-1-extra', 'title: PRIVATE_FIXTURE_TITLE')
  post(root, '2026-11-1-quoted', 'published: "true"')
  post(root, '2026-1-1-tag', 'published: !PRIVATE_FIXTURE_WARNING ture')
  const result = check(root, 0)
  assert.match(result, /2 drafts · 3 otherwise not selected · 1 warning · 0 errors/)
  assert.match(result, /2026-11-1-extra.md.*missing published flag/)
  assert.match(result, /2026-11-1-quoted.md.*not a YAML boolean/)
  assert.match(result, /WARN +_posts\/2026-1-1-tag.md.*TAG_RESOLVE_FAILED \(line 2\)/)
  assert.deepEqual([...result.matchAll(/^ {2}(?:SKIPPED|DRAFT|WARN) +_posts\/(\S+) →/gm)].map(match => match[1]), [
    '2026-11-1-extra.md', '2026-11-1-quoted.md', '2026-11-1-same.md', '2026-2-1-Same.md', '2026-1-1-tag.md', '2026-1-1-tag.md',
  ])
  preparePosts(root)
  assert.deepEqual(readdirSync(join(root, '.site/posts')), [])
  post(root, '2026-02-30-bad', 'published: false')
  assert.throws(() => preparePosts(root), /Invalid date/)
  post(root, '2026-1-3-secret', 'published: false\nprivate: [PRIVATE_FIXTURE_METADATA')
  const errors = check(root, 1)
  assert.match(errors, /Invalid YAML metadata \(line \d+\)/)
  assert.match(errors, /Invalid date in post filename/)
  assert.match(errors, /1 warning · 2 errors/)
})

test('warns on non-breaking spaces and empty image alt text without quoting post text', t => {
  const root = fixture(t)
  post(root, '2026-2-1-sample', 'published: false')
  writeFileSync(join(root, '_posts/2026-2-1-sample.md'), '---\npublished: false\n---\nPRIVATE_FIXTURE line with a\u00a0space.\n\n![](/assets/posts/sample/picture.png)\n')
  const out = check(root, 0)
  assert.match(out, /WARN +_posts\/2026-2-1-sample\.md → non-breaking space \(line 4, 1 occurrence\)/)
  assert.match(out, /WARN +_posts\/2026-2-1-sample\.md → image with empty alt text \(line 6\)/)
  assert.doesNotMatch(out, /PRIVATE_FIXTURE line/)
  assert.match(out, /2 warnings · 0 errors/)
})
