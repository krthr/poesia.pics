# Rate Limiting

## Contents

Read when throttling HTTP routes, protecting credential or verification attempts, or limiting expensive application operations.

- Throttle a route by client IP, signed-in user, or API credential
- Count failed login or verification attempts without penalizing successful ones
- Limit an expensive operation that does not run through HTTP middleware
- Enforce independent broad and narrow quotas on the same action
- Return useful retry information when a caller exceeds a limit
- Prevent counters from leaking between tests

## Recommended Defaults

- Inspect `config/limiter.ts` before writing limiter code. It defines the default store and every store name available to `.store(...)`, `limiter.use(...)`, and `limiter.multi(...)`.
- Inspect `start/limiter.ts` before defining HTTP middleware. Reuse an existing named limiter when its policy and key scope match.
- Inspect `start/env.ts` when changing the active store. `LIMITER_STORE` must resolve to one of the stores configured in `config/limiter.ts`.
- Import the configured singleton from `@adonisjs/limiter/services/main`.
- Choose the limiter shape by behavior:
  - HTTP request throughput — define named middleware with `limiter.define(...)` in `start/limiter.ts`.
  - Unconditional operation cost — call `consume(key, amount?)` before starting the work.
  - Execute only when capacity remains — use `attempt(key, callback, amount?)`.
  - Count only failed operations — use `penalize(key, callback, amount?)`.
  - Enforce independent limits for the same operation — create a `limiter.multi(...)` and call its operation without a key argument.
- Use stable, purpose-prefixed keys. Use the request IP for anonymous traffic and a user ID for authenticated traffic.
- Protect credential and verification flows with independent broad and narrow keys, such as one per IP and one per IP plus normalized identity.
- Use `penalize(...)` for credential checks. It increments on callback failure and deletes the key after callback success.
- Use the app's configured shared store in multi-process production deployments. Use the memory store for isolated tests.
- Let `E_TOO_MANY_REQUESTS` propagate unless the endpoint requires a different contract. It carries the status, retry information, and rate-limit headers.
- Clear only the test store between tests so counters do not leak across cases.

## Valid Alternatives

- Use `limiter.noLimit()` from a `limiter.define(...)` callback when a deliberate request-specific exemption applies.
- Use `.usingKey(...)` when the HTTP policy should be scoped to a user, API credential, route dimension, or another stable identity instead of the default request IP.
- Use `.blockFor(...)` when exceeding the window should create a longer punitive lockout.
- Use `.limitExceeded(...)` when one HTTP limiter needs a custom status, message, or translation key.
- Pass a configured store name to `.store(...)`, `limiter.use(...)`, or `limiter.multi(...)` when that policy intentionally differs from the app default.
- Pass an `amount` to `consume`, `increment`, `decrement`, `attempt`, or `penalize` when operations have different weights.
- Use `attempt(...)` when `undefined` is not a valid callback result and the caller prefers a non-throwing exhausted-limit result.
- Use `get`, `remaining`, `availableIn`, `isBlocked`, `block`, `delete`, or `set` when implementing an explicit administrative or recovery workflow around a known limiter key.

## Avoid By Default

- Do not import `rate-limiter-flexible` or build counters directly for application rate limits; use the configured AdonisJS limiter service.
- Do not read `remaining(...)` and then call `increment(...)`; the split check is race-prone. Use the atomic `consume(...)` operation.
- Do not protect a failure-only flow with ordinary HTTP throttle middleware; successful requests consume that quota too. Use `penalize(...)` around the failing operation.
- Do not rate-limit authentication only by a submitted identity; an attacker can lock out another user. Combine a broad IP key with a narrower IP-and-identity key.
- Do not use the memory store as shared production state across multiple processes or servers.
- Do not add a new named HTTP limiter when an existing policy in `start/limiter.ts` already matches.
- Do not catch `E_TOO_MANY_REQUESTS` only to replace it with a generic error; preserve its status, retry data, and headers.
- Do not call `limiter.clear()` against a Redis connection that also stores application data; clearing the Redis limiter store flushes that database.
- Do not implement a custom store while a configured Redis, database, or memory store satisfies the workflow.

## Invalid Patterns

