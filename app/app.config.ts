export default defineAppConfig({
  ui: {
    prose: {
      pre: {
        slots: {
          root: 'code-block',
          header: 'code-block__header',
          filename: 'code-block__filename',
          icon: 'code-block__icon',
          copy: 'code-block__copy',
          base: 'code-block__pre',
        },
      },
    },
  },
})
