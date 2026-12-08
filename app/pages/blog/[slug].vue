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
  <article v-if="post">
    <h1>{{ post.title }}</h1>
    <time>{{ post.meta.date }}</time>
    <ContentRenderer :value="post" />
  </article>
</template>
