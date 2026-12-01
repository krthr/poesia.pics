# Transformers: Inertia Vue

## Contents

Read when model or query data must be renamed, formatted, or reshaped before entering Inertia Vue page props.

- Expose model data through a deliberate Vue page-prop contract
- Rename, format, or compute fields before they reach the page
- Include related resources without leaking model serialization
- Shape one resource, a collection, or paginated results consistently
- Keep page props aligned with generated transformer data types
- Produce a different representation or deeper relationship graph for one page

## Recommended Defaults

- Generate transformers with `node ace make:transformer <name>`.
- Author one transformer per resource.
- Type `BaseTransformer<TResource>` to the input shape.
- The development server, or `node ace codegen`, writes the `Data.<Resource>` type of each transformer to `@generated/data`.
- Define the response shape in `toObject()`.
- Return `this.pick(this.resource, [...])` directly for pure column whitelists.
- Spread `...this.pick(...)` then add fields when the shape also computes or relates.
- Make `toObject()` async only when it awaits external work.
- Wrap Lucid relations in `RelatedTransformer.transform(this.whenLoaded(this.resource.<rel>))`. Missing preloads return `undefined` and Inertia omits the key.
- Preload every wrapped relation in the controller.
- Define variants as additional methods named `for<Purpose>()`.
- Spread `await this.toObject()` inside a variant, then add or override fields.
- Select a variant with `Transformer.transform(resource).useVariant('forPurpose')` (type-checked).
- Build single resources and arrays with `Transformer.transform(...)` — handles both arities.
- Build paginated results with `Transformer.paginate(rows, meta)`. The page receives `{ data, metadata }`.
- Return transformer output from the prop that loads its data: `inertia.render('posts/index', { posts: async () => PostTransformer.transform(await Post.all()) })`.
- Type page props inline with `defineProps<{ key: Data.<Resource> }>()`. Import `Data` from `@generated/data`.
- Type a variant prop as `Data.<Resource>.Variants['forX']`.
- Format every user-facing value on the backend.
- Carry formatted values as `{ raw, formatted }`. The page renders `value.formatted` directly.
- Use `i18n.*` formatters for locale-aware values.
- Use `string.bytes.format(...)` from `@adonisjs/core/helpers/string` for byte sizes.
- Keep `raw` in a form the page can sort or compute on: the number itself, or the date as an ISO string.
- Reach `i18n` (or other request-scoped services) by marking `toObject()` with `@inject()` and accepting `(ctx: HttpContext)`.
- `ctx.i18n` exists only when `@adonisjs/i18n` is configured and its locale-detection middleware is registered.
- Pass per-request data through an extended constructor, as the second argument of `Transformer.transform(resource, extra)`.
- Set `.depth(n)` at the top-level call site only when the prop exposes deeper graphs (default `1`).

## Valid Alternatives

- Use a ternary on the relation reference (`this.resource.author ? UserTransformer.transform(this.resource.author) : null`) when the absent case must emit a non-`undefined` value.

## Avoid By Default

- Do not return `this.resource.serialize()` or `this.resource.toJSON()` from `toObject()`. Use an explicit `this.pick(this.resource, [...])` whitelist.
- Do not branch shape inside `toObject()` via `if (variant === ...)`. Use a `for<Purpose>()` variant method.
- Do not duplicate transformer shape inline at controller call sites. Use the resource's transformer for every render.
- Do not pre-instantiate (`new PostTransformer(post).toObject()`). Use `PostTransformer.transform(post)`.
- Do not pass a paginator instance to `Transformer.transform(...)`. Use `Transformer.paginate(paginator.all(), paginator.getMeta())`.
- Do not raise `.depth(n)` to compensate for missing preloads. Use `.preload('<rel>')` on the query for every level the transformer reads.
- Do not wrap transformer output in `serialize(...)` before `inertia.render(...)`. Use the transformer result as the prop value.
- Do not use `InertiaProps`, `SharedProps`, `InferSharedProps`, or `InferPageProps` from `@adonisjs/inertia/types` to type Vue page props — they break Vue inference. Use `defineProps<{ ... }>()` inline.
- Do not redeclare page-prop shapes inline (`type Props = { post: { id: number; title: string } }`). Use `Data.<Resource>` from `@generated/data`.
- Do not call `Intl.*` or `toLocaleString` on a page. Use a `{ raw, formatted }` value formatted in the transformer.
- Do not stuff per-request data into `this.resource`. Use an extra constructor parameter, passed as `Transformer.transform(resource, extra)`.