- Do not invent `limiter.limit(...)`, `limiter.throttle(...)`, or a throttle middleware class. `limiter.define(...)` returns the middleware.
- Do not return an HTTP limiter without both `.allowRequests(...)` and `.every(...)`; throttling fails at runtime when either value is missing.
- Do not use `remainingPoints`, `consumedPoints`, or `msBeforeNext` from the underlying library. Public limiter responses expose `limit`, `remaining`, `consumed`, and `availableIn`.
- Do not call `multi.consume(key)`, `multi.attempt(key, callback)`, or `multi.penalize(key, callback)`. Each key belongs in the configuration passed to `limiter.multi(...)`.
- Do not treat the tuple error from `penalize(...)` as the callback error. Callback errors are rethrown after consuming the penalty; the tuple error means the limiter was already exhausted before the callback ran.
- Do not use a truthiness check on an `attempt(...)` result. Exhaustion returns `undefined`, which must be compared explicitly when other falsey values are valid results.
- Do not treat `multi.consume()` as a transaction. It consumes its configured limiters sequentially and does not roll back an earlier consumption when a later limiter rejects.

## Recipes

### Define and apply HTTP throttle middleware

```ts title="start/limiter.ts"
import limiter from '@adonisjs/limiter/services/main'

export const reportsThrottle = limiter.define('reports', () => {
  return limiter.allowRequests(5).every('1 minute').blockFor('10 minutes')
})
```

```ts title="start/routes.ts"
import router from '@adonisjs/core/services/router'
import { reportsThrottle } from '#start/limiter'

const ReportsController = () => import('#controllers/reports_controller')

router.post('/reports', [ReportsController, 'store']).use(reportsThrottle)
```

The middleware uses the request IP by default and adds rate-limit headers to the response.

### Choose a request-specific key

When `@adonisjs/auth` is installed and its initializer middleware runs, authenticated requests can use the user ID instead of sharing the request IP quota.

```ts title="start/limiter.ts"
import limiter from '@adonisjs/limiter/services/main'

export const apiThrottle = limiter.define('api', (ctx) => {
  const user = ctx.auth.user

  if (user) {
    return limiter.allowRequests(100).every('1 minute').usingKey(`user_${user.id}`)
  }

  return limiter
    .allowRequests(20)
    .every('1 minute')
    .usingKey(`ip_${ctx.request.ip()}`)
})
```

### Penalize failed credentials across two keys

Validate credentials in the controller, then wrap the model's credential verification with the failure-only limiter.

```ts title="app/controllers/sessions_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'
import User from '#models/user'
import limiter from '@adonisjs/limiter/services/main'
import { loginValidator } from '#validators/login'

export default class SessionsController {
  async store({ request, auth, response }: HttpContext) {
    const { email, password } = await request.validateUsing(loginValidator)
    const normalizedEmail = email.trim().toLowerCase()
    const ip = request.ip()
    const loginLimiter = limiter.multi([
      {
        key: `login_ip_${ip}`,
        requests: 10,
        duration: '1 minute',
      },
      {
        key: `login_ip_email_${ip}_${normalizedEmail}`,
        requests: 5,
        duration: '1 minute',
        blockDuration: '20 minutes',
      },
    ])

    const [limitError, user] = await loginLimiter.penalize(() => {
      return User.verifyCredentials(email, password)
    })

    if (limitError) {
      throw limitError
    }

    await auth.use('web').login(user)
    return response.redirect().toRoute('dashboard')
  }
}
```

Invalid credentials are rethrown after both counters increment. A successful verification deletes both counters. Once either limit is exhausted, `limitError` is returned without running the credential check.

### Consume capacity before expensive work

```ts title="app/controllers/reports_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'
import limiter from '@adonisjs/limiter/services/main'
import Report from '#models/report'

const reportLimiter = limiter.use({
  requests: 10,
  duration: '1 hour',
})

export default class ReportsController {
  async store({ auth }: HttpContext) {
    const user = auth.getUserOrFail()
    await reportLimiter.consume(`report_user_${user.id}`)

    return Report.generateFor(user)
  }
}
```

### Clear limiter state between tests

Use `LIMITER_STORE=memory` in the test environment when `memory` exists in `config/limiter.ts`.

```ts title="tests/functional/reports.spec.ts"
import { test } from '@japa/runner'
import limiter from '@adonisjs/limiter/services/main'

test.group('Reports', (group) => {
  group.each.setup(() => {
    return () => limiter.clear(['memory'])
  })
})
```
