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
  admin: {
    login: typeof routes['admin.login']
    passkeyLoginChallenges: {
      store: typeof routes['admin.passkey_login_challenges.store']
    }
    sessions: {
      store: typeof routes['admin.sessions.store']
      destroy: typeof routes['admin.sessions.destroy']
    }
    setup: {
      create: typeof routes['admin.setup.create']
      challenges: {
        store: typeof routes['admin.setup.challenges.store']
      }
      store: typeof routes['admin.setup.store']
    }
    dashboard: typeof routes['admin.dashboard']
    poems: {
      index: typeof routes['admin.poems.index']
      show: typeof routes['admin.poems.show']
      destroy: typeof routes['admin.poems.destroy']
    }
    poemExpirations: {
      store: typeof routes['admin.poem_expirations.store']
    }
    passkeys: {
      index: typeof routes['admin.passkeys.index']
      store: typeof routes['admin.passkeys.store']
      update: typeof routes['admin.passkeys.update']
      destroy: typeof routes['admin.passkeys.destroy']
    }
    passkeyRegistrationChallenges: {
      store: typeof routes['admin.passkey_registration_challenges.store']
    }
  }
  poemOgImages: {
    show: typeof routes['poem_og_images.show']
  }
  health: {
    live: typeof routes['health.live']
  }
}
