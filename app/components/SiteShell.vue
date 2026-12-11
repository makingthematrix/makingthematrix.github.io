<script setup>
import variants from '../../content/blog-variants.json?parsed'

defineProps({ reloadLinks: Boolean })

function avatarMedia(width) {
  return `(width < 600px) and (max-resolution: ${width / 40}dppx), (max-resolution: ${width / 50}dppx)`
}

const defaultVariant = variants.find(variant => variant.default)
const siteOrigin = 'https://makingthematrix.github.io'
const route = useRoute()
const header = useState('blog-header', () => null)
const headerAvatar = computed(() => {
  const avatar = header.value?.avatar ?? defaultVariant.avatar
  return { kind: avatar.kind, images: avatar.files.map(({ width, file }) => ({ width, url: `/avatars/${file}` })) }
})
const headerName = computed(() => header.value?.name ?? defaultVariant.name)
const headerDescription = computed(() => header.value?.description ?? defaultVariant.previewDescription)
const headerHome = computed(() => header.value?.href ?? defaultVariant.href)
const iconTypes = { jpg: 'image/jpeg', png: 'image/png' }
const mediaType = url => iconTypes[url.slice(url.lastIndexOf('.') + 1)]
const headerIcon = computed(() => {
  const href = headerAvatar.value.images[0].url
  return { href, type: mediaType(href) }
})
const socialImage = computed(() => {
  const images = headerAvatar.value.images
  const largest = images[images.length - 1]
  const meta = [
    { property: 'og:image', content: `${siteOrigin}${largest.url}` },
    { property: 'og:image:type', content: mediaType(largest.url) },
  ]
  return headerAvatar.value.kind === 'set'
    ? [...meta, { property: 'og:image:width', content: String(largest.width) }, { property: 'og:image:height', content: String(largest.width) }]
    : meta
})
useHead(() => ({
  link: [{ rel: 'icon', type: headerIcon.value.type, href: headerIcon.value.href }],
  meta: [
    { property: 'og:title', content: headerName.value },
    { property: 'og:description', content: headerDescription.value },
    ...socialImage.value,
    { property: 'og:url', content: `${siteOrigin}${route.path === '/' || route.path.endsWith('/') || route.path.endsWith('.html') ? route.path : `${route.path}/`}` },
    { property: 'og:type', content: 'website' },
    { property: 'og:site_name', content: defaultVariant.name },
    { name: 'twitter:card', content: 'summary' },
  ],
}))
</script>

<template>
  <div class="site">
    <header>
      <NuxtLink :to="headerHome" class="name" :external="reloadLinks">
        <picture v-if="headerAvatar.kind === 'set'">
          <source v-for="(avatar, i) in headerAvatar.images" :key="avatar.width" :media="i < headerAvatar.images.length - 1 ? avatarMedia(avatar.width) : undefined" :srcset="avatar.url">
          <img :src="headerAvatar.images[0].url" width="40" height="40" alt="">
        </picture>
        <img v-else :src="headerAvatar.images[0].url" width="40" height="40" alt="">
        {{ headerName }}
      </NuxtLink>
      <nav aria-label="Main">
        <ThemeToggle />
      </nav>
    </header>
    <main><slot /></main>
    <footer><NuxtLink to="/" :external="reloadLinks">Home</NuxtLink><NuxtLink to="/about/" :external="reloadLinks">About</NuxtLink><a class="license" href="https://github.com/makingthematrix/makingthematrix.github.io/blob/master/LICENSE">The MIT License (MIT)</a><a class="github" href="https://github.com/makingthematrix/makingthematrix.github.io" aria-label="This site on GitHub"><svg aria-hidden="true" viewBox="0 0 16 16"><path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z"/></svg></a></footer>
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
footer { border-top: 1px solid gray; padding: 1rem 0; font-size: .85rem; display: flex; gap: 1rem; }
footer .license { margin-inline-start: auto; }
footer .github { align-self: center; }
footer .github svg { display: block; width: 1.1em; height: 1.1em; }
img { max-width: 100%; } pre { overflow-x: auto; }
</style>

<style src="./page-frame.css"></style>
