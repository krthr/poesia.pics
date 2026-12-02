/* eslint-disable prettier/prettier */
import type { routes } from './index.ts'

export interface ApiDefinition {
  drive: {
    fs: {
      serve: typeof routes['drive.fs.serve']
    }
  }
  home: typeof routes['home']
  about: typeof routes['about']
  privacy: typeof routes['privacy']
  poems: {
    store: typeof routes['poems.store']
  }
  poemOgImages: {
    show: typeof routes['poem_og_images.show']
  }
  poem: {
    show: typeof routes['poem.show']
  }
  en: {
    home: typeof routes['en.home']
    about: typeof routes['en.about']
    privacy: typeof routes['en.privacy']
    poems: {
      store: typeof routes['en.poems.store']
    }
    poem: {
      show: typeof routes['en.poem.show']
    }
  }
  health: {
    live: typeof routes['health.live']
  }
}
