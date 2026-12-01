# Routing

## Contents

Read when exposing a new HTTP endpoint or reorganizing how related endpoints are addressed and protected.

- Expose a new HTTP endpoint through a handler or controller
- Constrain and pass dynamic URL parameters safely
- Share a prefix, name, domain, or middleware policy across related routes
- Expose conventional CRUD endpoints for a resource
- Render or redirect from a route whose behavior is too small for a controller
- Add an application-wide routing macro or custom matcher

## Recommended Defaults

- Define routes in `start/routes.ts`.
- Use `router.any(path, handler)` when the route must match every method.
- Use `router.route(path, methods, handler)` when matching a custom method set.
- Wire controller-backed routes via `[controllers.<Name>, 'action']` from `#generated/controllers`.
- Reference routes by their auto-generated name.
- Skip `.as(...)` when the auto-generated name is acceptable.
- Use `.as(...)` to rename a controller route to a name other than the auto name.
- Use `.as(...)` to name a non-controller route, such as an inline handler or a brisk route, that other code builds URLs for.
- Discover route names with `node ace list:routes`. Reference only names it prints.
- Place an optional `:name?` or wildcard `*` param only as the last segment.
- Read wildcard segments from `ctx.params['*']`.
- Validate and cast route params with `.where('param', matcher)`.
- Use built-in matchers first: `router.matchers.number()`, `router.matchers.uuid()`, `router.matchers.slug()`.
- Define a global matcher via `router.where('param', matcher)` for app-wide rules.
- Routes match in registration order. Register static routes before overlapping dynamic ones (e.g., `/posts/archived` before `/posts/:id`).
- For standard CRUD, use `router.resource('<name>', controllers.<Name>)` — generates seven RESTful actions auto-named `<name>.<action>`.
- Use `router.resource('parent.child', controllers.Child)` for nested resources. Member actions receive `params.<parent>_id` and `params.id`.
- Use `router.shallowResource('parent.child', controllers.Child)` for a shallow nested resource.
- Use `.apiOnly()` on a resource that serves JSON and has no `create` / `edit` forms.
- Filter any other resource surface with `.only([...])`, listing the actions it keeps.
- Apply middleware to selected resource actions via `.use(['action', ...], middleware)`.
- Apply middleware to every action of a resource via `.use('*', middleware)`.
- Define every resource exactly once. When some actions are public and others gated, apply per-action middleware on the same `router.resource(...)` — never split into two `router.resource(...)` calls.
- Use route groups (`router.group(() => { ... })`) when several routes share `.prefix(...)`, `.use(middleware)`, `.as(namespace)`, or `.domain(host)`.
- Render a page from the route layer with `router.on(path).renderInertia(page, props?)` or `router.on(path).render(view, data?)`.
- Redirect from the route layer to a named route with `router.on(path).redirect(name, params?, { qs? })`.
- Scope routes to a host with `.domain(...)` on a group.
- Read dynamic-subdomain segments from `ctx.subdomains`.
- Extend the routing layer via `Route.macro(...)` / `Route.getter(...)` (or the `Router`, `RouteGroup`, `RouteResource`, `BriskRoute` equivalents) imported from `@adonisjs/core/http`.
- Register routing extensions in a preload file (`start/*.ts`) or a provider (`providers/*_provider.ts`).

## Valid Alternatives

- Use inline route handlers when route logic is small and does not justify a controller.
- Use a custom `.where('param', { match, cast })` matcher when no built-in matcher fits.
- Apply route-level middleware via `.use(...)` on a single route when only one route needs it.
- Use `router.on(path).redirectToPath(url)` when the target is an external URL or has no route name.
- Use `.except([...])` when the resource drops only one or two of the seven actions.

## Avoid By Default

- Do not use lazy controller imports (`() => import('#controllers/...')`). Use `[controllers.<Name>, 'action']` from `#generated/controllers`.
- Do not put non-trivial logic in an inline route callback (`router.post('/posts', async (ctx) => { ... })`). Use a controller action: `router.post('/posts', [controllers.Posts, 'store'])`.
- Do not write a custom `{ match, cast }` matcher when a built-in matcher fits. Use `router.matchers.number()`, `router.matchers.uuid()`, or `router.matchers.slug()`.
- Do not repeat a path prefix, middleware, or name prefix on each of several routes (`router.get('/api/users', ...).use(middleware.auth())`, `router.post('/api/users', ...).use(middleware.auth())`). Use `router.group(() => { ... })` and chain `.prefix(...)`, `.use(...)`, `.as(...)` once on the group.
- Do not call `.as(...)` on a controller route to restate the auto name. Use the auto name and drop the call.
- Do not expand a standard CRUD shape into seven manual routes. Use `router.resource(...)`.
- Do not split a shallow-nested-resource task into manual resource declarations. Use `router.shallowResource(...)`.
- Do not register `/posts/:id` before `/posts/archived`. Use static-first order: register `/posts/archived`, then `/posts/:id`.
- Do not derive a route name by snake_casing the controller file name in your head. Use the name `node ace list:routes` prints.

