import { parse } from 'parse5'
import { fromParse5 } from 'hast-util-from-parse5'
import { toMdast } from 'hast-util-to-mdast'
import { toMarkdown } from 'mdast-util-to-markdown'
import { postRoute } from './post-inputs.mjs'

const origin = 'https://makingthematrix.wordpress.com'
const filesHost = 'makingthematrix.files.wordpress.com'
const types = new Set('a b blockquote br code div em figcaption figure h1 h2 h3 h4 h5 h6 hr i img li ol p pre span strong ul'.split(' '))
const text = node => node.type === 'text' ? node.value : node.tagName === 'br' ? ' ' : (node.children ?? []).map(text).join('')
const widget = n => /^(?:atatags-|more-\d+$)/.test(n.properties?.id ?? '') || ['wordads-inline-marker', 'jp-post-flair', 'jp-relatedposts'].includes(n.properties?.id) || has(n, 'sharedaddy')
const thumb = /-\d+x\d+(?=\.[^./]+$)/
const compact = value => value.replace(/\s+/gu, ' ').trim()
const has = (node, name) => node.properties?.className?.includes(name)
function* elements(node) {
  if (node.type === 'element') yield node
  for (const child of node.children ?? []) yield* elements(child)
}
function one(nodes, what) {
  if (nodes.length !== 1) throw new Error(`Expected one ${what}; found ${nodes.length}. Inspect the source manually.`)
  return nodes[0]
}

export function postAddress(input) {
  const url = new URL(input)
  const match = /^\/(\d{4})\/(\d{2})\/(\d{2})\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/.exec(url.pathname)
  if (url.origin !== origin || url.username || url.password || !match) throw new Error(`Expected ${origin}/YYYY/MM/DD/article-slug/`)
  const [, year, month, day, slug] = match
  const date = `${year}-${month}-${day}`
  const parsed = new Date(`${date}T00:00:00Z`)
  if (!Number.isFinite(+parsed) || !parsed.toISOString().startsWith(date + 'T')) throw new Error(`Invalid article date: ${date}`)
  const name = `${date}-${slug.replace(/(^|-)[a-z]/g, word => word.toUpperCase())}.md`
  if (name.length > 255) throw new Error('Article filename is too long.')
  return { url: `${origin}/${year}/${month}/${day}/${slug}/`, slug, name, route: postRoute(slug, name) }
}

