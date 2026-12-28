<script setup>
import { decompressTree } from '@nuxt/content/runtime'
import { extractChapters } from '../../utils/chapters.mjs'

const route = useRoute()
const { data: post, error } = await useAsyncData(() => `post:${route.path}`, () =>
  queryCollection('posts').path(route.path.replace(/\/$/, '')).first(),
)
if (error.value) {
  throw createError({ status: 500, statusText: 'Could not load blog post', cause: error.value, fatal: true })
}
if (!post.value) throw createError({ status: 404, fatal: true, statusText: 'Page not found' })
useHead(() => ({
  title: post.value?.title,
  meta: [
    { property: 'og:title', content: post.value?.title },
    { property: 'og:type', content: 'article' },
  ],
}))

const { data: posts } = await useAsyncData('blog-list', async () => {
  const rows = await queryCollection('posts').select('title', 'path', 'meta').all()
  return rows.sort((a, b) => String(b.meta.date).localeCompare(String(a.meta.date)))
})
import variants from '../../../content/blog-variants.json?parsed'

const parent = computed(() => {
  const category = post.value?.meta.category
  const match = variants.find(variant => variant.category === category) ?? variants.find(variant => variant.default)
  return match.default ? match.href : `/blog/?category=${match.category}`
})
const categoryOf = p => p.meta.category ?? ''
const chapters = computed(() => {
  const body = post.value?.body
  if (!body) return null
  const tree = body.type === 'minimark' || body.type === 'minimal' ? decompressTree(body) : body
  return extractChapters(tree)
})
const neighbours = computed(() => {
  const current = post.value
  if (!current) return {}
  const same = (posts.value ?? []).filter(p => categoryOf(p) === categoryOf(current))
  const at = same.findIndex(p => p.path === current.path)
  return at < 0 ? {} : { previous: same[at + 1], next: same[at - 1] }
})
</script>

<template>
  <FieldGuidePage v-if="post" as="article" article :category="post.meta.category">
    <p class="overline"><NuxtLink class="quiet" :to="parent">writing</NuxtLink> / blog</p>
    <h1>{{ post.title }}</h1>
    <time :datetime="post.meta.date">{{ post.meta.date }}</time>
    <template #above-guide>
      <ChapterList v-if="chapters" :chapters="chapters" />
    </template>
    <template #body>
      <nav v-if="neighbours.previous || neighbours.next" class="post-nav" aria-label="Previous and next articles">
        <NuxtLink v-if="neighbours.previous" :to="`${neighbours.previous.path}/`">&lt;- Previous</NuxtLink>
        <NuxtLink v-if="neighbours.next" :to="`${neighbours.next.path}/`" class="next">Next -&gt;</NuxtLink>
      </nav>
      <ContentBody :value="post" />
      <p><NuxtLink to="/blog/">← All articles</NuxtLink></p>
    </template>
  </FieldGuidePage>
</template>

<style scoped>
.post-nav { display: flex; gap: 1rem; }
.post-nav .next { margin-inline-start: auto; }
</style>
