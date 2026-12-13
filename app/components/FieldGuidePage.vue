<script setup>
const guideFiles = import.meta.glob('../../content/field-guide*.md', { import: 'default', eager: true })
const defaultGuide = { tags: [], entries: guideFiles['../../content/field-guide.md'] }
const specializedGuides = Object.entries(guideFiles)
  .filter(([path]) => path !== '../../content/field-guide.md')
  .map(([path, value]) => ({ ...value, path }))
const claimedTags = new Map()
for (const guide of specializedGuides) {
  const key = [...guide.tags].sort().join('\u0000')
  if (claimedTags.has(key)) throw new Error(`Field guide ${guide.path} repeats the tags of ${claimedTags.get(key)}`)
  claimedTags.set(key, guide.path)
}

const number = value => String(value).padStart(2, '0')

const props = defineProps({
  as: { type: String, default: 'section' },
  writingTo: { type: String, default: '/blog/' },
  article: { type: Boolean, default: false },
  tags: { type: Array, default: () => [] },
})

const guide = computed(() => {
  const tags = props.tags
  return specializedGuides.find(candidate =>
    candidate.tags.length === tags.length && candidate.tags.every(tag => tags.includes(tag))) ?? defaultGuide
})
const directory = computed(() => guide.value.entries.map(entry => ({
  ...entry,
  href: /^(?:https?:\/\/makingthematrix\.github\.io)?\/blog\/?$/.test(entry.href) ? props.writingTo : entry.href,
})))
const appRoute = href => href === '/' || /^\/(?:about|blog|Pozegnanie-Slonca-Ksiazka)(?:\/|$)/.test(href)
</script>

<template>
  <component :is="as" class="field-guide" :class="{ reading: !!$slots.body, article }">
    <div class="spread">
      <div class="column">
        <div class="guide-lead"><slot /></div>
        <aside class="notebook" aria-label="Site directory">
          <div class="spine">Field guide <span>01 / {{ number(guide.entries.length) }}</span></div>
          <ol class="entries" role="list">
            <li v-for="(entry, index) in directory" :key="index" class="directory">
              <span aria-hidden="true">{{ number(index + 1) }}</span>
              <strong class="label">
                <a v-if="entry.href?.startsWith('#')" :href="entry.href">{{ entry.label }}</a>
                <NuxtLink v-else-if="entry.href" :to="entry.href" :external="!appRoute(entry.href)">{{ entry.label }}</NuxtLink>
                <template v-else>{{ entry.label }}</template>
              </strong>
              <small v-html="entry.descriptionHtml" />
            </li>
          </ol>
        </aside>
        <div v-if="$slots.body" class="guide-body"><slot name="body" /></div>
      </div>
    </div>
  </component>
</template>

<style scoped>
.spread { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); align-items: center; gap: clamp(2rem, 7vw, 6rem); }
.reading .spread { grid-template-columns: minmax(0, 2fr) minmax(13rem, 1fr); grid-template-rows: auto 1fr; align-items: start; row-gap: 0; }
.column { display: contents; }
.guide-lead { min-width: 0; overflow-wrap: anywhere; }
.guide-body { max-width: 65ch; margin-top: 2rem; border-top: 1px solid var(--rule); min-width: 0; overflow-wrap: anywhere; }
.reading:not(.article) .guide-lead { grid-column: 1; grid-row: 1; }
.reading:not(.article) .notebook { grid-column: 2; grid-row: 1 / span 2; }
.reading:not(.article) .guide-body { grid-column: 1; grid-row: 2; margin-top: calc(2rem - var(--intro-size, 1rem)); }
.article .spread { display: block; }
.article .column { display: flow-root; --notebook-w: clamp(13rem, 30%, 20rem); --notebook-gap: clamp(2rem, 7vw, 6rem); }
.article .notebook { float: right; width: var(--notebook-w); margin: 2rem 0 2rem var(--notebook-gap); }
.article .guide-body { max-width: none; border-top: none; }
/* 2px: the notebook border sits outside its content-box width */
.article .guide-body :deep(img) { max-width: max(calc(100% - var(--notebook-w) - var(--notebook-gap) - 2px), 50%); }
.guide-body :deep(a) { color: var(--accent); text-underline-offset: .16em; }
.notebook { min-width: 0; background: var(--page); color: var(--ink); border: 1px solid var(--rule); border-radius: .6rem; box-shadow: 8px 8px 0 var(--rule); overflow: hidden; transform: rotate(1deg); }
.spine { background: var(--band); color: var(--on-band, #effaf3); display: flex; justify-content: space-between; padding: .8rem 1.2rem; font: .78rem ui-monospace, monospace; }
.entries { margin: 0; padding: 0; list-style: none; overflow-wrap: anywhere; }
.directory { margin: 0 1.2rem; padding: 1.2rem 0; display: grid; grid-template-columns: 2rem 1fr; align-items: baseline; }
.directory + .directory { border-top: 1px dashed var(--rule); }
.directory span { font: italic .8rem var(--display-font); }
.label { font-family: var(--display-font); font-size: 1.2rem; }
.directory :deep(a) { color: inherit; }
.directory small { grid-column: 2; }
@media (max-width: 680px) {
  .spread, .reading .spread { grid-template-columns: minmax(0, 1fr); row-gap: 0; }
  .reading:not(.article) .guide-lead, .reading:not(.article) .notebook, .reading:not(.article) .guide-body { grid-column: auto; grid-row: auto; }
  .reading:not(.article) .notebook { order: 1; }
  .reading:not(.article) .guide-body { order: 2; }
  .notebook { order: 10; transform: none; margin-top: clamp(2rem, 7vw, 6rem); }
  .article .spread { display: grid; }
  .article .column { display: contents; }
  .article .notebook { float: none; width: auto; margin: clamp(2rem, 7vw, 6rem) 0 0; }
  .article .guide-body :deep(img) { max-width: 100%; }
}
</style>
