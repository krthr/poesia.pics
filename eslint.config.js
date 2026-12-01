import { configApp } from '@adonisjs/eslint-config'
import { vue } from '@adonisjs/eslint-config/vue'
import { astGrep } from '@adonisjs/eslint-ast-grep'

export default configApp(
  {
    ignores: ['ssr_build/**'],
  },
  ...astGrep('@adonisplus/flow/rules'),
  ...vue,
  {
    name: 'inertia-vue ts overrides',
    files: ['inertia/**/*.ts'],
    rules: {
      'vue/component-api-style': 'off',
    },
  },
  {
    name: 'allow shared modules in inertia',
    files: ['inertia/**/*.{ts,vue}'],
    rules: {
      '@adonisjs/no-backend-import-in-frontend': [
        'error',
        {
          allowed: ['#shared/*'],
        },
      ],
    },
  }
)
