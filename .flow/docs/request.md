# Request

## Contents

Read when an action needs request input, request metadata, or request-level identity.

- Turn body, query, header, or uploaded-file input into trusted typed data
- Read a route parameter or request metadata needed by an action
- Read a cookie previously set by the server
- Recover the real client IP when the app runs behind trusted proxies
- Return validation failures in the response shape expected by the app stack

## Recommended Defaults

- Funnel every request body and any query / header data the route treats as trusted input through `request.validateUsing(<validator>)`.
- Pass the validated payload to downstream layers as is. The validator owns runtime safety and TypeScript safety.
- Destructure `request` from `HttpContext` in controller actions.
- Validate body, query strings, and user-supplied headers in one validator when the route consumes them as trusted input data.
- Declare body and query-string fields at the top level of the validator. AdonisJS merges them into one object.
- Declare user-supplied headers under a `headers` key in a nested `vine.object(...)`.
- Validate uploaded files via `vine.file(...)` rules. The payload exposes the file as a typed `MultipartFile`.
- Read validated values from the `validateUsing(...)` return payload — body and query-string fields at the top level; headers under `headers`.
- Read route params via `params` on `HttpContext`. Constrain shape via `.where('param', router.matchers.*)` on the route definition. Route params are not validated through `validateUsing`.
- Let `request.validateUsing(...)` throw on failure. The global handler converts via content negotiation:
  - API (JSON): 422 with `{ errors: [{ field, rule, message }] }`.
  - Inertia (React / Vue): redirect back; errors exposed via Inertia shared state.
  - Hypermedia (Edge): redirect back; errors flashed to the session.
- Read framework metadata directly:
  - `request.id()` — log/trace correlation. Sourced from `X-Request-Id` when present, otherwise generated when `generateRequestId: true` is set in `config/app.ts`.
  - `request.ip()` — client IP (honors `trustProxy` and `getIp`).
  - `request.ips()` — proxy chain.
  - `request.method()` / `request.url()` / `request.completeUrl()`.
- Read server-set cookies directly:
  - `request.encryptedCookie(name, default?)` for sensitive values (auth state, identifiers).
  - `request.cookie(name, default?)` for signed non-sensitive values.
  - `request.plainCookie(name, default?)` only for unsigned, unencrypted values.
- Signing and encryption keys come from `app.appKey`. Rotating the key invalidates every signed and encrypted cookie set before the rotation.
- Decide how the deployment delivers the real client IP before relying on `request.ip()`. The default `trustProxy` trusts only loopback, so behind any other proxy `request.ip()` returns the proxy address. Configure one or both in `config/app.ts`:
  - `trustProxy` when the app sits behind a reverse proxy or load balancer, so `request.ip()` reads the real client IP from `X-Forwarded-*` only for trusted proxies. Accepts any value `proxy-addr` supports.
  - A custom `getIp(request, originalFn)` callback when a CDN or platform proxy supplies the real IP in a non-default header (e.g., Cloudflare's `CF-Connecting-IP`). Return `originalFn()` to fall back to default extraction.

## Avoid By Default

- Do not read form / JSON body fields or trusted query / header payloads ad hoc (`request.all()`, `request.body()`, `request.only(...)`, `request.except(...)`, `request.header(...)`, or wide `request.input(...)` reads). Use `request.validateUsing(<validator>)`. For narrow URL-state reads like pagination, read the value with `request.input('page', 1)`.
- Do not validate uploads via inline `request.file('key', { size, extnames })` options. Use `vine.file(...)` inside the validator.
- Do not wrap `request.validateUsing(...)` in `try`/`catch`. Use a bare `await request.validateUsing(...)` and let the global handler convert the failure.

## Invalid Patterns

None.

## Recipes

### Validate the request body

```ts title="app/validators/post.ts"
import vine from '@vinejs/vine'

export const createPostValidator = vine.create({
  title: vine.string(),
  body: vine.string(),
  publishedAt: vine.date(),
})
```

```ts title="app/controllers/posts_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'
import { createPostValidator } from '#validators/post'

export default class PostsController {
  async store({ request }: HttpContext) {
    const payload = await request.validateUsing(createPostValidator)

    // payload.title, payload.body, payload.publishedAt — fully typed
  }
}
```

### Validate query strings and headers in one validator

```ts title="app/validators/user.ts"
import vine from '@vinejs/vine'

export const listUsersValidator = vine.create({
  page: vine.number().optional(),
  limit: vine.number().optional(),
  headers: vine.object({
    'x-api-key': vine.string(),
  }),
})
```

```ts title="app/controllers/users_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'
import { listUsersValidator } from '#validators/user'

export default class UsersController {
  async index({ request, params }: HttpContext) {
    const payload = await request.validateUsing(listUsersValidator)

    // payload.page                 (query string ?page=2)
    // payload.headers['x-api-key'] (header)
    // params.<name>                (route params)
  }
}
```

### Validate an uploaded file

```ts title="app/validators/avatar.ts"
import vine from '@vinejs/vine'

export const uploadAvatarValidator = vine.create({
  avatar: vine.file({
    size: '2mb',
    extnames: ['jpg', 'png', 'jpeg'],
  }),
})
```

```ts title="app/controllers/avatars_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'
import { uploadAvatarValidator } from '#validators/avatar'

export default class AvatarsController {
  async store({ request }: HttpContext) {
    const { avatar } = await request.validateUsing(uploadAvatarValidator)
    // avatar is a typed MultipartFile
  }
}
```

### Read a server-set cookie

```ts title="app/middleware/refresh_session_middleware.ts"
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'

export default class RefreshSessionMiddleware {
  async handle({ request }: HttpContext, next: NextFn) {
    const session = request.encryptedCookie('refresh_session')
    if (session) {
      // refresh tokens, validate session window
    }

    await next()
  }
}
```

### Configure trusted proxies in `config/app.ts`

```bash
npm install proxy-addr
npm install -D @types/proxy-addr
```

```ts title="config/app.ts"
import { defineConfig } from '@adonisjs/core/http'
import proxyAddr from 'proxy-addr'

export const http = defineConfig({
  trustProxy: proxyAddr.compile(['loopback', 'uniquelocal']),
})
```

Trusts loopback and private IP ranges. Replace with explicit IPs or CIDR ranges when the proxy IPs are known.

### Configure custom IP extraction for Cloudflare

```ts title="config/app.ts"
import { defineConfig } from '@adonisjs/core/http'

export const http = defineConfig({
  getIp(request, originalFn) {
    return request.header('cf-connecting-ip') ?? originalFn()
  },
})
```
