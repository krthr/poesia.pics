# Response: Inertia Vue

## Contents

Read when an Inertia Vue action must render a page, redirect, report a recoverable failure, set browser state, or stream a file.

- Render an Inertia Vue page with correctly shaped props
- Delay, merge, or reload data independently from the full page
- Redirect after a successful write and surface a recoverable failure
- Set a response header or cookie required by the browser
- Stream a file or add a reusable application response helper

## Recommended Defaults

- Use `inertia.render('page/path', { props })` for page-rendering actions. Define props inline.
- Pass HTML-shell metadata as the third argument: `inertia.render('page/path', props, { title, description })`. The root template reads these as Edge view props (`{{ title }}`); they are not available as page props in the Vue component.
- For routes that render a static or prop-less page without controller logic, declare on the route via `router.on('/path').renderInertia('page', props?)`. The page name is type-checked.
- Use `inertia.optional(async () => ...)` for props the page does not need on first paint. The factory only runs on partial-reload requests for that key.
- Use `inertia.always(value | async fn)` for props that must survive every partial reload (auth, flash, cross-cutting state).
- Use `inertia.defer(async () => ...)` for slow props that should not block first paint. Pair with a skeleton fallback on the page.
- Group deferred props with `inertia.defer(fn, 'group-name')` so multiple keys arrive in one follow-up request.
- Use eager `inertia.merge(value)` to append to the existing client-side value when the page must show the value on first load (e.g., infinite-scroll appends).
- Use `inertia.defer(fn).merge()` (or `.deepMerge()`) when the page can load first and show the value after.
- Use `inertia.location(url)` for redirects to destinations outside the app (cross-origin URLs, OAuth providers, payment processors).
- Use `response.redirect(...)` for in-app navigation.
- Call `inertia.clearHistory()` before rendering or redirecting when the next page must not be reachable via the back button (post-logout, post-account-delete, post-password-change).
- Call `inertia.encryptHistory()` before rendering pages whose props contain sensitive data in browser history (account settings, billing, secrets).
- Set `encryptHistory: true` in `config/inertia.ts` when every page needs encrypted history.
- Read `.adonisjs/server/pages.d.ts` to confirm the page name and prop interface.
- Wrap rich types (models, classes) with a transformer at the top level only.
- Pass plain objects directly when no transformer-backed serialization is needed.
- After a successful form submission, `session.flash('success', message)` then `response.redirect().toRoute(name, params)`.
- For recoverable form errors, `session.flash('error', message)` then `response.redirect().back()`. The page reads flashed values through Inertia shared state.
- For unrecoverable errors (auth, ownership, domain rules), throw a self-handled exception. Its `handle(error, ctx)` flashes the error and redirects back.
- Use `response.status(<code>)` only when a non-default status must accompany a render or redirect.
- Use `response.append(name, value)` only for multi-value headers (`Set-Cookie`, `Vary`, `Link`).
- Set non-sensitive cookies that resist tampering via `response.cookie(name, value, options?)` (signed).
- Set sensitive cookies via `response.encryptedCookie(name, value, options?)` (encrypted with `app.appKey`).
- Use `response.plainCookie(name, value, options?)` only for non-sensitive values never read back server-side.
- Cookie option defaults come from `http.cookie` in `config/app.ts`. Override per call via the third argument.
- Serve on-disk files via `response.download(absolutePath)`.
- Use `response.attachment(absolutePath, filename)` when the user-facing filename should differ.
- Stream non-file `Readable` sources via `response.stream(readable)`.
- Register cleanup via `response.onFinish(cb)` **before** `response.download(...)` or `response.stream(...)`.
- Add reusable response helpers via `HttpResponse.macro(name, fn)`. Register in a provider or preload file.
- Augment the `HttpResponse` interface in `types/*.d.ts` or alongside the macro registration.

## Valid Alternatives

- Use `response.safeHeader(name, value)` for default-or-fallback headers that should not overwrite earlier values.
- Use `response.redirect().toIntended(fallback)` in post-login flows where an intended URL was previously stored.
- Use `response.redirect().withQs(value?)` to opt in to or out of query-string forwarding per redirect.
- Use `response.redirect().back(fallback)` to honor `Referer`. With `@adonisjs/session`, `redirect.previousUrl` overrides the Referer.

