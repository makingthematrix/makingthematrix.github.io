<script setup>
import copy from '../../content/pages/Pozegnanie-Slonca-Ksiazka.md'

useHead({
  title: copy.meta.title,
  meta: [{ property: 'og:title', content: copy.meta.title }],
})</script>

<template>
  <FieldGuidePage :category="copy.meta.category">
    <p class="overline"><NuxtLink class="quiet" to="/">home</NuxtLink> / farewell to the sun</p>
    <h1 v-html="copy.headingHtml" />
    <template #body>
      <div v-html="copy.bodyHtml" />
    </template>
  </FieldGuidePage>
</template>
