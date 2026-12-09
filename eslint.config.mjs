import eslint from '@eslint/js'
import eslintPluginAstro from 'eslint-plugin-astro'
import betterTailwindcss from 'eslint-plugin-better-tailwindcss'
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended'
import simpleImportSort from 'eslint-plugin-simple-import-sort'
import unusedImports from 'eslint-plugin-unused-imports'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  {
    ignores: ['**/public', '**/dist', '**/dist/*', '**/tests/*', 'coverage', '.astro/*', 'node_modules/*'],
  },
  eslint.configs.recommended,
  tseslint.configs.recommended,
  eslintPluginPrettierRecommended,
  eslintPluginAstro.configs.recommended,
  {
    files: ['**/*.{mjs,cjs,js,ts,astro}'],
    languageOptions: { ecmaVersion: 'latest', globals: globals.browser },
    plugins: {
      'better-tailwindcss': betterTailwindcss,
      'simple-import-sort': simpleImportSort,
      'unused-imports': unusedImports,
    },
    settings: {
      'better-tailwindcss': {
        entryPoint: 'src/styles/global.css',
        detectComponentClasses: true,
      },
    },
    rules: {
      ...betterTailwindcss.configs.recommended.rules,
      // Prettier + prettier-plugin-tailwindcss already handle wrapping and class order
      'better-tailwindcss/enforce-consistent-line-wrapping': 'off',
      'better-tailwindcss/enforce-consistent-class-order': 'off',
      'better-tailwindcss/enforce-canonical-classes': ['warn', { rootFontSize: 16 }],
      'better-tailwindcss/no-unknown-classes': [
        'error',
        {
          ignore: ['visually-hidden', 'skip-link'],
        },
      ],
      'no-unused-vars': 'off', // Disable the base rule, redundant with unused-imports plugin
      '@typescript-eslint/no-unused-vars': 'off', // Disable the base rule, redundant with unused-imports plugin
      'unused-imports/no-unused-imports': 'error',
      'unused-imports/no-unused-vars': [
        'warn',
        {
          vars: 'all',
          varsIgnorePattern: '^_',
          args: 'after-used',
          argsIgnorePattern: '^_',
        },
      ],
      'simple-import-sort/imports': 'error',
      'simple-import-sort/exports': 'error',
    },
  },
)
