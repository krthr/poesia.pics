# Models

## Contents

Read when a database table must be read or changed through an application model.

- Represent a database table with an application model
- Find, create, update, delete, or upsert records through that model
- Add reusable query scopes or lifecycle behavior
- Correct a generated column mapping or compose a model mixin
- Pass model data to a response without relying on implicit serialization

## Recommended Defaults

- Models live in `app/models/<name>.ts` as a default-exported class extending the generated schema class from `#database/schema`.
- The schema class carries column definitions; the model carries behavior (relationships, hooks, scopes, getters, custom methods, column overrides).
- Treat `database/schema.ts` as a generated file. Never hand-edit.
- Scaffold a new model via `node ace make:model <Name> --migration --controller --transformer`.
- Add `--factory` when seeding or testing is planned.
- Set static configuration only when it differs from the default:
  - `static table` (default: snake_case plural of the class name)
  - `static primaryKey` (default: `'id'`)
  - `static connection` (default: the default connection)
  - `static selfAssignPrimaryKey` (default: `false`)
- Apply mixins via `compose(Base, mixinFactory1(), mixinFactory2())` from `@adonisjs/core/helpers`. Last argument wins for overlapping members.
- Pass a lazy callback (`() => import('#models/user')`) when a config / preload / provider needs a model reference. Static imports at the top level pull Lucid decorators and the generated schema into the boot graph.
- Place enums and runtime constants in `app/values/<name>.ts`. Place pure type-only exports in `types/<name>.ts`.
- Import values through `#values/<name>`. Add `"#values/*": "./app/values/*.js"` to `imports` in `package.json` when it is missing.
- Use `await model.refresh()` after DB-side defaults or triggers populate columns.
- Use `model.useTransaction(trx)` to bind a freshly constructed instance to a transaction.
- Use `findOrFail(pk)` / `firstOrFail()` when a missing row should surface as a 404.
- Use `findBy(col, val)` or `findBy({ col: val, ... })` for non-PK lookups (with `*OrFail` variants).
- Use `Model.query()` when the lookup needs ordering, joins, scopes, preloads, or conditional filters.
- For creates, use `Model.create(data)` for the full hook pipeline.
- Use `new Model()` then `save()` when the code sets attributes one by one before the write.
- Use `createMany(rows)` for small batches that need hooks; reach for `db.table(name).multiInsert(...)` when the batch is large and hooks are not required.
- For updates, load → mutate → `save()` so hooks and auto-timestamps run.
- Prefer `merge({...}).save()` over `fill({...}).save()` on a loaded instance. `fill` replaces the attribute bag; `merge` patches selected keys.
- Reach for bulk `Model.query().where(...).update({...})` only when the row should bypass hooks and auto-timestamps.
- For deletes, `await model.delete()` for hook-aware deletes. `Model.query().where(...).delete()` and `Model.truncate(cascade?)` bypass hooks.
- For upserts:
  - `firstOrCreate(search, create)` when the row must exist after the call, and a found row stays as it is.
  - `firstOrNew(search, create)` when the code changes a new row before it saves it. It returns an unsaved instance when no match exists.
  - `updateOrCreate(search, save)` when a found row must also get the new values. It always writes.
  - Batch helpers (`fetchOrCreateMany`, `fetchOrNewUpMany`, `updateOrCreateMany`) take `keyOrKeys` (compound key as array) and rows; wrap writes in a managed transaction.
