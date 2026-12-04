/* eslint-disable prettier/prettier */
import type { AdonisEndpoint } from '@tuyau/core/types'
import type { Registry } from './schema.d.ts'
import type { ApiDefinition } from './tree.d.ts'

export type { Route, Path } from './schema.d.ts'

const placeholder: any = {}

const routes = {
  'drive.fs.serve': {
    methods: ["GET","HEAD"],
    pattern: '/uploads/*',
    tokens: [[0,"uploads"],[2,"*"]],
    types: placeholder as Registry['drive.fs.serve']['types'],
  },
  'home': {
    methods: ["GET","HEAD"],
    pattern: '/',
    tokens: [[0,"/"]],
    types: placeholder as Registry['home']['types'],
  },
  'about': {
    methods: ["GET","HEAD"],
    pattern: '/acerca',
    tokens: [[0,"acerca"]],
    types: placeholder as Registry['about']['types'],
  },
  'privacy': {
    methods: ["GET","HEAD"],
    pattern: '/privacidad',
    tokens: [[0,"privacidad"]],
    types: placeholder as Registry['privacy']['types'],
  },
  'poems.store': {
    methods: ["POST"],
    pattern: '/poems',
    tokens: [[0,"poems"]],
    types: placeholder as Registry['poems.store']['types'],
  },
  'poem.show': {
    methods: ["GET","HEAD"],
    pattern: '/p/:id',
    tokens: [[0,"p"],[1,"id"]],
    types: placeholder as Registry['poem.show']['types'],
  },
  'en.home': {
    methods: ["GET","HEAD"],
    pattern: '/en',
    tokens: [[0,"en"]],
    types: placeholder as Registry['en.home']['types'],
  },
  'en.about': {
    methods: ["GET","HEAD"],
    pattern: '/en/about',
    tokens: [[0,"en"],[0,"about"]],
    types: placeholder as Registry['en.about']['types'],
  },
  'en.privacy': {
    methods: ["GET","HEAD"],
    pattern: '/en/privacy',
    tokens: [[0,"en"],[0,"privacy"]],
    types: placeholder as Registry['en.privacy']['types'],
  },
  'en.poems.store': {
    methods: ["POST"],
    pattern: '/en/poems',
    tokens: [[0,"en"],[0,"poems"]],
    types: placeholder as Registry['en.poems.store']['types'],
  },
  'en.poem.show': {
    methods: ["GET","HEAD"],
    pattern: '/en/p/:id',
    tokens: [[0,"en"],[0,"p"],[1,"id"]],
    types: placeholder as Registry['en.poem.show']['types'],
  },
  'admin.login': {
    methods: ["GET","HEAD"],
    pattern: '/admin/login',
    tokens: [[0,"admin"],[0,"login"]],
    types: placeholder as Registry['admin.login']['types'],
  },
  'admin.passkey_login_challenges.store': {
    methods: ["POST"],
    pattern: '/admin/login/passkey/challenge',
    tokens: [[0,"admin"],[0,"login"],[0,"passkey"],[0,"challenge"]],
    types: placeholder as Registry['admin.passkey_login_challenges.store']['types'],
  },
  'admin.sessions.store': {
    methods: ["POST"],
    pattern: '/admin/login/passkey',
    tokens: [[0,"admin"],[0,"login"],[0,"passkey"]],
    types: placeholder as Registry['admin.sessions.store']['types'],
  },
  'admin.setup.create': {
    methods: ["GET","HEAD"],
    pattern: '/admin/setup/:userId',
    tokens: [[0,"admin"],[0,"setup"],[1,"userId"]],
    types: placeholder as Registry['admin.setup.create']['types'],
  },
  'admin.setup.challenges.store': {
    methods: ["POST"],
    pattern: '/admin/setup/:userId/challenge',
    tokens: [[0,"admin"],[0,"setup"],[1,"userId"],[0,"challenge"]],
    types: placeholder as Registry['admin.setup.challenges.store']['types'],
  },
  'admin.setup.store': {
    methods: ["POST"],
    pattern: '/admin/setup/:userId/passkeys',
    tokens: [[0,"admin"],[0,"setup"],[1,"userId"],[0,"passkeys"]],
    types: placeholder as Registry['admin.setup.store']['types'],
  },
  'admin.sessions.destroy': {
    methods: ["DELETE"],
    pattern: '/admin/session',
    tokens: [[0,"admin"],[0,"session"]],
    types: placeholder as Registry['admin.sessions.destroy']['types'],
  },
  'admin.dashboard': {
    methods: ["GET","HEAD"],
    pattern: '/admin',
    tokens: [[0,"admin"]],
    types: placeholder as Registry['admin.dashboard']['types'],
  },
  'admin.poems.index': {
    methods: ["GET","HEAD"],
    pattern: '/admin/poems',
    tokens: [[0,"admin"],[0,"poems"]],
    types: placeholder as Registry['admin.poems.index']['types'],
  },
  'admin.poems.show': {
    methods: ["GET","HEAD"],
    pattern: '/admin/poems/:id',
    tokens: [[0,"admin"],[0,"poems"],[1,"id"]],
    types: placeholder as Registry['admin.poems.show']['types'],
  },
  'admin.poem_expirations.store': {
    methods: ["POST"],
    pattern: '/admin/poems/:id/expiration',
    tokens: [[0,"admin"],[0,"poems"],[1,"id"],[0,"expiration"]],
    types: placeholder as Registry['admin.poem_expirations.store']['types'],
  },
  'admin.poems.destroy': {
    methods: ["DELETE"],
    pattern: '/admin/poems/:id',
    tokens: [[0,"admin"],[0,"poems"],[1,"id"]],
    types: placeholder as Registry['admin.poems.destroy']['types'],
  },
  'admin.passkeys.index': {
    methods: ["GET","HEAD"],
    pattern: '/admin/passkeys',
    tokens: [[0,"admin"],[0,"passkeys"]],
    types: placeholder as Registry['admin.passkeys.index']['types'],
  },
  'admin.passkey_registration_challenges.store': {
    methods: ["POST"],
    pattern: '/admin/passkeys/challenge',
    tokens: [[0,"admin"],[0,"passkeys"],[0,"challenge"]],
    types: placeholder as Registry['admin.passkey_registration_challenges.store']['types'],
  },
  'admin.passkeys.store': {
    methods: ["POST"],
    pattern: '/admin/passkeys',
    tokens: [[0,"admin"],[0,"passkeys"]],
    types: placeholder as Registry['admin.passkeys.store']['types'],
  },
  'admin.passkeys.update': {
    methods: ["PUT"],
    pattern: '/admin/passkeys/:id',
    tokens: [[0,"admin"],[0,"passkeys"],[1,"id"]],
    types: placeholder as Registry['admin.passkeys.update']['types'],
  },
  'admin.passkeys.destroy': {
    methods: ["DELETE"],
    pattern: '/admin/passkeys/:id',
    tokens: [[0,"admin"],[0,"passkeys"],[1,"id"]],
    types: placeholder as Registry['admin.passkeys.destroy']['types'],
  },
  'poem_og_images.show': {
    methods: ["GET","HEAD"],
    pattern: '/p/:id/og.jpg',
    tokens: [[0,"p"],[1,"id"],[0,"og.jpg"]],
    types: placeholder as Registry['poem_og_images.show']['types'],
  },
  'health.live': {
    methods: ["GET","HEAD"],
    pattern: '/health/live',
    tokens: [[0,"health"],[0,"live"]],
    types: placeholder as Registry['health.live']['types'],
  },
} as const satisfies Record<string, AdonisEndpoint>

export { routes }

export const registry = {
  routes,
  $tree: {} as ApiDefinition,
}

declare module '@tuyau/core/types' {
  export interface UserRegistry {
    routes: typeof routes
    $tree: ApiDefinition
  }
}
