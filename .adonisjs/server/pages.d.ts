import '@adonisjs/inertia/types'

import type { VNodeProps, AllowedComponentProps, ComponentInstance } from 'vue'

type ExtractProps<T> = Omit<
  ComponentInstance<T>['$props'],
  keyof VNodeProps | keyof AllowedComponentProps
>

declare module '@adonisjs/inertia/types' {
  export interface InertiaPages {
    'about': ExtractProps<(typeof import('../../inertia/pages/about.vue'))['default']>
    'error': ExtractProps<(typeof import('../../inertia/pages/error.vue'))['default']>
    'home': ExtractProps<(typeof import('../../inertia/pages/home.vue'))['default']>
    'poem': ExtractProps<(typeof import('../../inertia/pages/poem.vue'))['default']>
    'privacy': ExtractProps<(typeof import('../../inertia/pages/privacy.vue'))['default']>
  }
}
