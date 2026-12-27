<script setup>
import { decompressTree } from '@nuxt/content/runtime'
import { wrapContentImages } from '../utils/content-images.mjs'

const props = defineProps({ value: { type: Object, required: true } })

const body = computed(() => {
  const raw = props.value.body
  if (!raw) return raw
  const tree = raw.type === 'minimark' || raw.type === 'minimal' ? decompressTree(raw) : raw
  return wrapContentImages(tree)
})
</script>

<template>
  <ContentRenderer :value="{ ...props.value, body }" />
</template>
