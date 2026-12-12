<script setup>
defineProps({ copy: { type: Object, required: true }, heading: { type: Boolean, default: true } })
</script>

<template>
  <h1 v-if="heading" v-html="copy.headingHtml" />
  <p class="intro" v-html="copy.introHtml" />
</template>
