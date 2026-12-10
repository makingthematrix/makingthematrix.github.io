import { readdirSync } from 'node:fs'
import { parseBlogVariants } from './blog-variants.mjs'
import { parseFieldGuide } from './field-guide.mjs'
import { parsePageIntro } from './page-intro.mjs'

const introduction = (file, destination) => ({ file, destination, kind: 'intro', parse: parsePageIntro })

const assetFiles = () => readdirSync(new URL('./assets/avatars', import.meta.url), { withFileTypes: true })
  .filter(entry => entry.isFile()).map(entry => entry.name)

export { assetFiles }

export const copySources = [
  introduction('content/pages/home.md', '/ (Docs homepage only)'),
  introduction('content/pages/about.md', '/about/'),
  {
    file: 'content/blog-variants.json',
    destination: '/blog/ (title, description and header)',
    kind: 'variants',
    parse: (source, file) => parseBlogVariants(source, file, assetFiles()),
  },
  { file: 'content/field-guide.md', destination: 'Docs home, About, blog index and articles', kind: 'guide', parse: parseFieldGuide },
]
