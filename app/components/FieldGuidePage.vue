<script setup>
defineProps({
  as: { type: String, default: 'section' },
  writingTo: { type: String, default: '/blog/' },
})
</script>

<template>
  <component :is="as" class="field-guide" :class="{ reading: !!$slots.body }">
    <div class="spread">
      <div class="column">
        <div class="guide-lead"><slot /></div>
        <div v-if="$slots.body" class="guide-body"><slot name="body" /></div>
      </div>
      <aside class="notebook" aria-label="Site directory">
        <div class="spine">Field guide <span>01 / 02</span></div>
        <div class="directory"><span>01</span><NuxtLink :to="writingTo">Writing</NuxtLink><small>Notes for Scala learners.</small></div>
        <div class="directory"><span>02</span><a href="/signals3/">signals3 docs</a><small>Types, methods, and signatures.</small></div>
      </aside>
    </div>
  </component>
</template>

<style scoped>
.spread { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); align-items: center; gap: clamp(2rem, 7vw, 6rem); }
.reading .spread { grid-template-columns: minmax(0, 2fr) minmax(13rem, 1fr); align-items: start; }
.column { min-width: 0; overflow-wrap: anywhere; }
.guide-body { max-width: 65ch; margin-top: 2rem; border-top: 1px solid var(--rule); }
.guide-body :deep(a) { color: var(--accent); text-underline-offset: .16em; }
.notebook { min-width: 0; background: var(--page); color: var(--ink); border: 1px solid var(--rule); border-radius: .6rem; box-shadow: 8px 8px 0 var(--rule); overflow: hidden; transform: rotate(1deg); }
.spine { background: var(--band); color: var(--on-band, #effaf3); display: flex; justify-content: space-between; padding: .8rem 1.2rem; font: .78rem ui-monospace, monospace; }
.directory { margin: 0 1.2rem; padding: 1.2rem 0; display: grid; grid-template-columns: 2rem 1fr; align-items: baseline; }
.directory + .directory { border-top: 1px dashed var(--rule); }
.directory span { font: italic .8rem var(--display-font); }
.directory a { font-family: var(--display-font); font-size: 1.2rem; font-weight: var(--display-weight); color: inherit; }
.directory small { grid-column: 2; }
@media (max-width: 680px) {
  .spread, .reading .spread { grid-template-columns: minmax(0, 1fr); }
  .notebook { transform: none; }
}
</style>
