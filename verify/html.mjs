import { parse } from 'parse5'

export const site = 'https://makingthematrix.github.io'
const host = new URL(site).host

export function elements(node, include = () => true) {
  const found = []
  function walk(parent) {
    for (const child of parent.childNodes ?? []) {
      if (child.tagName && !include(child)) continue
      if (child.tagName) found.push(child)
      walk(child)
    }
  }
  walk(node)
  return found
}

export const attr = (node, name) => node?.attrs?.find(a => a.name === name)?.value
export const text = node => node.nodeName === '#text' ? node.value : (node.childNodes ?? []).map(text).join('')

function* srcsetUrls(input) {
  while (input) {
    input = input.replace(/^[,\t\n\f\r ]+/, '')
    const token = /^[^\t\n\f\r ]+/.exec(input)?.[0]
    if (!token) return
    yield token.replace(/,+$/, '')
    input = input.slice(token.length)
    if (!token.endsWith(',')) input = input.replace(/^[^,]*/, '')
  }
}

export function htmlNodes(source) {
  return elements(parse(source, { scriptingEnabled: false }))
}

export function anchorIds(nodes) {
  return new Set(nodes.flatMap(n => [attr(n, 'id'), n.tagName === 'a' && attr(n, 'name')]).filter(Boolean))
}

export function documentInfo(nodes, route) {
  const address = new URL(route, site)
  const baseHref = attr(nodes.find(n => n.tagName === 'base' && attr(n, 'href') !== undefined), 'href') ?? ''
  const parsed = URL.parse(baseHref, address)
  const base = ['data:', 'javascript:'].includes(parsed?.protocol) ? null : parsed
  const navigation = new Set()
  const resources = new Set()
  for (const n of nodes) {
    const href = attr(n, 'href')
    if (href !== undefined && ['a', 'area'].includes(n.tagName)) navigation.add(href)
    if (href !== undefined && n.tagName === 'link') resources.add(href)
    if (attr(n, 'src') !== undefined) resources.add(attr(n, 'src'))
    const preload = n.tagName === 'link' && attr(n, 'as')?.toLowerCase() === 'image' && attr(n, 'rel')?.toLowerCase().split(/\s+/).includes('preload')
    if (preload || ['img', 'source'].includes(n.tagName)) {
      for (const url of srcsetUrls(attr(n, preload ? 'imagesrcset' : 'srcset'))) resources.add(url)
    }
  }
  return { nodes, navigation, resources, address, base: base ?? address, invalidBase: base ? null : baseHref }
}

export function isLocal(url) {
  return ['http:', 'https:'].includes(url.protocol) && url.host === host
}
