# Pagination: Inertia Vue

## Contents

Read when an Inertia Vue page shows paginated data.

- Show a bounded page of records in an Inertia Vue list
- Preserve filtering or ordering while moving between pages
- Include related data without breaking pagination
- Keep paginator-backed page props correctly typed
- Build navigation links without losing the current list state

## Recommended Defaults

- Paginate via `.paginate(page, perPage)` on the database, model, or relationship query builder. `perPage` defaults to `20`.
- Paginate with `Model.query().paginate(...)`. It returns a `ModelPaginator` of model instances for the transformer.
- Use `db.from(...).paginate(...)` only when the rows have no model. It returns a `SimplePaginator` of plain objects.
- Pair every `.paginate(...)` with an explicit `.orderBy(...)`. Without stable ordering, rows can repeat or skip across pages.
- Read `page` from `request.input('page', 1)`.
- Bound `perPage` via `Math.min(Number(request.input('perPage', 20)), 100)`.
- Preload every relationship the transformer reads before `.paginate(...)`.
- Pass paginator output to `inertia.render(...)` via `Transformer.paginate(paginator.all(), paginator.getMeta())`. The Inertia adapter resolves the transformer output directly into `{ data, metadata }`.
- Use `paginator.getMeta()` for serialization.
- Use instance properties (`currentPage`, `lastPage`, `total`, `hasTotal`, `hasPages`, `hasMorePages`, `isEmpty`) for branching on the server.
- Type page props inline with `defineProps<{ ... }>()`.
- Reference row types from `Data.*` via `import { Data } from '@generated/data'`.
- Define `Paginated<T>` once in `inertia/types.ts` and import it from every paginated page. Re-declaring `{ data, metadata }` inline drifts the metadata type.
- Import `Link` and `Form` from `@adonisjs/inertia/vue`.
- Use the `route` prop on `Link` and `Form`, with `params` and `qs` for the page number and the filters. The wrapper derives the HTTP method from the route definition.
- Paginate relationships by lazy-loading on a fetched parent: `parent.related('rel').query().paginate(...)`. Works on `hasMany`, `manyToMany`, `hasManyThrough`.

## Valid Alternatives

- Use `for (const row of paginator)` or `paginator.map(...)` when server code reads the rows before the transformer runs. The paginator extends `Array`.

## Avoid By Default

- Do not call `.paginate(...)` without an `.orderBy(...)` — use `.orderBy('created_at', 'desc').paginate(page, perPage)`.
- Do not accept unbounded user-supplied `perPage` — clamp via `Math.min(Number(request.input('perPage', 20)), <max>)`.

- Do not hand-construct page URLs. Use `<Link route="posts.index" :qs="{ page }">`.

## Invalid Patterns

- Do not call `.paginate(...)` inside a `preload` callback — `preload` cannot express per-parent page boundaries; it throws. Use `parent.related('rel').query().paginate(page, perPage)` on the fetched parent.
- Do not call `.paginate(...)` on `belongsTo` or `hasOne` — they resolve to at most one record; it throws. Use `preload('rel')` to load the single related record.
- Do not pass the paginator to `inertia.render` as it is or wrapped in `serialize(...)` — the `Data.*` generated types rely on transformer output. Use `Transformer.paginate(paginator.all(), paginator.getMeta())`.
- Do not import `Link` or `Form` from `@inertiajs/vue3` — use `@adonisjs/inertia/vue` so route names and type-safe params resolve.
- Do not use type-inference helpers (`InferPageProps` or similar wrapped-generic helpers) on Vue page props — declare the prop shape inline with `defineProps<{ ... }>()`. Vue's inference for wrapped generics produces unhelpful errors.
- Do not re-declare the `{ data: T[], metadata: { ... } }` paginator shape inline in each page — define `Paginated<T>` once in `inertia/types.ts` and reuse it.

## Recipes

### Define `Paginated<T>` once in `inertia/types.ts`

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

### Generate the transformers

The starter kit ships `UserTransformer` in `app/transformers/user_transformer.ts`.

```bash
node ace make:transformer post
node ace make:transformer comment
```

```ts title="app/transformers/post_transformer.ts"
import Post from '#models/post'
import UserTransformer from '#transformers/user_transformer'
import { BaseTransformer } from '@adonisjs/core/transformers'

export default class PostTransformer extends BaseTransformer<Post> {
  toObject() {
    return {
      ...this.pick(this.resource, ['id', 'title', 'createdAt']),
      author: UserTransformer.transform(this.whenLoaded(this.resource.author)),
    }
  }
}
```

