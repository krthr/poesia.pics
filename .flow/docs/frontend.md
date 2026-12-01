# Frontend: Inertia Vue

## Contents

Read when authoring or editing an Inertia 3 Vue page, layout, form, component, or navigation flow.

- Add a Vue page whose props stay aligned with generated backend data types
- Reuse an application layout, shared props, and first-class flash data
- Navigate or submit a form through a named route
- Call a typed JSON endpoint without turning it into an Inertia visit
- Load optional, deferred, once, merged, or infinite-scroll data
- Display validation errors and flash feedback
- Prevent browser-only code from breaking server-side rendering

## Recommended Defaults

- Generate pages with `node ace make:page <path>`. It writes `inertia/pages/<path>.vue` and registers the page.
- Keep page paths lowercase. `inertia.render('posts/show', ...)` resolves to `inertia/pages/posts/show.vue`.
- Author pages with `<script setup lang="ts">`. Keep one SFC per page or component file.
- Type page-specific props inline with `defineProps<{ ... }>()`. Reference transformer output through `Data.<Resource>` or `Data.<Resource>.Variants['forX']` from `@generated/data`.
- Add shared values in `InertiaMiddleware.share()`. Keep validation errors there with `ctx.inertia.always(this.getValidationErrors(ctx))`.
- Add one-time notifications in `InertiaMiddleware.flash()`. Flash is available as `usePage().flash`, a sibling of `usePage().props`.
- Augment `SharedProps` beside the middleware with `InferSharedProps<InertiaMiddleware>`, then bridge `Data.SharedProps` into `@inertiajs/core` from `inertia/types.ts`.
- Bridge generated `Data.FlashMessages` into `@inertiajs/core` from `inertia/types.ts` so `page.flash`, visit callbacks, and flash events are typed.
- Read page-specific props from `defineProps`. Read shared props in pages and components with `usePage().props`; the global bridge supplies their types without a generic.
- Navigate with `Link` from `@adonisjs/inertia/vue`. Use `route`, `params`, and `qs`; the wrapper validates all three and derives the route method.
- Write each menu item inline as a `Link` with its own `route` and `params`. When the app has a styled link component, use it inline in the same way. The styled link component takes the typed props of `Link`, so each route name still checks its params.

- Submit ordinary forms with `Form :options="{ preserveScroll: true }"` from `@adonisjs/inertia/vue`. Its route-bound slot infers field names and error keys from the route validator.
- Disable submit controls while `processing` is true. Use `reset-on-success` for forms that should clear after success.
- Give each independent form an `error-bag`. The `errors` object passed to that form is already scoped to its bag.
- Render validation errors next to their fields. Keep Vine validation on the server; do not duplicate it in Vue.
- Use `useRouter` from `@adonisjs/inertia/vue` for event-driven Inertia visits. Programmatic route bindings use `routeParams`, matching the router's TypeScript API.
- Use `useHttp` from `@adonisjs/inertia/vue` only when the request must not replace the page, change history, or refresh page props.
- Use `inertia.optional()` for data loaded only by an explicit partial reload. Load it with `router.reload({ only: [...] })` from `@inertiajs/vue3`, which preserves scroll.
- Use `inertia.defer()` with Inertia's `Deferred` component for data loaded after first paint. Add `{ rescue: true }` when failure should render the component's rescue slot.
- Put app-wide lookup catalogs in `InertiaMiddleware.share()` with `ctx.inertia.once()`.
- Use page-controller `inertia.once()` only for page-specific cached values.
- Give a once prop an expiry with `{ expiresIn: '30m' }` when stale data would be incorrect.
- Use `inertia.merge()` for shallow list merging and `inertia.deepMerge()` for nested object merging.
- Add `matchOn('<key>')` to a merged prop when responses may contain the same records.
- Use `inertia.scroll()` with `InfiniteScroll` and `Scroll<T>` for infinite pagination. Use `.matchOn('id')` when adjacent pages may overlap.
- Keep filter, sort, and pagination state in the query string with route-mode `qs`. Read it in the controller with `request.input(...)`.
- Render flash notifications once in a persistent layout. Pages do not render their own global flash banners.
- Define layouts under `inertia/layouts/` and attach them with `defineOptions({ layout: DefaultLayout })`.
- Keep render and module scope SSR-safe. Read `window`, `document`, storage, observers, and other browser APIs inside `onMounted` or guarded client-only code.
- Cross the backend/frontend boundary through Inertia props or typed `useHttp` responses.

## Valid Alternatives

