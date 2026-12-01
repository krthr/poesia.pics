# Controllers: Inertia Vue

## Contents

Read when an Inertia Vue endpoint has enough application behavior to move out of the route declaration.

- Move non-trivial route behavior into a controller
- Add conventional CRUD actions for an Inertia resource
- Delegate a real domain use case through dependency injection
- Render a Vue page or redirect after a successful write
- Keep controller data aligned with the page's generated prop types

## Recommended Defaults

- Scaffold via `node ace make:controller <name>`.
- Keep one controller class per file at `app/controllers/<name>_controller.ts`, default-exported as `<Name>Controller`.
- Type actions as class methods with `HttpContext` first. Destructure only what the action needs (`{ inertia, request, response, session, params }`).
- Wire routes via `[controllers.<Name>, 'action']` from `#generated/controllers`.
- Run `node ace codegen` after you add, remove or rename a controller while the development server is not running. It refreshes `.adonisjs/server/controllers.ts`.
- Treat controllers as request-scoped. Per-request instance properties are fine.
- Use class-level `@inject()` when the same dependency is needed across multiple actions.
- Use method-level `@inject()` when only one action needs the dependency. `HttpContext` first; injected deps after.
- Keep the action owning its work — validation, model writes, file / storage touches, Inertia render or redirect.
- Use the `code-placement` skill to decide when code moves out of the action.
- Export only the controller class from the file.
- Use `inertia.render('page/path', { props })` for page-rendering actions.
- Put the query and the work of each prop inside that prop, as a function: `post: async () => PostTransformer.transform(await Post.findOrFail(params.id))`. The prop can then become `inertia.optional()` or `inertia.defer()` without moving code, and a reader sees what each prop needs. Errors such as the 404 of `findOrFail` still reach the exception handler.
- Load data that more than one prop needs once, at the top of the action.
- Read `.adonisjs/server/pages.d.ts` to confirm the page name and prop interface before authoring the props object.
- Wrap rich types (models, classes) with a transformer at the top level only.
- Pass plain objects directly when no transformer-backed serialization is needed.
- Form submissions end with `session.flash('success' | 'error', message)` followed by `response.redirect().toRoute(name, params)` (or `.back()`).
- For standard CRUD, scaffold via `make:controller <name> --resource` and register with `router.resource('<name>', controllers.<Name>)`.
- Inertia Vue resource sets keep all seven actions including `create` and `edit` (both render pages).
- Define every resource exactly once. When some actions are public and others gated, apply per-action middleware on the same `router.resource(...)` — never split into two `router.resource(...)` calls.
- Nest with `router.resource('posts.comments', controllers.Comments)`.
- Use `router.shallowResource(...)` when the child is uniquely identified without the parent ID on member routes.
- Reference routes by their auto-generated name (`posts.index`, `posts.show`, ...). Reach for `.as(...)` or `.params(...)` only when the task requires renaming.
- Filter resource sets via `.only([...])` or `.except([...])`.
- Apply middleware to some actions via `.use(['action', ...], middleware)`.
- Apply middleware to every action via `.use('*', middleware)`.
- Customize `directories.controllers` and `barrelFiles.controllers` in `adonisrc.ts` only when the project layout genuinely diverges.

## Valid Alternatives

- Return a value directly from an action for non-page shapes that don't pass through `inertia.render(...)` or `response.redirect(...)`.
- Use a non-resource controller with explicit actions when the task is not CRUD-shaped.
- Use a single action controller when an action is not part of a resource. Scaffold via `make:controller <name> handle --singular`, define one `handle` method, and pass the controller to the route with no method name: `[controllers.<Name>]`.
- Use `serialize(...)` only when the task is explicitly a JSON API route rather than an Inertia page flow.

## Avoid By Default

- Do not read form / JSON body fields via `request.all()`, `request.only(...)`, `request.body()`, or ad hoc `request.input(...)` reads. Use `request.validateUsing(<validator>)`.
- Do not load a foreign-key row in the controller and throw on missing. Use `.exists(...)` on the validator to check the identifier (or its callback form for ownership-aware lookups).
- Do not keep inline route handlers (`router.get('/posts', async (ctx) => { ... })`) once the route surface becomes substantial. Use a controller action wired via `[controllers.<Name>, 'action']`.
- Do not generate a resourceful controller (`make:controller <name> --resource`) when the task needs only one or two unrelated actions. Use a non-resource controller with explicit actions (`make:controller <name> <action> <action>`).
- Do not use constructor injection when only one method needs the dependency. Use method-level `@inject()`.
- Do not add `private` helper methods on the controller class; steps inside an action are the action. Use inline steps in the action, or the `code-placement` skill to find where the code goes.
- Do not declare type definitions in a controller file. Use project-root `types/` for them.
- Do not nest resources deeply (`router.resource('users.posts.comments', controllers.Comments)`) when the relationship isn't part of the route design. Use a flat `router.resource('comments', controllers.Comments)` or `router.shallowResource('posts.comments', controllers.Comments)`.
- Do not load the data of every prop at the top of the action. Use a function prop that loads its own data: `post: async () => PostTransformer.transform(await Post.findOrFail(params.id))`.

