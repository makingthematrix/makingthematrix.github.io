<script setup>
import variants from '../../../content/blog-variants.json?parsed'

const route = useRoute()
const router = useRouter()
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
useHead({ title: computed(() => variant.value.title) })

const header = useState('blog-header', () => null)
watchEffect(() => { header.value = { name: variant.value.name, avatar: variant.value.avatar } })
onUnmounted(() => { header.value = null })

const matches = computed(() => posts.value.filter(post =>
  (!tag.value || post.meta.tags?.includes(tag.value)) && (!language.value || post.meta.language === language.value),
))
function filter(nextTag, nextLanguage) {
  const query = { ...route.query, tag: nextTag || undefined, language: nextLanguage || undefined }
  const { fullPath } = router.resolve({ path: route.path, query })
  return router.push(fullPath + window.location.hash)
}
</script>

<template>
  <FieldGuidePage writing-to="#published-posts">
    <p class="overline">Makingthematrix / Writing</p>
    <PageIntro :copy="{ headingHtml: variant.titleHtml, introHtml: variant.descriptionHtml }" />
    <template #body>
      <h2 id="published-posts">Published articles</h2>
      <div v-if="interactive && posts.length" class="filters" role="group" aria-label="Filter articles">
        <label>Tag
          <select :value="tag" @change="filter($event.target.value, language)">
            <option value="">All tags</option>
            <option v-for="option in tags" :key="option" :value="option">{{ option }}</option>
          </select>
        </label>
        <label>Language
          <select :value="language" @change="filter(tag, $event.target.value)">
            <option value="">All languages</option>
            <option v-for="option in languages" :key="option" :value="option">{{ option }}</option>
          </select>
        </label>
        <button type="button" :disabled="route.query.tag === undefined && route.query.language === undefined" @click="filter('', '')">Clear filters</button>
      </div>
      <p v-if="interactive && posts.length" role="status">{{ matches.length }} {{ matches.length === 1 ? 'article' : 'articles' }}</p>
      <ul v-if="matches.length" class="posts">
        <li v-for="post in matches" :key="post.path">
          <time :datetime="post.meta.date">{{ post.meta.date }}</time>
          <NuxtLink :to="`${post.path}/`">{{ post.title }}</NuxtLink>
        </li>
      </ul>
      <p v-else-if="posts.length">No articles match these filters.</p>
      <p v-else>No posts published yet.</p>
    </template>
  </FieldGuidePage>
</template>

<style scoped>
.filters { display: flex; flex-wrap: wrap; align-items: end; gap: .7rem 1rem; }
.filters label { display: grid; gap: .2rem; font-weight: 600; max-width: 100%; }
.filters select, .filters button { font: inherit; min-height: 44px; }
.filters select { max-width: 100%; min-width: 0; background: var(--page); color: var(--ink); border: 1px solid var(--ink); padding: .35rem .65rem; border-radius: .35rem; }
.filters button { border: 0; padding: .35rem; background: transparent; color: var(--accent); text-decoration: underline; }
.filters button:enabled { cursor: pointer; }
.filters button:disabled { opacity: .6; }
.filters :focus-visible { outline: 3px solid currentColor; outline-offset: 2px; }
[role=status] { font: .8rem/1.6 ui-monospace, monospace; }
.posts { list-style: none; padding: 0; }
.posts li { padding: .9rem 0; border-bottom: 1px dashed var(--rule); }
.posts time { display: block; font: .8rem/1.6 ui-monospace, monospace; }
.posts a { font: var(--display-weight) 1.35rem/1.4 var(--display-font); }
</style>
