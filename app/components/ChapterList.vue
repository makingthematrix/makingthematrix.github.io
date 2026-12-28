<script setup>
const props = defineProps({ chapters: { type: Array, required: true } })

const root = ref(null)

onMounted(() => {
  const el = root.value
  if (!el) return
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
  width: 100%;
  border: 2px solid var(--ink);
  border-radius: .6rem;
  background: var(--page);
  color: var(--ink);
}
.chapters summary {
  cursor: pointer;
  list-style: none;
  text-align: center;
  font: .78rem ui-monospace, monospace;
  padding: .45rem 2rem .45rem 1rem;
  position: relative;
}
.chapters summary::-webkit-details-marker { display: none; }
.chapters summary::after {
  content: '▾';
  position: absolute;
  right: .7rem;
  top: 50%;
  transform: translateY(-50%);
}
.chapters[open] summary::after { content: '▴'; }
.chapters nav {
  position: absolute;
  top: 100%;
  left: 50%;
  transform: translateX(-50%);
  z-index: 2;
  display: flex;
  flex-direction: column;
  width: fit-content;
  max-width: 100%;
  padding: .4rem .6rem;
  border: 2px solid var(--ink);
  border-top: none;
  border-radius: 0 0 .6rem .6rem;
  background: var(--page);
  box-shadow: 8px 8px 0 var(--rule);
}
.chapters nav a {
  color: var(--ink);
  text-decoration: none;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  padding-block: .2rem;
  padding-inline-end: .5rem;
  font: 500 1rem/1.4 var(--display-font);
}
.chapters nav a:hover { text-decoration: underline; text-underline-offset: .16em; }
@media (max-width: 680px) {
  .chapters { order: 1; }
}
</style>