- Pass `{ allowExtraProperties: true }` to `create` / `fill` / `merge` only when intentionally accepting unknown keys — default throws.
- Reserve `*Quietly` variants (`createQuietly`, `createManyQuietly`, `saveQuietly`, `deleteQuietly`) for seeders, migrations, and restore flows.
- Author hooks via decorators from `@adonisjs/lucid/orm` for model-intrinsic behavior.
- Use `Model.before(event, handler)` / `Model.after(event, handler)` (event names without prefix: `save`, `create`, `update`, `delete`, `find`, `fetch`, `paginate`) for cross-cutting concerns registered from a provider, plugin, or test setup.
- In any hook that mutates a column, check `model.$dirty.<column>` so the hook is idempotent across saves.
- Guard `after*` hooks that trigger external side effects (mail, queue, cache, webhook) with `model.$trx?.after('commit', fn)` and fall through to direct execution when `$trx` is undefined. `after*` fires before commit, so unguarded side effects can run while the row later rolls back.
- Define query scopes via `scope()` from `@adonisjs/lucid/orm` and assign to a static property. Apply via `Model.query().withScopes((scopes) => scopes.name(args))` (alias `apply(cb)`).
- Compose scopes by calling `query.withScopes(...)` from inside another scope callback, including inside `preload` callbacks.
- Override generated columns at the model level when the override applies to one model — redeclare with `@column({ ... })` on the property.
- Reach for schema rules in `database/schema_rules.ts` only when the override should affect every consumer.
- Store enum-shaped columns as a `tinyint` (or other integer type) backed by an exported `as const` object in `app/values/<name>.ts` that doubles as the runtime value and TypeScript type. Native database enum columns are painful to evolve.
- Serialize models through AdonisJS transformers extending `BaseTransformer` from `@adonisjs/core/transformers`.
- Use `Transformer.transform(resource)` for a single model or array. Use `Transformer.paginate(rows, meta)` for paginators.
- Implement `toObject()` (sync or async) using `this.pick(this.resource, [...])` for whitelisted keys.
- Define variants as extra methods (e.g., `forDetailedView`) and select with `.useVariant('forDetailedView')`.
- Deliver transformer output through `serialize(Transformer.transform(...))` for API responses, or pass directly to `inertia.render(page, { key: Transformer.transform(...) })`.
- Always preload every relationship the transformer reads. Use `this.whenLoaded(relation)` in the transformer when some endpoints skip the preload.
- Format `@column.date` / `@column.dateTime` Luxon `DateTime` columns explicitly in the transformer with `.toFormat(...)` or `.toRelative()` only when the default ISO 8601 from `toJSON()` is not what the frontend needs.

## Valid Alternatives

- Use `consume` / `prepare` or TypeScript getters / setters for transformations. `prepare` runs automatically on every insert and update; getters fit read-side derivations across multiple columns.
- Use `static connection` for compile-time binding, runtime `model.useConnection(name)` for per-request tenant resolution.
- Use `Model.query().pojo()` when plain objects are wanted instead of model instances (skips `afterFind` / `afterFetch`).

## Avoid By Default

- Do not call `Model.all()`. Use `Model.query().orderBy(...).limit(n)` or `.paginate(page, perPage)`.
- Do not run unconditional work inside a persistence hook. Use a `model.$dirty.<column>` check first.
- Do not call `fill` on a loaded instance. Use `merge`.
- Do not hand-edit `database/schema.ts`. Use a model-level `@column` override or a rule in `database/schema_rules.ts`.
- Do not use native database enum columns. Use a `tinyint` column with an exported `as const` object.
- Do not call `findMany` when input-order preservation matters. Use `Model.query().whereIn(...).orderBy(...)` or sort after the fetch.
- Do not use bulk `Model.query().update(...)` or `.delete()` when each row should run hooks or refresh auto-timestamps. Use load → mutate → `save()`.
- Do not fire external side effects from `after*` hooks without the `$trx` guard. Use `model.$trx?.after('commit', fn)`.
- Do not preload relationships from inside a hook. Use `.preload(relation)` on the query in the controller or service.
- Do not run async computation inside a getter; `pick` cannot resolve it. Use an async `toObject` that spreads the picked fields alongside the computed values.

## Invalid Patterns

- Do not export anything other than the model class from a model file. Use `app/values/` for enums and `types/` for types. Use the `code-placement` skill for other code.
- Do not import a model at the top level of `config/*`, `start/*`, or any preload file. Use a lazy callback (`() => import('#models/user')`).
- Do not apply mixins via inheritance chaining (`class User extends Mixin(Base) {}`) or prototype mutation. Use `compose(Base, mixin1(), mixin2())`.
- Do not call `save()` on an instance after `delete()` — throws once `$isDeleted` is set. Use `Model.create(...)` to write the row again.
- Do not pass keys that are not declared on the model to `create`, `fill`, or `merge` without `{ allowExtraProperties: true }` — throws.
- Do not read a relationship in a transformer that the query did not preload. Use `.preload(relation)` on the query, or `this.whenLoaded(...)` when some endpoints skip the preload.
- Do not serialize a model for an API response via `JSON.stringify(model)`. Use `serialize(Transformer.transform(resource))`.
- Do not set `static selfAssignPrimaryKey = true` without actually assigning the primary key before save. Use a `@beforeCreate()` hook that sets it, such as `post.id = randomUUID()`.
- Do not re-declare a column on the model with a type the generated type cannot hold. Use a narrower type of the generated one, or a rule in `database/schema_rules.ts` to change the generated type.
- Do not treat bigint columns as JavaScript `number`; drivers may return strings. Use `Number(value)` where the value is read, or `BigInt(value)` when it can pass `Number.MAX_SAFE_INTEGER`.

