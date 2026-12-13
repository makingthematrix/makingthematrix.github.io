import MarkdownIt from 'markdown-it'

const markdown = new MarkdownIt({ html: false })

const renderInline = token => {
  const env = {}
  return markdown.renderer.renderInline(token.children, markdown.options, env)
}

const parseHeading = (tokens, filename) => {
  const [heading, title] = tokens
  if (heading?.tag !== 'h1' || heading.type !== 'heading_open' || !title?.content.trim()) {
    throw new Error(`${filename}: expected the content to start with a level-one heading`)
  }
  return renderInline(title)
}

export function parsePageIntro(source, filename) {
  const env = {}
  const tokens = markdown.parse(source, env)
  const [, , , , paragraph] = tokens
  if (tokens.map(t => t.type).join(' ') !== 'heading_open inline heading_close paragraph_open inline paragraph_close'
    || !paragraph?.children?.length) {
    throw new Error(`${filename}: expected one level-one heading followed by one introduction paragraph`)
  }
  return { headingHtml: parseHeading(tokens, filename), introHtml: renderInline(paragraph) }
}

export function parsePageBody(source, filename) {
  const env = {}
  const tokens = markdown.parse(source, env)
  const headingHtml = parseHeading(tokens, filename)
  const body = tokens.slice(tokens.findIndex(token => token.type === 'heading_close') + 1)
  if (!body.length) throw new Error(`${filename}: expected content after the level-one heading`)
  return { headingHtml, bodyHtml: markdown.renderer.render(body, markdown.options, env) }
}
