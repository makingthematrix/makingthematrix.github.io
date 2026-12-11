import { parse } from 'parse5'
import { fromParse5 } from 'hast-util-from-parse5'
import { defaultHandlers, toMdast } from 'hast-util-to-mdast'
import { toMarkdown } from 'mdast-util-to-markdown'
import { gfmToMarkdown } from 'mdast-util-gfm'
import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkMDC from 'remark-mdc'
import remarkGfm from 'remark-gfm'
import remarkEmoji from 'remark-emoji'
import postcss from 'postcss'
import valueParser from 'postcss-value-parser'
import { checkedSrcsetUrls } from './srcset.mjs'
import { postAddress, sourceBlog } from './wordpress-source.mjs'

export { postAddress }
const types = new Set('a b blockquote br cite code del div em figcaption figure h1 h2 h3 h4 h5 h6 hr i img ins li ol p pre span strong table tbody td th thead tfoot tr ul'.split(' '))
const text = node => node.type === 'text' ? node.value : node.tagName === 'br' ? ' ' : (node.children ?? []).map(text).join('')
const widget = n => /^(?:atatags-|more-\d+$)/.test(n.properties?.id ?? '') || ['wordads-inline-marker', 'jp-post-flair', 'jp-relatedposts'].includes(n.properties?.id) || has(n, 'sharedaddy')
const thumb = /-\d+x\d+(?=\.[^./]+$)/
const compact = value => value.replace(/\s+/gu, ' ').trim()
const space = value => value.replaceAll('\u00a0', ' ')
const has = (node, name) => node.properties?.className?.includes(name)
const commonmark = unified().use(remarkParse).use(remarkGfm)
const nuxtMarkdown = unified().use(remarkParse).use(remarkMDC).use(remarkGfm).use(remarkEmoji)
const formatting = new Set('div section p span strong b em i'.split(' '))
const substantive = n => n.type === 'text' ? Boolean(compact(n.value)) : !formatting.has(n.tagName) || n.children.some(substantive)
const semantics = tree => JSON.stringify(tree, (key, value) => key === 'position' ? undefined : value)
const hidden = ({properties: p}) => p && (p.hidden || p.inert || String(p.ariaHidden).toLowerCase() === 'true' || /(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(p.style || ''))
function* elements(node, skip) {
  if (skip?.(node)) return
  if (node.type === 'element') yield node
  for (const child of node.children ?? []) yield* elements(child, skip)
}
function standaloneCode(children) {
  let hasCode = false, multiline = false
  let value = '', pendingSpace = false
  function append(chunk) {
    if (pendingSpace && value && !value.endsWith('\n') && !chunk.startsWith('\n')) value += ' '
    value += chunk; pendingSpace = false
  }
  function collect(n, inCode) {
    if (n.type === 'text') {
      if (!inCode && /\S/u.test(n.value)) return false
      if (inCode && n.value.includes('\n')) multiline = true
      if (!inCode && n.value.includes('\n')) pendingSpace = true
      else append(n.value)
      return true
    }
    if (n.tagName === 'br') { multiline = true; append('\n'); return true }
    if (n.tagName === 'code') hasCode = true
    else if (n.tagName !== 'span') return false
    return n.children.every(child => collect(child, inCode || n.tagName === 'code'))
  }
  return children.every(n => collect(n, false)) && hasCode && multiline ? value : null
}

function prepareCode(node, blockers) {
  if (!node.children || node.tagName === 'pre') return node
  if (node.type === 'root' || ['p', 'div', 'blockquote', 'li'].includes(node.tagName)) {
    const literal = standaloneCode(node.children)
    if (literal !== null) {
      const pre = { type: 'element', tagName: 'pre', properties: {}, data: { literal }, children: [] }
      return node.tagName === 'p' ? pre : { ...node, children: [pre] }
    }
  }
  if (node.tagName === 'code' && ([...elements(node)].some(n => n.tagName === 'br') || text(node).includes('\n'))) blockers.add('Review multiline code mixed with prose or formatting; use a fenced block for a standalone example.')
  return { ...node, children: node.children.map(n => prepareCode(n, blockers)) }
}

function one(nodes, what) {
  if (nodes.length !== 1) throw new Error(`Expected one ${what}; found ${nodes.length}. Inspect the source manually.`)
  return nodes[0]
}

export function planArticle(input, html, responseUrl = input) {
  const address = postAddress(input)
  const { origin, originalUpload, uploadKey } = sourceBlog(address.url)
  const doc = fromParse5(parse(html))
  const article = one([...elements(doc, widget)].filter(n => n.tagName === 'article' && [...elements(n, widget)].some(el => has(el, 'entry-content'))), 'article with an authored entry-content body')
  const nodes = [...elements(article, widget)]
  const body = one(nodes.filter(n => has(n, 'entry-content')), 'article body')
  const media = new Map(), names = new Set(), warnings = new Set(), blockers = new Set()
  const mediaDir = `assets/posts/${address.slug}`
  const all = [...elements(doc)]
  const visible = new Set(elements(doc, hidden))
  const heading = one([...elements(doc, widget)].filter(n => n.tagName === 'h1' && has(n, 'entry-title')), 'article title')
  const removedWidget = new WeakSet()
  function authored(node, parent) {
    if (node.type !== 'element') return node.type === 'text' ? [{ ...node, value: space(node.value) }] : []
    if (widget(node)) { removedWidget.add(node); return [] }
    if (node.tagName === 'svg' && has(parent, 'wp-block-social-link-anchor') && parent.children.some(sibling => sibling !== node && compact(text(sibling)))) return []
    if (!visible.has(node)) { blockers.add(`Review hidden <${node.tagName}> content.`); return [] }
    const children = node.children.flatMap(child => authored(child, node))
    if (node.children.some(child => removedWidget.has(child))) {
      removedWidget.add(node)
      if (formatting.has(node.tagName) && !children.some(substantive)) {
        const spaces = children.map(text).join('')
        return spaces ? [{ type: 'text', value: spaces }] : []
      }
    }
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
    const direct = raw => originalUpload(absolute(raw)) || absolute(raw)
    const declared = p.dataOrigFile && direct(p.dataOrigFile)
    const variants = [p.srcSet, p.dataSrcset].flatMap(set => [...checkedSrcsetUrls(set)].map(direct))
    const fallbacks = [...new Set([p.src, p.dataSrc].filter(Boolean).map(direct))]
    if (!declared && !variants.length && fallbacks.length === 1 && !originalUpload(fallbacks[0])) return fallbacks[0]
    const placeholder = url => url === `${origin}/placeholder.gif` || ((declared || p.dataSrc) && /^data:image\/gif;/i.test(url))
    const candidates = [declared, ...fallbacks.filter(url => !placeholder(url)), ...variants].filter(Boolean)
    const key = candidate => uploadKey(originalUpload(candidate)) || candidate
    const family = candidate => {
      const u = new URL(key(candidate)); u.pathname = u.pathname.replace(thumb, ''); return u.href
    }
    const families = new Set(candidates.map(family))
    if (families.size > 1) throw new Error('Fallback and responsive image candidates point to different originals.')
    if (!families.size) throw new Error('Cannot identify the original image.')
    const [full] = families
    const href = parent?.properties?.href
    if (href) candidates.push(direct(href))
    for (const candidate of candidates) if (key(candidate) === full) return candidate
    throw new Error(`Cannot identify the original for thumbnail ${candidates[0]}.`)
  }
  function reference(raw, image) {
    if (!raw) throw new Error('Missing link or image URL.')
    const url = new URL(absolute(raw))
    if (!['https:', 'http:', ...(!image ? ['mailto:', 'tel:'] : [])].includes(url.protocol) || url.username || url.password) throw new Error('Unsupported link protocol or credentials.')
    try { decodeURIComponent(url.href) } catch { throw new Error(`Review a link with a malformed percent escape: ${url.href}`) }
    const original = originalUpload(url)
    if (!original) return url.href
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
    if ((tag === 'ol' && (p.reversed || (p.type && p.type !== '1') || p.start < 0 || p.start > 999999999)) || (tag === 'li' && (p.value !== undefined || (p.type && p.type !== '1')))) blockers.add('Review custom list numbering.')
    if (tag === 'td' || tag === 'th') {
      const inCell = [...elements(node)]
      if ((p.colSpan ?? 1) > 1 || (p.rowSpan ?? 1) > 1) {
        blockers.add('Review a table cell spanning several columns or rows; split it before import.')
        return []
      }
      const blocks = inCell.filter(n => n.tagName && ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'pre', 'blockquote', 'table', 'figure', 'div', 'hr'].includes(n.tagName))
      const paragraphs = inCell.filter(n => n.tagName === 'p' && (compact(text(n)) || [...elements(n)].some(el => el.tagName === 'img')))
      if (blocks.length || paragraphs.length > 1 || (paragraphs.length === 1 && node.children.some(child => child !== paragraphs[0] && substantive(child)))) {
        blockers.add('Review a table cell holding a block element, several paragraphs, or content beside its paragraph; split it before import.')
        return []
      }
    }
    if (tag === 'ins') warnings.add('Review an <ins> correction kept as plain text.')
    if (tag === 'a' && !p.href && !compact(text(node)) && !elements(node).some(n => n.tagName === 'img' || n.properties?.src !== undefined)) return []
    if (tag === 'iframe') {
      const video = /^https:\/\/www\.youtube\.com\/embed\/([a-zA-Z0-9_-]+)(?:[/?#]|$)/.exec(absolute(p.src ?? ''))?.[1]
      if (!video) { blockers.add(`Inspect unsupported <iframe> block: ${p.src || ''}`); return [] }
      const url = `https://www.youtube.com/watch?v=${video}`
      warnings.add(`Review an embedded video kept as a link: ${url}`)
      return [{ ...node, tagName: 'a', properties: { href: reference(url, false) }, children: [{ type: 'text', value: space(p.title || '') || 'YouTube video' }] }]
    }
    if (!types.has(tag)) { blockers.add(`Inspect unsupported <${tag}> block${p.src ? `: ${p.src}` : ''}.`); return [] }
    if (p.id || (tag === 'div' && !has(node, 'wp-block-image'))) warnings.add(`Review <${tag}> wrapper or anchor: ${p.id || p.className?.join(' ') || '(unlabelled)'}`)
    try {
      let properties = p
      if (tag === 'img') {
        properties = { src: reference(imageSource(p, parent), true), alt: space(p.alt || '') }
        if (!p.alt?.trim()) warnings.add(`Add alt text if informative: ${properties.src}`)
      } else if (tag === 'a') {
        if (!p.href) throw new Error('Anchor has no destination.')
        let target = p.href
        const linked = originalUpload(absolute(target))
        if (linked && thumb.test(linked)) {
          const images = [...elements(node)].filter(n => n.tagName === 'img')
          const original = images.length === 1 && imageSource(images[0].properties, node)
          if (new URL(absolute(target)).hash) blockers.add(`Review thumbnail link fragment before mapping it to the full-size image: ${target}`)
          else if (original && uploadKey(originalUpload(absolute(original))) === uploadKey(linked).replace(thumb, '')) target = original
          else blockers.add(`Review thumbnail link destination: ${target}`)
        }
        properties = { href: reference(target, false), ...(p.title ? { title: space(p.title) } : {}) }
      }
      const children = node.children.flatMap(child => clean(child, node))
      if (tag === 'a' && !children.some(child => compact(text(child)) || [...elements(child)].some(n => n.tagName === 'img'))) blockers.add(`Link has no readable label: ${p.href}`)
      return [{ ...node, properties, children }]
    } catch (error) { blockers.add(error.message); return [] }
  }
  const blocks = content.filter(substantive)
  function excerpt(n) {
    if (!n) return '(empty)'
    const words = n.tagName === 'ul' || n.tagName === 'ol' ? n.children.filter(c => c.tagName === 'li').map(text).join(' / ') : text(n)
    const note = (compact(words) || n.properties?.src || '').slice(0, 250)
    return n.tagName ? `<${n.tagName}> ${note}`.trim() : note
  }
  const first = excerpt(blocks[0]), last = excerpt(blocks.at(-1))
  function featuredCover() {
    const urls = [...new Set(all.flatMap(style => {
      if (style.tagName !== 'style' || style.properties?.id !== 'scrawl-featured-header') return []
      const found = []
      try {
        postcss.parse(text(style)).walkRules(rule => {
          if (!rule.selector.includes('.featured-header-image')) return
          rule.walkDecls(decl => {
            if (decl.prop.toLowerCase() !== 'background-image') return
            for (const node of valueParser(decl.value).nodes) {
              if (node.type !== 'function' || node.value.toLowerCase() !== 'url') continue
              const [inner] = node.nodes
              const url = inner?.type === 'string' ? inner.value : valueParser.stringify(node.nodes).trim()
              if (url) found.push(url)
            }
          })
        })
      } catch { blockers.add('Review the featured illustration markup.') }
      return found
    }))]
    if (!urls.length) return []
    if (urls.length > 1) { blockers.add('Review the featured illustration: several background images.'); return [] }
    try {
      const src = reference(urls[0], true)
      if (!src.startsWith('/')) warnings.add('Review the featured illustration kept at its remote address.')
      warnings.add(`Add alt text if informative: ${src}`)
      return [{ type: 'element', tagName: 'img', properties: { src, alt: '' }, children: [] }]
    } catch (error) { blockers.add(error.message); return [] }
  }
  const tree = { type: 'root', children: [...featuredCover(), ...content.flatMap(node => clean(node, body))] }
  const expected = []
  for (const n of elements(tree)) {
    if (n.tagName === 'img') expected.push(['image', n.properties.src])
    if (n.tagName === 'a') expected.push(['link', n.properties.href])
    if (n.properties.dataMdast) blockers.add('Review source markup with Markdown conversion instructions.')
  }
  const prepared = prepareCode(tree, blockers)
  const sourceCode = [...elements(prepared)].filter(n => n.tagName === 'pre').map(n => n.data?.literal)
  const mdast = toMdast(prepared, { handlers: {
    pre: (state, n) => n.data?.literal === undefined ? defaultHandlers.pre(state, n) : { type: 'code', value: n.data.literal },
    cite: (state, n) => ({ type: 'emphasis', children: state.all(n) }),
  } })
  const headings = mdast.children.filter(n => n.type === 'heading')
  const firstLevel = headings.reduce((min, n) => Math.min(min, n.depth), 6)
  for (const h of headings) h.depth = Math.min(6, h.depth - firstLevel + 2)
  const options = { bullet: '-', fences: true, incrementListMarker: false, extensions: [gfmToMarkdown()] }
  const markdown = toMarkdown(mdast, options).trim()
  if (!markdown) blockers.add('No convertible article body.')
  const rendered = nuxtMarkdown.runSync(nuxtMarkdown.parse(markdown))
  if (semantics(rendered) !== semantics(commonmark.parse(markdown))) {
    function firstDivergence(a, b) {
      if (a.type !== b.type || (a.url ?? '') !== (b.url ?? '') || (a.name ?? '') !== (b.name ?? '') || (a.alt ?? '') !== (b.alt ?? '') || (a.title ?? '') !== (b.title ?? '')) {
        const spot = String(b.value ?? a.value ?? b.alt ?? a.alt ?? b.title ?? a.title ?? b.name ?? a.url ?? b.url ?? b.type)
        return `a ${a.type} node differs from a ${b.type} node around ${JSON.stringify(spot.slice(0, 80))}`
      }
      if ((a.value ?? '') !== (b.value ?? '')) {
        const va = String(a.value ?? ''), vb = String(b.value ?? '')
        let at = 0
        while (at < Math.min(va.length, vb.length) && va[at] === vb[at]) at++
        const around = (value, from) => JSON.stringify(value.slice(Math.max(0, from - 30), Math.max(0, from - 30) + 60))
        return `a ${a.type} node differs around ${around(vb, at)} versus ${around(va, at)}`
      }
      const ac = a.children ?? [], bc = b.children ?? []
      for (let i = 0; i < Math.max(ac.length, bc.length); i++) {
        const ca = ac[i], cb = bc[i]
        if (!ca || !cb) return `a ${a.type} node splits around ${JSON.stringify(text(ca ?? cb).slice(0, 80))}`
        const found = firstDivergence(ca, cb)
        if (found) return found
      }
      return null
    }
    const found = firstDivergence(rendered, commonmark.parse(markdown))
    blockers.add(`Nuxt Markdown syntax changes this draft${found ? ` (${found})` : ''}; review prose and image labels or quote literal syntax as code.`)
  }
  const retained = [], renderedCode = []
  function inspect(n) {
    if (n.type === 'code') renderedCode.push(n.value)
    if (n.type === 'link' || n.type === 'image') retained.push([n.type, n.url])
    n.children?.forEach(inspect)
  }
  inspect(rendered)
  if (sourceCode.some((value, i) => value !== undefined && value !== renderedCode[i])) blockers.add('Multiline code changed during Markdown conversion; review the original lines.')
  if (JSON.stringify(expected) !== JSON.stringify(retained)) blockers.add('Link or image reference occurrences differ after Markdown conversion.')
  const used = new Set(retained.map(([, url]) => url))
  const paths = new Set([...used].map(url => url.split('#')[0]))
  const downloads = [...media.values()].filter(({ path }) => paths.has('/' + path))
  return { ...address, title, mediaDir, media: downloads, external: [...used].filter(url => /^(https?:|mailto:|tel:)/i.test(url)), warnings: [...warnings], blockers: [...blockers], first, last, markdown }
}
