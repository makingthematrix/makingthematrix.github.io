import { sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { prepareSite } from './site-inputs.mjs'
import { parseFieldGuide } from './field-guide.mjs'
import { parsePageIntro } from './page-intro.mjs'

const contentDir = fileURLToPath(new URL('./content/', import.meta.url)).split(sep).join('/')
const pageFiles = ['pages/home.md', 'pages/blog.md', 'pages/about.md']

const layouts = ['docs', 'landing', 'portfolio', 'saas', 'docus']
const layout = process.env.HOME_LAYOUT || 'docs'
if (!layouts.includes(layout)) throw new Error(`Unknown HOME_LAYOUT: ${layout}. Choose ${layouts.join(', ')}.`)

export default defineNuxtConfig({
  alias: { '#home-layout': fileURLToPath(new URL(`./app/home/${layout}.vue`, import.meta.url)) },
  vite: { plugins: [{
    name: 'site-copy-markdown',
    enforce: 'pre',
    transform(source, id) {
      if (!id.startsWith(contentDir)) return
      const path = id.slice(contentDir.length)
      let copy
      if (path === 'field-guide.md') copy = parseFieldGuide(source)
      else if (pageFiles.includes(path)) copy = parsePageIntro(source, `content/${path}`)
      else return
      return { code: `export default ${JSON.stringify(copy)}`, map: { mappings: '' } }
    },
  }] },
  modules: [(_options, nuxt) => prepareSite(nuxt.options.rootDir, nuxt.options.dev), '@nuxt/content'],
  content: { experimental: { sqliteConnector: 'native' } },
  dir: { public: '.site/public' },
  watch: ['../content/field-guide.md', ...pageFiles.map(path => `../content/${path}`), '../_posts', /^\.\.\/_posts\/[^/]+\.md$/],
  compatibilityDate: '2026-03-26',
  experimental: { prerenderErrorPages: [404] },
  nitro: { prerender: { ignore: ['/signals3/'] } },
  devtools: { enabled: false },
  app: { head: { htmlAttrs: { lang: 'en' }, titleTemplate: '%s · makingthematrix' } },
})
