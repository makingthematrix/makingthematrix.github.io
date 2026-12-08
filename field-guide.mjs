import MarkdownIt from 'markdown-it'

const markdown = new MarkdownIt({ html: false })
const source = 'content/field-guide.md'

function readLabel(line, env) {
  const nodes = markdown.parseInline(line.trim(), env)[0].children.filter(node => node.type !== 'text' || node.content !== '')
  const types = nodes.map(node => node.type).join(' ')
  if (types === 'strong_open text strong_close') {
    const label = nodes[1].content.trim()
    if (!/^\[.*\]$/.test(label) && !/\[[^\]]*\]\s*[[(]/.test(line)) return { label }
  }
  if (types === 'strong_open link_open text link_close strong_close' || types === 'link_open strong_open text strong_close link_close') {
    const href = nodes.find(node => node.type === 'link_open').attrGet('href')
    if (href?.trim()) return { label: nodes[2].content.trim(), href }
  }
}

export function parseFieldGuide(text) {
  const env = {}
  const tokens = markdown.parse(text, env)
  const list = tokens[0]?.type
  if (list !== 'ordered_list_open' && list !== 'bullet_list_open') throw new Error(`${source}: expected a numbered or bulleted list`)
  const entries = []
  let i = 1
  while (tokens[i]?.type === 'list_item_open') {
    const where = `${source}: item ${entries.length + 1} (line ${tokens[i].map[0] + 1})`
    i++
    const paragraphs = []
    while (tokens[i]?.type === 'paragraph_open') {
      paragraphs.push(tokens[i + 1].content)
      i += 3
    }
    if (tokens[i]?.type !== 'list_item_close') throw new Error(`${where}: expected a label and description, not nested blocks`)
    i++
    const [first, ...rest] = (paragraphs.shift() ?? '').split('\n')
    const label = readLabel(first, env)
    if (!label?.label) throw new Error(`${where}: put a bold label, optionally a link, alone on the first line`)
    if (paragraphs.length > 1 || (paragraphs.length && rest.length)) throw new Error(`${where}: use one description paragraph`)
    const description = (paragraphs[0] ?? rest.join('\n')).trim()
    if (!description) throw new Error(`${where}: add a description on the next line`)
    entries.push({ ...label, descriptionHtml: markdown.renderInline(description, env) })
  }
  if (i !== tokens.length - 1) throw new Error(`${source}: expected one list; unexpected content after item ${entries.length}`)
  return entries
}
