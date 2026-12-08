import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempDisposableSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, sep } from 'node:path'
import test from 'node:test'
import { installTree, refreshDocs } from './docs-refresh.mjs'

function put(dir, name, bytes) {
  const path = join(dir, name)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, bytes)
}

function fixture(t) {
  const temp = mkdtempDisposableSync(join(tmpdir(), 'docs-refresh-'))
  t.after(() => temp.remove())
  const root = join(temp.path, 'repo')
  const target = join(root, 'signals3')
  const source = join(temp.path, 'upstream docs')
  for (const dir of [target, source]) {
    put(dir, 'index.html', '<title>signals3</title>')
    put(dir, 'keep.dat', Buffer.from([0xff, 0]))
    put(dir, 'scaladoc.version', dir === target ? '3.8.4' : '3.9.0\n')
  }
  put(target, 'SPEC.md', 'local spec\r\n')
  put(source, 'SPEC.md', 'not the local spec')
  put(source, '.DS_Store', 'not release data')
  put(target, 'old/stale.html', 'retired')
  put(source, 'new/page.bin', Buffer.from([0x80, 0xfe, 0xff]))
  copyFileSync(new URL('./docs-refresh.mjs', import.meta.url), join(root, 'docs-refresh.mjs'))
  const cli = (...args) => spawnSync(process.execPath, [join(root, 'docs-refresh.mjs'), ...args], { cwd: temp.path, encoding: 'utf8' })
  return { root, target, source, cli, work: join(root, '.signals3-refresh') }
}

function snapshot(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => {
    const file = join(e.parentPath, e.name)
    return [relative(dir, file).split(sep).join('/'), readFileSync(file).toString('base64')]
  }).sort()
}

test('CLI previews file changes without writes; apply replaces files, verifies bytes and keeps the local spec', t => {
  const { root, target, source, work, cli } = fixture(t)
  const original = snapshot(root), upstream = snapshot(source)
  const preview = cli('upstream docs')
  assert.equal(preview.status, 0, preview.stderr)
  assert.match(preview.stdout, /Dry run:/)
  assert.match(preview.stdout, /Scaladoc version: 3\.8\.4 → 3\.9\.0/)
  assert.deepEqual(preview.stdout.split('\n').filter(line => /^(ADD|CHANGE|REMOVE) /.test(line)), ['ADD  new/page.bin', 'REMOVE  old/stale.html', 'CHANGE  scaladoc.version'])
  assert.deepEqual(snapshot(root), original)
  assert.equal(existsSync(work), false)
  const applied = cli(source, '--apply')
  assert.equal(applied.status, 0, applied.stderr)
  assert.match(applied.stdout, /Installed and verified/)
  assert.deepEqual(snapshot(target), [...upstream.filter(([name]) => !name.endsWith('.DS_Store') && !name.endsWith('SPEC.md')), ['SPEC.md', Buffer.from('local spec\r\n').toString('base64')]].sort())
  assert.equal(existsSync(join(target, 'old')), false)
  assert.deepEqual(snapshot(source), upstream)
  assert.equal(existsSync(work), false)
  const second = cli('--apply', source)
  assert.equal(second.status, 0, second.stderr)
  assert.match(second.stdout, /0 file change/)
})

test('requires a separate, explicit local folder and refuses ambiguous flags and incomplete roots', t => {
  const { root, target, source, cli, work } = fixture(t)
  const original = snapshot(root)
  for (const args of [[], ['--apply'], ['--apply', '--dry-run', source], ['--aply', source], [source, target], [root, '--apply'], [target, '--apply'], [join(target, 'old'), '--apply']]) {
    const result = cli(...args)
    assert.equal(result.status, 1, JSON.stringify(args))
  }
  put(source, 'scaladoc.version', '\n')
  assert.throws(() => refreshDocs(root, source, true, () => {}), /Invalid Scaladoc version/)
  rmSync(join(source, 'index.html'))
  assert.throws(() => refreshDocs(root, source, true, () => {}), /Expected index.html/)
  assert.deepEqual(snapshot(root), original)
  assert.equal(existsSync(work), false)
})

test('rejects linked trees and linked entries without changing their targets', t => {
  const { root, source, target, cli, work } = fixture(t)
  const alias = join(dirname(source), 'alias')
  symlinkSync(source, alias, 'junction')
  assert.equal(cli('--apply', alias).status, 1)
  for (const dir of [source, target]) {
    symlinkSync(join(target, 'SPEC.md'), join(dir, 'link'))
    const run = cli('--apply', source)
    assert.equal(run.status, 1)
    assert.match(run.stderr, /link or special file/)
    rmSync(join(dir, 'link'))
  }
  put(work, 'previous/SPEC.md', 'backup')
  assert.throws(() => refreshDocs(root, source, true, () => {}), /interrupted refresh/)
  assert.equal(readFileSync(join(work, 'previous/SPEC.md'), 'utf8'), 'backup')
  assert.equal(readFileSync(join(target, 'SPEC.md'), 'utf8'), 'local spec\r\n')
})

test('a missing local spec or unexpected hidden source file aborts an apply', t => {
  const { root, source, target, work } = fixture(t)
  put(source, '.git/config', 'not documentation')
  assert.throws(() => refreshDocs(root, source, true, () => {}), /hidden/)
  rmSync(join(source, '.git'), { recursive: true })
  rmSync(join(target, 'SPEC.md'))
  assert.throws(() => refreshDocs(root, source, true, () => {}), /Missing repository-owned/)
  assert.equal(existsSync(join(target, 'old/stale.html')), true)
  assert.equal(existsSync(work), false)
})

test('restores the previous tree if the old or installed files fail verification', t => {
  const { target, work } = fixture(t)
  const original = snapshot(target)
  put(work, 'new/index.html', 'replacement')
  for (const failAt of ['old', 'installed']) {
    const check = step => path => {
      if (step === failAt) {
        assert.equal(existsSync(join(path, 'index.html')), true)
        throw new Error('fixture mismatch')
      }
    }
    assert.throws(() => installTree(target, work, check('old'), check('installed')), /fixture mismatch/)
    assert.deepEqual(snapshot(target), original)
    assert.equal(existsSync(join(work, 'previous')), false)
  }
})