## Invalid Patterns

- Do not place method-injected dependencies before `HttpContext`. Use `HttpContext` as the first parameter and injected deps after it.
- Do not cache values on controller instance properties (`this.cache = ...`) to reuse them across requests — each request gets a new controller instance, so the value is gone on the next request.
- Do not edit the generated barrel `.adonisjs/server/controllers.ts`. Use a controller file under `app/controllers/`, then run `node ace codegen`.
- Do not diverge from the `<name>_controller.ts` + `<Name>Controller` convention. Use `node ace make:controller <name>`.
- Do not export helper functions, constants, or types from a controller file. Use the `code-placement` skill to place helpers and constants, and project-root `types/` for types.
- Do not use `response.json(...)` or `serialize(...)` for ordinary Inertia page responses. Use `inertia.render(...)`.
- Do not pass model instances or other rich objects directly as Inertia page props. Use a transformer on the top-level prop value (`PostTransformer.transform(post)`).
- Do not apply transformers to nested values inside a larger prop object. Use the transformer on the top-level prop value.
- Do not branch `inertia.render(...)` between different pages per auth state or role inside one controller action. Use separate routes mapped to separate controllers, such as `router.get('/admin', [controllers.AdminDashboard])`, or a middleware redirect, to diverge at the route layer.
- Do not define page prop shapes by guessing. Use the interface declared in `.adonisjs/server/pages.d.ts`.
- Do not replace `router.resource(...)` with seven manual routes. Use `router.resource('<name>', controllers.<Name>)`.
- Do not include parent IDs on shallow member routes after `router.shallowResource(...)`. Use the child id alone (`/<child>/:id`).
- Do not split one resource into two `router.resource(...)` calls with `.only([...])` to separate public and gated actions. A parameterized member route registered first shadows a sibling collection route registered later. Use one `router.resource(...)` with per-action middleware via `.use(['action', ...], middleware)`.

## Recipes

### Create a standard controller

```bash
node ace make:controller posts
```

### Wire a controller into routes

```ts title="start/routes.ts"
import router from '@adonisjs/core/services/router'
import { controllers } from '#generated/controllers'

router.get('/posts', [controllers.Posts, 'index'])
```

### Render an Inertia Vue page

```ts title="app/controllers/posts_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'

export default class PostsController {
  async index({ inertia }: HttpContext) {
    return inertia.render('posts/index', {
      title: 'Posts',
      filters: {
        search: '',
      },
    })
  }
}
```

### Use a transformer for a top-level page prop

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
      title: 'Dashboard',
      stats: {
        posts: 12,
        drafts: 3,
      },
    })
  }
}
```

### Redirect after a form submission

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

### Use constructor injection

Use constructor injection when several actions delegate to the same genuine domain abstraction.

```ts title="app/controllers/subscriptions_controller.ts"
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import Subscription from '#models/subscription'
import SubscriptionRenewalService from '#services/subscription_renewal_service'
import SubscriptionTransformer from '#transformers/subscription_transformer'

@inject()
export default class SubscriptionsController {
  #renewals: SubscriptionRenewalService

  constructor(renewals: SubscriptionRenewalService) {
    this.#renewals = renewals
  }

  async edit({ params, inertia }: HttpContext) {
    const subscription = await Subscription.findOrFail(params.id)

    return inertia.render('subscriptions/edit', {
      subscription: SubscriptionTransformer.transform(subscription),
      preview: () => this.#renewals.preview(subscription),
    })
  }

  async update({ params, response, session }: HttpContext) {
    const subscription = await Subscription.findOrFail(params.id)
    await this.#renewals.renew(subscription)

    session.flash('success', 'Subscription renewed')
    return response.redirect().toRoute('subscriptions.edit', { id: subscription.id })
  }
}
```

### Use method injection

Use method injection when only this action delegates to the domain abstraction.

```ts title="app/controllers/invoices_controller.ts"
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import InvoiceSettlementService from '#services/invoice_settlement_service'

export default class InvoicesController {
  @inject()
  async update(
    { params, response, session }: HttpContext,
    settlements: InvoiceSettlementService
  ) {
    await settlements.settle(params.id)

    session.flash('success', 'Invoice settled')
    return response.redirect().toRoute('invoices.show', { id: params.id })
  }
}
```

### Generate a resourceful controller

```bash
node ace make:controller posts --resource
```

### Register a resource route set

```ts title="start/routes.ts"
import router from '@adonisjs/core/services/router'
import { controllers } from '#generated/controllers'

router.resource('posts', controllers.Posts)
```

### Apply middleware to a subset of resource actions

Define the resource once. Gate the write actions while leaving read actions open.

```ts title="start/routes.ts"
import router from '@adonisjs/core/services/router'
import { middleware } from '#start/kernel'
import { controllers } from '#generated/controllers'

router
  .resource('posts', controllers.Posts)
  .use(['create', 'store', 'edit', 'update', 'destroy'], middleware.auth())
```
