<script setup>
import variants from '../../../content/blog-variants.json?parsed'

const route = useRoute()
const interactive = ref(false)
onNuxtReady(() => { interactive.value = true })

const { data: posts, error } = await useAsyncData('blog-list', async () => {
  const rows = await queryCollection('posts').select('title', 'path', 'meta').all()
  return rows.sort((a, b) => String(b.meta.date).localeCompare(String(a.meta.date)))
})
if (error.value) {
  throw createError({ status: 500, statusText: 'Could not load blog posts', cause: error.value, fatal: true })
}

const choices = values => [...new Set(values)].sort((a, b) => a.localeCompare(b))
const tags = computed(() => choices(posts.value.flatMap(post => post.meta.tags ?? [])))
const languages = computed(() => choices(posts.value.flatMap(post => post.meta.language ?? [])))
const selected = (key, options) => interactive.value && options.includes(route.query[key]) ? route.query[key] : ''
const tag = computed(() => selected('tag', tags.value))
const language = computed(() => selected('language', languages.value))

const defaultVariant = variants.find(variant => variant.default)
const activeTags = computed(() => tag.value ? [tag.value] : [])
const variant = computed(() => {
  if (!interactive.value) return defaultVariant
  const active = activeTags.value
  return variants.find(entry => !entry.default && entry.tags.length === active.length && entry.tags.every(name => active.includes(name))) ?? defaultVariant
})
useHead({
  title: computed(() => variant.value.title),
  meta: [{ property: 'og:title', content: computed(() => variant.value.title) }],
})

const header = useState('blog-header', () => null)
watchEffect(() => {
  header.value = { name: variant.value.name, avatar: variant.value.avatar, href: variant.value.href, description: variant.value.previewDescription }
})

const matches = computed(() => posts.value.filter(post =>
  (!tag.value || post.meta.tags?.includes(tag.value)) && (!language.value || post.meta.language === language.value),
))
</script>

<template>
  <FieldGuidePage writing-to="#published-posts" :tags="activeTags">
    <p class="overline"><NuxtLink class="quiet" to="/">home</NuxtLink> / writing</p>
    <PageIntro :copy="{ headingHtml: variant.titleHtml, introHtml: variant.descriptionHtml }" />
    <template #body>
      <div id="published-posts">
        <p v-if="interactive && posts.length" role="status">{{ matches.length }} {{ matches.length === 1 ? 'article' : 'articles' }}</p>
        <ul v-if="matches.length" class="posts">
          <li v-for="post in matches" :key="post.path">
            <time :datetime="post.meta.date">{{ post.meta.date }}</time>
            <NuxtLink :to="`${post.path}/`">{{ post.title }}</NuxtLink>
          </li>
        </ul>
        <p v-else-if="posts.length">No articles match these filters.</p>
        <p v-else>No posts published yet.</p>
      </div>
    </template>
  </FieldGuidePage>
</template>

<style scoped>
[role=status] { font: .8rem/1.6 ui-monospace, monospace; }
.posts { list-style: none; padding: 0; }
.posts li { padding: .9rem 0; border-bottom: 1px dashed var(--rule); }
.posts time { display: block; font: .8rem/1.6 ui-monospace, monospace; }
.posts a { font: var(--display-weight) 1.35rem/1.4 var(--display-font); }
</style>
