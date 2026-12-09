<script setup>
import { readTheme, saveTheme, themeKey } from '../theme'

const ready = ref(false)
const preference = ref(null)
const systemDark = ref(false)
const error = useError()
const dark = computed(() => preference.value === 'dark' || (preference.value === null && !!error.value && systemDark.value))
let scheme

function apply(theme) {
  preference.value = theme
  const classes = document.documentElement.classList
  classes.toggle('dark', theme === 'dark')
  classes.toggle('light', theme === 'light')
}

function updateSystemScheme() {
  systemDark.value = scheme.matches
}

function toggle() {
  const theme = dark.value ? 'light' : 'dark'
  apply(theme)
  saveTheme(theme)
}

function sync(event) {
  if (event.key === themeKey || event.key === null) apply(readTheme())
}

function restorePage(event) {
  if (event.persisted) {
    updateSystemScheme()
    apply(readTheme())
  }
}

onMounted(() => {
  scheme = window.matchMedia('(prefers-color-scheme: dark)')
  updateSystemScheme()
  scheme.addEventListener('change', updateSystemScheme)
  apply(readTheme())
  window.addEventListener('storage', sync)
  window.addEventListener('pageshow', restorePage)
  ready.value = true
})
onBeforeUnmount(() => {
  scheme?.removeEventListener('change', updateSystemScheme)
  window.removeEventListener('storage', sync)
  window.removeEventListener('pageshow', restorePage)
})
</script>

<template>
  <button type="button" class="theme-toggle" aria-label="Dark theme" :aria-pressed="dark"
    :disabled="!ready" :title="dark ? 'Switch to light theme' : 'Switch to dark theme'" @click="toggle">
    <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
      <path v-if="dark" d="M20.6 14.4A8.8 8.8 0 0 1 9.6 3.4a9 9 0 1 0 11 11Z" />
      <g v-else><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" /></g>
    </svg>
  </button>
</template>

<style scoped>
.theme-toggle { display: grid; place-items: center; box-sizing: border-box; width: 44px; height: 44px; padding: 0; border: 1px solid color-mix(in srgb, currentColor 55%, transparent); border-radius: 50%; background: transparent; color: inherit; cursor: pointer; }
.theme-toggle:disabled { visibility: hidden; }
.theme-toggle:hover { border-color: currentColor; background: color-mix(in srgb, currentColor 12%, transparent); }
.theme-toggle:focus-visible { outline: 3px solid currentColor; outline-offset: 3px; }
</style>