- Use `Link href="..."` when the destination is external or is not represented by a generated route. Pass `method` explicitly for a non-GET href.
- Use a route-mode `method` override when one route name is registered for multiple HTTP methods.
- Use `useForm` from `@inertiajs/vue3` when submission cannot be owned by a `Form` element, such as a multi-stage upload or a submit control outside the form.
- Use `getValidationErrors(ctx, { allMessages: true })` when the UI must render every validation error per field. Also set `InertiaConfig.errorValueType` to `string[]`.
- Use an instant `Link` when the destination can render immediately from known local props. Supply `component` and every required page prop through `page-props`; shared props carry over automatically.
- Use `inertia.defer(...).once(...)` when a value should load after first paint and then remain cached across later visits.
- Use `inertia.scroll(...).deferred()` when the first scroll page should also load after first paint. Type the prop as optional.

## Avoid By Default

- Do not import route-aware `Link`, `Form`, `useRouter`, or `useHttp` from `@inertiajs/vue3`; use `@adonisjs/inertia/vue`.
- Do not hardcode internal URLs or call `urlFor` just to add a query string; use `route`, `params`, and `qs`.
- Do not give a menu abstraction untyped `route` and `params` fields, for example `{ route: string; params: Record<string, any> }`. A wrong or missing param then still type-checks. Write the links inline.
- Do not call `fetch` or Axios to load data that should replace or refresh page props; use an Inertia visit or partial reload.
- Do not use `useHttp` for navigation or mutations whose result should update the page; use `Form`, `Link`, or `useRouter`.
- Do not use `useForm` for an ordinary HTML form; use the route-bound `Form` component.
- Do not put flash messages in `share()`; define `flash()` and read `usePage().flash`.
- Do not define a manual `AppSharedProps` mirror or pass an inline generic to `usePage`; bridge `Data.SharedProps` once in `inertia/types.ts`.
- Do not redeclare transformer or paginator data shapes in page files; use generated `Data.*` types and a shared `Paginated<T>` helper when needed.
- Do not mirror server-derived props into refs, for example `ref(props.posts)`. Use the prop directly, and refresh it with `router.reload({ only: ['posts'] })`.
- Do not use `<WhenVisible>` plus a hand-written merge loop for paginator data; use `inertia.scroll()` and `InfiniteScroll`.
- Do not add a client router, such as Vue Router, or a global store, such as Pinia, for server-derived data. Use `Link` with AdonisJS routes, and read the data from page props.
- Do not render global flash notifications in individual pages; render them once in the layout.

## Invalid Patterns

- Do not use `route-params` on Vue `Link` or `Form`; v5 uses `params`. Only `useRouter` and `useHttp` use `routeParams`.
- Do not combine route mode with `href` or `action`. `Link` uses either `route` or `href`; `Form` uses either `route` or `action`.
- Do not nest `optional`, `defer`, `merge`, `deepMerge`, `once`, or `scroll` helpers inside a plain object. Prop helpers resolve only at the top level.
- Do not assume an optional, deferred, or deferred-scroll prop exists on first render. Type it as optional and render a loading branch.
- Do not read flash from `usePage().props.flash`; v5 emits it at `usePage().flash`.
- Do not use `router.cancel()`; Inertia 3 uses `router.cancelAll()`.
- Do not listen for `inertia:invalid` or `inertia:exception`; use `inertia:httpException` and `inertia:networkError`.
- Do not import `hideProgress` or `revealProgress`; use `progress.hide()` and `progress.reveal()`.
- Do not import `@adonisjs/inertia/vite` or configure `ssr.bundle`. SSR entrypoints belong in `@adonisjs/vite` `serverEntrypoints`.
- Do not edit `@generated/*` files by hand — change the application source and run `node ace codegen` when the development server is not running.
- Do not import `app/`, `#models`, `#config`, or other backend modules at runtime inside `inertia/`. Generated `Data.SharedProps` and `Data.FlashMessages` keep middleware types out of the client program.

## Recipes

### Generate and render a typed page

```bash
node ace make:page posts/index
# CREATE: inertia/pages/posts/index.vue
```

```ts title="app/controllers/posts_controller.ts"
import Post from '#models/post'
import PostTransformer from '#transformers/post_transformer'
import type { HttpContext } from '@adonisjs/core/http'

export default class PostsController {
  async index({ inertia }: HttpContext) {
    return inertia.render('posts/index', {
      posts: async () => {
        const posts = await Post.query().orderBy('created_at', 'desc')
        return PostTransformer.transform(posts)
      },
    })
  }
}
```

