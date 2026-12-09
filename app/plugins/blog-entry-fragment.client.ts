export default defineNuxtPlugin(() => {
  const router = useRouter()
  const entry = router.currentRoute.value
  const hash = window.location.hash
  if (!/^\/blog\/?$/.test(entry.path) || !hash.includes('%')) return

  const normalized = router.resolve({ path: entry.path, query: entry.query, hash: entry.hash })
  const fullPath = normalized.fullPath.split('#', 1)[0] + hash
  if (normalized.fullPath === fullPath) return

  const stop = router.beforeResolve(to => {
    if (to.fullPath === normalized.fullPath) {
      Object.assign(to, { fullPath, href: router.options.history.createHref(fullPath) })
      stop()
    }
  })
  onNuxtReady(stop)
})
