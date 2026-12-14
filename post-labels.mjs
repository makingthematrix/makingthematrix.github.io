import { parseArgs } from 'node:util'

const labelOptions = { category: { type: 'string' }, language: { type: 'string' } }
export const labelUsage = '[--category <category>] [--language <language>]'

export function parseDraftArgs(extra = {}) {
  const { values, positionals, tokens } = parseArgs({ allowPositionals: true, tokens: true, options: {
    ...extra, ...labelOptions, help: { type: 'boolean' },
  } })
  if (!values.help) {
    for (const name of Object.keys(labelOptions)) {
      if (tokens.filter(t => t.kind === 'option' && t.name === name).length > 1) throw new Error(`Supply --${name} only once.`)
    }
  }
  return { values, positionals }
}

export function draftLabels(category, language) {
  const labels = {}
  const valid = value => value.length > 0 && !/[\p{Cc}\u2028\u2029]/u.test(value)
  if (category !== undefined) {
    const name = category.trim()
    if (!valid(name) || name.includes(',')) throw new Error('--category expects a single, nonempty category name on one line.')
    labels.category = name
  }
  if (language !== undefined) {
    const name = language.trim()
    if (!valid(name) || name.includes(',')) throw new Error('--language expects a single, nonempty language name on one line.')
    labels.language = name
  }
  return labels
}

export function labelLines(labels) {
  return Object.keys(labelOptions).filter(key => labels[key] !== undefined).map(key => `${key}: ${JSON.stringify(labels[key])}`)
}

const blogConventions = new Map([
  ['makingthematrix', { category: 'programming', language: 'English' }],
  ['zabierzswegolwa', { category: 'francuski', language: 'Polish' }],
  ['farewelltothesun', { category: 'archeologia', language: 'Polish' }],
])

export function applyBlogConvention(explicit, blog) {
  const convention = blogConventions.get(blog)
  const labels = { ...explicit }
  const defaulted = convention
    ? Object.keys(labelOptions).filter(key => labels[key] === undefined && convention[key] !== undefined)
    : []
  for (const key of defaulted) labels[key] = convention[key]
  return { labels, defaulted, recorded: Boolean(convention) }
}
