import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { publishPost, publishPosts } from './post-publish.mjs'

const file = '2020-12-08-Test-Draft.md'

function fixture(t, text = '---\nlayout: post\ntitle: "Test"\npublished: false\n---\n\nBody.\n') {
  const root = mkdtempSync(join(tmpdir(), 'post-publish-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  mkdirSync(join(root, '_posts'))
  writeFileSync(join(root, '_posts', file), text)
  return root
}

const read = root => readFileSync(join(root, '_posts', file), 'utf8')

test('publishes the draft when the content check and verification pass', t => {
  const root = fixture(t)
  publishPost(root, file, { check: () => 0, verify: () => 0 })
  assert.equal(read(root), '---\nlayout: post\ntitle: "Test"\npublished: true\n---\n\nBody.\n')
})

test('reverts to the draft when the content check fails', t => {
  const root = fixture(t)
  const before = read(root)
  assert.throws(() => publishPost(root, file, { check: () => 1, verify: () => 0 }), /content check failed.*reverted/)
  assert.equal(read(root), before)
})

test('reverts to the draft when the finished-site verification fails', t => {
  const root = fixture(t)
  const before = read(root)
  assert.throws(() => publishPost(root, file, { check: () => 0, verify: () => 1 }), /finished-site verification failed.*reverted/)
  assert.equal(read(root), before)
})

test('preserves CRLF line endings and prose bytes', t => {
  const root = fixture(t, '---\r\nlayout: post\r\npublished: false\r\n---\r\n\r\nBody.\r\n')
  publishPost(root, file, { check: () => 0, verify: () => 0 })
  assert.equal(read(root), '---\r\nlayout: post\r\npublished: true\r\n---\r\n\r\nBody.\r\n')
})

test('refuses non-draft names, missing files and already published posts', t => {
  const root = fixture(t)
  assert.throws(() => publishPost(root, '2020-12-08-notes.txt', {}), /dated post filename/)
  assert.throws(() => publishPost(root, '2020-12-09-Missing.md', {}), /no such file/)
  publishPost(root, file, {})
  assert.throws(() => publishPost(root, file, {}), /Already published/)
})

test('publishes several drafts with one check and one verification', t => {
  const root = fixture(t)
  const other = '2020-12-09-Second-Draft.md'
  writeFileSync(join(root, '_posts', other), '---\nlayout: post\ntitle: "Second"\npublished: false\n---\n\nBody two.\n')
  let checks = 0, verifies = 0
  const result = publishPosts(root, [file, other], { check: () => checks++, verify: () => verifies++ })
  assert.deepEqual(result.files, [file, other])
  assert.equal(checks, 1)
  assert.equal(verifies, 1)
  for (const name of [file, other]) assert.match(readFileSync(join(root, '_posts', name), 'utf8'), /published: true/)
})

test('reverts the whole batch when the verification fails', t => {
  const root = fixture(t)
  const other = '2020-12-09-Second-Draft.md'
  writeFileSync(join(root, '_posts', other), '---\nlayout: post\ntitle: "Second"\npublished: false\n---\n\nBody two.\n')
  const before = [read(root), readFileSync(join(root, '_posts', other), 'utf8')]
  assert.throws(() => publishPosts(root, [file, other], { check: () => 0, verify: () => 1 }), /verification failed.*reverted/)
  assert.equal(read(root), before[0])
  assert.equal(readFileSync(join(root, '_posts', other), 'utf8'), before[1])
})

test('refuses a batch when one file is not a valid draft, writing nothing', t => {
  const root = fixture(t)
  const before = read(root)
  assert.throws(() => publishPosts(root, [file, '2020-12-09-Notes.txt'], {}), /dated post filename/)
  assert.equal(read(root), before)
})
