import { postRoute } from './post-inputs.mjs'

const blogs = new Map([
  { name: 'makingthematrix', host: 'makingthematrix.wordpress.com', filesHost: 'makingthematrix.files.wordpress.com' },
  { name: 'zabierzswegolwa', host: 'zabierzswegolwa.wordpress.com', filesHost: 'zabierzswegolwa.files.wordpress.com' },
  { name: 'farewelltothesun', host: 'farewelltothesun.blog' },
].map(({ name, host, filesHost }) => {
  const origin = `https://${host}`
  function originalUpload(input, { allowProxy = true } = {}) {
    let url = new URL(input)
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.port) return null
    if (/^i[012]\.wp\.com$/.test(url.hostname)) {
      const [, target, path] = /^\/([^/]+)(\/.*)$/.exec(url.pathname) ?? []
      if (!allowProxy || (target?.toLowerCase() !== host && target?.toLowerCase() !== filesHost)) return null
      url = new URL(`https://${target}${path}`)
    }
    const ownUpload = url.hostname === host && url.pathname.startsWith('/wp-content/uploads/')
    const filesUpload = filesHost && url.hostname === filesHost && /^\/\d{4}\/\d{2}\//.test(url.pathname)
    if (!ownUpload && !filesUpload) return null
    return `https://${url.hostname}${url.pathname}`
  }
  const uploadKey = direct => {
    if (direct === undefined || direct === null) return direct
    const canonical = filesHost ? direct.replace(`https://${filesHost}/`, `${origin}/wp-content/uploads/`) : direct
    return canonical.replace(/%[0-9a-f]{2}/gi, escape => escape.toUpperCase())
  }
  return [origin, { name, origin, originalUpload, uploadKey }]
}))

export function sourceBlog(input) {
  const url = new URL(input), blog = blogs.get(url.origin)
  if (!blog || url.username || url.password || url.protocol !== 'https:') throw new Error('Expected an HTTPS permalink from makingthematrix.wordpress.com, zabierzswegolwa.wordpress.com, or farewelltothesun.blog.')
  return blog
}

export function postAddress(input) {
  const { origin } = sourceBlog(input)
  const match = /^\/(\d{4})\/(\d{2})\/(\d{2})\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/.exec(new URL(input).pathname)
  if (!match) throw new Error(`Expected ${origin}/YYYY/MM/DD/article-slug/`)
  const [, year, month, day, slug] = match
  const date = `${year}-${month}-${day}`
  const parsed = new Date(`${date}T00:00:00Z`)
  if (!Number.isFinite(+parsed) || !parsed.toISOString().startsWith(date + 'T')) throw new Error(`Invalid article date: ${date}`)
  const name = `${date}-${slug.replace(/(^|-)[a-z]/g, word => word.toUpperCase())}.md`
  if (name.length > 255) throw new Error('Article filename is too long.')
  return { url: `${origin}/${year}/${month}/${day}/${slug}/`, slug, name, route: postRoute(slug, name) }
}
