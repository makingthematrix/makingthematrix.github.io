<template>
  <section class="home docus" data-layout="docus">
    <p class="overline">makingthematrix / Handbook</p>
    <h1>A reader’s guide.</h1>
    <p class="intro">I’m makingthematrix. This is a personal collection of Scala writing and the reference for my library, signals3.</p>
    <div class="chapters">
      <div><small>I.</small><NuxtLink to="/blog/">The articles</NuxtLink><p>Browse published notes on Scala.</p></div>
      <div><small>II.</small><a href="/signals3/">The reference</a><p>Look up the signals3 API.</p></div>
      <div><small>III.</small><NuxtLink to="/about/">The author</NuxtLink><p>A short introduction.</p></div>
    </div>
  </section>
</template>

<style scoped>
.docus{text-align:center}.chapters a{font-family:var(--display-font);font-weight:var(--display-weight)}.docus .intro{margin-inline:auto}.chapters{display:grid;grid-template-columns:repeat(3,1fr);text-align:left;margin-top:2rem;border-block:1px solid var(--rule)}.chapters div{padding:1rem}.chapters div+div{border-inline-start:1px solid var(--rule)}.chapters a,.chapters small{display:block;color:inherit}.chapters a{font-size:1.45rem}.chapters small{color:var(--detail-ink,#755130);font:italic 1.25rem var(--display-font)}.chapters p{margin:.4rem 0;font-size:.88rem}@media(max-width:610px){.chapters{grid-template-columns:1fr}.chapters div+div{border-inline-start:0;border-top:1px solid var(--rule)}}
</style>
