import './css/app.css'
import { client } from '~/client'
import { createInertiaApp } from '@inertiajs/vue3'
import { TuyauProvider } from '@adonisjs/inertia/vue'
import { createApp, createSSRApp, type DefineComponent, h } from 'vue'
import { resolvePageComponent } from '@adonisjs/inertia/helpers'

const appName = import.meta.env.VITE_APP_NAME || 'poesia.pics'

createInertiaApp({
  title: (title) => {
    if (!title) {
      return appName
    }
    if (title.includes(appName) || title.includes('poesia.pics')) {
      return title
    }
    return `${title} — ${appName}`
  },
  resolve: (name) => {
    return resolvePageComponent(
      `./pages/${name}.vue`,
      import.meta.glob<DefineComponent>('./pages/**/*.vue')
    )
  },
  setup({ el, App, props, plugin }) {
    const createVueApp = el.hasAttribute('data-server-rendered') ? createSSRApp : createApp
    createVueApp({ render: () => h(TuyauProvider, { client }, { default: () => h(App, props) }) })
      .use(plugin)
      .mount(el)
  },
  progress: {
    color: '#141414',
  },
})
