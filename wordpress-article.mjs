import { parse } from 'parse5'
import { fromParse5 } from 'hast-util-from-parse5'
import { toMdast } from 'hast-util-to-mdast'
import { toMarkdown } from 'mdast-util-to-markdown'
import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkMDC from 'remark-mdc'
import { srcsetUrls } from './srcset.mjs'
import { postRoute } from './post-inputs.mjs'

const origin = 'https://makingthematrix.wordpress.com'
const filesHost = 'makingthematrix.files.wordpress.com'
const types = new Set('a b blockquote br code div em figcaption figure h1 h2 h3 h4 h5 h6 hr i img li ol p pre span strong ul'.split(' '))
const text = node => node.type === 'text' ? node.value : node.tagName === 'br' ? ' ' : (node.children ?? []).map(text).join('')
const widget = n => /^(?:atatags-|more-\d+$)/.test(n.properties?.id ?? '') || ['wordads-inline-marker', 'jp-post-flair', 'jp-relatedposts'].includes(n.properties?.id) || has(n, 'sharedaddy')
const thumb = /-\d+x\d+(?=\.[^./]+$)/
const compact = value => value.replace(/\s+/gu, ' ').trim()
const has = (node, name) => node.properties?.className?.includes(name)
const commonmark = unified().use(remarkParse)
const nuxtMarkdown = unified().use(remarkParse).use(remarkMDC)
const semantics = tree => JSON.stringify(tree, (key, value) => key === 'position' ? undefined : value)
const hidden = ({properties: p}) => p && (p.hidden || p.inert || String(p.ariaHidden).toLowerCase() === 'true' || /(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(p.style || ''))
function* elements(node, visibleOnly = false) {
  if (visibleOnly && hidden(node)) return
  if (node.type === 'element') yield node
  for (const child of node.children ?? []) yield* elements(child, visibleOnly)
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

export function originalUpload(input, { allowProxy = true } = {}) {
  let url = new URL(input)
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.port) return null
  if (/^i[012]\.wp\.com$/.test(url.hostname)) {
    const match = /^\/(makingthematrix\.(?:files\.)?wordpress\.com)(\/.*)$/.exec(url.pathname)
    if (!allowProxy || !match) return null
    url = new URL(`https://${match[1]}${match[2]}`)
  }
  if (!(url.hostname === new URL(origin).hostname && url.pathname.startsWith('/wp-content/uploads/')) && !(url.hostname === filesHost && /^\/\d{4}\/\d{2}\//.test(url.pathname))) return null
  return `https://${url.hostname}${url.pathname}`
}

export const uploadKey = direct => direct?.replace(`https://${filesHost}/`, `${origin}/wp-content/uploads/`)

export function planArticle(input, html, responseUrl = input) {
  const address = postAddress(input)
  const doc = fromParse5(parse(html))
  const article = one([...elements(doc)].filter(n => n.tagName === 'article' && [...elements(n)].some(el => has(el, 'entry-content'))), 'article with an entry-content body')
  const nodes = [...elements(article)]
  const heading = one(nodes.filter(n => n.tagName === 'h1' && has(n, 'entry-title')), 'article title')
  const body = one(nodes.filter(n => has(n, 'entry-content')), 'article body')
  const media = new Map(), names = new Set(), external = new Set(), warnings = new Set(), blockers = new Set()
  const mediaDir = `assets/posts/${address.slug}`
  const all = [...elements(doc)]
  const visible = new Set(elements(doc, true))
  function authored(node, parent) {
    if (node.type !== 'element') return node.type === 'text' ? [node] : []
    if (widget(node)) return []
    if (node.tagName === 'svg' && has(parent, 'wp-block-social-link-anchor') && parent.children.some(sibling => sibling !== node && compact(text(sibling)))) return []
    if (!visible.has(node)) { blockers.add(`Review hidden <${node.tagName}> content.`); return [] }
    const children = node.children.flatMap(child => authored(child, node))
    const wrapper = ['div', 'span', 'p', 'li', 'ul', 'ol'].includes(node.tagName) || (node.tagName === 'section' && children.length < node.children.length)
    if (wrapper && !children.some(n => n.type === 'element' || compact(text(n)))) return []
    return [{ ...node, children }]
  }
  const title = compact(authored(heading, article).map(text).join(''))
  if (!title) blockers.add('Missing visible article title.')
  const content = visible.has(body) ? body.children.flatMap(node => authored(node, body)) : []
  if (!visible.has(body)) blockers.add('Review hidden article body.')
  const href = all.find(n => n.tagName === 'base' && Object.hasOwn(n.properties, 'href'))?.properties.href ?? ''
  const resolved = URL.parse(href, responseUrl)
  const base = ['https:', 'http:'].includes(resolved?.protocol) ? resolved : new URL(responseUrl)
  if (base !== resolved) blockers.add(`Review unusable document base: ${href}`)
  for (const link of all.filter(n => n.tagName === 'link' && n.properties.rel?.some(token => token.toLowerCase() === 'canonical'))) {
    const canonical = URL.parse(link.properties.href ?? '', base)
    if (!canonical || canonical.origin + canonical.pathname.replace(/\/?$/, '/') !== address.url) blockers.add(`Canonical permalink differs: ${link.properties.href}`)
  }
  const absolute = raw => new URL(raw, base).href
  function imageSource(p, parent) {
    const orig = p.dataOrigFile && originalUpload(absolute(p.dataOrigFile))
    if (orig) return orig
    const src = p.dataSrc || p.src
    const candidates = [...srcsetUrls(p.dataSrcset || p.srcSet || '')].map(absolute)
    const owned = src && originalUpload(absolute(src))
    const originals = new Set(candidates.map(candidate => originalUpload(candidate) || candidate))
    const families = new Set([...originals].map(candidate => uploadKey(candidate).replace(thumb, '')))
    if (families.size > 1) throw new Error('Cannot choose among distinct responsive image candidates.')
    const responsive = [...families][0]
    if (owned && responsive && uploadKey(owned).replace(thumb, '') !== responsive) throw new Error('Fallback and responsive images point to different originals.')
    const full = responsive || uploadKey(owned)?.replace(thumb, '')
    if (!full) return src
    const linked = parent?.properties?.href && originalUpload(absolute(parent.properties.href))
    for (const candidate of [owned, ...originals, linked]) if (uploadKey(candidate) === full) return candidate
    throw new Error(`Cannot identify the original for thumbnail ${src || full}.`)
  }
  function reference(raw, image) {
    if (!raw) throw new Error('Missing link or image URL.')
    const url = new URL(absolute(raw))
    if (!['https:', 'http:', ...(!image ? ['mailto:', 'tel:'] : [])].includes(url.protocol) || url.username || url.password) throw new Error('Unsupported link protocol or credentials.')
    const original = originalUpload(url)
    if (!original) { external.add(url.href); return url.href }
    const key = uploadKey(original)
    if (!media.has(key)) {
      const basename = decodeURIComponent(new URL(original).pathname.split('/').pop())
      const match = /^(.*)\.(png|jpe?g|gif|webp|pdf)$/i.exec(basename)
      if (!match || /[/\\\p{Cc}]/u.test(basename)) throw new Error(`Unsupported upload: ${original}`)
      const stem = match[1].replace(/[^a-z0-9_-]+/gi, '-').slice(0, 150) || 'attachment'
      const ext = match[2].toLowerCase()
      let name = `${stem}.${ext}`
      for (let i = 2; names.has(name.toLowerCase()); i++) name = `${stem}-${i}.${ext}`
      names.add(name.toLowerCase()); media.set(key, { url: original, path: `${mediaDir}/${name}` })
    }
    return '/' + media.get(key).path + (image ? '' : url.hash)
  }
  function clean(node, parent) {
    if (node.type !== 'element') return node.type === 'text' ? [node] : []
    const { tagName: tag, properties: p } = node
    if ((tag === 'pre' || tag === 'code') && [...elements(node)].some(n => ['a', 'img'].includes(n.tagName))) { blockers.add('Review a link or image inside code.'); return [] }
    if ((tag === 'ol' && (p.reversed || (p.type && p.type !== '1') || p.start < 0 || p.start > 999999999)) || (tag === 'li' && p.value !== undefined)) blockers.add('Review custom list numbering.')
    if (!types.has(tag)) { blockers.add(`Inspect unsupported <${tag}> block${p.src ? `: ${p.src}` : ''}.`); return [] }
    if (p.id || (tag === 'div' && !has(node, 'wp-block-image'))) warnings.add(`Review <${tag}> wrapper or anchor: ${p.id || p.className?.join(' ') || '(unlabelled)'}`)
    try {
      let properties = p
      if (tag === 'img') {
        properties = { src: reference(imageSource(p, parent), true), alt: p.alt || '' }
        if (!p.alt?.trim()) warnings.add(`Add alt text if informative: ${properties.src}`)
      } else if (tag === 'a') {
        if (!p.href) throw new Error('Anchor has no destination.')
        let target = p.href
        const linked = originalUpload(absolute(target))
        if (linked && thumb.test(linked)) {
          const images = [...elements(node)].filter(n => n.tagName === 'img')
          const original = images.length === 1 && imageSource(images[0].properties, node)
          if (original && uploadKey(originalUpload(absolute(original))) === uploadKey(linked).replace(thumb, '')) target = original
          else blockers.add(`Review thumbnail link destination: ${target}`)
        }
        properties = { href: reference(target, false), ...(p.title ? { title: p.title } : {}) }
      }
      const children = node.children.flatMap(child => clean(child, node))
      if (tag === 'a' && !children.some(child => compact(text(child)) || [...elements(child)].some(n => n.tagName === 'img'))) blockers.add(`Link has no readable label: ${p.href}`)
      return [{ ...node, properties, children }]
    } catch (error) { blockers.add(error.message); return [] }
  }
  const blocks = content.filter(n => n.type === 'element' || compact(n.value))
  function excerpt(n) {
    if (!n) return '(empty)'
    const words = n.tagName === 'ul' || n.tagName === 'ol' ? n.children.filter(c => c.tagName === 'li').map(text).join(' / ') : text(n)
    const note = (compact(words) || n.properties?.src || '').slice(0, 250)
    return n.tagName ? `<${n.tagName}> ${note}`.trim() : note
  }
  const first = excerpt(blocks[0]), last = excerpt(blocks.at(-1))
  const tree = { type: 'root', children: content.flatMap(node => clean(node, body)) }
  const expected = []
  for (const n of elements(tree)) {
    if (n.tagName === 'img') expected.push(['image', n.properties.src])
    if (n.tagName === 'a') expected.push(['link', n.properties.href])
    if (n.properties.dataMdast) blockers.add('Review source markup with Markdown conversion instructions.')
  }
  const mdast = toMdast(tree)
  const headings = mdast.children.filter(n => n.type === 'heading')
  const firstLevel = headings.reduce((min, n) => Math.min(min, n.depth), 6)
  for (const h of headings) h.depth = Math.min(6, h.depth - firstLevel + 2)
  const options = { bullet: '-', fences: true }
  const markdown = toMarkdown(mdast, options).trim()
  if (!markdown) blockers.add('No convertible article body.')
  const rendered = nuxtMarkdown.parse(markdown)
  if (semantics(rendered) !== semantics(commonmark.parse(markdown))) blockers.add('Nuxt Markdown syntax changes this draft; review prose and image labels or quote literal syntax as code.')
  const retained = []
  function inspect(n) {
    if (n.type === 'link' || n.type === 'image') retained.push([n.type, n.url])
    n.children?.forEach(inspect)
  }
  inspect(rendered)
  if (JSON.stringify(expected) !== JSON.stringify(retained)) blockers.add('Link or image reference occurrences differ after Markdown conversion.')
  const used = new Set(retained.map(([, url]) => url))
  const paths = new Set([...used].map(url => url.split('#')[0]))
  const downloads = [...media.values()].filter(({ path }) => paths.has('/' + path))
  return { ...address, title, mediaDir, media: downloads, external: [...external].filter(url => used.has(url)), warnings: [...warnings], blockers: [...blockers], first, last, markdown }
}
