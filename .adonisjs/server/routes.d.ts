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
    'poem_og_images.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'health.live': { paramsTuple?: []; params?: {} }
  }
  POST: {
    'poems.store': { paramsTuple?: []; params?: {} }
    'en.poems.store': { paramsTuple?: []; params?: {} }
  }
}
declare module '@adonisjs/core/types/http' {
  export interface RoutesList extends ScannedRoutes {}
}