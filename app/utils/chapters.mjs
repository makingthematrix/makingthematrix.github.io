const textOf = node =>
  node.type === 'text' ? node.value : (node.children ?? []).map(textOf).join('')

export function extractChapters(root) {
  const headings = []
  const walk = node => {
    if (!node) return
    if (node.type === 'element' && /^h[1-6]$/.test(node.tag) && node.props?.id) {
      headings.push({ level: Number(node.tag.slice(1)), id: node.props.id, label: textOf(node) })
    }
    for (const child of node.children ?? []) walk(child)
  }
  walk(root)
  if (!headings.length) return null

  const counts = new Map()
  for (const heading of headings) counts.set(heading.level, (counts.get(heading.level) ?? 0) + 1)
  let top = null
  let best = 0
  for (const [level, count] of counts) {
    if (count > best || (count === best && level < top)) {
      top = level
      best = count
    }
  }
  if (headings.filter(heading => heading.level === top).length < 2) return null

  const chapters = []
  const stack = []
  for (const heading of headings) {
    if (heading.level < top) continue
    while (stack.length && stack[stack.length - 1] >= heading.level) stack.pop()
    chapters.push({ id: heading.id, label: heading.label, depth: stack.length })
    stack.push(heading.level)
  }
  return chapters
}
