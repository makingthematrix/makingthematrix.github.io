<script setup>
useHead({ title: 'Blog' })
const { data: posts, error } = await useAsyncData('blog-list', async () => {
  const rows = await queryCollection('posts').select('title', 'path', 'meta').all()
  return rows.sort((a, b) => String(b.meta.date).localeCompare(String(a.meta.date)))
})
if (error.value) {
  throw createError({ status: 500, statusText: 'Could not load blog posts', cause: error.value, fatal: true })
}
</script>

<template>
  <section>
    <h1>Blog</h1>
    <ul v-if="posts?.length">
      <li v-for="post in posts" :key="post.path">
        <NuxtLink :to="`${post.path}/`">{{ post.title }}</NuxtLink> · <time>{{ post.meta.date }}</time>
      </li>
    </ul>
    <p v-else-if="posts?.length === 0">No posts published yet.</p>
  </section>
</template>