## Invalid Patterns

- Do not use `.validate({ params: ... })` for route-param validation. Use `.where('param', matcher)`.
- Do not call `router.apiOnly(() => { ... })`. Use `.apiOnly()` on the resource: `router.resource('posts', controllers.Posts).apiOnly()`.
- Do not call `router.resource(...).middleware({ ... })`. Use `.use(['action', ...], middleware)`.
- Do not extend the routing layer via prototype mutation (`Route.prototype.tracking = ...`). Use `Route.macro` / `Route.getter`.
- Do not import router-extension targets from internal `src/...` paths. Use `@adonisjs/core/http`.
- Do not define router extensions inline in `start/routes.ts`. Use a preload file (`start/*.ts`) or a provider.
- Do not split one resource into two `router.resource(...)` calls with `.only([...])` to separate public and gated actions. A parameterized member route registered first shadows a sibling collection route registered later. Use one `router.resource(...)` and apply middleware per action with `.use(['action', ...], middleware)`.
- Do not write `.as('categoryArchives.store')` or any camelCase route name. Use the snake_case auto name, such as `category_archives.store`.

## Recipes

### Register a basic controller route

```ts title="start/routes.ts"
import router from '@adonisjs/core/services/router'
import { controllers } from '#generated/controllers'

router.get('/posts/:id', [controllers.Posts, 'show'])
```

### Register a non-controller route and give it a name

```ts title="start/routes.ts"
import router from '@adonisjs/core/services/router'

router.get('/health', () => ({ status: 'ok' })).as('health')
```

### Add route param validation with a built-in matcher

```ts title="start/routes.ts"
import router from '@adonisjs/core/services/router'
import { controllers } from '#generated/controllers'

router
  .get('/orders/:id', [controllers.Orders, 'show'])
  .where('id', router.matchers.number())
```

### Add route param validation with a custom matcher

```ts title="start/routes.ts"
import router from '@adonisjs/core/services/router'
import { controllers } from '#generated/controllers'

router
  .get('/archives/:year', [controllers.PostArchives, 'show'])
  .where('year', {
    match: /^\d{4}$/,
    cast: (value) => Number(value),
  })
```

### Define a global matcher

```ts title="start/routes.ts"
import router from '@adonisjs/core/services/router'

router.where('id', router.matchers.uuid())
```

### Use an optional route param

```ts title="start/routes.ts"
import router from '@adonisjs/core/services/router'

router.get('/posts/:id?', ({ params }) => {
  if (!params.id) {
    return 'Showing all posts'
  }
  return `Showing post ${params.id}`
})
```

### Order static routes before overlapping dynamic ones

A static path must be declared before a sibling dynamic path that would otherwise match it. With `/posts/:id` first, every request to `/posts/archived` resolves to `PostsController.show` with `params.id === 'archived'`.

```ts title="start/routes.ts"
import router from '@adonisjs/core/services/router'
import { controllers } from '#generated/controllers'

router.get('/posts/archived', [controllers.PostArchives, 'index'])
router.get('/posts/:id', [controllers.Posts, 'show'])
```

### Use a wildcard route param

```ts title="start/routes.ts"
import router from '@adonisjs/core/services/router'

router.get('/docs/:category/*', ({ params }) => {
  return {
    category: params.category,
    parts: params['*'],
  }
})
```

### Group routes with shared prefix, middleware, and naming

```ts title="start/routes.ts"
import router from '@adonisjs/core/services/router'
import { controllers } from '#generated/controllers'
import { middleware } from '#start/kernel'

router
  .group(() => {
    router.get('/users', [controllers.Users, 'index'])
    router.post('/users', [controllers.Users, 'store'])
  })
  .prefix('/api')
  .use(middleware.auth())
  .as('api')
```

### Register a standard resource route

Generates the seven RESTful actions:

- `GET /posts` → `index`
- `GET /posts/create` → `create`
- `POST /posts` → `store`
- `GET /posts/:id` → `show`
- `GET /posts/:id/edit` → `edit`
- `PUT|PATCH /posts/:id` → `update`
- `DELETE /posts/:id` → `destroy`

```ts title="start/routes.ts"
import router from '@adonisjs/core/services/router'
import { controllers } from '#generated/controllers'

router.resource('posts', controllers.Posts)
```

### Register an API-only resource route

```ts title="start/routes.ts"
import router from '@adonisjs/core/services/router'
import { controllers } from '#generated/controllers'

router.resource('posts', controllers.Posts).apiOnly()
```

