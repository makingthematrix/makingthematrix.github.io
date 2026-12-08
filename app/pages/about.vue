<script setup>
import copy from '../../content/pages/about.md'

useHead({ title: 'About' })
</script>

<template>
  <FieldGuidePage>
    <p class="overline">Makingthematrix / About</p>
    <PageIntro :copy="copy" />
  </FieldGuidePage>
</template>
