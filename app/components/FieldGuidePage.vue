<script setup>
import entries from '../../content/field-guide.md'

const number = value => String(value).padStart(2, '0')

const props = defineProps({
  as: { type: String, default: 'section' },
  writingTo: { type: String, default: '/blog/' },
  article: { type: Boolean, default: false },
})

const directory = computed(() => entries.map(entry => ({
  ...entry,
  href: /^(?:https?:\/\/makingthematrix\.github\.io)?\/blog\/?$/.test(entry.href) ? props.writingTo : entry.href,
})))
const appRoute = href => href === '/' || /^\/(?:about|blog)(?:\/|$)/.test(href)
</script>

<template>
  <component :is="as" class="field-guide" :class="{ reading: !!$slots.body, article }">
    <div class="spread">
      <div class="column">
        <div class="guide-lead"><slot /></div>
        <div v-if="$slots.body" class="guide-body"><slot name="body" /></div>
      </div>
      <aside class="notebook" aria-label="Site directory">
        <div class="spine">Field guide <span>01 / {{ number(entries.length) }}</span></div>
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
    </div>
  </component>
</template>

<style scoped>
.spread { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); align-items: center; gap: clamp(2rem, 7vw, 6rem); }
.reading .spread { grid-template-columns: minmax(0, 2fr) minmax(13rem, 1fr); align-items: start; }
.column { min-width: 0; overflow-wrap: anywhere; }
.article .column { display: contents; }
.article .guide-lead { grid-column: 1 / -1; min-width: 0; overflow-wrap: anywhere; }
.article .guide-body { grid-column: 1; min-width: 0; overflow-wrap: anywhere; }
.article .notebook { grid-column: 2; grid-row: 2; align-self: start; margin-top: 2rem; }
.guide-body { max-width: 65ch; margin-top: 2rem; border-top: 1px solid var(--rule); }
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
  .spread, .reading .spread { grid-template-columns: minmax(0, 1fr); }
  .article .column { display: block; }
  .article .notebook { grid-column: auto; grid-row: auto; margin-top: 0; }
  .notebook { transform: none; }
}
</style>
