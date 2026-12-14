import assert from 'node:assert/strict'
import test from 'node:test'
import { parseBlogVariants } from './blog-variants.mjs'

const assets = ['avatar_cup_1200.jpg', 'notes.txt', 'avatar_100.png', 'avatar_40.png', 'avatar_800.png']
const file = 'content/blog-variants.json'
const parse = (source, files = assets) => parseBlogVariants(source, file, files)
const entry = fields => JSON.stringify({ title: 'Blog', description: 'Intro.', avatar: 'avatar_<width>.png', name: 'makingthematrix', href: '/', default: true, ...fields })
const variant = fields => JSON.stringify({ category: 'scala', title: 'Scala', description: 'Notes.', avatar: 'avatar_cup_1200.jpg', name: 'mm', default: false, ...fields })

test('parses the default entry and resolves its responsive avatar set', () => {
  const [parsed] = parse(`[${entry({ description: 'My articles on *Scala*.' })}]`)
  assert.equal(parsed.category, '')
  assert.equal(parsed.title, 'Blog')
  assert.equal(parsed.titleHtml, 'Blog')
  assert.equal(parsed.description, 'My articles on *Scala*.')
  assert.equal(parsed.descriptionHtml, 'My articles on <em>Scala</em>.')
  assert.equal(parsed.previewDescription, 'My articles on *Scala*.')
  assert.equal(parsed.name, 'makingthematrix')
  assert.equal(parsed.href, '/')
  assert.equal(parsed.default, true)
  assert.deepEqual(parsed.avatar, { kind: 'set', files: [
    { width: 40, file: 'avatar_40.png' }, { width: 100, file: 'avatar_100.png' }, { width: 800, file: 'avatar_800.png' },
  ] })
})

test('derives the header link from the category and keeps an explicit one on the default entry', () => {
  const [defaultEntry, scala] = parse(`[${entry()},${variant({ category: 'C++ & Scala' })}]`)
  assert.equal(defaultEntry.href, '/')
  assert.equal(scala.href, '/blog/?category=C%2B%2B%20%26%20Scala')
})

test('resolves the preview description, overridden per entry when set', () => {
  const [withPreview] = parse(`[${entry({ previewDescription: 'An electric impulse interpreted by your brain.' })}]`)
  assert.equal(withPreview.previewDescription, 'An electric impulse interpreted by your brain.')
  assert.equal(withPreview.description, 'Intro.')
  const [withoutPreview, scala] = parse(`[${entry()},${variant()}]`)
  assert.equal(withoutPreview.previewDescription, 'Intro.')
  assert.equal(scala.previewDescription, 'Notes.')
})

test('resolves a single-file avatar and renders links in the description', () => {
  const [parsed] = parse(`[${entry({ description: 'See [the docs](/signals3/).', avatar: 'avatar_cup_1200.jpg' })}]`)
  assert.equal(parsed.descriptionHtml, 'See <a href="/signals3/">the docs</a>.')
  assert.deepEqual(parsed.avatar, { kind: 'single', files: [{ file: 'avatar_cup_1200.jpg' }] })
})

test('rejects malformed configurations by entry number', () => {
  const cases = [
    ['{', /content\/blog-variants\.json: invalid JSON/],
    ['{}', /expected a JSON array with at least the default entry/],
    ['[]', /expected a JSON array with at least the default entry/],
    ['[1]', /entry 1: expected an object/],
    [`[${entry({ description: undefined })}]`, /entry 1: missing field "description"/],
    [`[${entry({ previewDescription: '' })}]`, /entry 1: "previewDescription" must be a non-empty string/],
    [`[${entry({ colour: 'red' })}]`, /entry 1: unknown field "colour"/],
    [`[${entry({ category: 'scala' })}]`, /entry 1: the default entry must not set "category"/],
    [`[${entry({ category: 'scala', href: undefined })}]`, /entry 1: the default entry must not set "category"/],
    [`[${variant()}]`, /expected exactly one entry with "default": true, found 0/],
    [`[${entry()},${variant({ default: true })}]`, /expected exactly one entry with "default": true, found 2/],
    [`[${entry()},${variant({ category: '' })}]`, /entry 2: "category" must be a non-empty string/],
    [`[${entry()},${variant({ category: 42 })}]`, /entry 2: "category" must be a non-empty string/],
    [`[${entry()},${variant({ category: undefined })}]`, /entry 2: "category" must be a non-empty string/],
    [`[${entry()},${variant()},${variant()}]`, /entry 3: "category" already claimed by entry 2/],
    [`[${entry()},${variant({ title: '' })}]`, /entry 2: "title" must be a non-empty string/],
    [`[${entry()},${variant({ default: 'yes' })}]`, /entry 2: "default" must be true or false/],
    [`[${entry()},${variant({ avatar: 'ghost.png' })}]`, /entry 2: "avatar" names no file in assets\/avatars\/ \(found "ghost.png"\)/],
    [`[${entry()},${variant({ avatar: 'avatar_<width>.jpg' })}]`, /entry 2: "avatar" matches no file in assets\/avatars\/ \(found "avatar_<width>.jpg"\)/],
    [`[${entry()},${variant({ avatar: '<width>-<width>.png' })}]`, /entry 2: "avatar" may use <width> once/],
    [`[${entry()},${variant({ avatar: 'a_<width>.png' })}]`, /entry 2: "avatar" matches two files for width 40/, ['a_40.png', 'a_040.png']],
    [`[${entry({ href: undefined })}]`, /entry 1: the default entry must set "href"/],
    [`[${entry({ href: 'https://example.com/' })}]`, /entry 1: "href" must start with "\/"/],
    [`[${entry()},${variant({ href: '/blog/' })}]`, /entry 2: "href" is derived from the category; remove it/],
  ]
  for (const [source, pattern, files] of cases) assert.throws(() => parse(source, files && [...assets, ...files]), pattern)
})
