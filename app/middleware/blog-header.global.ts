import variants from '../../content/blog-variants.json?parsed'
import homeCopy from '../../content/pages/home.md'
import aboutCopy from '../../content/pages/about.md'
import bookCopy from '../../content/pages/Pozegnanie-Slonca-Ksiazka.md'

const headerFor = (category: string | undefined) => {
  const variant = variants.find(entry => entry.category === category)
  return variant
    ? { name: variant.name, avatar: variant.avatar, href: variant.href, description: variant.previewDescription }
    : null
}
const pages = new Map<string, string | undefined>([
  ['/', homeCopy.meta.category],
  ['/about', aboutCopy.meta.category],
  ['/Pozegnanie-Slonca-Ksiazka', bookCopy.meta.category],
])

export default defineNuxtRouteMiddleware(async (to) => {
  const header = useState('blog-header', () => null)
  const path = to.path.replace(/\/+$/, '') || '/'
  if (pages.has(path)) {
    header.value = headerFor(pages.get(path))
    return
  }
  if (!/^\/blog\/[^/]+\/?$/.test(to.path)) {
    header.value = null
    return
  }
  const { data: post } = await useAsyncData(`post:${to.path}`, () =>
    queryCollection('posts').path(to.path.replace(/\/$/, '')).first())
  header.value = headerFor(post.value?.meta?.category)
})