## Recipes

### Scaffold a model with related artifacts

```sh
node ace make:model Post --migration --controller --transformer
```

### Configure a model

```ts title="app/models/user.ts"
import { UserSchema } from '#database/schema'

export default class User extends UserSchema {
  static table = 'app_users'
  static primaryKey = 'user_id'
  static connection = 'replica_read'
  static selfAssignPrimaryKey = true
}
```

### Apply mixins with `compose`

`compose(...)` returns a class that includes every mixin in order. The last argument's behavior wins when two mixins define the same member.

```ts title="app/models/user.ts"
import hash from '@adonisjs/core/services/hash'
import { compose } from '@adonisjs/core/helpers'
import { withAuthFinder } from '@adonisjs/auth/mixins/lucid'
import { UserSchema } from '#database/schema'

export default class User extends compose(UserSchema, withAuthFinder(hash)) {}
```

### Lazy-load a model in a config or preload file

```ts title="config/auth.ts"
import { defineConfig } from '@adonisjs/auth'

export default defineConfig({
  authenticators: {
    web: {
      driver: 'session',
      provider: () => import('#models/user'),
    },
  },
})
```

### Add custom methods and derived getters

```ts title="app/models/subscription.ts"
import { DateTime } from 'luxon'
import { SubscriptionSchema } from '#database/schema'

export default class Subscription extends SubscriptionSchema {
  isActive(): boolean {
    return this.cancelledAt === null && this.expiresAt > DateTime.now()
  }

  async cancel(reason: string) {
    this.cancellationReason = reason
    this.cancelledAt = DateTime.now()
    await this.save()
  }

  get daysRemaining(): number {
    return Math.max(0, Math.ceil(this.expiresAt.diff(DateTime.now(), 'days').days))
  }
}
```

### Override a column on one model

```ts title="app/models/post.ts"
import { column } from '@adonisjs/lucid/orm'
import { PostSchema } from '#database/schema'

type Metadata = Partial<{
  seoTitle: string
  description: string
  keywords: string[]
}>

export default class Post extends PostSchema {
  @column({
    consume: (value) => (typeof value === 'string' ? JSON.parse(value) : value),
    prepare: (value) => (typeof value === 'object' ? JSON.stringify(value) : value),
  })
  declare metadata: Metadata

  @column({ columnName: 'legacy_body' })
  declare body: string
}
```

### Store an enum as an integer

`PostStatus` doubles as the runtime value and the TypeScript type. The integer column stays portable across dialects.

```ts title="app/values/post_status.ts"
export const PostStatus = {
  DRAFT: 0,
  PUBLISHED: 1,
  ARCHIVED: 2,
} as const

export type PostStatus = (typeof PostStatus)[keyof typeof PostStatus]
```

```ts title="app/models/post.ts"
import { PostSchema } from '#database/schema'
import { PostStatus } from '#values/post_status'

export default class Post extends PostSchema {
  get isPublished(): boolean {
    return this.status === PostStatus.PUBLISHED
  }
}
```

### Regenerate a slug when the title changes

The `$dirty.title` check keeps the hook idempotent.

```ts title="app/models/post.ts"
import string from '@adonisjs/core/helpers/string'
import { beforeSave } from '@adonisjs/lucid/orm'
import { PostSchema } from '#database/schema'

export default class Post extends PostSchema {
  @beforeSave()
  static syncSlug(post: Post) {
    if (post.$dirty.title) {
      post.slug = string.slug(post.title, { lower: true, strict: true })
    }
  }
}
```

### Guard deletes with `beforeDelete`

Throwing from a `before*` hook cancels the operation.

