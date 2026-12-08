<script setup>
defineProps({ copy: { type: Object, required: true } })
</script>

<template>
  <h1 v-html="copy.headingHtml" />
  <p class="intro" v-html="copy.introHtml" />
</template>