### Keep only some resource actions

```ts title="start/routes.ts"
import router from '@adonisjs/core/services/router'
import { controllers } from '#generated/controllers'

router.resource('posts', controllers.Posts).only(['index', 'show'])
```

### Drop one or two resource actions

```ts title="start/routes.ts"
import router from '@adonisjs/core/services/router'
import { controllers } from '#generated/controllers'

router.resource('comments', controllers.Comments).except(['destroy'])
```

### Rename generated resource params

Use only when the task requires route params other than the default `:id`.

```ts title="start/routes.ts"
import router from '@adonisjs/core/services/router'
import { controllers } from '#generated/controllers'

router.resource('posts', controllers.Posts).params({ posts: 'post' })
```

### Add middleware to selected resource actions

```ts title="start/routes.ts"
import router from '@adonisjs/core/services/router'
import { middleware } from '#start/kernel'
import { controllers } from '#generated/controllers'

router
  .resource('posts', controllers.Posts)
  .use(['store', 'update', 'destroy'], middleware.auth())
```

### Add middleware to every resource action

```ts title="start/routes.ts"
import router from '@adonisjs/core/services/router'
import { middleware } from '#start/kernel'
import { controllers } from '#generated/controllers'

router.resource('posts', controllers.Posts).use('*', middleware.auth())
```

### Register nested resource routes

```ts title="start/routes.ts"
import router from '@adonisjs/core/services/router'
import { controllers } from '#generated/controllers'

router.resource('posts.comments', controllers.Comments)
```

Generates:

- `GET /posts/:post_id/comments`
- `GET /posts/:post_id/comments/create`
- `POST /posts/:post_id/comments`
- `GET /posts/:post_id/comments/:id`
- `GET /posts/:post_id/comments/:id/edit`
- `PUT|PATCH /posts/:post_id/comments/:id`
- `DELETE /posts/:post_id/comments/:id`

### Register shallow nested resource routes

```ts title="start/routes.ts"
import router from '@adonisjs/core/services/router'
import { controllers } from '#generated/controllers'

router.shallowResource('posts.comments', controllers.Comments)
```

Collection routes keep the parent id; member routes drop it:

- `GET /posts/:post_id/comments`
- `GET /posts/:post_id/comments/create`
- `POST /posts/:post_id/comments`
- `GET /comments/:id`
- `GET /comments/:id/edit`
- `PUT|PATCH /comments/:id`
- `DELETE /comments/:id`

### Render an Inertia page directly from a route

```ts title="start/routes.ts"
import router from '@adonisjs/core/services/router'

router.on('/').renderInertia('home', {}).as('home')
```

### Render an Edge view directly from a route

```ts title="start/routes.ts"
import router from '@adonisjs/core/services/router'

router.on('/about').render('pages/about', { title: 'About us' })
```

### Redirect from a route

```ts title="start/routes.ts"
import router from '@adonisjs/core/services/router'

router.on('/posts').redirect('articles.index')
```

### Redirect and forward the params

```ts title="start/routes.ts"
import router from '@adonisjs/core/services/router'

router.on('/posts/:id').redirect('articles.show')
```

### Redirect with fixed params

```ts title="start/routes.ts"
import router from '@adonisjs/core/services/router'

router.on('/featured').redirect('articles.show', { id: 1 })
```

### Redirect with query-string values

```ts title="start/routes.ts"
import router from '@adonisjs/core/services/router'

router.on('/posts').redirect('articles.index', {}, {
  qs: { limit: 20, page: 1 },
})
```

### Scope routes to a domain

```ts title="start/routes.ts"
import router from '@adonisjs/core/services/router'

router
  .group(() => {
    router.get('/articles', () => {})
  })
  .domain('blog.adonisjs.com')
```

### Scope routes to a dynamic subdomain

```ts title="start/routes.ts"
import router from '@adonisjs/core/services/router'

router
  .group(() => {
    router.get('/dashboard', ({ subdomains }) => {
      return `Dashboard for ${subdomains.tenant}`
    })
  })
  .domain(':tenant.adonisjs.com')
```

### Extend a route with a macro in a preload or provider

Create and register the preload file with `node ace make:preload routes_macros --register`. An unregistered file in `start/` never runs.

```ts title="start/routes_macros.ts"
import { Route } from '@adonisjs/core/http'

declare module '@adonisjs/core/http' {
  interface Route {
    tracking(eventName: string): this
  }
}

Route.macro('tracking', function (this: Route, eventName: string) {
  return this.use((_, next) => {
    console.log(`Tracking event: ${eventName}`)
    return next()
  })
})
```

```ts title="start/routes.ts"
import router from '@adonisjs/core/services/router'

router.get('/posts/:id', () => {}).tracking('posts.show')
```
