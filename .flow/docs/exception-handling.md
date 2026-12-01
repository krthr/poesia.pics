# Exception Handling: Inertia Vue

## Contents

Read when an application failure needs a reusable identity, an Inertia Vue response, or custom reporting behavior.

- Define a reusable application error with a stable status and code
- Return a custom response for one error or for errors app-wide
- Render an Inertia error page or redirect with a recoverable error message
- Add request or domain context to reports and suppress expected failures
- Keep application errors consistent with framework-raised Inertia errors

## Recommended Defaults

- Custom exceptions extend `Exception` from `@adonisjs/core/exceptions`. Scaffold via `node ace make:exception <name>`.
- Set `static status` and `static code` on every custom exception.
- Implement `handle(error, ctx)` on every custom exception. The global handler does not flash and redirect in this stack.
- In `handle()`, flash `this.message` under `'error'` and return `ctx.response.redirect().back()`.
- The global handler at `app/exceptions/handler.ts` extends `ExceptionHandler` from `@adonisjs/core/http`. Customize its `handle(error, ctx)` with `instanceof` checks for app-wide reshaping. Fall through to `super.handle(error, ctx)` for unmatched errors.
- Configure status pages via `statusPages: Record<StatusPageRange, StatusPageRenderer>`. Use `inertia.render('errors/<name>', { error })` inside each renderer.
- Use the exception's `report(error, ctx)` for logging. Never write an HTTP response from `report()`.
- Use the global handler's `context(ctx)` for cross-request reporting metadata (request id, user id, ip).
- Filter expected client errors from reports via `ignoreStatuses: number[]` and `ignoreCodes: string[]`.
- Recognize the built-in self-handled exceptions — they bypass the global handler. Detect with `instanceof` against the package's `errors` export when the global handler must reshape one:
  - `errors.E_VALIDATION_ERROR` from `@vinejs/vine` (status 422) — redirects back; errors flashed and exposed through Inertia shared state.
  - `errors.E_AUTHORIZATION_FAILURE` from `@adonisjs/bouncer` (status 403) — redirects with flashed errors, or renders a status page when `renderStatusPages` is enabled.
  - `errors.E_UNAUTHORIZED_ACCESS` from `@adonisjs/auth` (status 401) — follows the auth guard's redirect target or flashes + redirects back.
  - `errors.E_INVALID_CREDENTIALS` from `@adonisjs/auth` (status 400) — flashes an error and redirects back.

## Valid Alternatives

- Use `ctx.response.status(<code>)` then `return ctx.inertia.render('errors/<name>', { message: this.message })` from `handle()` when the exception blocks a page visit (a `GET` request), so there is no form to redirect back to.
- Define both `handle()` and `report()` on a custom exception when it owns its response shape and needs specific logging.
- Call `super.report(error, ctx)` first inside an overridden global-handler `report()` when the default logging should be preserved alongside custom reporting.

## Avoid By Default

- Do not ship a custom exception with only `static status` and `static code`. Use a `handle()` that calls `ctx.session.flash('error', this.message)` and returns `ctx.response.redirect().back()`.
- Do not return JSON from a custom exception's `handle()` (`return ctx.response.json({ error: this.message })`). Use `ctx.session.flash('error', this.message)` with `return ctx.response.redirect().back()`, or `return ctx.inertia.render('errors/<name>', { message: this.message })`.
- Do not wrap controller actions in `try`/`catch` to turn an exception into a response (`catch (error) { session.flash('error', error.message); return response.redirect().back() }`). Use `throw new PaymentFailedException()` and let its `handle()` respond.
- Do not throw `new Exception('Payment failed', { status: 400, code: 'E_PAYMENT_FAILED' })` ad hoc. Use a custom exception class with `static status` and `static code`, and `throw new PaymentFailedException()`.
- Do not declare module-level exception constants (`const paymentFailed = new PaymentFailedException()`, then `throw paymentFailed`). Use `throw new PaymentFailedException()` at the throw site.
- Do not write a response from `report()` (`ctx.session.flash(...)`, `ctx.response.redirect().back()`). Use `report()` for `logger` calls only and respond from `handle()`.
- Do not catch and rethrow an exception to attach report context (`catch (error) { error.userId = auth.user?.id; throw error }`). Use the global handler's `context(ctx)` and return the extra fields from it.

## Invalid Patterns

None.

## Recipes

### Generate a custom exception

```bash
node ace make:exception PaymentFailed
```

### Custom exception with flash + redirect back

