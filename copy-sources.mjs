import { parseFieldGuide } from './field-guide.mjs'
import { parsePageIntro } from './page-intro.mjs'

const introduction = (file, destination) => ({ file, destination, kind: 'intro', parse: parsePageIntro })

export const copySources = [
  introduction('content/pages/home.md', '/ (Docs homepage only)'),
  introduction('content/pages/blog.md', '/blog/ (above the article list)'),
  introduction('content/pages/about.md', '/about/'),
  { file: 'content/field-guide.md', destination: 'Docs home, About, blog index and articles', kind: 'guide', parse: parseFieldGuide },
]
