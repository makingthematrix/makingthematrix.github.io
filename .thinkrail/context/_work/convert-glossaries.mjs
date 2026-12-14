import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const here = import.meta.dirname
const root = join(here, '..', '..', '..')
const postsDir = join(root, '_posts')
const published = new Set(
  readdirSync(postsDir)
    .filter(name => /^\d{4}-\d{2}-\d{2}-/.test(name) && readFileSync(join(postsDir, name), 'utf8').match(/^published: true$/m))
    .map(name => name.slice(11).replace(/\.md$/, '').toLowerCase()))

const decode = text => text
  .replaceAll('&rsquo;', '\u2019').replaceAll('&nbsp;', ' ')
  .replaceAll('&amp;', '&').replaceAll('&lt;', '<').replaceAll('&gt;', '>')
  .replaceAll('&quot;', '"').replaceAll('&#39;', "'")

const internal = href => {
  const permalink = /^https:\/\/zabierzswegolwa\.wordpress\.com\/\d{4}\/\d{2}\/\d{2}\/([^/?#]+)\/?$/.exec(decode(href))
  if (permalink && published.has(permalink[1].toLowerCase())) return `/blog/${permalink[1].toLowerCase()}/`
  return null
}

const inlineMarkdown = html => {
  let out = ''
  const tokens = html.match(/<a href="[^"]+">[\s\S]*?<\/a>|<(?:span|\/span)[^>]*>|<i>|<\/i>|[^<]+/g) ?? []
  for (const token of tokens) {
    const link = /^<a href="([^"]+)">([\s\S]*)<\/a>$/.exec(token)
    if (link) {
      const target = internal(link[1]) ?? link[1]
      out += `[${inlineMarkdown(link[2])}](${target})`
    } else if (token === '<i>') out += '*'
    else if (token === '</i>') out += '*'
    else if (/^<(?:span|\/span)/.test(token)) continue
    else out += decode(token)
  }
  return out
}

// A line holds one term per entry: a link-close followed by a bare article and a new link
// starts a new term (the original glued "la belette" and "le belligérant" on one line).
const splitTerms = line => {
  const parts = []
  let rest = line
  let cut = null
  const glue = /\)\s*(le|la|les|un|une|se|en|que|à)\s*\[/g
  let match
  while ((match = glue.exec(rest))) {
    let before = rest.slice(0, match.index + 1)
    if (/\(\[#\d+\]\)$/.test(before.trim())) { glue.lastIndex++; continue }
    cut = match
    break
  }
  if (!cut) return [line.trim()]
  parts.push(rest.slice(0, cut.index + 1).trim())
  parts.push(...splitTerms(rest.slice(cut.index + 1).trim()))
  return parts
}

// Walk a paragraph linearly, emitting Markdown lines that reproduce the original rendering.
const paragraphLines = html => {
  const lines = [[]]
  const breakLine = () => lines.push([])
  const push = part => lines[lines.length - 1].push(part)
  const tokens = html.match(/<br\s*\/?>|<a href="[^"]+">[\s\S]*?<\/a>|<(?:span|\/span)[^>]*>|<i>|<\/i>|[^<]+/g) ?? []
  for (const token of tokens) {
    if (/^<br\s*\/?>$/.test(token)) { breakLine(); continue }
    const anchor = /^<a href="([^"]+)">([\s\S]*)<\/a>$/.exec(token)
    if (!anchor) { push(/^(?:<i>|<\/i>|<(?:span|\/span))/.test(token) ? inlineMarkdown(token) : decode(token)); continue }
    const target = internal(anchor[1]) ?? anchor[1]
    const parts = anchor[2].split(/<br\s*\/?>/)
    const nonEmpty = parts.filter(part => part.trim())
    if (nonEmpty.length > 1) push(`[${inlineMarkdown(nonEmpty.join(' ')).trim()}](${target})`)
    else if (nonEmpty.length === 1) {
      // A stray anchor holding only an article belongs to the next term as plain text.
      const strayArticle = /^\s*<span[^>]*>((?:le|la|les|un|une))<\/span>\s*$/.exec(nonEmpty[0])
      const at = parts.indexOf(nonEmpty[0])
      for (let i = 0; i < at; i++) breakLine()
      if (strayArticle) push(`${decode(strayArticle[1])} `)
      else push(`[${inlineMarkdown(nonEmpty[0]).trim()}](${target})`)
      for (let i = at + 1; i < parts.length; i++) breakLine()
    } else {
      for (let i = 0; i < parts.length - 1; i++) breakLine()
    }
  }
  return lines.map(line => splitTerms(line.join('').replace(/\s+/g, ' ').trim())).flat().filter(Boolean)
}

// Per column: one entry per term, letters as their own entries.
const columnEntries = cell => {
  const entries = []
  const headings = [...cell.matchAll(/<h3>([^<]+)<\/h3>/g)]
  headings.forEach((heading, index) => {
    const start = heading.index + heading[0].length
    const end = index + 1 < headings.length ? headings[index + 1].index : cell.length
    const body = cell.slice(start, end).replace(/^\s*<p>/, '').replace(/<\/p>\s*$/, '')
    entries.push(`**${heading[1].trim()}**`)
    entries.push(...paragraphLines(body))
  })
  return entries
}

const convert = (htmlFile, postFile) => {
  const table = readFileSync(join(here, htmlFile), 'utf8').match(/<table[\s\S]*?<\/table>/)[0]
  const columns = [...table.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(match => columnEntries(match[1]))
  if (columns.length !== 3) throw new Error(`${htmlFile}: expected 3 columns, found ${columns.length}`)
  const rows = []
  for (let i = 0; i < Math.max(...columns.map(column => column.length)); i++) {
    rows.push(`| ${columns[0][i] ?? ''} | ${columns[1][i] ?? ''} | ${columns[2][i] ?? ''} |`)
  }
  const post = readFileSync(join(root, postFile), 'utf8')
  const front = post.match(/^---\n[\s\S]*?\n---\n\n/)[0]
  writeFileSync(join(root, postFile), front + `|   |   |   |\n| --- | --- | --- |\n` + rows.join('\n') + '\n')
  return columns.map(column => column.length)
}

console.log('french column entries:', convert('french-table.html', '_posts/2016-05-29-Indeks.md'))
console.log('latin column entries:', convert('latin-table.html', '_posts/2017-03-15-Indeks-Lacinski.md'))