## Invalid Patterns

- Do not return a Lucid model directly from a controller (`return post`). Use `inertia.render('page', { post: PostTransformer.transform(post) })`.
- Do not return `JSON.stringify(model)` or any raw model from an Inertia Vue controller. Use `inertia.render(...)` with a transformer prop.
- Do not pass an unwrapped relation that a query may not preload (`UserTransformer.transform(this.resource.author)`). Use `UserTransformer.transform(this.whenLoaded(this.resource.author))`.
- Do not issue database queries inside a transformer. Use `.preload('<rel>')` on the controller query and read the relation via `this.whenLoaded(...)`.
- Do not validate inbound request data with a transformer. Use `request.validateUsing(<validator>)`.
- Do not call `.depth(...)` on a nested transformer inside `toObject()` (`CommentTransformer.transform(...).depth(2)`). Use `.depth(n)` on the top-level transformer passed to `inertia.render(...)`.

## Recipes

### Generate a transformer

```bash
node ace make:transformer post
```

### Whitelist columns

```ts title="app/transformers/post_transformer.ts"
import Post from '#models/post'
import { BaseTransformer } from '@adonisjs/core/transformers'

export default class PostTransformer extends BaseTransformer<Post> {
  toObject() {
    return this.pick(this.resource, ['id', 'title', 'content', 'createdAt', 'updatedAt'])
  }
}
```

### Compose a relation through `whenLoaded`

`UserTransformer` and `CommentTransformer` follow the `### Whitelist columns` recipe.

```ts title="app/transformers/post_transformer.ts"
import Post from '#models/post'
import UserTransformer from '#transformers/user_transformer'
import { BaseTransformer } from '@adonisjs/core/transformers'

export default class PostTransformer extends BaseTransformer<Post> {
  toObject() {
    return {
      ...this.pick(this.resource, ['id', 'title', 'content', 'createdAt', 'updatedAt']),
      author: UserTransformer.transform(this.whenLoaded(this.resource.author)),
    }
  }
}
```

### Render a single resource

```ts title="app/controllers/posts_controller.ts"
import Post from '#models/post'
import PostTransformer from '#transformers/post_transformer'
import type { HttpContext } from '@adonisjs/core/http'

export default class PostsController {
  async show({ inertia, params }: HttpContext) {
    return inertia.render('posts/show', {
      post: async () => {
        const post = await Post.query().where('id', params.id).preload('author').firstOrFail()
        return PostTransformer.transform(post)
      },
    })
  }
}
```

```vue title="inertia/pages/posts/show.vue"
<script setup lang="ts">
import { Data } from '@generated/data'

defineProps<{
  post: Data.Post
}>()
</script>

<template>
  <article>
    <h1>{{ post.title }}</h1>
    <p>{{ post.content }}</p>
    <small v-if="post.author">by {{ post.author.fullName }}</small>
  </article>
</template>
```

### Render an array

```ts title="app/controllers/posts_controller.ts"
import Post from '#models/post'
import PostTransformer from '#transformers/post_transformer'
import type { HttpContext } from '@adonisjs/core/http'

export default class PostsController {
  async index({ inertia }: HttpContext) {
    return inertia.render('posts/index', {
      posts: async () => {
        const posts = await Post.query().preload('author').orderBy('created_at', 'desc')
        return PostTransformer.transform(posts)
      },
    })
  }
}
```

```vue title="inertia/pages/posts/index.vue"
<script setup lang="ts">
import { Data } from '@generated/data'

defineProps<{
  posts: Data.Post[]
}>()
</script>

<template>
  <ul>
    <li v-for="post in posts" :key="post.id">{{ post.title }}</li>
  </ul>
</template>
```

### Render a paginator

