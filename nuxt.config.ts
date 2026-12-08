import { fileURLToPath } from 'node:url'
import { prepareSite } from './site-inputs.mjs'

const layouts = ['docs', 'landing', 'portfolio', 'saas', 'docus']
const layout = process.env.HOME_LAYOUT || 'docs'
if (!layouts.includes(layout)) throw new Error(`Unknown HOME_LAYOUT: ${layout}. Choose ${layouts.join(', ')}.`)

export default defineNuxtConfig({
  alias: { '#home-layout': fileURLToPath(new URL(`./app/home/${layout}.vue`, import.meta.url)) },
  modules: [(_options, nuxt) => prepareSite(nuxt.options.rootDir, nuxt.options.dev), '@nuxt/content'],
  content: { experimental: { sqliteConnector: 'native' } },
  dir: { public: '.site/public' },
  watch: ['../_posts', /^\.\.\/_posts\/[^/]+\.md$/],
  compatibilityDate: '2026-03-26',
  experimental: { prerenderErrorPages: [404] },
  nitro: { prerender: { ignore: ['/signals3/'] } },
  devtools: { enabled: false },
  app: { head: { htmlAttrs: { lang: 'en' }, titleTemplate: '%s · makingthematrix' } },
})
