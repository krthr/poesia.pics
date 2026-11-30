/* eslint-disable prettier/prettier */
import type { routes } from './index.ts'

export interface ApiDefinition {
  home: typeof routes['home']
  poem: {
    sample: typeof routes['poem.sample']
    show: typeof routes['poem.show']
  }
  en: {
    home: typeof routes['en.home']
    poem: {
      sample: typeof routes['en.poem.sample']
      show: typeof routes['en.poem.show']
    }
  }
  newAccount: {
    create: typeof routes['new_account.create']
    store: typeof routes['new_account.store']
  }
  session: {
    create: typeof routes['session.create']
    store: typeof routes['session.store']
    destroy: typeof routes['session.destroy']
  }
  dashboard: typeof routes['dashboard']
  healthChecks: {
    live: typeof routes['health_checks.live']
    ready: typeof routes['health_checks.ready']
  }
}