## Avoid By Default

- Do not use `response.json(...)` for ordinary Inertia page responses. Use `inertia.render(...)`.
- Do not use `serialize(...)` for ordinary Inertia page responses; it is for JSON API routes. Use `inertia.render(...)` with transformer output as a top-level prop.
- Do not use `response.send(...)`. Use `inertia.render(...)` or `response.redirect()`.
- Do not use success-status shorthand methods (`response.ok`, `response.created`, `response.accepted`, `response.noContent`). Use `response.status(<code>)` with `inertia.render(...)` or `response.redirect()`.
- Do not use error-status shorthand methods (`response.forbidden`, `response.unauthorized`, `response.notFound`, `response.badRequest`, `response.unprocessableEntity`, `response.conflict`, `response.tooManyRequests`). Use `session.flash('error', message)` then `response.redirect().back()`, or throw a self-handled exception: `throw new ForbiddenException()`.
- Do not throw `new Exception(message, { status, code })` ad hoc. Use a self-handled exception class: `throw new ForbiddenException()`.
- Do not declare module-level pre-constructed exception constants (`const forbidden = new ForbiddenException()`). Use `throw new ForbiddenException()` at the throw site.
- Do not call `response.abort(...)`. Use a self-handled exception class: `throw new ForbiddenException()`.
- Do not call `HttpResponse.macro(...)` inside a controller. Use it in a provider `boot()` method or a preload file.
- Do not call `response.redirect(...)` for cross-origin destinations; Inertia's `fetch` does not follow them. Use `inertia.location(url)`.
- Do not call `response.status(303)` after `response.redirect(...)` from a PUT, PATCH, or DELETE; the Inertia middleware upgrades the 302 to 303. Use `response.redirect()` alone.
- Do not pass HTML-shell metadata as a top-level page prop. Use the third `viewProps` argument: `inertia.render('page/path', props, { title })`.

## Invalid Patterns

- Do not pass model instances or other rich objects directly as Inertia page props. Use a transformer on the top-level prop: `{ post: PostTransformer.transform(post) }`.
- Do not apply transformers to nested values inside a larger prop object (`{ data: { post: PostTransformer.transform(post) } }`). Use the transformer on the top-level prop: `{ post: PostTransformer.transform(post) }`.
- Do not define page prop shapes by guessing. Use the page name and prop interface in `.adonisjs/server/pages.d.ts`.
- Do not return cross-cutting shared state (auth, flash) as a bare value; partial reloads drop it. Use `inertia.always(value)`.
- Do not compute slow data inline in `inertia.render(...)` props when the page can render its first paint without it. Use `inertia.defer(async () => ...)`.

## Recipes

### Render an Inertia Vue page

```ts title="app/controllers/posts_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'

export default class PostsController {
  async index({ inertia }: HttpContext) {
    return inertia.render('posts/index', {
      filters: {
        search: '',
      },
    })
  }
}
```

### Use a transformer for a top-level page prop

Scaffold the transformer via `node ace make:transformer post`.

```ts title="app/transformers/post_transformer.ts"
import type Post from '#models/post'
import { BaseTransformer } from '@adonisjs/core/transformers'

export default class PostTransformer extends BaseTransformer<Post> {
  toObject() {
    return this.pick(this.resource, ['id', 'title', 'body'])
  }
}
```

```ts title="app/controllers/posts_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'
import Post from '#models/post'
import PostTransformer from '#transformers/post_transformer'

export default class PostsController {
  async show({ params, inertia }: HttpContext) {
    return inertia.render('posts/show', {
      post: async () => PostTransformer.transform(await Post.findOrFail(params.id)),
    })
  }
}
```

### Use plain object props when no transformer is needed

```ts title="app/controllers/dashboard_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'

export default class DashboardController {
  async index({ inertia }: HttpContext) {
    return inertia.render('dashboard/index', {
      stats: {
        posts: 12,
        drafts: 3,
      },
    })
  }
}
```

### Render a prop-less page from the route definition

```ts title="start/routes.ts"
import router from '@adonisjs/core/services/router'

router.on('/about').renderInertia('marketing/about')
router.on('/pricing').renderInertia('marketing/pricing', {
  plans: ['starter', 'pro', 'enterprise'],
})
```

### Mark a prop optional so it loads on demand

