import { sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { prepareSite } from './site-inputs.mjs'
import { parseFieldGuide } from './field-guide.mjs'

const guideFile = fileURLToPath(new URL('./content/field-guide.md', import.meta.url)).split(sep).join('/')

const layouts = ['docs', 'landing', 'portfolio', 'saas', 'docus']
const layout = process.env.HOME_LAYOUT || 'docs'
if (!layouts.includes(layout)) throw new Error(`Unknown HOME_LAYOUT: ${layout}. Choose ${layouts.join(', ')}.`)

export default defineNuxtConfig({
  alias: { '#home-layout': fileURLToPath(new URL(`./app/home/${layout}.vue`, import.meta.url)) },
  vite: { plugins: [{
    name: 'field-guide-markdown',
    enforce: 'pre',
    transform(source, id) {
      if (id === guideFile) return { code: `export default ${JSON.stringify(parseFieldGuide(source))}`, map: { mappings: '' } }
    },
  }] },
  modules: [(_options, nuxt) => prepareSite(nuxt.options.rootDir, nuxt.options.dev), '@nuxt/content'],
  content: { experimental: { sqliteConnector: 'native' } },
  dir: { public: '.site/public' },
  watch: ['../content/field-guide.md', '../_posts', /^\.\.\/_posts\/[^/]+\.md$/],
  compatibilityDate: '2026-03-26',
  experimental: { prerenderErrorPages: [404] },
  nitro: { prerender: { ignore: ['/signals3/'] } },
  devtools: { enabled: false },
  app: { head: { htmlAttrs: { lang: 'en' }, titleTemplate: '%s · makingthematrix' } },
})
