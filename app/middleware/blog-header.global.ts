import variants from '../../content/blog-variants.json?parsed'

export default defineNuxtRouteMiddleware(async (to) => {
  const header = useState('blog-header', () => null)
  if (!/^\/blog\/[^/]+\/?$/.test(to.path)) {
    header.value = null
    return
  }
  const { data: post } = await useAsyncData(`post:${to.path}`, () =>
    queryCollection('posts').path(to.path.replace(/\/$/, '')).first())
  const tags = post.value?.meta?.tags ?? []
  const variant = variants.find(entry =>
    !entry.default && entry.tags.length === tags.length && entry.tags.every(name => tags.includes(name)))
  header.value = variant
    ? { name: variant.name, avatar: variant.avatar, href: variant.href, description: variant.previewDescription }
    : null
})
