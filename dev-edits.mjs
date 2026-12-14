import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { chmodSync, mkdirSync, mkdtempDisposableSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { get } from 'node:http'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { populateSiteFixture } from './site-fixture.mjs'

const host = '127.0.0.1'

async function freePort() {
  const socket = createServer().listen(0, host)
  await once(socket, 'listening')
  const { port } = socket.address()
  await new Promise(resolve => socket.close(resolve))
  return port
}

async function readPage(port, path, signal) {
  const response = await new Promise((resolve, reject) => {
    get({ host, port, path, signal, agent: false, headers: { Accept: 'text/html' } }, resolve).on('error', reject)
  })
  const parts = []
  for await (const part of response) parts.push(part)
  return { status: response.statusCode, html: Buffer.concat(parts).toString() }
}

async function main() {
  using fixture = mkdtempDisposableSync(join(tmpdir(), 'nuxt-dev-edits-'))
  const dir = fixture.path
  populateSiteFixture(dir, { copyContent: false })
  mkdirSync(join(dir, 'content/pages'), { recursive: true })
  const write = (file, source) => writeFileSync(join(dir, file), source)
  const guide = label => write('content/field-guide.md', `- **${label}**\n  Guide description.\n`)
  const intro = (page, title, description = `Introduction to ${page}.`) => write(`content/pages/${page}.md`, `---\nlayout: page\nid: "${page}"\ntitle: ${JSON.stringify(title)}\ndate: "2026-03-26"\nauthor: "maciej-gorywoda"\npublished: true\n---\n\n${description}\n`)
  const variants = title => write('content/blog-variants.json', JSON.stringify([
    { title, description: 'Introduction to blog.', avatar: 'avatar_<width>.png', name: 'makingthematrix', href: '/', default: true },
  ]))
  const post = (published, title = 'Test article', body = 'Live article body.') => write('_posts/2026-03-01-test-article.md', `---\nid: "2026-03-01-test-article"\ndate: "2026-03-01"\nauthor: "maciej-gorywoda"\ntitle: ${title}\npublished: ${published}\n---\n\n${body}\n`)
  const pages = { home: '/', about: '/about/' }
  for (const page of Object.keys(pages)) intro(page, `Initial ${page}`, `Initial ${page} introduction.`)
  write('content/pages/Pozegnanie-Slonca-Ksiazka.md', `---\nlayout: page\nid: "Pozegnanie-Slonca-Ksiazka"\ntitle: "Ksiazka"\ndate: "2026-03-26"\nauthor: "maciej-gorywoda"\npublished: true\n---\n\nBook page body.\n`)
  variants('Initial blog')
  guide('Initial directory')
  const media = 'assets/posts/test-article'
  const restricted = `${media}/readable.svg`
  const canTestPermissions = process.platform !== 'win32' && process.getuid() !== 0
  if (canTestPermissions) {
    mkdirSync(join(dir, media), { recursive: true })
    write(restricted, '<svg><!-- repaired by chmod --></svg>')
    chmodSync(join(dir, restricted), 0)
  }
  post(canTestPermissions)

  const port = await freePort()
  const child = spawn(process.execPath, [join(dir, 'node_modules/nuxt/bin/nuxt.mjs'), 'dev', '--host', host, '--port', String(port), '--strictPort', '--no-takeover', '--no-fork', '--no-tui'], {
    cwd: dir, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, HOME_LAYOUT: 'docs', NUXT_TELEMETRY_DISABLED: '1', CI: '1' },
  })
  let log = ''
  const capture = chunk => { log = (log + chunk).slice(-16000) }
  child.stdout.on('data', capture)
  child.stderr.on('data', capture)
  const stop = new AbortController()
  const interrupt = () => stop.abort(new Error('Live-edit check interrupted'))
  process.on('SIGINT', interrupt)
  process.on('SIGTERM', interrupt)
  child.on('error', err => stop.abort(err))
  const closed = new Promise(resolve => child.once('close', (code, signal) => {
    stop.abort(new Error(`Nuxt dev exited (${signal ?? code})`))
    resolve()
  }))

  async function expect(path, status, marker, diagnostic = '') {
    const deadline = Date.now() + 45000
    let last = 'no response'
    while (Date.now() < deadline) {
      stop.signal.throwIfAborted()
      try {
        const result = await readPage(port, path, AbortSignal.any([stop.signal, AbortSignal.timeout(4000)]))
        last = `HTTP ${result.status}`
        if (result.status === status && result.html.includes(marker) && (!diagnostic || (result.html + log).includes(diagnostic))) {
          console.log(`${path} → HTTP ${status}: ${diagnostic || marker}`)
          return
        }
      } catch (error) { last = error.message }
      await delay(200, undefined, { signal: stop.signal })
    }
    throw new Error(`${path}: expected HTTP ${status} with ${diagnostic || marker}; last result: ${last}`)
  }

  try {
    await expect('/about/', 200, '>Initial directory<')
    if (canTestPermissions) {
      await expect(`/${restricted}`, 404, '', 'Cannot stage assets/posts/test-article')
      chmodSync(join(dir, restricted), 0o600)
      await expect(`/${restricted}`, 200, 'repaired by chmod')
      post(false)
      await expect(`/${restricted}`, 404, '')
    }
    guide('Edited directory')
    await expect('/about/', 200, '>Edited directory<')
    write('content/field-guide.md', '- **Missing description**\n')
    await expect('/about/', 500, '', 'content/field-guide.md: item 1')
    guide('Repaired directory')
    await expect('/about/', 200, '>Repaired directory<')

    for (const [page, path] of Object.entries(pages)) {
      await expect(path, 200, page === 'home' ? `Initial ${page} introduction.` : `<h1>Initial ${page}</h1>`)
      intro(page, `Edited ${page}`, `Edited ${page} introduction.`)
      await expect(path, 200, page === 'home' ? `Edited ${page} introduction.` : `<h1>Edited ${page}</h1>`)
    }
    await expect('/blog/', 200, '<h1>Initial blog</h1>')
    variants('Edited blog')
    await expect('/blog/', 200, '<h1>Edited blog</h1>')
    write('content/pages/about.md', '# Missing paragraph\n')
    await expect('/about/', 500, '', 'content/pages/about.md: expected')
    intro('about', 'Repaired about')
    await expect('/about/', 200, '<h1>Repaired about</h1>')
    write('content/blog-variants.json', '[{}]')
    await expect('/blog/', 500, '', 'content/blog-variants.json: entry 1')
    variants('Repaired blog')
    await expect('/blog/', 200, '<h1>Repaired blog</h1>')

    const article = '/blog/test-article/'
    await expect('/blog/', 200, '>No posts published yet.<')
    await expect(article, 404, '>Page not found<')
    post(true)
    await expect('/blog/', 200, `href="${article}"`)
    await expect(article, 200, '>Live article body.<')
    mkdirSync(join(dir, media), { recursive: true })
    const figure = `${media}/-figure.svg`
    write(figure, '<svg><!-- first --></svg>')
    await expect(`/${figure}`, 200, 'first')
    write(figure, '<svg><!-- replacement --></svg>')
    await expect(`/${figure}`, 200, 'replacement')
    for (const [correct, incorrect] of [['assets/posts', 'assets/Posts'], [media, 'assets/posts/Test-Article'], ['assets', 'Assets']]) {
      renameSync(join(dir, correct), join(dir, incorrect))
      await expect(`/${figure}`, 404, '', 'Media directory spelling')
      renameSync(join(dir, incorrect), join(dir, correct))
      await expect(`/${figure}`, 200, 'replacement')
    }
    const conflict = '_posts/2025-01-01-Test-Article.MD'
    write(conflict, '---\npublished: false\n---\n')
    await expect(`/${figure}`, 404, '', 'Ambiguous post media owner')
    rmSync(join(dir, conflict))
    await expect(`/${figure}`, 200, 'replacement')
    rmSync(join(dir, figure))
    await expect(`/${figure}`, 404, '')
    post(true, 'Revised article', 'Revised article body.')
    await expect('/blog/', 200, '>Revised article<')
    await expect(article, 200, '>Revised article body.<')
    post(false)
    await expect('/blog/', 200, '>No posts published yet.<')
    await expect(article, 404, '>Page not found<')
  } catch (error) {
    throw new Error(`${error.message}\nRecent Nuxt output:\n${log.slice(-4000)}`, { cause: error })
  } finally {
    child.kill('SIGTERM')
    const force = setTimeout(() => child.kill('SIGKILL'), 3000)
    await closed
    clearTimeout(force)
    process.off('SIGINT', interrupt)
    process.off('SIGTERM', interrupt)
  }
}

try {
  await main()
  console.log('Live editing passed; the temporary server and fixture have been removed.')
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
