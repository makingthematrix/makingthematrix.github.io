import { defineCollection, defineContentConfig } from '@nuxt/content'
import { fileURLToPath } from 'node:url'

import { blogPrefix } from './post-inputs.mjs'

export default defineContentConfig({
  collections: {
    posts: defineCollection({
      type: 'page',
      source: { cwd: fileURLToPath(new URL('./.site/posts/', import.meta.url)), include: '*.md', prefix: blogPrefix },
    }),
  },
})
