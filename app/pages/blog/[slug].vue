<script setup>
const route = useRoute()
const { data: post, error } = await useAsyncData(() => `post:${route.path}`, () =>
  queryCollection('posts').path(route.path.replace(/\/$/, '')).first(),
)
if (error.value) {
  throw createError({ status: 500, statusText: 'Could not load blog post', cause: error.value, fatal: true })
}
if (!post.value) throw createError({ status: 404, fatal: true, statusText: 'Page not found' })
useHead(() => ({ title: post.value?.title }))
</script>

<template>
  <FieldGuidePage v-if="post" as="article" article>
    <p class="overline">Makingthematrix / <NuxtLink class="quiet" to="/blog/">Blog</NuxtLink></p>
    <h1>{{ post.title }}</h1>
    <time :datetime="post.meta.date">{{ post.meta.date }}</time>
    <template #body>
      <ContentRenderer :value="post" />
      <p><NuxtLink to="/blog/">← All articles</NuxtLink></p>
    </template>
  </FieldGuidePage>
</template>
