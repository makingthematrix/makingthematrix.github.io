<script setup>
import copy from '../../content/pages/home.md'
</script>

<template>
  <FieldGuidePage class="home docs" data-layout="docs">
    <p class="overline">Makingthematrix / Home</p>
    <PageIntro :copy="copy" :heading="false" />
  </FieldGuidePage>
</template>

<style scoped>
.docs :deep(h1 em) { color: var(--accent); }
</style>
