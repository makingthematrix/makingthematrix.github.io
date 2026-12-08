import { prepareSite } from './site-inputs.mjs'

export default defineNuxtConfig({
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
