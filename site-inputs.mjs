import { cpSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { stringify } from 'yaml'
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
      posts.set(post.slug, `---\n${stringify({ title: post.title, date: post.date })}---\n${post.body}`)
    }
  }
  for (const name of readdirSync(target)) if (!name.endsWith('.md') || !posts.has(name.slice(0, -3))) rmSync(join(target, name))
  for (const [slug, text] of posts) writeFileSync(join(target, `${slug}.md`), text)
  return posts.keys()
}

export function prepareSite(root, dev) {
  const published = preparePosts(root, dev)
  const dest = join(root, '.site/public')
  rmSync(dest, { recursive: true, force: true })
  const report = message => {
    if (!dev) throw new Error(message)
    console.warn(message)
  }
  for (const { dir, files } of postMedia(root, published, report)) {
    try {
      for (const file of files) cpSync(join(root, file), join(dest, file))
    } catch (error) {
      rmSync(join(dest, dir), { recursive: true, force: true })
      report(`Cannot stage ${dir}: ${error.message}`)
    }
  }
  for (const path of ['signals3', 'fxcalculator/privacyPolicy.html', '.well-known/atproto-did']) {
    cpSync(join(root, path), join(dest, path), {
      recursive: true, filter: file => !['SPEC.md', '.DS_Store'].includes(basename(file)),
    })
  }
}
