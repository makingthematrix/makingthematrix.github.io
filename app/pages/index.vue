<script setup>
import HomeLayout from '#home-layout'
import copy from '../content/pages/home.md'
import '../home/home.css'

useHead({
  title: copy.meta.title,
  meta: [{ property: 'og:title', content: copy.meta.title }],
})</script>

<template>
  <HomeLayout />
</template>
