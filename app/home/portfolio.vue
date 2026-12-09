<template>
  <section class="home portfolio" data-layout="portfolio">
    <p class="overline"><span class="monogram" aria-hidden="true">m.</span> Personal notebook</p>
    <h1>Hello, I’m<br><em>makingthematrix.</em></h1>
    <p class="intro">I write about Scala and maintain the signals3 library. This is where I keep my articles and project documentation.</p>
    <div class="entries">
      <div><span>Writing</span><NuxtLink to="/blog/">Read my blog ↗</NuxtLink></div>
      <div><span>Project</span><a href="/signals3/">signals3 reference ↗</a></div>
    </div>
  </section>
</template>

<style scoped>
.portfolio{max-width:49rem}.portfolio h1{font-family:Georgia,serif;font-weight:500}.portfolio em{color:var(--accent)}.monogram{display:inline-grid;place-items:center;width:2.6rem;height:2.6rem;margin-right:.7rem;border-radius:50%;background:var(--tile,#78363e);color:var(--tile-ink,#fff1de);font:italic bold 1.6rem Georgia,serif;text-transform:none;letter-spacing:-.1em}.entries{display:grid;grid-template-columns:1fr 1fr;gap:1.5rem;margin-top:2rem}.entries div{border-top:2px solid var(--rule,#98575a);padding:.7rem 0}.entries span,.entries a{display:block}.entries span{font-size:.82rem}.entries a{color:inherit;font-family:Georgia,serif;font-size:1.4rem}@media(max-width:560px){.entries{grid-template-columns:1fr;gap:.5rem}.portfolio h1{font-size:clamp(1.8rem,7.8vw,3rem)}}
</style>
