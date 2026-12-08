import MarkdownIt from 'markdown-it'

const markdown = new MarkdownIt({ html: false })

export function parsePageIntro(source, filename) {
  const env = {}
  const tokens = markdown.parse(source, env)
  const [heading, title, , , paragraph] = tokens
  if (heading?.tag !== 'h1' || tokens.map(t => t.type).join(' ') !== 'heading_open inline heading_close paragraph_open inline paragraph_close' || !title.content.trim()) {
    throw new Error(`${filename}: expected one level-one heading followed by one introduction paragraph`)
  }
  const inline = token => markdown.renderer.renderInline(token.children, markdown.options, env)
  return { headingHtml: inline(title), introHtml: inline(paragraph) }
}
