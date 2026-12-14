import MarkdownIt from 'markdown-it'

const markdown = new MarkdownIt({ html: false })

const fields = ['category', 'title', 'description', 'previewDescription', 'avatar', 'name', 'default', 'href']

function inlineHtml(text, label, field) {
  const html = markdown.renderInline(text).trim()
  if (!html) throw new Error(`${label}: "${field}" renders to nothing`)
  return html
}

function parseCategory(entry, label) {
  const value = entry.category
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${label}: "category" must be a non-empty string`)
  return value.trim()
}

function parseAvatar(spec, assets, label) {
  const placeholder = '<width>'
  const first = spec.indexOf(placeholder)
  if (first === -1) {
    if (!assets.includes(spec)) throw new Error(`${label}: "avatar" names no file in assets/avatars/ (found ${JSON.stringify(spec)})`)
    return { kind: 'single', files: [{ file: spec }] }
  }
  if (spec.indexOf(placeholder, first + placeholder.length) !== -1) throw new Error(`${label}: "avatar" may use <width> once`)
  const prefix = spec.slice(0, first)
  const suffix = spec.slice(first + placeholder.length)
  const files = []
  for (const asset of assets) {
    const width = asset.startsWith(prefix) && asset.endsWith(suffix) && asset.length > prefix.length + suffix.length
      ? asset.slice(prefix.length, asset.length - suffix.length)
      : ''
    if (/^\d+$/.test(width)) files.push({ width: Number(width), file: asset })
  }
  if (!files.length) throw new Error(`${label}: "avatar" matches no file in assets/avatars/ (found ${JSON.stringify(spec)})`)
  const widths = new Set()
  for (const file of files) {
    if (widths.has(file.width)) throw new Error(`${label}: "avatar" matches two files for width ${file.width}`)
    widths.add(file.width)
  }
  return { kind: 'set', files: files.sort((a, b) => a.width - b.width) }
}

function parseEntry(entry, index, file, assets) {
  const label = `${file}: entry ${index + 1}`
  if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) throw new Error(`${label}: expected an object`)
  const unknown = Object.keys(entry).filter(key => !fields.includes(key))
  if (unknown.length) throw new Error(`${label}: unknown field${unknown.length === 1 ? '' : 's'} ${unknown.map(key => `"${key}"`).join(', ')}`)
  for (const field of fields) if (field !== 'href' && field !== 'previewDescription' && field !== 'category' && !(field in entry)) throw new Error(`${label}: missing field "${field}"`)
  const text = field => {
    const value = entry[field]
    if (typeof value !== 'string' || !value.trim()) throw new Error(`${label}: "${field}" must be a non-empty string`)
    return value.trim()
  }
  if (typeof entry.default !== 'boolean') throw new Error(`${label}: "default" must be true or false`)
  const title = text('title')
  const description = text('description')
  const previewDescription = 'previewDescription' in entry ? text('previewDescription') : description
  const category = 'category' in entry ? parseCategory(entry, label) : ''
  let href
  if ('href' in entry) {
    href = text('href')
    if (!href.startsWith('/')) throw new Error(`${label}: "href" must start with "/"`)
  }
  return {
    category,
    title,
    titleHtml: inlineHtml(title, label, 'title'),
    description,
    descriptionHtml: inlineHtml(description, label, 'description'),
    previewDescription,
    avatar: parseAvatar(text('avatar'), assets, label),
    name: text('name'),
    href,
    default: entry.default,
  }
}

export function parseBlogVariants(source, file, assets) {
  let entries
  try {
    entries = JSON.parse(source)
  } catch (error) {
    throw new Error(`${file}: invalid JSON (${error.message})`, { cause: error })
  }
  if (!Array.isArray(entries) || !entries.length) throw new Error(`${file}: expected a JSON array with at least the default entry`)
  const parsed = entries.map((entry, index) => parseEntry(entry, index, file, assets))
  const defaults = parsed.filter(entry => entry.default)
  if (defaults.length !== 1) throw new Error(`${file}: expected exactly one entry with "default": true, found ${defaults.length}`)
  const claimed = new Map()
  for (const [index, entry] of parsed.entries()) {
    const label = `${file}: entry ${index + 1}`
    if (entry.default) {
      if (entry.category) throw new Error(`${label}: the default entry must not set "category"`)
      if (!entry.href) throw new Error(`${label}: the default entry must set "href"`)
    } else {
      if (entry.href) throw new Error(`${label}: "href" is derived from the category; remove it`)
      if (!entry.category) throw new Error(`${label}: "category" must be a non-empty string`)
      entry.href = `/blog/?category=${encodeURIComponent(entry.category)}`
    }
    if (claimed.has(entry.category)) throw new Error(`${label}: "category" already claimed by entry ${claimed.get(entry.category)}`)
    claimed.set(entry.category, index + 1)
  }
  return parsed
}
