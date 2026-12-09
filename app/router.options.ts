import type { RouterConfig } from '@nuxt/schema'
import { stringifyQuery } from 'vue-router'

export default {
  stringifyQuery: query => stringifyQuery(query).replace(/^\?/, '%3F'),
} satisfies RouterConfig
