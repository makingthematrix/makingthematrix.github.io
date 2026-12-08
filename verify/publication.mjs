import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { blogPrefix, inspectPosts } from '../post-inputs.mjs'
import { filesUnder } from './files.mjs'
import { attr, elements, isLocal, text } from './html.mjs'

export function verifyArticles(root, files, pages, errors) {
  const posts = new Map()
  for (const post of inspectPosts(root)) {
    if (post.status === 'error') errors.add(`${post.path}: ${post.message}`)
    if (post.status === 'selected') posts.set(post.route, { date: post.date, title: post.title })
  }
  const index = `${blogPrefix}/`
  for (const file of files) {
    if (!file.startsWith(index.slice(1)) || !file.toLowerCase().endsWith('.html') || `/${file}` === `${index}index.html`) continue
    if (!file.endsWith('/index.html') || !posts.has('/' + file.slice(0, -'index.html'.length))) errors.add(`Unexpected article file: /${file}`)
  }
  for (const [route, post] of posts) {
    const file = `${route.slice(1)}index.html`
    if (!files.has(file)) { errors.add(`Missing published article: ${route}`); continue }
    const article = pages.get(route)?.nodes.find(n => n.tagName === 'article')
    const nodes = article ? elements(article) : []
    const heading = nodes.find(n => n.tagName === 'h1')
    const time = nodes.find(n => n.tagName === 'time')
    if (!heading || text(heading) !== post.title || attr(time, 'datetime') !== post.date || text(time ?? {}) !== post.date) errors.add(`${route}: article heading or date differs from its source`)
  }

  const page = pages.get(index)
  if (!page) return posts.size
  const list = page.nodes.find(n => n.tagName === 'ul' && attr(n, 'class')?.split(/\s+/).includes('posts'))
  const seen = new Set()
  let lastDate
  for (const row of list?.childNodes.filter(n => n.tagName === 'li') ?? []) {
    const nodes = elements(row)
    const links = nodes.filter(n => n.tagName === 'a')
    const href = attr(links[0], 'href')
    const target = href ? URL.parse(href, page.base) : null
    const route = target?.pathname
    const post = target && isLocal(target) && posts.get(route)
    if (!post || links.length !== 1) { errors.add(`${index}: unexpected article listing entry: ${href ?? '(missing link)'}`); continue }
    if (seen.has(route)) errors.add(`${index}: duplicate article listing entry: ${route}`)
    seen.add(route)
    const time = nodes.find(n => n.tagName === 'time')
    if (text(links[0]) !== post.title || attr(time, 'datetime') !== post.date || text(time ?? {}) !== post.date) errors.add(`${index}: listing title or date differs from source for ${route}`)
    if (lastDate && post.date > lastDate) errors.add(`${index}: ${route} is out of order (expected newest first)`)
    lastDate = post.date
  }
  for (const route of posts.keys()) if (!seen.has(route)) errors.add(`${index}: missing listing entry for ${route}`)
  const empty = page.nodes.some(n => n.tagName === 'p' && text(n).trim() === 'No posts published yet.')
  if (empty !== (posts.size === 0)) errors.add(`${index}: empty-list message does not match published inputs`)
  return posts.size
}

export function verifyCopies(root, output, files, errors) {
  const expected = new Set(['fxcalculator/privacyPolicy.html', '.well-known/atproto-did'])
  for (const name of filesUnder(join(root, 'signals3'), n => n === 'SPEC.md' || n === '.DS_Store')) expected.add(`signals3/${name}`)
  for (const file of expected) {
    if (!files.has(file)) { errors.add(`Missing copied file: /${file}`); continue }
    try {
      if (!readFileSync(join(root, file)).equals(readFileSync(join(output, file)))) errors.add(`Changed copied file: /${file}`)
    } catch (err) { errors.add(`Cannot compare /${file}: ${err.code ?? err.message}`) }
  }
  for (const file of files) {
    if (/^(signals3|fxcalculator|\.well-known)\//.test(file) && !expected.has(file)) errors.add(`Unexpected copied file: /${file}`)
  }
  return expected.size
}
