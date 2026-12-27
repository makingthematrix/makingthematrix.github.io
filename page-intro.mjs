import MarkdownIt from 'markdown-it'
import { parse as parseYaml } from 'yaml'

const markdown = new MarkdownIt({ html: false })

markdown.core.ruler.push('link_local_images', state => {
  for (const token of state.tokens) {
    if (token.type !== 'inline' || !token.children) continue
    const children = token.children
    let depth = 0
    for (let i = 0; i < children.length; i++) {
      const child = children[i]
      if (child.type === 'link_open') { depth++; continue }
      if (child.type === 'link_close') { depth--; continue }
      if (child.type !== 'image' || depth > 0) continue
      const src = child.attrGet('src')
      if (!src || !src.startsWith('/') || src.startsWith('//')) continue
      const open = new state.Token('link_open', 'a', 1)
      open.attrs = [['href', src], ['target', '_blank'], ['rel', 'noopener']]
      open.level = child.level
      const close = new state.Token('link_close', 'a', -1)
      close.level = child.level
      child.level += 1
      children.splice(i, 1, open, child, close)
      i += 2
    }
  }
})

function parseMeta(source, filename) {
  const header = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(source)
  if (!header) throw new Error(`${filename}: expected page metadata between --- markers before the content`)
  const { LOG_STREAM, LOG_TOKENS } = process.env
  let doc
  try {
    delete process.env.LOG_STREAM
    delete process.env.LOG_TOKENS
    doc = parseYaml(header[1], { logLevel: 'error', prettyErrors: false })
  } catch (error) {
    throw new Error(`${filename}: invalid metadata YAML (${error.message})`, { cause: error })
  } finally {
    if (LOG_STREAM !== undefined) process.env.LOG_STREAM = LOG_STREAM
    if (LOG_TOKENS !== undefined) process.env.LOG_TOKENS = LOG_TOKENS
  }
  if (typeof doc !== 'object' || doc === null || Array.isArray(doc)) throw new Error(`${filename}: the metadata must be a mapping`)
  if (doc.layout !== 'page') throw new Error(`${filename}: "layout" must be "page"`)
  if (doc.published !== true) throw new Error(`${filename}: "published" must be true`)
  const text = field => {
    const value = doc[field]
    if (typeof value !== 'string' || !value.trim()) throw new Error(`${filename}: "${field}" must be a non-empty string`)
    return value.trim()
  }
  const id = text('id')
  const stem = filename.replace(/^.*\//, '').replace(/\.md$/, '')
  if (id !== stem) throw new Error(`${filename}: "id" must be the filename stem ("${stem}")`)
  const meta = { layout: 'page', id, title: text('title'), date: text('date'), author: text('author'), published: true }
  for (const field of ['category', 'language']) if (field in doc) meta[field] = text(field)
  return { meta, headingHtml: markdown.renderInline(meta.title).trim(), body: source.slice(header[0].length) }
}

export function parsePageIntro(source, filename) {
  const { meta, headingHtml, body } = parseMeta(source, filename)
  const env = {}
  const tokens = markdown.parse(body, env)
  const [, inline] = tokens
  if (tokens.map(t => t.type).join(' ') !== 'paragraph_open inline paragraph_close' || !inline?.children?.length) {
    throw new Error(`${filename}: expected one introduction paragraph after the metadata`)
  }
  return { meta, headingHtml, introHtml: markdown.renderer.renderInline(inline.children, markdown.options, env) }
}

export function parsePageBody(source, filename) {
  const { meta, headingHtml, body } = parseMeta(source, filename)
  if (!body.trim()) throw new Error(`${filename}: expected content after the metadata`)
  const env = {}
  return { meta, headingHtml, bodyHtml: markdown.render(body, markdown.options, env) }
}