```ts title="app/models/project.ts"
import { beforeDelete } from '@adonisjs/lucid/orm'
import { ProjectSchema } from '#database/schema'

export default class Project extends ProjectSchema {
  @beforeDelete()
  static guardActiveProjects(project: Project) {
    if (project.archivedAt === null) {
      throw new Error('Archive a project before deleting it')
    }
  }
}
```

### Soft-delete filtering via query hooks

Register on `beforeFind` and `beforeFetch` so single-row and multi-row reads both apply it. Cover `paginate` with `@beforePaginate` when needed.

```ts title="app/models/user.ts"
import { beforeFetch, beforeFind } from '@adonisjs/lucid/orm'
import type { ModelQueryBuilderContract } from '@adonisjs/lucid/types/model'
import { UserSchema } from '#database/schema'

export default class User extends UserSchema {
  @beforeFind()
  @beforeFetch()
  static excludeDeleted(query: ModelQueryBuilderContract<typeof User>) {
    query.whereNull('deletedAt')
  }
}
```

### Defer an `afterSave` side effect until commit

When the save runs outside a transaction, `$trx` is `undefined` and the job dispatches immediately. Inside a transaction, the dispatch waits for commit and is skipped on rollback.

Install the queue via `node ace add @adonisjs/queue`.

```ts title="app/models/project.ts"
import queue from '@adonisjs/queue/services/queue'
import { afterSave } from '@adonisjs/lucid/orm'
import { ProjectSchema } from '#database/schema'

export default class Project extends ProjectSchema {
  @afterSave()
  static async enqueueIndexJob(project: Project) {
    const dispatch = () => queue.dispatch('projects.index', { id: project.id })

    if (project.$trx) {
      project.$trx.after('commit', dispatch)
    } else {
      await dispatch()
    }
  }
}
```

### Register a hook dynamically

For cross-cutting concerns living outside the model file — audit logging, metrics, plugin behavior, test setup.

```ts title="providers/app_provider.ts"
import auditLog from '#services/audit_log'

export default class AppProvider {
  async boot() {
    const { default: Post } = await import('#models/post')
    Post.after('save', async (post) => {
      await auditLog.record('post.saved', { id: post.id })
    })
  }
}
```

### Define query scopes

```ts title="app/models/post.ts"
import { DateTime } from 'luxon'
import { scope } from '@adonisjs/lucid/orm'
import type { ModelQueryBuilderContract } from '@adonisjs/lucid/types/model'
import { PostSchema } from '#database/schema'

type Builder = ModelQueryBuilderContract<typeof Post>

export default class Post extends PostSchema {
  static published = scope((query) => {
    query.where('publishedOn', '<=', DateTime.utc().toSQLDate())
  })

  static notDeleted = scope((query) => {
    query.whereNull('deletedAt')
  })

  static visibleTo = scope((scopeQuery, userId: number) => {
    const query = scopeQuery as Builder
    query.withScopes((scopes) => scopes.notDeleted()).where('authorId', userId)
  })
}
```

### Apply query scopes

```ts title="app/controllers/posts_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'
import Post from '#models/post'
import PostTransformer from '#transformers/post_transformer'

export default class PostsController {
  async index({ auth, serialize }: HttpContext) {
    const user = auth.getUserOrFail()
    const posts = await Post
      .query()
      .withScopes((scopes) => {
        scopes.published()
        scopes.visibleTo(user.id)
      })
      .preload('author')
      .preload('tags')
      .orderBy('publishedOn', 'desc')

    return serialize(PostTransformer.transform(posts))
  }
}
```

### Apply scopes inside a preload callback

```ts title="app/controllers/authors_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'
import User from '#models/user'
import UserTransformer from '#transformers/user_transformer'

export default class AuthorsController {
  async index({ serialize }: HttpContext) {
    const authors = await User
      .query()
      .preload('posts', (postsQuery) => postsQuery.withScopes((scopes) => scopes.published()))

    return serialize(UserTransformer.transform(authors))
  }
}
```

### Upsert a batch by a compound key

```ts title="database/seeders/post_seeder.ts"
import db from '@adonisjs/lucid/services/db'
import { BaseSeeder } from '@adonisjs/lucid/seeders'
import Post from '#models/post'

export default class extends BaseSeeder {
  async run() {
    await db.transaction(async (trx) => {
      await Post.fetchOrCreateMany(
        ['tenantId', 'slug'],
        [
          { tenantId: 1, slug: 'hello', body: '...' },
          { tenantId: 1, slug: 'world', body: '...' },
        ],
        { client: trx }
      )
    })
  }
}
```

