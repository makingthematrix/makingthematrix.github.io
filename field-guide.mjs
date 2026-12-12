import MarkdownIt from 'markdown-it'
import { parse as parseYaml } from 'yaml'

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

export function parseGuideList(text, label = source) {
  const env = {}
  const tokens = markdown.parse(text, env)
  const list = tokens[0]?.type
  if (list !== 'ordered_list_open' && list !== 'bullet_list_open') throw new Error(`${label}: expected a numbered or bulleted list`)
  const entries = []
  let i = 1
  while (tokens[i]?.type === 'list_item_open') {
    const where = `${label}: item ${entries.length + 1} (line ${tokens[i].map[0] + 1})`
    i++
    const paragraphs = []
    while (tokens[i]?.type === 'paragraph_open') {
      paragraphs.push(tokens[i + 1].content)
      i += 3
    }
    if (tokens[i]?.type !== 'list_item_close') throw new Error(`${where}: expected a label and description, not nested blocks`)
    i++
    const [first, ...rest] = (paragraphs.shift() ?? '').split('\n')
    const found = readLabel(first, env)
    if (!found?.label) throw new Error(`${where}: put a bold label, optionally a link, alone on the first line`)
    if (paragraphs.length > 1 || (paragraphs.length && rest.length)) throw new Error(`${where}: use one description paragraph`)
    const description = (paragraphs[0] ?? rest.join('\n')).trim()
    if (!description) throw new Error(`${where}: add a description on the next line`)
    entries.push({ ...found, descriptionHtml: markdown.renderInline(description, env) })
  }
  if (i !== tokens.length - 1) throw new Error(`${label}: expected one list; unexpected content after item ${entries.length}`)
  return entries
}

export function parseFieldGuide(text) {
  return parseGuideList(text)
}

export function parseTaggedFieldGuide(text, file) {
  const header = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text)
  if (!header) throw new Error(`${file}: expected a "tags" header before the guide list`)
  const { LOG_STREAM, LOG_TOKENS } = process.env
  let doc
  try {
    delete process.env.LOG_STREAM
    delete process.env.LOG_TOKENS
    doc = parseYaml(header[1], { logLevel: 'error', prettyErrors: false })
  } catch (error) {
    throw new Error(`${file}: invalid header YAML (${error.message})`, { cause: error })
  } finally {
    if (LOG_STREAM !== undefined) process.env.LOG_STREAM = LOG_STREAM
    if (LOG_TOKENS !== undefined) process.env.LOG_TOKENS = LOG_TOKENS
  }
  if (typeof doc !== 'object' || doc === null || Array.isArray(doc)) throw new Error(`${file}: the header must hold "tags"`)
  const unknown = Object.keys(doc).filter(key => key !== 'tags')
  if (unknown.length) throw new Error(`${file}: unknown header field${unknown.length === 1 ? '' : 's'} ${unknown.map(key => `"${key}"`).join(', ')}`)
  const tags = Array.isArray(doc.tags) ? doc.tags.map(tag => typeof tag === 'string' ? tag.trim() : tag) : doc.tags
  if (!Array.isArray(tags) || !tags.length || tags.some(tag => typeof tag !== 'string' || !tag)) {
    throw new Error(`${file}: "tags" must be an array of non-empty strings`)
  }
  if (new Set(tags).size !== tags.length) throw new Error(`${file}: "tags" repeats a tag`)
  if (file !== `content/field-guide-${tags.join('-')}.md`) {
    throw new Error(`${file}: the filename must end with the tags joined by a hyphen (content/field-guide-${tags.join('-')}.md)`)
  }
  return { tags, entries: parseGuideList(text.slice(header[0].length), file) }
}
