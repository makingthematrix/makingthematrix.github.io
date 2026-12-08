import { cpSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { stringify } from 'yaml'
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
      posts.set(`${post.slug}.md`, `---\n${stringify({ title: post.title, date: post.date })}---\n${post.body}`)
    }
  }
  for (const name of readdirSync(target)) if (!posts.has(name)) rmSync(join(target, name))
  for (const [name, text] of posts) writeFileSync(join(target, name), text)
}

export function prepareSite(root, dev) {
  preparePosts(root, dev)
  const dest = join(root, '.site/public')
  rmSync(dest, { recursive: true, force: true })
  for (const path of ['signals3', 'fxcalculator/privacyPolicy.html', '.well-known/atproto-did']) {
    cpSync(join(root, path), join(dest, path), {
      recursive: true, filter: file => !['SPEC.md', '.DS_Store'].includes(basename(file)),
    })
  }
}