```ts title="app/controllers/users_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'
import User from '#models/user'
import UserTransformer from '#transformers/user_transformer'

export default class UsersController {
  async index({ inertia }: HttpContext) {
    return inertia.render('users/index', {
      users: inertia.optional(async () => {
        const rows = await User.query().orderBy('created_at', 'desc')
        return UserTransformer.transform(rows)
      }),
    })
  }
}
```

### Mark a prop always-resolve so it survives partial reloads

```ts title="app/middleware/inertia_middleware.ts"
import type { HttpContext } from '@adonisjs/core/http'
import BaseInertiaMiddleware from '@adonisjs/inertia/inertia_middleware'
import UserTransformer from '#transformers/user_transformer'

export default class InertiaMiddleware extends BaseInertiaMiddleware {
  async share(ctx: HttpContext) {
    const { auth, session } = ctx as Partial<HttpContext>

    return {
      flash: ctx.inertia.always({
        success: session?.flashMessages.get('success'),
        error: session?.flashMessages.get('error'),
      }),
      user: ctx.inertia.always(
        auth?.user ? UserTransformer.transform(auth.user) : undefined
      ),
    }
  }
}
```

### Defer a slow prop and group it with siblings

```ts title="app/controllers/dashboard_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'
import Post from '#models/post'
import User from '#models/user'
import UserTransformer from '#transformers/user_transformer'

export default class DashboardController {
  async index({ inertia }: HttpContext) {
    return inertia.render('dashboard/index', {
      metrics: inertia.defer(async () => {
        const [row] = await Post.query().count('* as total')
        return { posts: Number(row.$extras.total) }
      }, 'dashboard'),
      newSignups: inertia.defer(async () => {
        const rows = await User.query().orderBy('created_at', 'desc').limit(10)
        return UserTransformer.transform(rows)
      }, 'dashboard'),
    })
  }
}
```

### Append to existing prop data via merge

```ts title="app/controllers/notifications_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'
import NotificationTransformer from '#transformers/notification_transformer'

export default class NotificationsController {
  async index({ inertia, auth, request }: HttpContext) {
    return inertia.render('notifications/index', {
      notifications: inertia.merge(async () => {
        const user = auth.getUserOrFail()
        const rows = await user
          .related('notifications')
          .query()
          .paginate(request.input('page', 1), 20)

        return NotificationTransformer.paginate(rows.all(), rows.getMeta())
      }),
    })
  }
}
```

### Encrypt browser history for a sensitive page

```ts title="app/controllers/account_settings_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'
import UserTransformer from '#transformers/user_transformer'

export default class AccountSettingsController {
  async show({ auth, inertia }: HttpContext) {
    inertia.encryptHistory()
    return inertia.render('account/settings', {
      user: () => UserTransformer.transform(auth.getUserOrFail()),
    })
  }
}
```

### Redirect after a form submission

Scaffold the validator via `node ace make:validator post`.

```ts title="app/controllers/posts_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'
import Post from '#models/post'
import { createPostValidator } from '#validators/post'

export default class PostsController {
  async store({ request, response, session }: HttpContext) {
    const payload = await request.validateUsing(createPostValidator)
    const post = await Post.create(payload)

    session.flash('success', `Post "${post.title}" created`)
    return response.redirect().toRoute('posts.show', { id: post.id })
  }
}
```

### Flash a recoverable error and redirect back

Scaffold the validator via `node ace make:validator comment`.

```ts title="app/controllers/comments_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'
import { createCommentValidator } from '#validators/comment'
import Comment from '#models/comment'

export default class CommentsController {
  async store({ request, response, session, params }: HttpContext) {
    const payload = await request.validateUsing(createCommentValidator)

    const exists = await Comment.query()
      .where('postId', params.postId)
      .where('userId', payload.userId)
      .first()
    if (exists) {
      session.flash('error', 'You have already commented on this post')
      return response.redirect().back()
    }

    await Comment.create(payload)
    return response.redirect().back()
  }
}
```

### Throw a self-handled exception

```bash
node ace make:exception forbidden
```

```ts title="app/exceptions/forbidden_exception.ts"
import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'

export default class ForbiddenException extends Exception {
  static status = 403
  static code = 'E_FORBIDDEN'

  constructor(message = 'You are not allowed to perform this action') {
    super(message)
  }

  async handle(_error: this, ctx: HttpContext) {
    ctx.session.flash('error', this.message)
    return ctx.response.redirect().back()
  }
}
```

