import type { RouterConfig } from '@nuxt/schema'
import { parseQuery, stringifyQuery } from 'vue-router'

export default {
  parseQuery: search => parseQuery(search.replace(/^\?/, '%3F')),
  stringifyQuery: query => stringifyQuery(query).replace(/^\?/, '%3F'),
} satisfies RouterConfig
