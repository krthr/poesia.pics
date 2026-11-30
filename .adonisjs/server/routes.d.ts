import '@adonisjs/core/types/http'

type ParamValue = string | number | bigint | boolean

export type ScannedRoutes = {
  ALL: {
    'home': { paramsTuple?: []; params?: {} }
    'poem.sample': { paramsTuple?: []; params?: {} }
    'poem.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'en.home': { paramsTuple?: []; params?: {} }
    'en.poem.sample': { paramsTuple?: []; params?: {} }
    'en.poem.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'health_checks.live': { paramsTuple?: []; params?: {} }
    'health_checks.ready': { paramsTuple?: []; params?: {} }
  }
  GET: {
    'home': { paramsTuple?: []; params?: {} }
    'poem.sample': { paramsTuple?: []; params?: {} }
    'poem.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'en.home': { paramsTuple?: []; params?: {} }
    'en.poem.sample': { paramsTuple?: []; params?: {} }
    'en.poem.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'health_checks.live': { paramsTuple?: []; params?: {} }
    'health_checks.ready': { paramsTuple?: []; params?: {} }
  }
  HEAD: {
    'home': { paramsTuple?: []; params?: {} }
    'poem.sample': { paramsTuple?: []; params?: {} }
    'poem.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'en.home': { paramsTuple?: []; params?: {} }
    'en.poem.sample': { paramsTuple?: []; params?: {} }
    'en.poem.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'health_checks.live': { paramsTuple?: []; params?: {} }
    'health_checks.ready': { paramsTuple?: []; params?: {} }
  }
}
declare module '@adonisjs/core/types/http' {
  export interface RoutesList extends ScannedRoutes {}
}