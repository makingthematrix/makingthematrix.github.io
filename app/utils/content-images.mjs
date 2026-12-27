const isLocalSrc = src => typeof src === 'string' && src.startsWith('/') && !src.startsWith('//')

export function wrapContentImages(node, insideLink = false) {
  if (!node || (node.type !== 'element' && node.type !== 'root')) return node
  const linked = insideLink || node.tag === 'a'
  let children = node.children
  if (children) {
    let changed = false
    const next = children.map(child => {
      const wrapped = wrapContentImages(child, linked)
      if (wrapped !== child) changed = true
      return wrapped
    })
    if (changed) children = next
  }
  if (node.tag === 'img' && !linked && isLocalSrc(node.props?.src)) {
    return {
      type: 'element',
      tag: 'a',
      props: { href: node.props.src, target: '_blank', rel: 'noopener' },
      children: [{ ...node, children }],
    }
  }
  return children === node.children ? node : { ...node, children }
}
