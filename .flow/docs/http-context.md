# HTTP Context

## Contents

Read when request-scoped state must move beyond a controller action or the application needs to extend the current request context.

- Pass request-scoped state through a handler or service with correct types
- Access the current request from code that cannot receive it directly
- Inject the current context into a container-constructed class
- Add an application-specific request property for downstream code
- Exercise context-dependent code in a test or outside the HTTP server

## Recommended Defaults

- Treat `HttpContext` as request-scoped. Never share it across requests.
- Type middleware handlers with `HttpContext` first and `NextFn` from `@adonisjs/core/types/http` second.
- Always-available core properties:
  - `params` — parsed route params; values are strings unless a route matcher casts them.
  - `route` — matched route definition.
  - `logger` — request-scoped logger that auto-includes the request id.
  - `containerResolver` — request-scoped IoC resolver.
- Optional-package properties exist only when the package is installed and registered: `session` (`@adonisjs/session`), `auth` (`@adonisjs/auth`), `view` (`@adonisjs/edge`), `inertia` (`@adonisjs/inertia`), `bouncer` (`@adonisjs/bouncer`), `i18n` (`@adonisjs/i18n`).
- Project scaffolding adds `serialize` via `providers/api_provider.ts` on API and Inertia stacks.
- Pass `HttpContext` to services explicitly through constructor or method injection.
- Use class-level `@inject()` when several methods of a service consume `HttpContext`.
- Use method-level `@inject()` when only one method needs it.
- Reach for async local storage (`HttpContext.get()`) only when the call site cannot accept `HttpContext` as a parameter.
- Enable async local storage via `useAsyncLocalStorage: true` in `config/app.ts`.
- Augment the `HttpContext` interface via TypeScript module augmentation when adding custom request-scoped data (e.g., a resolved tenant).
- Assign custom properties in middleware that runs before any consumer.
- Read a value that a middleware loads onto `ctx` from `ctx`. Do not load it again in a controller, a service or a prop.
- Use `testUtils.createHttpContext()` from `@adonisjs/core/services/test_utils` for app tests. The dummy context has no matched route, and `ctx.params` is empty.
- Construct contexts outside an AdonisJS app (package code, scripts) via `HttpContextFactory` from `@adonisjs/core/factories/http`.

## Valid Alternatives

- Use a plain function parameter for `HttpContext` when the consumer is a standalone function, not a class.
- Use `await ctx.containerResolver.make(Service)` when resolving a class from the container by hand during a request. The resolver is request bound, so the class receives the current `HttpContext`.
- Return a value directly from a route handler or controller action (without `ctx.response`) when the response needs no header, status, or cookie work.

## Avoid By Default

- Do not load again a value that a middleware already put on `ctx`, such as `await Tenant.findByOrFail('subdomain', subdomain)` when `ctx.tenant` holds it. Use `ctx.tenant`.
- Do not reach for async local storage in ordinary controller / middleware / service code — pass or inject `HttpContext`.
- Do not attach ad hoc properties to `HttpContext` for data that can stay local — keep it local.
- Do not treat optional-package properties as universally available — confirm the package is registered.

## Invalid Patterns

- Do not assume `ctx.route` is always defined — guard before reading; it is `undefined` when no route matched.
- Do not assume `ctx.params` values are numbers — they are strings unless cast by a route matcher.
- Do not call `HttpContext.getOrFail()` from code paths that may run outside an HTTP request (CLI, jobs, queue workers) — accept `HttpContext` as an argument, or use `HttpContext.get()` and handle `null`.
- Do not use global mutable state as a substitute for request-scoped `HttpContext` — global state leaks between concurrent requests.
- Do not add custom context properties without TypeScript module augmentation — augment the interface so the type stays accurate.

## Recipes

### Read request-scoped data in a route handler

```ts title="start/routes.ts"
import router from '@adonisjs/core/services/router'

router.get('/posts/:id', async ({ params, request, response }) => {
  const include = request.qs().include

  return response.json({
    id: params.id,
    include,
  })
})
```

### Type a controller action with `HttpContext`

```ts title="app/controllers/posts_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'

export default class PostsController {
  async show({ params, response }: HttpContext) {
    return response.json({ id: params.id })
  }
}
```

### Type a middleware handler with `HttpContext`

```ts title="app/middleware/log_request_middleware.ts"
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'

export default class LogRequestMiddleware {
  async handle({ request, logger }: HttpContext, next: NextFn) {
    logger.info(`${request.method()} ${request.url()}`)
    await next()
  }
}
```

### Inject `HttpContext` into a request-aware domain collaborator

```ts title="app/services/post_audit_recorder.ts"
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'

@inject()
export default class PostAuditRecorder {
  #ctx: HttpContext

  constructor(ctx: HttpContext) {
    this.#ctx = ctx
  }

  recordViewed(postId: string) {
    this.#ctx.logger.info({
      event: 'post.viewed',
      postId,
      userId: this.#ctx.auth.user?.id,
    })
  }
}
```

```ts title="app/controllers/posts_controller.ts"
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import PostAuditRecorder from '#services/post_audit_recorder'

export default class PostsController {
  @inject()
  async show({ params }: HttpContext, auditRecorder: PostAuditRecorder) {
    auditRecorder.recordViewed(params.id)
    return { id: params.id }
  }
}
```

### Enable async local storage

```ts title="config/app.ts"
import { defineConfig } from '@adonisjs/core/http'

export const http = defineConfig({
  useAsyncLocalStorage: true,
})
```

### Read `HttpContext` from async local storage

A model hook cannot receive `HttpContext` and may run outside a request, so handle `null`.

```ts title="app/models/post.ts"
import { HttpContext } from '@adonisjs/core/http'
import { beforeCreate } from '@adonisjs/lucid/orm'
import { PostSchema } from '#database/schema'

export default class Post extends PostSchema {
  @beforeCreate()
  static recordRequestIp(post: Post) {
    post.createdByIp = HttpContext.get()?.request.ip() ?? null
  }
}
```

### Add a custom property to `HttpContext`

Augment the interface in the same file as the assignment so the type stays accurate.

```ts title="app/middleware/identify_tenant_middleware.ts"
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import Tenant from '#models/tenant'

declare module '@adonisjs/core/http' {
  interface HttpContext {
    tenant: Tenant
  }
}

export default class IdentifyTenantMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    const hostname = ctx.request.hostname()
    if (!hostname) {
      return ctx.response.badRequest('Missing host')
    }

    const subdomain = hostname.split('.')[0]
    ctx.tenant = await Tenant.findByOrFail('subdomain', subdomain)

    await next()
  }
}
```

Register it on the router stack so it runs before every consumer.

```ts title="start/kernel.ts"
import router from '@adonisjs/core/services/router'

router.use([
  // ...existing router middleware
  () => import('#middleware/identify_tenant_middleware'),
])
```

### Create a dummy context in tests

```ts title="tests/functional/posts.spec.ts"
import testUtils from '@adonisjs/core/services/test_utils'

const ctx = await testUtils.createHttpContext()
```

### Create a context outside an AdonisJS app

```ts title="scripts/example.ts"
import { HttpContextFactory } from '@adonisjs/core/factories/http'

const ctx = new HttpContextFactory().create()
```
