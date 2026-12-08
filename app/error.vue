<script setup>
const props = defineProps({ error: Object })
const title = computed(() => props.error?.status === 404 ? 'Page not found' : 'Something went wrong')
useHead(() => ({ title: title.value }))
</script>

<template>
  <SiteShell reload-links>
    <h1>{{ title }}</h1>
    <p><a href="/">Return to the homepage</a></p>
  </SiteShell>
</template>