```ts title="app/exceptions/payment_failed_exception.ts"
import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'

export default class PaymentFailedException extends Exception {
  static status = 400
  static code = 'E_PAYMENT_FAILED'

  constructor(message = 'Unable to process the payment. Please try again') {
    super(message)
  }

  async handle(_error: this, ctx: HttpContext) {
    ctx.session.flash('error', this.message)
    return ctx.response.redirect().back()
  }
}
```

```ts title="app/controllers/payments_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'
import PaymentFailedException from '#exceptions/payment_failed_exception'
import { createPaymentValidator } from '#validators/payment'
import { chargeCard } from '#services/payments'

export default class PaymentsController {
  async store({ request, response }: HttpContext) {
    const payload = await request.validateUsing(createPaymentValidator)
    const charge = await chargeCard(payload)
    if (!charge.ok) {
      throw new PaymentFailedException()
    }

    return response.redirect().toRoute('payments.index')
  }
}
```

### Custom exception that renders a dedicated error page

Use when the exception blocks a page visit (a `GET` request), so there is no form to redirect back to.

```ts title="app/exceptions/subscription_required_exception.ts"
import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'

export default class SubscriptionRequiredException extends Exception {
  static status = 402
  static code = 'E_SUBSCRIPTION_REQUIRED'

  constructor(message = 'A subscription is required to access this feature') {
    super(message)
  }

  async handle(_error: this, ctx: HttpContext) {
    ctx.response.status(SubscriptionRequiredException.status)
    return ctx.inertia.render('errors/subscription_required', {
      message: this.message,
    })
  }
}
```

### Customize the global handler for a specific built-in error

Use global-handler customization when a category of errors needs uniform reshaping app-wide. Per-exception `handle()` covers one exception; global `handle()` covers many.

```ts title="app/exceptions/handler.ts"
import app from '@adonisjs/core/services/app'
import { HttpContext, ExceptionHandler } from '@adonisjs/core/http'
import { errors as authErrors } from '@adonisjs/auth'

export default class HttpExceptionHandler extends ExceptionHandler {
  protected debug = !app.inProduction
  protected renderStatusPages = app.inProduction

  async handle(error: unknown, ctx: HttpContext) {
    if (error instanceof authErrors.E_INVALID_CREDENTIALS) {
      ctx.session.flash('error', 'Email or password is incorrect')
      return ctx.response.redirect().toRoute('login.show')
    }

    return super.handle(error, ctx)
  }
}
```

### Add `report()` to a custom exception

```ts title="app/exceptions/payment_failed_exception.ts"
import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'

export default class PaymentFailedException extends Exception {
  static status = 400
  static code = 'E_PAYMENT_FAILED'

  async handle(_error: this, ctx: HttpContext) {
    ctx.session.flash('error', this.message)
    return ctx.response.redirect().back()
  }

  async report(_error: this, { logger, auth }: HttpContext) {
    logger.error(
      { userId: auth.user?.id },
      'Payment failed for user %s',
      auth.user?.id
    )
  }
}
```

### Add custom context to error reports

```ts title="app/exceptions/handler.ts"
import { HttpContext, ExceptionHandler } from '@adonisjs/core/http'

export default class HttpExceptionHandler extends ExceptionHandler {
  protected context(ctx: HttpContext) {
    return {
      requestId: ctx.request.id(),
      userId: ctx.auth.user?.id,
      ip: ctx.request.ip(),
    }
  }
}
```

### Filter expected errors from reports

Errors matching either list are skipped by `report()` — keeps client-error noise out of monitoring services.

```ts title="app/exceptions/handler.ts"
import { HttpContext, ExceptionHandler } from '@adonisjs/core/http'

export default class HttpExceptionHandler extends ExceptionHandler {
  protected ignoreStatuses = [400, 401, 403, 404, 422]
  protected ignoreCodes = ['E_VALIDATION_ERROR', 'E_INVALID_CREDENTIALS']
}
```

### Configure status pages with `inertia.render`

Page paths map to files inside `inertia/pages/`. Below expects `inertia/pages/errors/not_found.vue` and `inertia/pages/errors/server_error.vue`.

```ts title="app/exceptions/handler.ts"
import app from '@adonisjs/core/services/app'
import { HttpContext, ExceptionHandler } from '@adonisjs/core/http'
import type { StatusPageRange, StatusPageRenderer } from '@adonisjs/core/types/http'

export default class HttpExceptionHandler extends ExceptionHandler {
  protected debug = !app.inProduction
  protected renderStatusPages = app.inProduction

  protected statusPages: Record<StatusPageRange, StatusPageRenderer> = {
    '404': (error, { inertia }) => {
      return inertia.render('errors/not_found', { error })
    },
    '500..599': (error, { inertia }) => {
      return inertia.render('errors/server_error', { error })
    },
  }
}
```