```vue title="inertia/pages/posts/index.vue"
<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'

defineProps<{ posts: Data.Post[] }>()
</script>

<template>
  <ul>
    <li v-for="post in posts" :key="post.id">
      <Link route="posts.show" :params="{ id: post.id }">
        {{ post.title }}
      </Link>
    </li>
  </ul>
</template>
```

### Type shared props and flash once

```ts title="app/middleware/inertia_middleware.ts"
import UserTransformer from '#transformers/user_transformer'
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import type { InferSharedProps } from '@adonisjs/inertia/types'
import BaseInertiaMiddleware from '@adonisjs/inertia/inertia_middleware'

export default class InertiaMiddleware extends BaseInertiaMiddleware {
  share(ctx: HttpContext) {
    const { auth } = ctx as Partial<HttpContext>

    return {
      errors: ctx.inertia.always(this.getValidationErrors(ctx)),
      user: ctx.inertia.always(
        auth?.user ? UserTransformer.transform(auth.user) : undefined
      ),
    }
  }

  flash(ctx: HttpContext) {
    return {
      success: ctx.session?.flashMessages.get('success') as string | undefined,
      error: ctx.session?.flashMessages.get('error') as string | undefined,
      info: ctx.session?.flashMessages.get('info') as string | undefined,
    }
  }

  async handle(ctx: HttpContext, next: NextFn) {
    await this.init(ctx)
    const output = await next()
    this.dispose(ctx)
    return output
  }
}

declare module '@adonisjs/inertia/types' {
  type MiddlewareSharedProps = InferSharedProps<InertiaMiddleware>
  export interface SharedProps extends MiddlewareSharedProps {}
}
```

```ts title="inertia/types.ts"
import type { Data } from '@generated/data'

declare module '@inertiajs/core' {
  interface InertiaConfig {
    sharedPageProps: Data.SharedProps
    flashDataType: Data.FlashMessages
  }
}
```

### Navigate with a query string

```vue title="inertia/pages/posts/index.vue"
<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
</script>

<template>
  <Link route="posts.index" :qs="{ page: 2, status: 'published' }" prefetch>
    Next page
  </Link>
</template>
```

### Visit a route from an event handler

```vue title="inertia/pages/posts/index.vue"
<script setup lang="ts">
import { useRouter } from '@adonisjs/inertia/vue'

const router = useRouter()

function archivePost(id: number) {
  router.patch(
    { route: 'posts.archive', routeParams: { id } },
    { reason: 'outdated' }
  )
}
</script>

<template>
  <button type="button" @click="archivePost(1)">Archive</button>
</template>
```

### Submit a route-bound form

```vue title="inertia/pages/posts/create.vue"
<script setup lang="ts">
import { Form } from '@adonisjs/inertia/vue'
</script>

<template>
  <Form
    route="posts.store"
    :options="{ preserveScroll: true }"
    reset-on-success
    v-slot="{ errors, processing, wasSuccessful }"
  >
    <label for="title">Title</label>
    <input id="title" name="title" type="text" />
    <p v-if="errors.title" role="alert">{{ errors.title }}</p>

    <button type="submit" :disabled="processing">
      {{ processing ? 'Saving…' : 'Create post' }}
    </button>

    <p v-if="wasSuccessful" role="status">Saved.</p>
  </Form>
</template>
```

### Render flash in a persistent layout

```vue title="inertia/layouts/default.vue"
<script setup lang="ts">
import { onMounted, onUnmounted, watch } from 'vue'
import { usePage } from '@inertiajs/vue3'
import { toast, Toaster } from 'vue-sonner'

const page = usePage()

let stopFlashWatcher: (() => void) | undefined

watch(
  () => page.url,
  () => toast.dismiss('flash')
)

onMounted(() => {
  stopFlashWatcher = watch(
    () => page.flash,
    (flash) => {
      if (flash.error) toast.error(flash.error, { id: 'flash' })
      if (flash.success) toast.success(flash.success, { id: 'flash' })
      if (flash.info) toast.info(flash.info, { id: 'flash' })
    },
    { immediate: true }
  )
})

onUnmounted(() => stopFlashWatcher?.())
</script>

<template>
  <main><slot /></main>
  <Toaster position="top-center" rich-colors />
</template>
```

```vue title="inertia/pages/posts/index.vue"
<script setup lang="ts">
import DefaultLayout from '~/layouts/default.vue'

defineOptions({ layout: DefaultLayout })
</script>

<template>
  <!-- page content -->
</template>
```

### Load an optional prop on demand

```ts title="app/controllers/dashboard_controller.ts"
import AuditLog from '#models/audit_log'
import AuditLogTransformer from '#transformers/audit_log_transformer'
import type { HttpContext } from '@adonisjs/core/http'

export default class DashboardController {
  async show({ inertia }: HttpContext) {
    return inertia.render('dashboard', {
      auditLog: inertia.optional(async () => {
        return AuditLogTransformer.transform(await AuditLog.all())
      }),
    })
  }
}
```

