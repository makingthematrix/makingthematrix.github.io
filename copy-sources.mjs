import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseBlogVariants } from './blog-variants.mjs'
import { parseFieldGuide, parseTaggedFieldGuide } from './field-guide.mjs'
import { parsePageIntro, parsePageBody } from './page-intro.mjs'

const assetFiles = () => readdirSync(new URL('./assets/avatars', import.meta.url), { withFileTypes: true })
  .filter(entry => entry.isFile()).map(entry => entry.name)

export { assetFiles }

const introduction = (file, destination) => ({ file, destination, kind: 'intro', parse: parsePageIntro })
const page = (file, destination) => ({ file, destination, kind: 'page', parse: parsePageBody })

export const fixedCopySources = [
  introduction('content/pages/home.md', '/ (Docs homepage only)'),
  introduction('content/pages/about.md', '/about/'),
  page('content/pages/Pozegnanie-Slonca-Ksiazka.md', '/Pozegnanie-Slonca-Ksiazka'),
  {
    file: 'content/blog-variants.json',
    destination: '/blog/ (title, description and header)',
    kind: 'variants',
    parse: (source, file) => parseBlogVariants(source, file, assetFiles()),
  },
]

const guideDestination = 'Docs home, About, blog index and articles'

export const defaultGuideSource = { file: 'content/field-guide.md', destination: guideDestination, kind: 'guide', parse: parseFieldGuide }

export function guideSources(root) {
  const sources = readdirSync(join(root, 'content'))
    .filter(name => /^field-guide(?:-.+)?\.md$/.test(name)).sort()
    .map(name => name === 'field-guide.md'
      ? defaultGuideSource
      : { file: `content/${name}`, destination: guideDestination, kind: 'category-guide', parse: parseTaggedFieldGuide })
  if (!sources.some(source => source.kind === 'guide')) throw new Error('content/field-guide.md: missing the default field guide')
  return sources
}

export function copySourcesFor(root) {
  return [...fixedCopySources, ...guideSources(root)]
}

export const copySources = copySourcesFor(fileURLToPath(new URL('.', import.meta.url)))
