import { cpSync, mkdirSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export function copyNuxtProject(dir) {
  for (const path of ['app', 'assets', '.nuxtignore', 'nuxt.config.ts', 'content.config.ts', 'site-inputs.mjs', 'post-inputs.mjs', 'post-media.mjs', 'copy-sources.mjs', 'field-guide.mjs', 'page-intro.mjs', 'tsconfig.json', 'package.json']) {
    cpSync(join(import.meta.dirname, path), join(dir, path), { recursive: true })
  }
  const installed = join(import.meta.dirname, 'node_modules')
  mkdirSync(join(dir, 'node_modules'))
  for (const entry of readdirSync(installed, { withFileTypes: true })) {
    if (entry.isDirectory() && !entry.name.startsWith('.')) {
      symlinkSync(join(installed, entry.name), join(dir, 'node_modules', entry.name), 'junction')
    }
  }
}

export function populateSiteFixture(dir, { copyContent = true } = {}) {
  copyNuxtProject(dir)
  mkdirSync(join(dir, '_posts'), { recursive: true })
  if (copyContent) cpSync(join(import.meta.dirname, 'content'), join(dir, 'content'), { recursive: true })
  for (const [path, name, data] of [['signals3', 'index.html', 'API docs'], ['signals3', 'SPEC.md', 'Internal docs'], ['fxcalculator', 'privacyPolicy.html', 'App policy'], ['.well-known', 'atproto-did', 'did:example:test\n']]) {
    mkdirSync(join(dir, path), { recursive: true })
    writeFileSync(join(dir, path, name), data)
  }
}
