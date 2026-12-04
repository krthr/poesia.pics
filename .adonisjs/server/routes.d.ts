import '@adonisjs/core/types/http'

type ParamValue = string | number | bigint | boolean

export type ScannedRoutes = {
  ALL: {
    'drive.fs.serve': { paramsTuple: [...ParamValue[]]; params: {'*': ParamValue[]} }
    'home': { paramsTuple?: []; params?: {} }
    'about': { paramsTuple?: []; params?: {} }
    'privacy': { paramsTuple?: []; params?: {} }
    'poems.store': { paramsTuple?: []; params?: {} }
    'poem.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'en.home': { paramsTuple?: []; params?: {} }
    'en.about': { paramsTuple?: []; params?: {} }
    'en.privacy': { paramsTuple?: []; params?: {} }
    'en.poems.store': { paramsTuple?: []; params?: {} }
    'en.poem.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.login': { paramsTuple?: []; params?: {} }
    'admin.passkey_login_challenges.store': { paramsTuple?: []; params?: {} }
    'admin.sessions.store': { paramsTuple?: []; params?: {} }
    'admin.setup.create': { paramsTuple: [ParamValue]; params: {'userId': ParamValue} }
    'admin.setup.challenges.store': { paramsTuple: [ParamValue]; params: {'userId': ParamValue} }
    'admin.setup.store': { paramsTuple: [ParamValue]; params: {'userId': ParamValue} }
    'admin.sessions.destroy': { paramsTuple?: []; params?: {} }
    'admin.dashboard': { paramsTuple?: []; params?: {} }
    'admin.poems.index': { paramsTuple?: []; params?: {} }
    'admin.poems.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.poem_expirations.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.poems.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.passkeys.index': { paramsTuple?: []; params?: {} }
    'admin.passkey_registration_challenges.store': { paramsTuple?: []; params?: {} }
    'admin.passkeys.store': { paramsTuple?: []; params?: {} }
    'admin.passkeys.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.passkeys.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'poem_og_images.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'health.live': { paramsTuple?: []; params?: {} }
  }
  GET: {
    'drive.fs.serve': { paramsTuple: [...ParamValue[]]; params: {'*': ParamValue[]} }
    'home': { paramsTuple?: []; params?: {} }
    'about': { paramsTuple?: []; params?: {} }
    'privacy': { paramsTuple?: []; params?: {} }
    'poem.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'en.home': { paramsTuple?: []; params?: {} }
    'en.about': { paramsTuple?: []; params?: {} }
    'en.privacy': { paramsTuple?: []; params?: {} }
    'en.poem.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.login': { paramsTuple?: []; params?: {} }
    'admin.setup.create': { paramsTuple: [ParamValue]; params: {'userId': ParamValue} }
    'admin.dashboard': { paramsTuple?: []; params?: {} }
    'admin.poems.index': { paramsTuple?: []; params?: {} }
    'admin.poems.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.passkeys.index': { paramsTuple?: []; params?: {} }
    'poem_og_images.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'health.live': { paramsTuple?: []; params?: {} }
  }
  HEAD: {
    'drive.fs.serve': { paramsTuple: [...ParamValue[]]; params: {'*': ParamValue[]} }
    'home': { paramsTuple?: []; params?: {} }
    'about': { paramsTuple?: []; params?: {} }
    'privacy': { paramsTuple?: []; params?: {} }
    'poem.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'en.home': { paramsTuple?: []; params?: {} }
    'en.about': { paramsTuple?: []; params?: {} }
    'en.privacy': { paramsTuple?: []; params?: {} }
    'en.poem.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.login': { paramsTuple?: []; params?: {} }
    'admin.setup.create': { paramsTuple: [ParamValue]; params: {'userId': ParamValue} }
    'admin.dashboard': { paramsTuple?: []; params?: {} }
    'admin.poems.index': { paramsTuple?: []; params?: {} }
    'admin.poems.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.passkeys.index': { paramsTuple?: []; params?: {} }
    'poem_og_images.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'health.live': { paramsTuple?: []; params?: {} }
  }
  POST: {
    'poems.store': { paramsTuple?: []; params?: {} }
    'en.poems.store': { paramsTuple?: []; params?: {} }
    'admin.passkey_login_challenges.store': { paramsTuple?: []; params?: {} }
    'admin.sessions.store': { paramsTuple?: []; params?: {} }
    'admin.setup.challenges.store': { paramsTuple: [ParamValue]; params: {'userId': ParamValue} }
    'admin.setup.store': { paramsTuple: [ParamValue]; params: {'userId': ParamValue} }
    'admin.poem_expirations.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.passkey_registration_challenges.store': { paramsTuple?: []; params?: {} }
    'admin.passkeys.store': { paramsTuple?: []; params?: {} }
  }
  DELETE: {
    'admin.sessions.destroy': { paramsTuple?: []; params?: {} }
    'admin.poems.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.passkeys.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
  }
  PUT: {
    'admin.passkeys.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
  }
}
declare module '@adonisjs/core/types/http' {
  export interface RoutesList extends ScannedRoutes {}
}