```ts title="app/transformers/comment_transformer.ts"
import Comment from '#models/comment'
import UserTransformer from '#transformers/user_transformer'
import { BaseTransformer } from '@adonisjs/core/transformers'

export default class CommentTransformer extends BaseTransformer<Comment> {
  toObject() {
    return {
      ...this.pick(this.resource, ['id', 'body', 'createdAt']),
      author: UserTransformer.transform(this.whenLoaded(this.resource.author)),
    }
  }
}
```

### Name the routes the links use

```ts title="start/routes.ts"
import router from '@adonisjs/core/services/router'
import { controllers } from '#generated/controllers'

router.get('/posts', [controllers.Posts, 'index']).as('posts.index')
router.get('/posts/:postId/comments', [controllers.PostComments, 'index']).as('post_comments.index')
```

### Paginate a list endpoint

```ts title="app/controllers/posts_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'
import Post from '#models/post'
import PostTransformer from '#transformers/post_transformer'

export default class PostsController {
  async index({ request, inertia }: HttpContext) {
    const status = request.input('status')

    return inertia.render('posts/index', {
      posts: async () => {
        const page = Number(request.input('page', 1))
        const perPage = Math.min(Number(request.input('perPage', 20)), 100)

        const posts = await Post
          .query()
          .if(status, (query) => query.where('status', status))
          .preload('author')
          .orderBy('created_at', 'desc')
          .paginate(page, perPage)

        return PostTransformer.paginate(posts.all(), posts.getMeta())
      },
      status: status ?? null,
    })
  }
}
```

```vue title="inertia/pages/posts/index.vue"
<script setup lang="ts">
import { computed } from 'vue'
import { Link } from '@adonisjs/inertia/vue'
import type { Paginated } from '~/types'
import { Data } from '@generated/data'

const props = defineProps<{
  posts: Paginated<Data.Post>
  status: string | null
}>()

const filters = computed(() => ({
  perPage: props.posts.metadata.perPage,
  ...(props.status ? { status: props.status } : {}),
}))
</script>

<template>
  <ul>
    <li v-for="post in posts.data" :key="post.id">{{ post.title }}</li>
  </ul>

  <nav v-if="posts.metadata.lastPage > 1">
    <Link
      v-if="posts.metadata.currentPage > 1"
      route="posts.index"
      :qs="{ ...filters, page: posts.metadata.currentPage - 1 }"
    >
      Previous
    </Link>
    <span>Page {{ posts.metadata.currentPage }} of {{ posts.metadata.lastPage }}</span>
    <Link
      v-if="posts.metadata.currentPage < posts.metadata.lastPage"
      route="posts.index"
      :qs="{ ...filters, page: posts.metadata.currentPage + 1 }"
    >
      Next
    </Link>
  </nav>
</template>
```

### Paginate a sub-resource for a detail page

```ts title="app/controllers/post_comments_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'
import Post from '#models/post'
import PostTransformer from '#transformers/post_transformer'
import CommentTransformer from '#transformers/comment_transformer'

export default class PostCommentsController {
  async index({ params, request, inertia }: HttpContext) {
    const post = await Post.findOrFail(params.postId)

    return inertia.render('posts/show', {
      post: PostTransformer.transform(post),
      comments: async () => {
        const comments = await post
          .related('comments')
          .query()
          .preload('author')
          .orderBy('created_at', 'desc')
          .paginate(Number(request.input('page', 1)), 20)

        return CommentTransformer.paginate(comments.all(), comments.getMeta())
      },
    })
  }
}
```

```vue title="inertia/pages/posts/show.vue"
<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
import type { Paginated } from '~/types'
import { Data } from '@generated/data'

defineProps<{
  post: Data.Post
  comments: Paginated<Data.Comment>
}>()
</script>

<template>
  <h1>{{ post.title }}</h1>

  <ul>
    <li v-for="comment in comments.data" :key="comment.id">{{ comment.body }}</li>
  </ul>

  <nav v-if="comments.metadata.lastPage > 1">
    <Link
      v-if="comments.metadata.currentPage > 1"
      route="post_comments.index"
      :params="{ postId: post.id }"
      :qs="{ page: comments.metadata.currentPage - 1 }"
    >
      Previous
    </Link>
    <Link
      v-if="comments.metadata.currentPage < comments.metadata.lastPage"
      route="post_comments.index"
      :params="{ postId: post.id }"
      :qs="{ page: comments.metadata.currentPage + 1 }"
    >
      Next
    </Link>
  </nav>
</template>
```
