<script setup>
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
  const tags = post.value?.meta.tags ?? []
  const match = variants.find(variant => variant.tags.length && variant.tags.every(tag => tags.includes(tag)))
    ?? variants.find(variant => variant.default)
  return match.tags.length ? `/blog/?tag=${match.tags[0]}` : match.href
})
const categoryOf = p => [...(p.meta.tags ?? [])].sort().join('\u0000')
const neighbours = computed(() => {
  const current = post.value
  if (!current) return {}
  const same = (posts.value ?? []).filter(p => categoryOf(p) === categoryOf(current))
  const at = same.findIndex(p => p.path === current.path)
  return at < 0 ? {} : { previous: same[at + 1], next: same[at - 1] }
})
</script>

<template>
  <FieldGuidePage v-if="post" as="article" article :tags="post.meta.tags ?? []">
    <p class="overline"><NuxtLink class="quiet" :to="parent">writing</NuxtLink> / blog</p>
    <h1>{{ post.title }}</h1>
    <time :datetime="post.meta.date">{{ post.meta.date }}</time>
    <template #body>
      <nav v-if="neighbours.previous || neighbours.next" class="post-nav" aria-label="Previous and next articles">
        <NuxtLink v-if="neighbours.previous" :to="`${neighbours.previous.path}/`">&lt;- Previous</NuxtLink>
        <NuxtLink v-if="neighbours.next" :to="`${neighbours.next.path}/`" class="next">Next -&gt;</NuxtLink>
      </nav>
      <ContentRenderer :value="post" />
      <p><NuxtLink to="/blog/">← All articles</NuxtLink></p>
    </template>
  </FieldGuidePage>
</template>

<style scoped>
.post-nav { display: flex; gap: 1rem; }
.post-nav .next { margin-inline-start: auto; }
</style>
