<script setup>
defineProps({ reloadLinks: Boolean })
</script>

<template>
  <div class="site">
    <header>
      <NuxtLink to="/" class="name" :external="reloadLinks">makingthematrix</NuxtLink>
      <nav aria-label="Main">
        <NuxtLink to="/blog/" :external="reloadLinks">Blog</NuxtLink>
        <NuxtLink to="/about/" :external="reloadLinks">About</NuxtLink>
        <a href="/signals3/">signals3 docs</a>
      </nav>
    </header>
    <main><slot /></main>
    <footer><a href="/fxcalculator/privacyPolicy.html">Fx Calculator privacy policy</a></footer>
  </div>
</template>

<style>
:root { color-scheme: light dark; font: 110%/1.65 system-ui, sans-serif; }
body { margin: 0; }
.site { max-width: 46rem; margin: auto; padding: 0 1.25rem; }
header, nav { display: flex; flex-wrap: wrap; align-items: baseline; gap: 1rem; }
header { justify-content: space-between; padding: 1.3rem 0; border-bottom: 1px solid gray; }
.name { font-weight: 700; }
main { padding: 2rem 0; }
h1, h2 { font-family: Georgia, serif; line-height: 1.2; }
footer { border-top: 1px solid gray; padding: 1rem 0; font-size: .85rem; }
img { max-width: 100%; } pre { overflow-x: auto; }
</style>
