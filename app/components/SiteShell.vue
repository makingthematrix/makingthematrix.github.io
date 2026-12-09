<script setup>
defineProps({ reloadLinks: Boolean })

const images = import.meta.glob('../../assets/avatar_*.png', { eager: true, import: 'default', query: '?url&no-inline' })
const avatars = Object.entries(images).map(([file, url]) => ({
  width: Number(file.match(/avatar_(\d+)\.png$/)[1]), url,
})).sort((a, b) => a.width - b.width)

function avatarMedia(width) {
  return `(width < 600px) and (max-resolution: ${width / 40}dppx), (max-resolution: ${width / 50}dppx)`
}
</script>

<template>
  <div class="site">
    <header>
      <NuxtLink to="/" class="name" :external="reloadLinks">
        <picture>
          <source v-for="(avatar, i) in avatars" :key="avatar.width" :media="i < avatars.length - 1 ? avatarMedia(avatar.width) : undefined" :srcset="avatar.url">
          <img :src="avatars[0].url" width="40" height="40" alt="">
        </picture>
        makingthematrix
      </NuxtLink>
      <nav aria-label="Main">
        <NuxtLink to="/about/" :external="reloadLinks">About</NuxtLink>
        <ThemeToggle />
      </nav>
    </header>
    <main><slot /></main>
    <footer>To Be Done</footer>
  </div>
</template>

<style>
:root.light { color-scheme: light; }
:root { color-scheme: light dark; font: 110%/1.65 system-ui, sans-serif; }
body { margin: 0; }
.site { max-width: 46rem; margin: auto; padding: 0 1.25rem; }
header, nav { display: flex; flex-wrap: wrap; align-items: center; gap: 1rem; }
header { justify-content: space-between; align-items: center; padding: 1.3rem 0; border-bottom: 1px solid gray; }
.site > header > nav { margin-inline-start: auto; }
.name { display: inline-flex; align-items: center; gap: .6rem; font-weight: 700; }
.name img { display: block; width: 50px; height: 50px; }
@media (width < 600px) { .name img { width: 40px; height: 40px; } }
main { padding: 2rem 0; }
h1, h2 { font-family: Georgia, serif; line-height: 1.2; }
footer { border-top: 1px solid gray; padding: 1rem 0; font-size: .85rem; }
img { max-width: 100%; } pre { overflow-x: auto; }
</style>

<style src="./page-frame.css"></style>
