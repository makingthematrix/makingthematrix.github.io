import { cpSync, lstatSync, mkdirSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { postAuthor } from './post-inputs.mjs'

function independentInput(file) {
  if (lstatSync(file).isSymbolicLink()) throw new Error(`Synthetic fixture input cannot be a symlink: ${file}`)
  return true
}

export function copyNuxtProject(dir, { copyPostMedia = true } = {}) {
  const media = join(import.meta.dirname, 'assets/posts').toLowerCase()
  const syntheticInput = file => file.toLowerCase() !== media && independentInput(file)
  for (const path of ['app', 'assets', '.nuxtignore', 'nuxt.config.ts', 'content.config.ts', 'site-inputs.mjs', 'post-inputs.mjs', 'post-media.mjs', 'copy-sources.mjs', 'blog-variants.mjs', 'field-guide.mjs', 'page-intro.mjs', 'tsconfig.json', 'package.json']) {
    cpSync(join(import.meta.dirname, path), join(dir, path), {
      recursive: true,
      filter: copyPostMedia ? undefined : syntheticInput,
    })
  }
  const installed = join(import.meta.dirname, 'node_modules')
  mkdirSync(join(dir, 'node_modules'))
  for (const entry of readdirSync(installed, { withFileTypes: true })) {
    if (entry.isDirectory() && !entry.name.startsWith('.')) {
      symlinkSync(join(installed, entry.name), join(dir, 'node_modules', entry.name), 'junction')
    }
  }
}

const fixturePage = (id, title, body) => `---\nlayout: page\nid: "${id}"\ntitle: "${title}"\ndate: "2026-03-26"\nauthor: "${postAuthor}"\npublished: true\n---\n\n${body}`

const fixtureContent = () => [
  ['content/pages/home.md', fixturePage('home', 'making the matrix', 'Fixture homepage introduction.\n')],
  ['content/pages/about.md', fixturePage('about', 'About', 'Fixture about introduction.\n')],
  ['content/pages/Pozegnanie-Slonca-Ksiazka.md', fixturePage('Pozegnanie-Slonca-Ksiazka', 'Ksiazka', 'Fixture book page body.\n')],
  ['content/field-guide.md', '1. **[Journal](/blog/)**\n   Fixture guide entry\n'],
  ['content/blog-variants.json', JSON.stringify([
    { title: 'Fixture blog', description: 'The fixture blog introduction.', avatar: 'avatar_<width>.png', name: 'fixture site', href: '/', default: true },
  ])],
]

export function populateSiteFixture(dir, { copyContent = true } = {}) {
  copyNuxtProject(dir, { copyPostMedia: false })
  mkdirSync(join(dir, '_posts'), { recursive: true })
  if (copyContent) {
    mkdirSync(join(dir, 'content/pages'), { recursive: true })
    for (const [file, data] of fixtureContent()) writeFileSync(join(dir, file), data)
  }
  for (const [path, name, data] of [['signals3', 'index.html', 'API docs'], ['signals3', 'SPEC.md', 'Internal docs'], ['fxcalculator', 'privacyPolicy.html', 'App policy'], ['.well-known', 'atproto-did', 'did:example:test\n']]) {
    mkdirSync(join(dir, path), { recursive: true })
    writeFileSync(join(dir, path, name), data)
  }
}
