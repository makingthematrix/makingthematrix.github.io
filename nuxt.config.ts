import { sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { prepareSite } from './site-inputs.mjs'
import { copySources } from './copy-sources.mjs'
import { restoreTheme } from './app/theme'

const sourcesById = new Map(copySources.map(source => [fileURLToPath(new URL(source.file, import.meta.url)).split(sep).join('/'), source] as const))

const layouts = ['docs', 'landing', 'portfolio', 'saas', 'docus']
const layout = process.env.HOME_LAYOUT || 'docs'
if (!layouts.includes(layout)) throw new Error(`Unknown HOME_LAYOUT: ${layout}. Choose ${layouts.join(', ')}.`)

export default defineNuxtConfig({
  alias: { '#home-layout': fileURLToPath(new URL(`./app/home/${layout}.vue`, import.meta.url)) },
  vite: { plugins: [{
    name: 'site-copy-markdown',
    enforce: 'pre',
    transform(source, id) {
      const input = sourcesById.get(id.replace(/[?#].*$/, '').split(sep).join('/'))
      if (!input) return
      const copy = input.parse(source, input.file)
      return { code: `export default ${JSON.stringify(copy)}`, map: { mappings: '' } }
    },
  }] },
  modules: [(_options, nuxt) => {
    const refreshMedia = prepareSite(nuxt.options.rootDir, nuxt.options.dev)
    if (nuxt.options.dev) {
      const timer = setInterval(refreshMedia, 1000)
      timer.unref()
      nuxt.hook('close', () => { clearInterval(timer) })
    }
  }, '@nuxt/content'],
  content: { experimental: { sqliteConnector: 'native' }, renderer: { anchorLinks: { h2: false, h3: false, h4: false } } },
  dir: { public: '.site/public' },
  watch: [...copySources.map(source => `../${source.file}`), '../_posts', /^\.\.\/_posts\/[^/]+\.md$/i],
  compatibilityDate: '2026-03-26',
  experimental: { prerenderErrorPages: [404] },
  nitro: { prerender: { ignore: ['/signals3/'] } },
  devtools: { enabled: false },
  app: { head: {
    htmlAttrs: { lang: 'en' }, titleTemplate: '%s · makingthematrix',
    script: [{ key: 'restore-theme', innerHTML: restoreTheme, tagPosition: 'head', tagPriority: 'critical' }],
  } },
})
