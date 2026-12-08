import { parse } from 'parse5'

export const site = 'https://makingthematrix.github.io'

export function elements(node) {
  const found = []
  function walk(parent) {
    for (const child of parent.childNodes ?? []) {
      if (child.tagName) found.push(child)
      walk(child)
    }
  }
  walk(node)
  return found
}

export const attr = (node, name) => node.attrs?.find(a => a.name === name)?.value
export const text = node => node.nodeName === '#text' ? node.value : (node.childNodes ?? []).map(text).join('')

export function documentInfo(source, route) {
  const nodes = elements(parse(source))
  const base = attr(nodes.find(n => n.tagName === 'base' && attr(n, 'href') !== undefined) ?? {}, 'href') ?? ''
  const links = new Set()
  const anchors = new Set()
  for (const node of nodes) {
    if (attr(node, 'id')) anchors.add(attr(node, 'id'))
    if (node.tagName === 'a' && attr(node, 'name')) anchors.add(attr(node, 'name'))
    if (['a', 'area', 'link'].includes(node.tagName) && attr(node, 'href') !== undefined) links.add(attr(node, 'href'))
    if (attr(node, 'src') !== undefined) links.add(attr(node, 'src'))
  }
  return { nodes, anchors, links, base: new URL(base, new URL(route, site)) }
}

export function isLocal(url) {
  return ['http:', 'https:'].includes(url.protocol) && url.host === new URL(site).host
}
