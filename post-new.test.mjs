import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempDisposableSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { parse } from 'yaml'
import { createDraft } from './post-new.mjs'
import { inspectPosts } from './post-inputs.mjs'
import { preparePosts } from './site-inputs.mjs'

function fixture(t) {
  const temp = mkdtempDisposableSync(join(tmpdir(), 'post-new-'))
  t.after(() => temp.remove())
  mkdirSync(join(temp.path, '_posts'))
  return temp.path
}

test('creates one dated Markdown draft with a YAML-safe title and no selected article', t => {
  const root = fixture(t)
  const title = 'Café: "Scala" & YAML #1 \\ notes'
  const draft = createDraft(root, title, new Date(2026, 0, 2, 0, 1))
  assert.deepEqual(draft, { path: '_posts/2026-01-02-cafe-scala-yaml-1-notes.md', route: '/blog/cafe-scala-yaml-1-notes/' })
  const text = readFileSync(join(root, draft.path), 'utf8')
  assert.deepEqual(parse(text.match(/^---\n([\s\S]+?)\n---\n/)[1]), { id: '2026-01-02-cafe-scala-yaml-1-notes', title, date: '2026-01-02', author: 'maciej-gorywoda', published: false })
  assert.deepEqual(readdirSync(join(root, '_posts')), [draft.path.slice('_posts/'.length)])
  assert.deepEqual([...inspectPosts(root)].map(p => p.status), ['unpublished'])
  preparePosts(root)
  assert.deepEqual(readdirSync(join(root, '.site/posts')), [])
})

test('refuses address collisions across dates, case, drafts and incomplete metadata without overwriting', t => {
  const today = new Date(2026, 0, 2)
  for (const [name, source] of [
    ['2026-01-02-same-title.md', 'Do not overwrite.'],
    ['2020-6-2-Same-Title.md', '---\ntitle: Published\npublished: true\n---\n'],
    ['2020-6-3-SAME-TITLE.md', '---\ntitle: Draft\npublished: false\n---\n'],
    ['2019-11-22-Same-Title.md', 'Malformed\nprivate body'],
  ]) {
    const root = fixture(t)
    const existing = join(root, '_posts', name)
    writeFileSync(existing, source)
    assert.throws(() => createDraft(root, 'Same title!', today), err => err.message.includes('/blog/same-title/') && err.message.includes(name) && !err.message.includes('private body'))
    assert.deepEqual(readdirSync(join(root, '_posts')), [name])
    assert.equal(readFileSync(existing, 'utf8'), source)
  }
})

test('rejects unsupported titles and never consumes another writer’s pending file', t => {
  const root = fixture(t)
  for (const title of ['', '  ', '---', '🙂', 'InDeX!', 'Title\npublished: true', 'a'.repeat(256)]) assert.throws(() => createDraft(root, title))
  assert.deepEqual(readdirSync(join(root, '_posts')), [])
  const pending = join(root, '_posts/.post-new-hello')
  writeFileSync(pending, 'other writer')
  assert.throws(() => createDraft(root, 'Hello'), /draft creation/)
  assert.equal(readFileSync(pending, 'utf8'), 'other writer')
  assert.deepEqual(readdirSync(join(root, '_posts')), ['.post-new-hello'])
})

function fixtureCli(root) {
  for (const file of ['post-new.mjs', 'post-inputs.mjs', 'post-labels.mjs']) copyFileSync(join(import.meta.dirname, file), join(root, file))
  mkdirSync(join(root, 'node_modules'))
  symlinkSync(join(import.meta.dirname, 'node_modules/yaml'), join(root, 'node_modules/yaml'), 'junction')
  return (...args) => spawnSync(process.execPath, [join(root, 'post-new.mjs'), ...args], { cwd: tmpdir(), encoding: 'utf8' })
}

test('CLI label flags are independently optional, normalized and written as YAML strings', t => {
  const root = fixture(t), cli = fixtureCli(root)
  for (const [title, flags, labels] of [
    ['Both', ['--tags', ' programming,scala,programming ', '--language', ' English '], { tags: ['programming', 'scala'], language: 'English' }],
    ['Tags', ['--tags', 'true, 2026, C#, new: tag'], { tags: ['true', '2026', 'C#', 'new: tag'] }],
    ['Language', ['--language', 'Português do Brasil'], { language: 'Português do Brasil' }],
  ]) {
    const run = cli(title, ...flags)
    assert.equal(run.status, 0, run.stderr)
    const path = run.stdout.match(/^Created unpublished draft: (.+)\n/)[1]
    const stem = path.slice('_posts/'.length, -'.md'.length)
    const text = readFileSync(join(root, path), 'utf8')
    assert.deepEqual(parse(text.match(/^---\n([\s\S]+?)\n---\n/)[1]), { id: stem, title, date: stem.slice(0, 10), author: 'maciej-gorywoda', published: false, ...labels })
  }
})

test('CLI rejects malformed and repeated labels without leaving a draft or lock', t => {
  const root = fixture(t), cli = fixtureCli(root)
  for (const args of [['--tags', ''], ['--tags', 'a,,b'], ['--language', 'English,Polski'], ['--language', ' '], ['--tags', 'a', '--tags', 'b'], ['--language', 'English', '--language', 'Polski']]) {
    const run = cli('Notes', ...args)
    assert.equal(run.status, 1); assert.ok(run.stderr.includes(args[0]))
    assert.deepEqual(readdirSync(join(root, '_posts')), [])
  }
})

test('CLI requires one title, has no publish flag, and prints only the draft path and prospective route on success', t => {
  const root = fixture(t), cli = fixtureCli(root)
  const help = cli('--help'); assert.equal(help.status, 0); assert.match(help.stdout, /--tags.*--language/)
  for (const args of [[], ['Two', 'arguments'], ['--publish', 'Hello']]) assert.equal(cli(...args).status, 1)
  assert.deepEqual(readdirSync(join(root, '_posts')), [])
  const result = cli('true')
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /^Created unpublished draft: _posts\/\d{4}-\d{2}-\d{2}-true\.md\nAddress if published: \/blog\/true\/\n$/)
  assert.equal(cli('True').status, 1)
  const [file] = readdirSync(join(root, '_posts'))
  assert.match(readFileSync(join(root, '_posts', file), 'utf8'), /title: "true"\ndate: "\d{4}-\d{2}-\d{2}"\nauthor: "maciej-gorywoda"\npublished: false/)
})
