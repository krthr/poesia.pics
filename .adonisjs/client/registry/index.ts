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
  'poems.store': {
    methods: ["POST"],
    pattern: '/poems',
    tokens: [[0,"poems"]],
    types: placeholder as Registry['poems.store']['types'],
  },
  'poem.sample': {
    methods: ["GET","HEAD"],
    pattern: '/poem',
    tokens: [[0,"poem"]],
    types: placeholder as Registry['poem.sample']['types'],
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
  'en.poems.store': {
    methods: ["POST"],
    pattern: '/en/poems',
    tokens: [[0,"en"],[0,"poems"]],
    types: placeholder as Registry['en.poems.store']['types'],
  },
  'en.poem.sample': {
    methods: ["GET","HEAD"],
    pattern: '/en/poem',
    tokens: [[0,"en"],[0,"poem"]],
    types: placeholder as Registry['en.poem.sample']['types'],
  },
  'en.poem.show': {
    methods: ["GET","HEAD"],
    pattern: '/en/p/:id',
    tokens: [[0,"en"],[0,"p"],[1,"id"]],
    types: placeholder as Registry['en.poem.show']['types'],
  },
  'health_checks.live': {
    methods: ["GET","HEAD"],
    pattern: '/health/live',
    tokens: [[0,"health"],[0,"live"]],
    types: placeholder as Registry['health_checks.live']['types'],
  },
  'health_checks.ready': {
    methods: ["GET","HEAD"],
    pattern: '/health/ready',
    tokens: [[0,"health"],[0,"ready"]],
    types: placeholder as Registry['health_checks.ready']['types'],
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
