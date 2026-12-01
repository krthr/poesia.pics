/* eslint-disable prettier/prettier */
import type { routes } from './index.ts'

export interface ApiDefinition {
  drive: {
    fs: {
      serve: typeof routes['drive.fs.serve']
    }
  }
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
  healthChecks: {
    live: typeof routes['health_checks.live']
    ready: typeof routes['health_checks.ready']
  }
}
