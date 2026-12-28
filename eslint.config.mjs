import js from '@eslint/js'
import { defineConfig, globalIgnores } from 'eslint/config'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default defineConfig(
  globalIgnores(['**/.*/', 'dist/', 'signals3/', 'fxcalculator/', 'Wire Android Archive/']),
  {
    files: ['**/*.{js,mjs,cjs,ts,mts,cts}'],
    extends: [js.configs.recommended, tseslint.configs.recommended],
    languageOptions: { globals: globals.nodeBuiltin },
  },
  {
    files: ['visual-check.mjs', 'layout.test.mjs'],
    languageOptions: { globals: { document: 'readonly', window: 'readonly' } },
  },
)
