<script setup>
import copy from '../../content/pages/about.md'

useHead({
  title: copy.meta.title,
  meta: [{ property: 'og:title', content: copy.meta.title }],
})</script>

<template>
  <FieldGuidePage :category="copy.meta.category">
    <p class="overline"><NuxtLink class="quiet" to="/">home</NuxtLink> / about</p>
    <PageIntro :copy="copy" />
  </FieldGuidePage>
</template>
