import { cpSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { stringify } from 'yaml'
import { assetFiles } from './copy-sources.mjs'
import { parseBlogVariants } from './blog-variants.mjs'
import { postMedia } from './post-media.mjs'
import { inspectPosts } from './post-inputs.mjs'

export function preparePosts(root, dev = false) {
  const target = join(root, '.site/posts')
  mkdirSync(target, { recursive: true })
  const posts = new Map()
  for (const post of inspectPosts(root)) {
    for (const warning of post.warnings) console.warn(`${post.path}: ${warning}`)
    if (post.status === 'error') {
      if (!dev) throw new Error(post.message)
      console.warn(`Skipping ${post.path}: ${post.message}`)
    } else if (post.status === 'selected') {
      posts.set(post.slug, `---\n${stringify({ id: post.id, title: post.title, date: post.date, author: post.author, category: post.category, language: post.language })}---\n${post.body}`)
    }
  }
  for (const name of readdirSync(target)) if (!name.endsWith('.md') || !posts.has(name.slice(0, -3))) rmSync(join(target, name))
  for (const [slug, text] of posts) writeFileSync(join(target, `${slug}.md`), text)
  return posts.keys()
}

function fileState(root, file) {
  try {
    const { ino, mode, size, mtimeMs, ctimeMs } = lstatSync(join(root, file))
    return [file, ino, mode, size, mtimeMs, ctimeMs]
  } catch (error) { return [file, error.code] }
}

function mediaUpdater(root, dest, published, dev) {
  let previous = new Map()
  let warnings = new Set()
  const remove = dir => rmSync(join(dest, dir), { recursive: true, force: true })
  return () => {
    const current = new Map()
    const issues = new Set()
    const report = message => {
      if (!dev) throw new Error(message)
      issues.add(message)
      if (!warnings.has(message)) console.warn(message)
    }
    for (const { dir, files } of postMedia(root, published, report)) {
      const state = dev ? JSON.stringify(files.map(file => fileState(root, file))) : ''
      current.set(dir, state)
      if (previous.get(dir) === state) continue
      remove(dir)
      try {
        for (const file of files) cpSync(join(root, file), join(dest, file))
      } catch (error) {
        remove(dir)
        report(`Cannot stage ${dir}: ${error.message}`)
      }
    }
    for (const dir of previous.keys()) if (!current.has(dir)) remove(dir)
    previous = current
    warnings = issues
  }
}

function avatarUpdater(root, dest, dev) {
  const dir = join(dest, 'avatars')
  let previous = ''
  let warnings = new Set()
  const report = error => {
    const message = `Cannot stage header avatars: ${error.message}`
    if (!dev) throw new Error(message, { cause: error })
    if (!warnings.has(message)) console.warn(message)
    warnings.add(message)
  }
  return () => {
    let state
    try {
      const source = readFileSync(join(root, 'content/blog-variants.json'), 'utf8')
      const files = parseBlogVariants(source, 'content/blog-variants.json', assetFiles())
        .flatMap(entry => entry.avatar.files.map(file => file.file))
      state = JSON.stringify([files, ...files.map(file => fileState(root, join('assets/avatars', file)))])
      if (state === previous) return
      previous = state
      rmSync(dir, { recursive: true, force: true })
      mkdirSync(dir, { recursive: true })
      for (const file of new Set(files)) cpSync(join(root, 'assets/avatars', file), join(dir, file))
    } catch (error) {
      report(error)
      return
    }
    warnings = new Set()
  }
}

export function prepareSite(root, dev) {
  const published = [...preparePosts(root, dev)]
  const dest = join(root, '.site/public')
  rmSync(dest, { recursive: true, force: true })
  const refreshMedia = mediaUpdater(root, dest, published, dev)
  const refreshAvatars = avatarUpdater(root, dest, dev)
  refreshMedia()
  refreshAvatars()
  for (const path of ['signals3', 'fxcalculator/privacyPolicy.html', '.well-known/atproto-did']) {
    cpSync(join(root, path), join(dest, path), {
      recursive: true, filter: file => !['SPEC.md', '.DS_Store'].includes(basename(file)),
    })
  }
  return () => {
    refreshMedia()
    refreshAvatars()
  }
}