### Refresh a model after DB-side defaults

```ts title="app/controllers/posts_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'
import Post from '#models/post'
import { createPostValidator } from '#validators/post'

export default class PostsController {
  async store({ request, response }: HttpContext) {
    const payload = await request.validateUsing(createPostValidator)
    const post = await Post.create(payload)

    // `slug` is generated by a database trigger
    await post.refresh()

    return response.redirect().toRoute('posts.show', { slug: post.slug })
  }
}
```

### Bind an instance to a transaction

Models loaded from a transaction-bound query already have `$trx` set; only freshly constructed instances need `useTransaction`.

```ts title="app/services/user_service.ts"
import db from '@adonisjs/lucid/services/db'
import User from '#models/user'
import Profile from '#models/profile'

export default class UserService {
  async onboard(email: string) {
    return db.transaction(async (trx) => {
      const user = new User()
      user.email = email
      user.useTransaction(trx)
      await user.save()

      const profile = new Profile()
      profile.userId = user.id
      profile.useTransaction(trx)
      await profile.save()

      return user
    })
  }
}
```

### Serialize a model through a transformer

```ts title="app/controllers/posts_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'
import Post from '#models/post'
import PostTransformer from '#transformers/post_transformer'

export default class PostsController {
  async index({ serialize }: HttpContext) {
    const posts = await Post.query()
      .preload('author')
      .preload('tags')
      .orderBy('created_at', 'desc')

    return serialize(PostTransformer.transform(posts))
  }
}
```

```ts title="app/transformers/post_transformer.ts"
import { BaseTransformer } from '@adonisjs/core/transformers'
import Post from '#models/post'
import UserTransformer from '#transformers/user_transformer'
import TagTransformer from '#transformers/tag_transformer'

export default class PostTransformer extends BaseTransformer<Post> {
  toObject() {
    return {
      ...this.pick(this.resource, ['id', 'title', 'body', 'createdAt']),
      author: UserTransformer.transform(this.whenLoaded(this.resource.author)),
      tags: TagTransformer.transform(this.resource.tags),
    }
  }
}
```

### Surface `withCount` and `withAggregate` via `$extras`

Coerce aggregate numerics at the edge since some drivers return strings.

```ts title="app/controllers/authors_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'
import User from '#models/user'
import UserTransformer from '#transformers/user_transformer'

export default class AuthorsController {
  async index({ serialize }: HttpContext) {
    const authors = await User.query()
      .withCount('posts')
      .withAggregate('posts', (query) => query.max('created_at').as('lastPostAt'))

    return serialize(UserTransformer.transform(authors))
  }
}
```

```ts title="app/transformers/user_transformer.ts"
import { BaseTransformer } from '@adonisjs/core/transformers'
import User from '#models/user'

export default class UserTransformer extends BaseTransformer<User> {
  toObject() {
    return {
      ...this.pick(this.resource, ['id', 'email', 'fullName']),
      postsCount: Number(this.resource.$extras.posts_count ?? 0),
      lastPostAt: this.resource.$extras.lastPostAt ?? null,
    }
  }
}
```

### Include many-to-many pivot columns

```ts title="app/models/user.ts"
import { manyToMany } from '@adonisjs/lucid/orm'
import type { ManyToMany } from '@adonisjs/lucid/types/relations'
import Skill from '#models/skill'
import { UserSchema } from '#database/schema'

export default class User extends UserSchema {
  @manyToMany(() => Skill, {
    pivotTable: 'user_skills',
    pivotColumns: ['proficiency', 'last_used_at'],
  })
  declare skills: ManyToMany<typeof Skill>
}
```

```ts title="app/transformers/skill_transformer.ts"
import { BaseTransformer } from '@adonisjs/core/transformers'
import Skill from '#models/skill'

export default class SkillTransformer extends BaseTransformer<Skill> {
  toObject() {
    return {
      ...this.pick(this.resource, ['id', 'name']),
      pivot: {
        proficiency: this.resource.$extras.pivot_proficiency,
        lastUsedAt: this.resource.$extras.pivot_last_used_at,
      },
    }
  }
}
```