```ts title="app/controllers/posts_controller.ts"
import Post from '#models/post'
import PostTransformer from '#transformers/post_transformer'
import type { HttpContext } from '@adonisjs/core/http'

export default class PostsController {
  async index({ inertia, request }: HttpContext) {
    return inertia.render('posts/index', {
      posts: async () => {
        const posts = await Post.query()
          .preload('author')
          .orderBy('created_at', 'desc')
          .paginate(request.input('page', 1), 20)

        return PostTransformer.paginate(posts.all(), posts.getMeta())
      },
    })
  }
}
```

```ts title="inertia/types.ts"
export type Paginated<T> = {
  data: T[]
  metadata: {
    total: number
    perPage: number
    currentPage: number
    lastPage: number
    firstPage: number
    firstPageUrl: string
    lastPageUrl: string
    nextPageUrl: string | null
    previousPageUrl: string | null
  }
}
```

`~/` is the alias of `inertia/`.

```vue title="inertia/pages/posts/index.vue"
<script setup lang="ts">
import { Data } from '@generated/data'
import type { Paginated } from '~/types'

defineProps<{
  posts: Paginated<Data.Post>
}>()
</script>

<template>
  <ul>
    <li v-for="post in posts.data" :key="post.id">{{ post.title }}</li>
  </ul>
  <p>Page {{ posts.metadata.currentPage }} of {{ posts.metadata.lastPage }}</p>
</template>
```

### Format values as `{ raw, formatted }`

```ts title="app/transformers/post_transformer.ts"
import Post from '#models/post'
import { BaseTransformer } from '@adonisjs/core/transformers'
import string from '@adonisjs/core/helpers/string'

export default class PostTransformer extends BaseTransformer<Post> {
  toObject() {
    return {
      ...this.pick(this.resource, ['id', 'title', 'content']),
      attachmentSize: {
        raw: this.resource.attachmentSize,
        formatted: string.bytes.format(this.resource.attachmentSize),
      },
    }
  }
}
```

```vue title="inertia/pages/posts/show.vue"
<script setup lang="ts">
import { Data } from '@generated/data'

defineProps<{
  post: Data.Post
}>()
</script>

<template>
  <article>
    <h1>{{ post.title }}</h1>
    <p>Attachment: {{ post.attachmentSize.formatted }}</p>
    <p>{{ post.content }}</p>
  </article>
</template>
```

### Reach request-scoped services with `@inject()`

```ts title="app/transformers/post_transformer.ts"
import Post from '#models/post'
import { inject } from '@adonisjs/core'
import { HttpContext } from '@adonisjs/core/http'
import { BaseTransformer } from '@adonisjs/core/transformers'

export default class PostTransformer extends BaseTransformer<Post> {
  @inject()
  toObject({ i18n }: HttpContext) {
    return {
      ...this.pick(this.resource, ['id', 'title', 'content']),
      publishedAt: {
        raw: this.resource.publishedAt.toISO(),
        formatted: i18n.formatDate(this.resource.publishedAt, { dateStyle: 'medium' }),
      },
      price: {
        raw: this.resource.price,
        formatted: i18n.formatCurrency(this.resource.price, { currency: 'USD' }),
      },
    }
  }
}
```

### Define a variant and select it

Variants spread the default shape so list and detail share a base. The variant call site preloads the extra relations.

```ts title="app/transformers/post_transformer.ts"
import Post from '#models/post'
import CommentTransformer from '#transformers/comment_transformer'
import UserTransformer from '#transformers/user_transformer'
import { BaseTransformer } from '@adonisjs/core/transformers'

export default class PostTransformer extends BaseTransformer<Post> {
  toObject() {
    return {
      ...this.pick(this.resource, ['id', 'title', 'createdAt', 'updatedAt']),
      author: UserTransformer.transform(this.whenLoaded(this.resource.author)),
    }
  }

  async forDetailedView() {
    return {
      ...(await this.toObject()),
      content: this.resource.content,
      comments: CommentTransformer.transform(this.whenLoaded(this.resource.comments)),
    }
  }
}
```

