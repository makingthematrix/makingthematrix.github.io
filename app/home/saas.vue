<template>
  <section class="home saas" data-layout="saas">
    <p class="overline">makingthematrix / Writing &amp; projects</p>
    <h1>Learn Scala.<br><em>Build with signals.</em></h1>
    <p class="intro">I’m makingthematrix. I write about learning Scala and maintain the signals3 library.</p>
    <div class="tiles">
      <NuxtLink to="/blog/"><small>01 / Writing</small><strong>The blog →</strong><span>Ideas and resources for learning Scala.</span></NuxtLink>
      <a href="/signals3/"><small>02 / Reference</small><strong>signals3 →</strong><span>Explore the library’s API documentation.</span></a>
    </div>
  </section>
</template>

<style scoped>
.saas h1{letter-spacing:-.06em}.saas em{color:var(--accent)}.tiles{display:grid;grid-template-columns:1fr 1fr;gap:1rem;margin-top:1.6rem}.tiles a{display:grid;gap:.25rem;border:1px solid var(--rule,#a8acd5);background:var(--tile,#dae4ff);color:var(--tile-ink,#1b2752);padding:1.15rem;border-radius:.8rem;text-decoration:none}.tiles a:nth-child(2){background:var(--tile,#e7def6)}.tiles a:hover strong{text-decoration:underline}.tiles strong{font-size:1.55rem}.tiles small{font:700 .75rem ui-monospace,monospace;text-transform:uppercase}.tiles span{font-size:.92rem}@media(max-width:570px){.tiles{grid-template-columns:1fr}}
</style>
