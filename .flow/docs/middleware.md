# Middleware

## Contents

Read when request logic must run before or after handlers, across every request, or across a selected set of routes.

- Run logic for every request, every matched route, or only selected routes
- Protect selected routes with reusable middleware and typed options
- Inspect or change a request before its handler runs
- Inspect or change the response after the handler finishes
- Use application services inside request interception logic
- Expose request-scoped application data to downstream handlers

## Recommended Defaults

- Scaffold middleware via `node ace make:middleware <Name>`. Keep one default-exported class per file at `app/middleware/<name>_middleware.ts`.
- Use `server.use([...])` for middleware that must run on every HTTP request, even when no route matches.
- Use `router.use([...])` for middleware that should run only after a route matches.
- Use `export const middleware = router.named({ ... })` for route- or group-level middleware applied explicitly via `.use(...)`.
- Import the middleware file lazily in `start/kernel.ts` via `() => import('#middleware/<name>_middleware')`.
- Type middleware handlers with `HttpContext` first and `NextFn` second.
- Keep the handler shape `async handle(ctx: HttpContext, next: NextFn)`.
- Put pre-handler logic before `await next()`. Put post-handler logic after `await next()`.
- Use `return next()` when no logic runs after the handler. Use `await next()` when post-handler logic follows it.
- Return an HTTP response without calling `next()` only when the middleware intentionally ends the request.
- Use constructor injection with `@inject()` when the middleware needs a service dependency.
- Type named-middleware options explicitly and pass them as the third `handle(...)` parameter.
- Add custom `HttpContext` properties only for request-scoped data downstream code needs.
- Assign custom `HttpContext` properties in middleware that runs before every consumer.

## Valid Alternatives

- Destructure `HttpContext` in `handle(...)` when the middleware only needs a few properties.
- Keep the full `ctx` reference when the middleware touches several request-scoped APIs.
- Apply named middleware to a route group when several routes share the same gate.
- Use a router middleware instead of named middleware when the logic should run on every matched route and never needs per-route options.

## Avoid By Default

- Do not put matched-route-only logic in `server.use([...])`. Use `router.use([...])` or named middleware.
- Do not register route-specific gates in `router.use([...])`. Use named middleware applied with `.use(middleware.<name>())`.
- Do not configure middleware through global mutable state. Use typed named-middleware options.
- Do not assign custom `HttpContext` properties in named middleware and then read them in routes that do not use it. Use `router.use([...])` or `server.use([...])` for middleware that assigns app-wide properties.
- Do not catch and reshape exceptions inside ordinary middleware. Use the global exception handler: throw and let it convert them.
- Do not reshape response payloads in generic middleware. Use controllers and transformers to shape response payloads.

## Invalid Patterns

- Do not inject dependencies as extra `handle(...)` parameters. Use constructor injection with `@inject()`.
- Do not register middleware classes directly, as in `server.use([LogRequestsMiddleware])`. Use `() => import('#middleware/log_requests_middleware')`.
- Do not define named middleware inline in `start/routes.ts`. Use `router.named({ ... })` in `start/kernel.ts` and import `{ middleware }` from `#start/kernel`.

## Recipes

### Generate a middleware file

```bash
node ace make:middleware LogRequests
```

### Register a server middleware

```ts title="start/kernel.ts"
import server from '@adonisjs/core/services/server'

server.use([
  () => import('#middleware/log_requests_middleware'),
  () => import('@adonisjs/static/static_middleware'),
])
```

### Register a router middleware

```ts title="start/kernel.ts"
import router from '@adonisjs/core/services/router'

router.use([
  () => import('@adonisjs/core/bodyparser_middleware'),
  () => import('#middleware/load_request_tenant_middleware'),
])
```

### Register a named middleware

```ts title="start/kernel.ts"
import router from '@adonisjs/core/services/router'

export const middleware = router.named({
  verifiedAccount: () => import('#middleware/verified_account_middleware'),
})
```

### Apply named middleware to one route

```ts title="start/routes.ts"
import router from '@adonisjs/core/services/router'
import { controllers } from '#generated/controllers'
import { middleware } from '#start/kernel'

router
  .get('/settings/billing', [controllers.BillingSettings, 'show'])
  .use(middleware.verifiedAccount())
```

### Pass typed options to named middleware

```ts title="app/middleware/cache_headers_middleware.ts"
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'

export type CacheHeadersOptions = {
  maxAge: number
  visibility: 'public' | 'private'
}

export default class CacheHeadersMiddleware {
  async handle(
    { response }: HttpContext,
    next: NextFn,
    options: CacheHeadersOptions
  ) {
    await next()

    response.header(
      'Cache-Control',
      `${options.visibility}, max-age=${options.maxAge}`
    )
  }
}
```

```ts title="start/kernel.ts"
import router from '@adonisjs/core/services/router'

export const middleware = router.named({
  cacheHeaders: () => import('#middleware/cache_headers_middleware'),
})
```

```ts title="start/routes.ts"
import router from '@adonisjs/core/services/router'
import { middleware } from '#start/kernel'

router
  .get('/docs', async () => {
    return { section: 'guides' }
  })
  .use(middleware.cacheHeaders({ maxAge: 300, visibility: 'public' }))
```

### Run logic before and after `await next()`

```ts title="app/middleware/log_requests_middleware.ts"
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import string from '@adonisjs/core/helpers/string'

export default class LogRequestsMiddleware {
  async handle({ request, response, logger }: HttpContext, next: NextFn) {
    const startTime = process.hrtime()

    await next()

    const duration = process.hrtime(startTime)
    logger.info(
      '%s %s -> %s (%s)',
      request.method(),
      request.url(),
      response.getStatus(),
      string.prettyHrTime(duration)
    )
  }
}
```

### Inject a domain abstraction into middleware

```ts title="app/middleware/paid_plan_middleware.ts"
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import SubscriptionAccessService from '#services/subscription_access_service'

@inject()
export default class PaidPlanMiddleware {
  #subscriptionAccess: SubscriptionAccessService

  constructor(subscriptionAccess: SubscriptionAccessService) {
    this.#subscriptionAccess = subscriptionAccess
  }

  async handle({ auth }: HttpContext, next: NextFn) {
    await this.#subscriptionAccess.assertPaidPlan(auth.getUserOrFail())

    return next()
  }
}
```

### Add a request-scoped property to `HttpContext`

Augment the type in the same file as the assignment so downstream code sees the property.

```ts title="app/middleware/load_request_tenant_middleware.ts"
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import Tenant from '#models/tenant'

declare module '@adonisjs/core/http' {
  interface HttpContext {
    tenant: Tenant
  }
}

export default class LoadRequestTenantMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    const subdomain = ctx.request.hostname().split('.')[0]
    ctx.tenant = await Tenant.findByOrFail('subdomain', subdomain)

    return next()
  }
}
```
