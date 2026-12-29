import { existsSync } from 'node:fs'
import { sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { prepareSite } from './site-inputs.mjs'
import { copySources } from './copy-sources.mjs'
import { restoreTheme } from './app/theme'

const resolveExistingFile = (specifier: string) => {
  try {
    const filePath = fileURLToPath(import.meta.resolve(specifier))
    return existsSync(filePath) ? filePath : undefined
  } catch { return undefined }
}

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
    nuxt.hook('modules:done', () => {
      const colorsPlugin = '/@nuxt/ui/dist/runtime/plugins/colors'
      nuxt.options.plugins = nuxt.options.plugins.filter(plugin => {
        const source = typeof plugin === 'string' ? plugin : plugin.src
        return !source.split(sep).join('/').includes(colorsPlugin)
      })
      const map = nuxt.options.runtimeConfig.public.mdc?.components?.map
      if (map) {
        for (const [tag, name] of Object.entries(map)) {
          if (typeof name !== 'string' || name === 'ProsePre' || !name.startsWith('Prose')) continue
          const uiName = name.slice('Prose'.length)
          const fromUi = [
            `@nuxt/ui/runtime/components/prose/${uiName}.vue`,
            `@nuxt/ui/runtime/components/prose/callout/${uiName}.vue`,
          ].some(specifier => resolveExistingFile(specifier))
          if (fromUi && !resolveExistingFile(`@nuxtjs/mdc/dist/runtime/components/prose/${name}.vue`)) delete map[tag]
        }
      }
      const rootAttrs = nuxt.options.app.rootAttrs
      if (rootAttrs && typeof rootAttrs.class === 'string') {
        const classes = rootAttrs.class.split(' ').filter(name => name && name !== 'isolate')
        if (classes.length) rootAttrs.class = classes.join(' ')
        else delete rootAttrs.class
      }
    })
    nuxt.hook('components:extend', components => {
      const proseDir = '/@nuxt/ui/dist/runtime/components/prose/'
      for (let index = components.length - 1; index >= 0; index--) {
        const component = components[index]
        if (component.pascalName === 'ProsePre' || !component.filePath.split(sep).join('/').includes(proseDir)) continue
        const filePath = resolveExistingFile(`@nuxtjs/mdc/dist/runtime/components/prose/${component.pascalName}.vue`)
        if (!filePath) {
          components.splice(index, 1)
          continue
        }
        component.filePath = filePath
        component.declarationPath = filePath
      }
    })
  }, '@nuxt/content', '@nuxt/ui'],
  css: ['~/assets/css/main.css'],
  ui: { colorMode: false, fonts: false, theme: { unstyled: true } },
  icon: { mode: 'svg' },
  content: {
    experimental: { sqliteConnector: 'native' },
    build: { markdown: { highlight: {
      theme: {
        default: 'github-light-high-contrast',
        light: 'github-light-high-contrast',
        dark: 'github-dark-high-contrast',
      },
      langs: ['js', 'jsx', 'json', 'ts', 'tsx', 'vue', 'css', 'html', 'bash', 'md', 'mdc', 'yaml', 'scala', 'java'],
    } } },
    renderer: { anchorLinks: { h2: false, h3: false, h4: false } },
  },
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
