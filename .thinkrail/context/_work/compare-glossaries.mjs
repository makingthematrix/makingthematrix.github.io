import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const here = import.meta.dirname
const root = join(here, '..', '..', '..')

const decode = text => text
  .replaceAll('&rsquo;', '\u2019').replaceAll('&nbsp;', ' ')
  .replaceAll('&amp;', '&').replaceAll('&lt;', '<').replaceAll('&gt;', '>')
  .replaceAll('&quot;', '"').replaceAll('&#39;', "'")

const slug = href => {
  const m = /^https:\/\/zabierzswegolwa\.wordpress\.com\/\d{4}\/\d{2}\/\d{2}\/([^/?#]+)\/?$/.exec(decode(href))
  return m ? `/blog/${m[1].toLowerCase()}/` : href
}

const originalCanonical = cell => {
  let out = ''
  const source = cell.replace(/<h3>[^<]+<\/h3>/g, '').replace(/<\/?p>/g, '')
  for (const token of source.match(/<a href="[^"]+">[\s\S]*?<\/a>|<br\s*\/?>|<(?:span|\/span)[^>]*>|<i>|<\/i>|[^<]+/g) ?? []) {
    const anchor = /^<a href="([^"]+)">([\s\S]*)<\/a>$/.exec(token)
    if (anchor) {
      const label = decode(anchor[2].replace(/<br\s*\/?>/g, ' ').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim()
      if (label) out += `\u00ab${label}->${slug(anchor[1])}\u00bb `
    } else if (/^<br/.test(token) || /^<(?:span|\/span)/.test(token) || token === '<i>' || token === '</i>') continue
    else out += `${decode(token).replaceAll('[', '')} `
  }
  return out.replace(/\s+/g, ' ').replace(/\*/g, '').trim()
}

const markdownCanonical = row => {
  let out = ''
  for (const token of row.replaceAll('<br>', ' ').replace(/\*\*[A-Z]\*\*/g, ' ').match(/\[([^\]]*)\]\(([^)]*)\)|[^[]+/g) ?? []) {
    const link = /^\[([^\]]*)\]\(([^)]*)\)$/.exec(token)
    if (link) out += `\u00ab${link[1].trim()}->${link[2]}\u00bb `
    else out += `${token.replaceAll('[', '')} `
  }
  return out.replace(/\s+/g, ' ').replace(/\*/g, '').trim()
}

let issues = 0
for (const [tableFile, postFile] of [['french-table.html', '2016-05-29-Indeks.md'], ['latin-table.html', '2017-03-15-Indeks-Lacinski.md']]) {
  const table = readFileSync(join(here, tableFile), 'utf8')
  const originalCells = [...table.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(m => originalCanonical(m[1]))
  const post = readFileSync(join(root, '_posts', postFile), 'utf8')
  const rows = post.split('\n').filter(line => line.startsWith('| ') && !line.startsWith('| ---'))
  const markdownCells = [0, 1, 2].map(c => markdownCanonical(rows.map(row => row.slice(2, -2).split(' | ')[c] ?? '').join(' ')))  // Columns may be rebalanced between releases; the alphabetical flow of terms is the invariant.
  const a = originalCells.join(' \u00ab ')
  const b = markdownCells.join(' \u00ab ')
  if (a === b) { console.log(`${postFile}: FLOW MATCH (${a.length} chars)`); continue }
  issues++
  let at = 0
  while (at < Math.min(a.length, b.length) && a[at] === b[at]) at++
  console.log(`${postFile}: FLOW DIFFER at char ${at}`)
  console.log('  original:', JSON.stringify(a.slice(Math.max(0, at - 60), at + 90)))
  console.log('  markdown:', JSON.stringify(b.slice(Math.max(0, at - 60), at + 90)))
}
console.log(issues === 0 ? 'CANONICAL FLOWS MATCH' : `${issues} DIFFERENCES`)
