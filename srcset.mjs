function* candidates(input) {
  while (input) {
    input = input.replace(/^[,\t\n\f\r ]+/, '')
    const token = /^[^\t\n\f\r ]+/.exec(input)?.[0]
    if (!token) return
    input = input.slice(token.length)
    const tail = token.endsWith(',') ? '' : /^[^,]*/.exec(input)[0]
    yield { url: token.replace(/,+$/, ''), descriptor: tail.replace(/^[\t\n\f\r ]+|[\t\n\f\r ]+$/g, '') }
    input = input.slice(tail.length)
  }
}

export function* srcsetUrls(input) {
  for (const { url } of candidates(input)) yield url
}

export function* checkedSrcsetUrls(input) {
  const seen = new Set()
  let kind
  for (const { url, descriptor } of candidates(input)) {
    const d = descriptor || '1x', unit = d.at(-1), value = Number(d.slice(0, -1))
    const valid = unit === 'w' ? /^\d+w$/.test(d) && value > 0 : /^(?:\d+|\d*\.\d+)(?:e[+-]?\d+)?x$/i.test(d) && unit === 'x'
    if (!url || !valid || !Number.isFinite(value) || (kind && kind !== unit) || seen.has(value)) throw new Error(`Review invalid or conflicting srcset descriptor: ${d}`)
    kind = unit; seen.add(value); yield url
  }
}
