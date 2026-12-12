<script setup>
import copy from '../../content/pages/about.md'

useHead({ title: 'About' })
</script>

<template>
  <FieldGuidePage>
    <p class="overline"><NuxtLink class="quiet" to="/">home</NuxtLink> / about</p>
    <PageIntro :copy="copy" />
  </FieldGuidePage>
</template>