```ts title="app/controllers/posts_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'
import Post from '#models/post'
import ForbiddenException from '#exceptions/forbidden_exception'

export default class PostsController {
  async destroy({ auth, params, response, session }: HttpContext) {
    const user = auth.getUserOrFail()
    const post = await Post.findOrFail(params.id)

    if (post.userId !== user.id) {
      throw new ForbiddenException('You can only delete your own posts')
    }

    await post.delete()
    session.flash('success', 'Post deleted')
    return response.redirect().toRoute('posts.index')
  }
}
```

### Redirect to a named route with custom query strings

```ts title="app/controllers/search_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'

export default class SearchController {
  async filter({ response }: HttpContext) {
    return response
      .redirect()
      .withQs({ category: 'electronics' })
      .toRoute('products.index')
  }
}
```

### Set a custom response header

```ts title="app/controllers/exports_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'

export default class ExportsController {
  async index({ response, inertia }: HttpContext) {
    response.header('Cache-Control', 'private, max-age=60')
    return inertia.render('exports/index', {}, { title: 'Exports' })
  }
}
```

### Set a signed cookie

Scaffold the validator via `node ace make:validator preferences`.

```ts title="app/controllers/preferences_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'
import { updatePreferencesValidator } from '#validators/preferences'

export default class PreferencesController {
  async update({ request, response }: HttpContext) {
    const { locale } = await request.validateUsing(updatePreferencesValidator)

    response.cookie('preferred_locale', locale, { maxAge: '30d' })
    return response.redirect().back()
  }
}
```

### Set an encrypted cookie

```ts title="app/controllers/invites_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'

export default class InvitesController {
  async accept({ params, response }: HttpContext) {
    response.encryptedCookie('invite_token', params.token, {
      httpOnly: true,
      maxAge: '1h',
    })

    return response.redirect().toRoute('register.create')
  }
}
```

### Stream a download with on-finish cleanup

```ts title="app/controllers/exports_controller.ts"
import { unlink } from 'node:fs/promises'
import app from '@adonisjs/core/services/app'
import type { HttpContext } from '@adonisjs/core/http'

export default class ExportsController {
  async download({ params, response }: HttpContext) {
    const filePath = app.makePath(`tmp/exports/${params.id}.zip`)

    response.onFinish(async () => {
      await unlink(filePath)
    })

    response.download(filePath)
  }
}
```

### Force a custom user-facing filename

```ts title="app/controllers/reports_controller.ts"
import app from '@adonisjs/core/services/app'
import type { HttpContext } from '@adonisjs/core/http'

export default class ReportsController {
  async export({ params, response }: HttpContext) {
    const filePath = app.makePath(`storage/reports/${params.id}.xlsx`)
    response.attachment(filePath, `monthly-report-${params.month}.xlsx`)
  }
}
```

### Stream a non-file Readable

```ts title="app/controllers/exports_controller.ts"
import { Readable } from 'node:stream'
import type { HttpContext } from '@adonisjs/core/http'
import User from '#models/user'

export default class ExportsController {
  async users({ response }: HttpContext) {
    const users = await User.query().select('id', 'email')
    const stream = Readable.from([
      'id,email\n',
      ...users.map((user) => `${user.id},${user.email}\n`),
    ])

    response.header('Content-Type', 'text/csv')
    response.stream(stream)
  }
}
```

### Extend the response with a macro in a provider

```ts title="providers/app_provider.ts"
import { HttpResponse } from '@adonisjs/core/http'

declare module '@adonisjs/core/http' {
  interface HttpResponse {
    cached<T>(body: T, ttlSeconds: number): T
  }
}

export default class AppProvider {
  async boot() {
    HttpResponse.macro('cached', function (this: HttpResponse, body, ttlSeconds) {
      this.header('Cache-Control', `public, max-age=${ttlSeconds}`)
      return body
    })
  }
}
```

```ts title="app/controllers/posts_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'

export default class PostsController {
  async index({ response, inertia }: HttpContext) {
    return response.cached(
      inertia.render('posts/index', {}, { title: 'Posts' }),
      3600
    )
  }
}
```
