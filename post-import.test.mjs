import assert from 'node:assert/strict'
import test from 'node:test'
import { planArticle, postAddress } from './wordpress-article.mjs'

const blog = 'https://makingthematrix.wordpress.com'
const url = `${blog}/2020/12/08/functions-part-1/`
const upload = `${blog}/wp-content/uploads/2020/12/map.png`
const video = 'https://youtu.be/example'
const externalImage = 'https://example.org/screenshot?original=1'
const page = body => `<header>Site header</header><article><h1 class="entry-title">Functions #1:&nbsp;Intro</h1><div class="entry-content">${body}</div></article><footer>Comments</footer>`
const example = page(`<ul><li><a class="wp-block-social-link-anchor" href="${video}"><svg><path/></svg><span>YouTube</span></a></li></ul>
<p>Keep <em>this</em> first.<br>New line</p><div id="atatags-123"><script>Ad</script></div>
<h4>Example</h4><pre><code>val answer = 42</code></pre>
<figure><a href="${upload}"><img src="${upload}?w=300" data-orig-file="${upload}" alt="Map"></a><figcaption>A caption</figcaption></figure>
<p><img src="${externalImage}"></p><p>Closing invitation.</p><div id="jp-post-flair">Share this post</div>`)

test('plans one dated draft from authored blocks, preserving references and mid-article content', () => {
  const p = planArticle(url, example)
  assert.equal(p.title, 'Functions #1: Intro')
  assert.equal(p.name, '2020-12-08-Functions-Part-1.md')
  assert.equal(p.route, '/blog/functions-part-1/')
  assert.match(p.first, /YouTube/); assert.match(p.last, /Closing invitation/)
  const path = 'assets/posts/functions-part-1/map.png'
  assert.deepEqual(p.media, [{ url: upload, path }]); assert.deepEqual(p.external, [video, externalImage])
  assert.ok(p.markdown.includes(`[![Map](/${path})](/${path})`))
  assert.match(p.markdown, /Keep \*this\* first\.\\\nNew line/)
  assert.match(p.markdown, /## Example/); assert.match(p.markdown, /```\nval answer = 42\n```/)
  assert.match(p.markdown, /A caption/); assert.doesNotMatch(p.markdown, /Site header|Comments|Share this post|atatags|\bAd\b/)
  assert.deepEqual(p.blockers, []); assert.match(p.warnings.join('\n'), /alt text/)
})

test('recognizes owned CDN images and linked-only attachments, disambiguates names', () => {
  const p = planArticle(url, page(`<img src="https://i0.wp.com/makingthematrix.wordpress.com/wp-content/uploads/2020/12/map.png?w=200"><a href="/wp-content/uploads/2011/03/Map.png">Other</a><a href="https://makingthematrix.files.wordpress.com/2020/12/notes.pdf#page=3">Notes</a>`))
  assert.deepEqual(p.media.map(m => m.path.split('/').pop()), ['map.png', 'Map-2.png', 'notes.pdf'])
  assert.match(p.markdown, /notes\.pdf#page=3/)
})

test('requires an unambiguous page and flags unsupported content rather than silently dropping it', () => {
  for (const input of [url.replace('wordpress.com', 'example.com'), url.replace('12/08','02/30'), url.replace('functions-part-1', 'index')]) assert.throws(() => postAddress(input))
  for (const html of ['no article', example + example]) assert.throws(() => planArticle(url, html), /Expected one article/)
  const p = planArticle(url, page('<p>Text</p><iframe src="https://www.youtube.com/embed/example"></iframe><a href="javascript:void(0)">Bad</a>'))
  assert.match(p.blockers.join('\n'), /iframe/); assert.match(p.blockers.join('\n'), /protocol/)
})