```vue title="inertia/pages/dashboard.vue"
<script setup lang="ts">
import { router } from '@inertiajs/vue3'
import type { Data } from '@generated/data'

defineProps<{ auditLog?: Data.AuditLog[] }>()
</script>

<template>
  <button type="button" @click="router.reload({ only: ['auditLog'] })">
    Load audit log
  </button>
  <p v-if="auditLog">{{ auditLog.length }} entries</p>
</template>
```

### Load a deferred prop with a rescue fallback

```ts title="app/controllers/dashboard_controller.ts"
import AnalyticsSnapshot from '#models/analytics_snapshot'
import type { HttpContext } from '@adonisjs/core/http'

export default class DashboardController {
  async show({ inertia }: HttpContext) {
    return inertia.render('dashboard', {
      analytics: inertia.defer(async () => {
        const snapshot = await AnalyticsSnapshot.query().orderBy('createdAt', 'desc').firstOrFail()
        return snapshot.serialize()
      }, { rescue: true }),
    })
  }
}
```

```vue title="inertia/pages/dashboard.vue"
<script setup lang="ts">
import { Deferred } from '@inertiajs/vue3'

defineProps<{ analytics?: { pageViews: number } }>()
</script>

<template>
  <Deferred data="analytics">
    <template #fallback>Loading analytics…</template>
    <template #rescue>Analytics are temporarily unavailable.</template>
    <p>{{ analytics?.pageViews }} page views</p>
  </Deferred>
</template>
```

### Cache shared lookup data once

Add app-wide catalogs to the existing middleware `share()` method so every page can reuse the same client cache.

```ts title="app/middleware/inertia_middleware.ts"
import Category from '#models/category'
import CategoryTransformer from '#transformers/category_transformer'

// ...other imports and the class from the recipe above

async share(ctx: HttpContext) {
  return {
    errors: ctx.inertia.always(this.getValidationErrors(ctx)),
    categories: ctx.inertia.once(
      async () => CategoryTransformer.transform(await Category.all()),
      { expiresIn: '30m' }
    ),
  }
}
```

### Build infinite scroll

```ts title="app/controllers/posts_controller.ts"
import Post from '#models/post'
import PostTransformer from '#transformers/post_transformer'
import type { HttpContext } from '@adonisjs/core/http'

export default class PostsController {
  async index({ inertia, request }: HttpContext) {
    return inertia.render('posts/index', {
      posts: inertia
        .scroll(async () => {
          const posts = await Post.query()
            .orderBy('created_at', 'desc')
            .paginate(request.input('page', 1), 20)
          return PostTransformer.paginate(posts.all(), posts.getMeta())
        })
        .matchOn('id'),
    })
  }
}
```

```vue title="inertia/pages/posts/index.vue"
<script setup lang="ts">
import { InfiniteScroll } from '@inertiajs/vue3'
import type { Scroll } from '@adonisjs/inertia/types'
import type { Data } from '@generated/data'

defineProps<{ posts: Scroll<Data.Post> }>()
</script>

<template>
  <InfiniteScroll data="posts">
    <article v-for="post in posts.data" :key="post.id">{{ post.title }}</article>
  </InfiniteScroll>
</template>
```

### Make a typed non-Inertia request

Use this only when the response should not replace the current page. The route controller must return its result through `serialize()` so the generated response type matches the browser value.

```ts title="start/routes.ts"
import { controllers } from '#generated/controllers'
import router from '@adonisjs/core/services/router'

router.get('/posts/:id/lookup', [controllers.Posts, 'lookup']).as('posts.lookup')
```

```ts title="app/controllers/posts_controller.ts"
import Post from '#models/post'
import PostTransformer from '#transformers/post_transformer'
import type { HttpContext } from '@adonisjs/core/http'

export default class PostsController {
  async lookup({ params, serialize }: HttpContext) {
    const post = await Post.findOrFail(params.id)
    return serialize(PostTransformer.transform(post))
  }
}
```

```vue title="inertia/components/post_lookup.vue"
<script setup lang="ts">
import { useHttp } from '@adonisjs/inertia/vue'

const request = useHttp({ route: 'posts.lookup', routeParams: { id: 1 } })
</script>

<template>
  <button type="button" :disabled="request.processing" @click="request.submit()">
    Look up post
  </button>
  <p v-if="request.response">{{ request.response.data.title }}</p>
</template>
```
