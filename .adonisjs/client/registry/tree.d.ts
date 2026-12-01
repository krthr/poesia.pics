/* eslint-disable prettier/prettier */
import type { routes } from './index.ts'

export interface ApiDefinition {
  drive: {
    fs: {
      serve: typeof routes['drive.fs.serve']
    }
  }
  home: typeof routes['home']
  poems: {
    store: typeof routes['poems.store']
  }
  poem: {
    show: typeof routes['poem.show']
  }
  en: {
    home: typeof routes['en.home']
    poems: {
      store: typeof routes['en.poems.store']
    }
    poem: {
      show: typeof routes['en.poem.show']
    }
  }
  sitemap: typeof routes['sitemap']
  health: {
    live: typeof routes['health.live']
  }
}