export function originalUpload(input) {
  let url = new URL(input)
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.port) return null
  if (/^i[012]\.wp\.com$/.test(url.hostname)) {
    const match = /^\/(makingthematrix\.(?:files\.)?wordpress\.com)(\/.*)$/.exec(url.pathname)
    if (!match) return null
    url = new URL(`https://${match[1]}${match[2]}`)
  }
  if (!(url.hostname === new URL(origin).hostname && url.pathname.startsWith('/wp-content/uploads/')) && !(url.hostname === filesHost && /^\/\d{4}\/\d{2}\//.test(url.pathname))) return null
  return `https://${url.hostname}${url.pathname}`
}

export function planArticle(input, html, responseUrl = input) {
  const address = postAddress(input)
  const doc = fromParse5(parse(html))
  const article = one([...elements(doc)].filter(n => n.tagName === 'article' && [...elements(n)].some(el => has(el, 'entry-content'))), 'article with an entry-content body')
  const nodes = [...elements(article)]
  const title = compact(text(one(nodes.filter(n => n.tagName === 'h1' && has(n, 'entry-title')), 'article title')))
  if (!title) throw new Error('Missing article title.')
  const body = one(nodes.filter(n => has(n, 'entry-content')), 'article body')
  const media = new Map(), names = new Set(), external = new Set(), warnings = new Set(), blockers = new Set()
  const mediaDir = `assets/posts/${address.slug}`
  const all = [...elements(doc)]
  const base = new URL(all.find(n => n.tagName === 'base' && n.properties.href)?.properties.href ?? responseUrl, responseUrl)
  for (const link of all.filter(n => n.tagName === 'link' && n.properties.rel?.includes('canonical'))) {
    const canonical = new URL(link.properties.href, base)
    if (canonical.origin + canonical.pathname.replace(/\/?$/, '/') !== address.url) blockers.add(`Canonical permalink differs: ${canonical.href}`)
  }
  const absolute = raw => new URL(raw, base).href
  function imageSource(p, parent) {
    const orig = p.dataOrigFile && originalUpload(absolute(p.dataOrigFile))
    if (orig) return orig
    const src = p.dataSrc || p.src
    const owned = src && originalUpload(absolute(src))
    if (!owned) return src
    const full = owned.replace(thumb, '')
    if (full === owned) return src
    const candidates = [parent?.properties?.href, ...String(p.srcSet || '').split(',').map(s => s.trim().split(/\s+/)[0])]
    if (candidates.some(s => s && originalUpload(absolute(s)) === full)) return full
    throw new Error(`Cannot identify the original for thumbnail ${owned}.`)
  }
  function reference(raw, image) {
    if (!raw) throw new Error('Missing link or image URL.')
    const url = new URL(absolute(raw))
    if (!['https:', 'http:', ...(!image ? ['mailto:', 'tel:'] : [])].includes(url.protocol) || url.username || url.password) throw new Error('Unsupported link protocol or credentials.')
    const original = originalUpload(url)
    if (!original) { external.add(url.href); return url.href }
    if (!media.has(original)) {
      const basename = decodeURIComponent(new URL(original).pathname.split('/').pop())
      const match = /^(.*)\.(png|jpe?g|gif|webp|pdf)$/i.exec(basename)
      if (!match || /[/\\\p{Cc}]/u.test(basename)) throw new Error(`Unsupported upload: ${original}`)
      const stem = match[1].replace(/[^a-z0-9_-]+/gi, '-').slice(0, 150) || 'attachment'
      const ext = match[2].toLowerCase()
      let name = `${stem}.${ext}`
      for (let i = 2; names.has(name.toLowerCase()); i++) name = `${stem}-${i}.${ext}`
      names.add(name.toLowerCase()); media.set(original, `${mediaDir}/${name}`)
    }
    return '/' + media.get(original) + (image ? '' : url.hash)
  }
  function clean(node, parent) {
    if (node.type !== 'element') return node.type === 'text' ? [node] : []
    const { tagName: tag, properties: p } = node
    if (widget(node)) return []
    if (tag === 'svg' && parent?.tagName === 'a' && has(parent, 'wp-block-social-link-anchor') && parent.children.some(sibling => sibling !== node && compact(text(sibling)))) return []
    if (p.hidden || p.inert || String(p.ariaHidden) === 'true' || /(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(p.style || '')) { blockers.add(`Review hidden <${tag}> content.`); return [] }
    if ((tag === 'pre' || tag === 'code') && [...elements(node)].some(n => ['a', 'img'].includes(n.tagName))) { blockers.add('Review a link or image inside code.'); return [] }
    if ((tag === 'ol' && p.reversed) || (tag === 'li' && p.value !== undefined)) blockers.add('Review custom list numbering.')
    if (!types.has(tag)) { blockers.add(`Inspect unsupported <${tag}> block${p.src ? `: ${p.src}` : ''}.`); return [] }
    if (p.id || (tag === 'div' && !has(node, 'wp-block-image'))) warnings.add(`Review <${tag}> wrapper or anchor: ${p.id || p.className?.join(' ') || '(unlabelled)'}`)
    try {
      if (tag === 'img') {
        node.properties = { src: reference(imageSource(p, parent), true), alt: p.alt || '' }
        if (!p.alt?.trim()) warnings.add(`Add alt text if informative: ${node.properties.src}`)
      } else if (tag === 'a') {
        if (!p.href) throw new Error('Anchor has no destination.')
        node.properties = { href: reference(p.href, false), ...(p.title ? { title: p.title } : {}) }
      }
      const children = node.children.flatMap(child => clean(child, { ...node, properties: p }))
      if (tag === 'a' && !children.some(child => compact(text(child)) || [...elements(child)].some(n => n.tagName === 'img'))) blockers.add(`Link has no readable label: ${p.href}`)
      return [{ ...node, children }]
    } catch (error) { blockers.add(error.message); return [] }
  }
  const blocks = body.children.filter(n => !widget(n) && (n.type === 'element' || (n.type === 'text' && compact(n.value))))
  function excerpt(n) {
    if (!n) return '(empty)'
    const words = n.tagName === 'ul' || n.tagName === 'ol' ? n.children.filter(c => c.tagName === 'li').map(text).join(' / ') : text(n)
    const note = (compact(words) || n.properties?.src || '').slice(0, 250)
    return n.tagName ? `<${n.tagName}> ${note}`.trim() : note
  }
  const first = excerpt(blocks[0]), last = excerpt(blocks.at(-1))
  const tree = { type: 'root', children: body.children.flatMap(node => clean(node, body)) }
  const mdast = toMdast(tree)
  const headings = mdast.children.filter(n => n.type === 'heading')
  const firstLevel = headings.reduce((min, n) => Math.min(min, n.depth), 6)
  for (const h of headings) h.depth = Math.min(6, h.depth - firstLevel + 2)
  const options = { bullet: '-', fences: true }
  const markdown = toMarkdown(mdast, options).trim()
  if (!markdown) blockers.add('No convertible article body.')
  const used = new Set()
  function inspect(n) {
    if (n.url) used.add(n.url.split('#')[0])
    if (n.type === 'text' && /\{\{|(?:^|\s):[a-z][\w-]*/i.test(n.value)) blockers.add('Review literal Nuxt Markdown component or binding syntax in prose; quote it as code.')
    n.children?.forEach(inspect)
  }
  inspect(mdast)
  const downloads = [...media].filter(([, path]) => used.has('/' + path)).map(([url, path]) => ({ url, path }))
  if (downloads.length !== media.size) blockers.add('A media reference was lost during Markdown conversion.')
  return { ...address, title, mediaDir, media: downloads, external: [...external], warnings: [...warnings], blockers: [...blockers], first, last, markdown }
}
