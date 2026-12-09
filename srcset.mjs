export function* srcsetUrls(input) {
  while (input) {
    input = input.replace(/^[,\t\n\f\r ]+/, '')
    const token = /^[^\t\n\f\r ]+/.exec(input)?.[0]
    if (!token) return
    yield token.replace(/,+$/, '')
    input = input.slice(token.length)
    if (!token.endsWith(',')) input = input.replace(/^[^,]*/, '')
  }
}
