<script setup>
import copy from '../../content/pages/Pozegnanie-Slonca-Ksiazka.md'

useHead({ title: 'Pozegnanie Słońca (książka)' })
</script>

<template>
  <FieldGuidePage>
    <p class="overline"><NuxtLink class="quiet" to="/">home</NuxtLink> / pozegnanie-slonca-ksiazka</p>
    <h1 v-html="copy.headingHtml" />
    <template #body>
      <div v-html="copy.bodyHtml" />
    </template>
  </FieldGuidePage>
</template>
