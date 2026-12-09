import { parse } from 'parse5'
import { fromParse5 } from 'hast-util-from-parse5'
import { toMdast } from 'hast-util-to-mdast'
import { toMarkdown } from 'mdast-util-to-markdown'
import { postRoute } from './post-inputs.mjs'

const origin = 'https://makingthematrix.wordpress.com'
const filesHost = 'makingthematrix.files.wordpress.com'
const types = new Set('a b blockquote br code div em figcaption figure h1 h2 h3 h4 h5 h6 hr i img li ol p pre span strong ul'.split(' '))
const text = node => node.type === 'text' ? node.value : (node.children ?? []).map(text).join(' ')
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

export function planArticle(input, html) {
  const address = postAddress(input)
  const doc = fromParse5(parse(html))
  const article = one([...elements(doc)].filter(n => n.tagName === 'article' && [...elements(n)].some(el => has(el, 'entry-content'))), 'article with an entry-content body')
  const nodes = [...elements(article)]
  const title = compact(text(one(nodes.filter(n => n.tagName === 'h1' && has(n, 'entry-title')), 'article title')))
  if (!title) throw new Error('Missing article title.')
  const body = one(nodes.filter(n => has(n, 'entry-content')), 'article body')
  const media = new Map(), names = new Set(), external = new Set(), warnings = new Set(), blockers = new Set()
  const mediaDir = `assets/posts/${address.slug}`
  function reference(raw, image) {
    if (!raw) throw new Error('Missing link or image URL.')
    const url = new URL(raw, address.url)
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
    if (/^(?:atatags-|more-\d+$)/.test(p.id ?? '') || ['wordads-inline-marker', 'jp-post-flair', 'jp-relatedposts'].includes(p.id) || has(node, 'sharedaddy')) return []
    if (tag === 'svg' && parent?.tagName === 'a' && has(parent, 'wp-block-social-link-anchor') && compact(text(parent))) return []
    if (!types.has(tag)) { blockers.add(`Inspect unsupported <${tag}> block${p.src ? `: ${p.src}` : ''}.`); return [] }
    if (p.id || (tag === 'div' && !has(node, 'wp-block-image'))) warnings.add(`Review <${tag}> wrapper or anchor: ${p.id || p.className?.join(' ') || '(unlabelled)'}`)
    try {
      if (tag === 'img') {
        let src = p.src
        if (src && originalUpload(new URL(src, address.url))) {
          const original = p.dataOrigFile || parent?.properties?.href
          if (original && originalUpload(new URL(original, address.url)) && (p.dataOrigFile || new URL(original, address.url).pathname === new URL(src, address.url).pathname.replace(/-\d+x\d+(?=\.[^.]+$)/, ''))) src = original
        }
        node.properties = { src: reference(src, true), alt: p.alt || '' }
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
  const tree = { type: 'root', children: body.children.flatMap(node => clean(node, body)) }
  const mdast = toMdast(tree)
  const headings = mdast.children.filter(n => n.type === 'heading')
  const firstLevel = headings.reduce((min, n) => Math.min(min, n.depth), 6)
  for (const h of headings) h.depth = Math.min(6, h.depth - firstLevel + 2)
  const options = { bullet: '-', fences: true }
  const markdown = toMarkdown(mdast, options).trim()
  if (!markdown) blockers.add('No convertible article body.')
  const excerpt = n => n ? compact(toMarkdown(n, options)).slice(0, 250) : '(empty)'
  return { ...address, title, mediaDir, media: [...media].map(([url, path]) => ({ url, path })), external: [...external], warnings: [...warnings], blockers: [...blockers], first: excerpt(mdast.children[0]), last: excerpt(mdast.children.at(-1)), markdown }
}