```ts title="app/controllers/posts_controller.ts"
import Post from '#models/post'
import PostTransformer from '#transformers/post_transformer'
import type { HttpContext } from '@adonisjs/core/http'

export default class PostsController {
  async show({ inertia, params }: HttpContext) {
    return inertia.render('posts/show', {
      post: async () => {
        const post = await Post.query()
          .where('id', params.id)
          .preload('author')
          .preload('comments', (q) => q.preload('author'))
          .firstOrFail()

        return PostTransformer.transform(post).useVariant('forDetailedView')
      },
    })
  }
}
```

```vue title="inertia/pages/posts/show.vue"
<script setup lang="ts">
import { Data } from '@generated/data'

defineProps<{
  post: Data.Post.Variants['forDetailedView']
}>()
</script>

<template>
  <article>
    <h1>{{ post.title }}</h1>
    <div v-html="post.content" />
    <ul>
      <li v-for="comment in post.comments" :key="comment.id">
        {{ comment.body }}
      </li>
    </ul>
  </article>
</template>
```

### Pass per-request data through a custom constructor

```ts title="app/transformers/post_transformer.ts"
import Post from '#models/post'
import { BaseTransformer } from '@adonisjs/core/transformers'

export default class PostTransformer extends BaseTransformer<Post> {
  #likedPostIds: number[]

  constructor(resource: Post, likedPostIds: number[]) {
    super(resource)
    this.#likedPostIds = likedPostIds
  }

  toObject() {
    return {
      ...this.pick(this.resource, ['id', 'title', 'content', 'createdAt']),
      isLiked: this.#likedPostIds.includes(this.resource.id),
    }
  }
}
```

```ts title="app/controllers/posts_controller.ts"
import Post from '#models/post'
import PostTransformer from '#transformers/post_transformer'
import type { HttpContext } from '@adonisjs/core/http'

export default class PostsController {
  async index({ auth, inertia }: HttpContext) {
    return inertia.render('posts/index', {
      posts: async () => {
        const user = auth.getUserOrFail()
        const liked = await user.related('likedPosts').query().select('id')
        const likedIds = liked.map((row) => row.id)

        const posts = await Post.query().orderBy('created_at', 'desc')
        return PostTransformer.transform(posts, likedIds)
      },
    })
  }
}
```

### Render a non-Lucid source

`this.pick` works on plain objects; `this.whenLoaded` does not — it requires a Lucid relation.

```ts title="app/transformers/health_check_transformer.ts"
import { BaseTransformer } from '@adonisjs/core/transformers'

export type HealthCheck = {
  service: string
  status: 'ok' | 'degraded' | 'down'
  latencyMs: number
  checkedAt: Date
  internalNotes: string
}

export default class HealthCheckTransformer extends BaseTransformer<HealthCheck> {
  toObject() {
    return {
      ...this.pick(this.resource, ['service', 'status', 'latencyMs', 'checkedAt']),
      healthy: this.resource.status === 'ok',
    }
  }
}
```

```ts title="app/controllers/health_controller.ts"
import HealthCheckTransformer, {
  type HealthCheck,
} from '#transformers/health_check_transformer'
import type { HttpContext } from '@adonisjs/core/http'

export default class HealthController {
  async show({ inertia }: HttpContext) {
    return inertia.render('health/show', {
      check: () => {
        const check: HealthCheck = {
          service: 'api',
          status: 'ok',
          latencyMs: 12,
          checkedAt: new Date(),
          internalNotes: 'omitted from props',
        }

        return HealthCheckTransformer.transform(check)
      },
    })
  }
}
```

### Raise relationship depth

```ts title="app/controllers/users_controller.ts"
import User from '#models/user'
import UserTransformer from '#transformers/user_transformer'
import type { HttpContext } from '@adonisjs/core/http'

export default class UsersController {
  async show({ inertia, params }: HttpContext) {
    return inertia.render('users/show', {
      user: async () => {
        const user = await User.query()
          .where('id', params.id)
          .preload('posts', (q) => q.preload('comments'))
          .firstOrFail()

        return UserTransformer.transform(user).depth(2)
      },
    })
  }
}
```
