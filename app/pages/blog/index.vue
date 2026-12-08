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
  <FieldGuidePage writing-to="#published-posts">
    <p class="overline">Makingthematrix / Writing</p>
    <h1>Blog</h1>
    <p class="intro">My articles on Scala, projects, and things I’ve learned along the way.</p>
    <div v-if="posts?.length" class="actions"><NuxtLink class="button" :to="`${posts[0].path}/`">Read the latest article →</NuxtLink></div>
    <template #body>
      <h2 id="published-posts">Published articles</h2>
      <ul v-if="posts?.length" class="posts">
        <li v-for="post in posts" :key="post.path">
          <time :datetime="post.meta.date">{{ post.meta.date }}</time>
          <NuxtLink :to="`${post.path}/`">{{ post.title }}</NuxtLink>
        </li>
      </ul>
      <p v-else-if="posts?.length === 0">No posts published yet.</p>
    </template>
  </FieldGuidePage>
</template>

<style scoped>
.posts { list-style: none; padding: 0; }
.posts li { padding: .9rem 0; border-bottom: 1px dashed var(--rule); }
.posts time { display: block; font: .8rem/1.6 ui-monospace, monospace; }
.posts a { font: 600 1.35rem/1.4 Georgia, serif; }
</style>
