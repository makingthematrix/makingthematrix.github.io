<script setup>
const props = defineProps({ chapters: { type: Array, required: true } })

const root = ref(null)

const syncWidth = () => {
  const el = root.value
  if (!el || !el.isConnected) return
  const nav = el.querySelector('nav')
  if (!nav) return
  const wasOpen = el.open
  el.style.removeProperty('--entries-width')
  nav.style.left = '0'
  nav.style.right = 'auto'
  nav.style.width = 'fit-content'
  el.open = true
  const width = nav.getBoundingClientRect().width
  el.open = wasOpen
  nav.style.left = ''
  nav.style.right = ''
  nav.style.width = ''
  el.style.setProperty('--entries-width', `${width}px`)
}

watch(() => props.chapters, syncWidth, { flush: 'post' })

onMounted(() => {
  const el = root.value
  if (!el) return
  syncWidth()
  document.fonts.ready.then(syncWidth)
  window.addEventListener('resize', syncWidth)
  const onClick = event => {
    if (event.target.closest('a')) el.open = false
  }
  const onDocumentClick = event => {
    if (el.open && !el.contains(event.target)) el.open = false
  }
  const onKeydown = event => {
    if (event.key === 'Escape' && el.open) {
      el.open = false
      el.querySelector('summary')?.focus()
    }
  }
  el.addEventListener('click', onClick)
  document.addEventListener('click', onDocumentClick)
  document.addEventListener('keydown', onKeydown)
  onBeforeUnmount(() => {
    el.removeEventListener('click', onClick)
    document.removeEventListener('click', onDocumentClick)
    document.removeEventListener('keydown', onKeydown)
    window.removeEventListener('resize', syncWidth)
  })
})
</script>

<template>
  <details ref="root" class="chapters">
    <summary>CHAPTERS</summary>
    <nav aria-label="Chapters">
      <a
        v-for="chapter in props.chapters"
        :key="chapter.id"
        :href="`#${chapter.id}`"
        :style="{ paddingInlineStart: `${chapter.depth * 1.25 + 0.5}rem` }"
      >{{ chapter.label }}</a>
    </nav>
  </details>
</template>

<style scoped>
.chapters {
  position: relative;
  box-sizing: border-box;
  width: calc(var(--entries-width, 100%) + 1.2rem);
  min-width: min-content;
  max-width: 100%;
  margin: 0 auto 1rem;
  border: 1px solid var(--rule);
  border-radius: .6rem;
  background: var(--page);
  color: var(--ink);
  box-shadow: 8px 8px 0 var(--rule);
}
.chapters[open] { box-shadow: none; }
.chapters summary {
  cursor: pointer;
  list-style: none;
  text-align: center;
  font: .78rem ui-monospace, monospace;
  padding: .8rem 2rem .8rem 1.2rem;
  position: relative;
  background: var(--band);
  color: var(--on-band, #effaf3);
  border-radius: calc(.6rem - 1px) calc(.6rem - 1px) 0 0;
}
.chapters:not([open]) summary { border-radius: calc(.6rem - 1px); }
.chapters summary::-webkit-details-marker { display: none; }
.chapters summary::after {
  content: '▾';
  position: absolute;
  right: 1.2rem;
  top: 50%;
  transform: translateY(-50%);
}
.chapters[open] summary::after { content: '▴'; }
.chapters nav {
  position: absolute;
  top: 100%;
  /* inset by the corner radius minus the 1px border, so the top corners meet the rounded lower edges exactly */
  left: calc(.6rem - 1px);
  right: calc(.6rem - 1px);
  z-index: 2;
  display: flex;
  flex-direction: column;
  /* stretch: SiteShell's generic nav rule centers entries, letting long titles overflow */
  align-items: stretch;
  padding: .4rem .6rem;
  border: 1px solid var(--rule);
  border-top: none;
  border-radius: 0 0 .6rem .6rem;
  background: var(--page);
  box-shadow: 8px 8px 0 var(--rule);
}
.chapters nav a {
  color: var(--ink);
  text-decoration: none;
  overflow-wrap: anywhere;
  padding-block: .2rem;
  padding-inline-end: .5rem;
  font: 500 calc(1rem - 3pt)/1.4 var(--display-font);
}
.chapters nav a + a { border-top: 1px dashed var(--rule); }
.chapters nav a:hover { text-decoration: underline; text-underline-offset: .16em; }
@media (max-width: 680px) {
  .chapters { order: 1; }
}
</style>
