# Model Relationships

## Contents

Read when connecting models or working through related data.

- Connect two models through one-to-one, one-to-many, or many-to-many data
- Load related records without issuing accidental per-row queries
- Return only parents whose related data matches a condition
- Include counts or aggregates from related records
- Create, attach, detach, or synchronize records through a relationship
- Apply the same filtering or ordering whenever a relationship is queried

## Recommended Defaults

- Declare relationships in the model file under `app/models/`, never in the generated schema class. Regenerating `database/schema.ts` does not touch relationships.
- Pick the relationship type by where the foreign key lives: `belongsTo` (your model holds the FK), `hasOne` (another model's FK points at you, at most one row per parent), `hasMany` (another model's FK points at you, many rows per parent), `manyToMany` (pivot table), `hasManyThrough` (traversal through an intermediate model).
- Declare both sides of a relationship so traversal works in either direction.
- Pass related models as a function returning the class (`() => User`) so resolution is deferred until after every module has loaded. Direct class references cause circular-import failures.
- Import decorators from `@adonisjs/lucid/orm`: `@belongsTo`, `@hasOne`, `@hasMany`, `@manyToMany`, `@hasManyThrough`. Import type helpers from `@adonisjs/lucid/types/relations`: `BelongsTo`, `HasOne`, `HasMany`, `ManyToMany`, `HasManyThrough`.
- Use the default key conventions and override only the single key that diverges:
  - `belongsTo(() => User)` — `foreignKey: 'userId'` on this model, `localKey: 'id'` on `User`.
  - `hasOne(() => Profile)` — `foreignKey: 'userId'` on `Profile`, `localKey: 'id'` on this model.
  - `hasMany(() => Post)` — `foreignKey: 'userId'` on `Post`, `localKey: 'id'` on this model.
  - `manyToMany(() => Skill)` — `pivotForeignKey: 'user_id'`, `pivotRelatedForeignKey: 'skill_id'`, `pivotTable: 'skill_user'` (alphabetical snake_case), `localKey: 'id'`, `relatedKey: 'id'`.
  - `hasManyThrough([() => Post, () => User])` — `foreignKey: 'userId'` on `User` (this-to-through), `throughForeignKey: 'userId'` on `Post` (through-to-related), `throughLocalKey: 'id'` on `User`, `localKey: 'id'` on this model.
- Shared decorator options (every relationship type): `foreignKey`, `localKey`, `onQuery`, `meta`.
- `hasManyThrough` extras: `throughForeignKey`, `throughLocalKey`.
- `manyToMany` extras: `pivotTable`, `pivotForeignKey`, `relatedKey`, `pivotRelatedForeignKey`, `pivotColumns: [...]` (selected on every read), `pivotTimestamps: true | { createdAt?: string | false, updatedAt?: string | false }`.
- Declare the same `pivotTable`, `pivotColumns` and `pivotTimestamps` on both sides of a `manyToMany`.
- Load parents with their relations in one pass via `Model.query().preload(name, cb?)` — one extra query regardless of parent count, decorator overrides and `onQuery` hooks apply.
- Read a single parent's relations via `parent.related(name).query()` when the parent is already in memory — FK filter, `localKey` / `foreignKey` overrides, and `onQuery` hooks apply automatically.
- In a model method that calls `this.related(name)`, type `this` as the model: `listMembers(this: Workspace)`. Without it, the typecheck fails with TS2345, because `this` is the polymorphic type of the class and does not satisfy `ExtractModelRelations<this>`.
- For "top N per parent" inside a preload, use `query.groupLimit(n).groupOrderBy(col, dir)` — uses window functions. A plain `.limit(n)` inside a preload caps total rows across parents combined, not n per parent.
- Filter parents by related presence with the `has` / `whereHas` family: `has(name)`, `andHas`, `orHas`, `has(name, operator, count)`, `doesntHave`, `andDoesntHave`, `orDoesntHave`, `whereHas(name, cb)`, `andWhereHas`, `orWhereHas`, `whereDoesntHave(name, cb)`, `andWhereDoesntHave`, `orWhereDoesntHave`. The count-operator form (`has('posts', '>=', 5)`) applies to plural relationships (`hasMany`, `manyToMany`, `hasManyThrough`).
- Load counts and aggregates into `$extras` via `query.withCount(name, cb?)` (default alias `<snake_relation>_count`; override with `.as('customName')` inside the callback) and `query.withAggregate(name, cb)` (alias required via `.as('name')` on the aggregate call).
- Apply `onQuery` for filters that must apply on every read (hiding soft-deleted rows, default ordering). It runs on `preload`, `related(name).query()`, and the subqueries of `has`, `whereHas`, `withCount`, `withAggregate`.
- Persist through the relationship instead of setting the foreign key by hand. Methods on `related(name)` by relationship type:
  - `belongsTo`: `associate(instance)`, `dissociate()`.
  - `hasOne`: `save(instance)`, `create(values)`, `firstOrCreate(search, values?)`, `updateOrCreate(search, values)`.
  - `hasMany`: `save`, `saveMany`, `create`, `createMany`, `firstOrCreate`, `updateOrCreate`, `fetchOrCreateMany(rows, key)`, `updateOrCreateMany(rows, key)`.
  - `manyToMany`: `attach(ids | mapOfPivots)`, `detach(ids?)`, `sync(targetSet, performDetach?)`, `save(instance, performSync?, pivot?)`, `saveMany(instances, performSync?, pivotAttrs[])`, `create(values, pivot?)`, `createMany(rowsArray, pivotArray?)`.
- Every persistence helper wraps its work in a managed transaction, sets the foreign key from the parent automatically, and rolls back on failure.
- Use `sync(targetSet)` when reconciling pivot state against a full target set (form submit with a multi-select, bulk updates).
- Pass `targetSet` as an array of ids, or as an object whose keys are ids and whose values are pivot attributes.
- Use `sync(targetSet, false)` to skip the delete step (idempotent attach + update).
- Read pivot data from `$extras.pivot_<column>` on each related instance. Pivot timestamps land at `$extras.pivot_created_at` / `$extras.pivot_updated_at` (or your custom column names) when `pivotTimestamps` is enabled.
- For pivot-aware reads, use `wherePivot` / `andWherePivot` / `orWherePivot`, `whereNotPivot`, `whereInPivot` / `whereNotInPivot` (and OR variants) on the relationship query — regular `where` clauses target the related model's columns.
- Use `related(name).pivotQuery()` for pivot-only counts or updates without loading related rows.
- Coordinate preloads with serialization: every relationship a transformer reads must be preloaded.

## Valid Alternatives

- Use a callback on `preload(name, cb)` for per-query tweaks; reach for decorator `onQuery` only when the filter must apply to every read.
- Use incremental `attach` / `detach` instead of `sync` when the change set is small and the full target is unknown.
- Use per-query `.pivotColumns([...])` for one-off pivot fields not worth declaring on the decorator.
- Use `save(instance)` when the related row was built in code; use `create(values)` when only plain attributes exist.

## Avoid By Default

- Do not use `.limit(n)` inside a preload when the intent is "n per parent". Use `groupLimit(n).groupOrderBy(col, dir)`.
- Do not assign foreign keys by hand on a new instance when the parent is known (`post.userId = user.id`). Use `user.related('posts').create(...)` or `.save(post)` so the transaction and FK assignment happen together.
- Do not query a related model by filtering its foreign key by hand when the parent is already in memory and a decorator exists — `Related.query().where('parentId', parent.id)` skips `onQuery`, hardcodes the key, and re-derives a link the decorator already encodes. Use `parent.related('rel').query()` instead. Same rule for `.first()` / `.firstOrFail()` lookups, and for a model method that queries its own relation: type `this` and use `this.related('rel').query()`, not `Related.query().where('parentId', this.id)`.
- Do not use `attach` when reconciling against a full target set. Use `sync(targetSet)`.
- Do not call `preload` purely to count rows. Use `withCount(name)`.
- Do not declare a relationship on one side only (`@hasMany` on `User` with no `@belongsTo` on `Post`). Use a declaration on both models so traversal works from either side.

## Invalid Patterns

- Do not call `paginate(...)` inside a preload callback — it throws. Use `user.related('posts').query().paginate(page, 20)` on the one parent.
- Do not call `paginate(...)` on a `belongsTo` or `hasOne` query — it throws, since these resolve to at most one row. Use `Post.query().preload('author').paginate(page, 20)` to paginate the parent query.
- Do not call persistence methods on `hasManyThrough` (`country.related('posts').create(...)`) — it is read-only. Use the intermediate relationship: `user.related('posts').create(...)`.
- Do not pass a class reference directly to a decorator (`@hasMany(Post)`). Use `@hasMany(() => Post)` to defer resolution and avoid circular imports.
- Do not import relationship types from internal `src/...` paths. Use `@adonisjs/lucid/types/relations`.
- Do not expect `onQuery` to filter inserts (`attach`, `save`, `create`, `associate`). Apply the same filter in a query that picks the ids before the write: `const skills = await Skill.query().whereIn('id', skillIds).whereNull('archived_at')`, then `user.related('skills').attach(skills.map((skill) => skill.id))`.

## Recipes

### Declare a `hasOne` with its `belongsTo` inverse

Enforce "one row per parent" at the DB layer — add `.unique()` on the FK in the related table's migration.

```ts title="app/models/user.ts"
import { hasOne } from '@adonisjs/lucid/orm'
import type { HasOne } from '@adonisjs/lucid/types/relations'
import { UserSchema } from '#database/schema'
import Profile from '#models/profile'

export default class User extends UserSchema {
  @hasOne(() => Profile)
  declare profile: HasOne<typeof Profile>
}
```

```ts title="app/models/profile.ts"
import { belongsTo } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import { ProfileSchema } from '#database/schema'
import User from '#models/user'

export default class Profile extends ProfileSchema {
  @belongsTo(() => User)
  declare user: BelongsTo<typeof User>
}
```

### Declare a `hasMany` with its `belongsTo` inverse

```ts title="app/models/user.ts"
import { hasMany } from '@adonisjs/lucid/orm'
import type { HasMany } from '@adonisjs/lucid/types/relations'
import { UserSchema } from '#database/schema'
import Post from '#models/post'

export default class User extends UserSchema {
  @hasMany(() => Post)
  declare posts: HasMany<typeof Post>
}
```

```ts title="app/models/post.ts"
import { belongsTo } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import { PostSchema } from '#database/schema'
import User from '#models/user'

export default class Post extends PostSchema {
  @belongsTo(() => User)
  declare author: BelongsTo<typeof User>
}
```

### Declare a `manyToMany` with pivot columns and timestamps

`pivotTimestamps: true` uses `created_at` / `updated_at`; pass an object to rename or disable one side.

```ts title="app/models/user.ts"
import { manyToMany } from '@adonisjs/lucid/orm'
import type { ManyToMany } from '@adonisjs/lucid/types/relations'
import { UserSchema } from '#database/schema'
import Skill from '#models/skill'

export default class User extends UserSchema {
  @manyToMany(() => Skill, {
    pivotTable: 'user_skills',
    pivotColumns: ['proficiency', 'last_used_at'],
    pivotTimestamps: true,
  })
  declare skills: ManyToMany<typeof Skill>
}
```

```ts title="app/models/skill.ts"
import { manyToMany } from '@adonisjs/lucid/orm'
import type { ManyToMany } from '@adonisjs/lucid/types/relations'
import { SkillSchema } from '#database/schema'
import User from '#models/user'

export default class Skill extends SkillSchema {
  @manyToMany(() => User, {
    pivotTable: 'user_skills',
    pivotColumns: ['proficiency', 'last_used_at'],
    pivotTimestamps: true,
  })
  declare users: ManyToMany<typeof User>
}
```

### Declare `hasManyThrough`

Tuple order: `[TargetModel, IntermediateModel]`.

```ts title="app/models/country.ts"
import { hasMany, hasManyThrough } from '@adonisjs/lucid/orm'
import type { HasMany, HasManyThrough } from '@adonisjs/lucid/types/relations'
import { CountrySchema } from '#database/schema'
import Post from '#models/post'
import User from '#models/user'

export default class Country extends CountrySchema {
  @hasMany(() => User)
  declare users: HasMany<typeof User>

  @hasManyThrough([() => Post, () => User])
  declare posts: HasManyThrough<typeof Post>
}
```

```ts title="app/models/user.ts"
import { belongsTo } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import { UserSchema } from '#database/schema'
import Country from '#models/country'

export default class User extends UserSchema {
  @belongsTo(() => Country)
  declare country: BelongsTo<typeof Country>
}
```

### Override foreign or local keys

```ts title="app/models/post.ts"
import { belongsTo } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import { PostSchema } from '#database/schema'
import User from '#models/user'

export default class Post extends PostSchema {
  @belongsTo(() => User, { foreignKey: 'authorId' })
  declare author: BelongsTo<typeof User>
}
```

```ts title="app/models/user.ts"
import { hasMany, manyToMany } from '@adonisjs/lucid/orm'
import type { HasMany, ManyToMany } from '@adonisjs/lucid/types/relations'
import { UserSchema } from '#database/schema'
import Post from '#models/post'
import Skill from '#models/skill'

export default class User extends UserSchema {
  @hasMany(() => Post, { foreignKey: 'authorId' })
  declare posts: HasMany<typeof Post>

  @manyToMany(() => Skill, {
    pivotTable: 'user_skills',
    pivotForeignKey: 'account_id',
    pivotRelatedForeignKey: 'ability_id',
  })
  declare skills: ManyToMany<typeof Skill>
}
```

### Apply an `onQuery` soft-delete filter

```ts title="app/models/user.ts"
import { hasMany } from '@adonisjs/lucid/orm'
import type { HasMany } from '@adonisjs/lucid/types/relations'
import { UserSchema } from '#database/schema'
import Post from '#models/post'

export default class User extends UserSchema {
  @hasMany(() => Post, {
    onQuery: (query) => query.whereNull('deleted_at'),
  })
  declare posts: HasMany<typeof Post>
}
```

### Eager load with a filtered preload

```ts title="app/services/user_posts_service.ts"
import User from '#models/user'

export default class UserPostsService {
  async listWithPublishedPosts() {
    return User.query().preload('posts', (postsQuery) => {
      postsQuery.where('is_published', true).orderBy('created_at', 'desc')
    })
  }
}
```

### Eager load nested relations

```ts title="app/services/post_service.ts"
import Post from '#models/post'

export default class PostService {
  async listWithAuthorProfiles() {
    return Post.query().preload('author', (authorQuery) => {
      authorQuery.preload('profile')
    })
  }
}
```

### Load top-N per parent

Window-function-based; only valid inside a preload callback.

```ts title="app/services/user_posts_service.ts"
import User from '#models/user'

export default class UserPostsService {
  async listWithLatestPosts() {
    return User.query().preload('posts', (postsQuery) => {
      postsQuery.groupLimit(5).groupOrderBy('created_at', 'desc')
    })
  }
}
```

### Lazy-load from an instance

`.limit(n)` behaves normally — query runs against one parent.

```ts title="app/services/user_posts_service.ts"
import User from '#models/user'

export default class UserPostsService {
  async recentPosts(userId: number) {
    const user = await User.findOrFail(userId)
    return user.related('posts').query().orderBy('created_at', 'desc').limit(5)
  }
}
```

### Query a relation from a model method

Type `this` as the model so `this.related(...)` type-checks.

```ts title="app/models/workspace.ts"
import { hasMany } from '@adonisjs/lucid/orm'
import type { HasMany } from '@adonisjs/lucid/types/relations'
import { WorkspaceSchema } from '#database/schema'
import Membership from '#models/membership'

export default class Workspace extends WorkspaceSchema {
  @hasMany(() => Membership)
  declare memberships: HasMany<typeof Membership>

  listMembers(this: Workspace) {
    return this.related('memberships').query().preload('user').orderBy('created_at', 'asc')
  }
}
```

```ts title="app/models/membership.ts"
import { belongsTo } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import { MembershipSchema } from '#database/schema'
import User from '#models/user'
import Workspace from '#models/workspace'

export default class Membership extends MembershipSchema {
  @belongsTo(() => Workspace)
  declare workspace: BelongsTo<typeof Workspace>

  @belongsTo(() => User)
  declare user: BelongsTo<typeof User>
}
```

### Filter parents by related presence

```ts title="app/services/user_search_service.ts"
import { DateTime } from 'luxon'
import User from '#models/user'

export default class UserSearchService {
  // Users with at least one post
  async authors() {
    return User.query().has('posts')
  }

  // Users with five or more posts
  async prolificAuthors() {
    return User.query().has('posts', '>=', 5)
  }

  // Users with at least one published post in the last 30 days
  async recentAuthors() {
    return User.query().whereHas('posts', (postsQuery) => {
      postsQuery
        .where('is_published', true)
        .where('created_at', '>', DateTime.now().minus({ days: 30 }).toSQL())
    })
  }
}
```

### Count or aggregate related rows

Default `withCount` alias `<snake_relation>_count`. Rename with `.as(...)` in the callback. `withAggregate` always requires `.as(...)`.

```ts title="app/services/user_stats_service.ts"
import User from '#models/user'

export default class UserStatsService {
  async postStats() {
    const users = await User.query()
      .withCount('posts')
      .withCount('posts', (query) => {
        query.where('is_published', true).as('publishedPostsCount')
      })
      .withAggregate('posts', (query) => {
        query.max('created_at').as('lastPostAt')
      })

    return users.map((user) => ({
      id: user.id,
      postsCount: user.$extras.posts_count,
      publishedPostsCount: user.$extras.publishedPostsCount,
      lastPostAt: user.$extras.lastPostAt,
    }))
  }
}
```

### `belongsTo`: associate and dissociate

`associate` saves both rows in a managed transaction. `dissociate` nulls the FK (column must be nullable); the related row is not deleted.

```ts title="app/services/post_service.ts"
import Post from '#models/post'
import User from '#models/user'

export default class PostService {
  async createForAuthor(authorId: number, title: string, body: string) {
    const post = new Post()
    post.title = title
    post.body = body

    const user = await User.findOrFail(authorId)
    await post.related('author').associate(user)
    // post is persisted with post.userId === user.id
    return post
  }
}
```

```ts title="app/services/post_service.ts"
import Post from '#models/post'

export default class PostService {
  async removeAuthor(postId: number) {
    const post = await Post.findOrFail(postId)
    await post.related('author').dissociate()
    // post.userId is now null; the user row still exists
  }
}
```

### `hasOne`: idempotent profile creation

`firstOrCreate({}, payload)` finds the single profile for this user if it exists, or creates one.

```ts title="app/services/profile_service.ts"
import User from '#models/user'

export default class ProfileService {
  async ensureProfile(userId: number) {
    const user = await User.findOrFail(userId)
    return user.related('profile').firstOrCreate({}, { displayName: 'New user', bio: '' })
  }
}
```

### `hasMany`: save a prebuilt instance

```ts title="app/services/user_posts_service.ts"
import Post from '#models/post'
import User from '#models/user'

export default class UserPostsService {
  async addPost(userId: number) {
    const user = await User.findOrFail(userId)
    const post = new Post()
    post.title = 'Hello'
    post.body = 'World'
    await user.related('posts').save(post)
  }
}
```

### `hasMany`: create from plain attributes

```ts title="app/services/user_posts_service.ts"
import User from '#models/user'

export default class UserPostsService {
  async addPosts(userId: number) {
    const user = await User.findOrFail(userId)
    await user.related('posts').createMany([
      { title: 'First', body: '...' },
      { title: 'Second', body: '...' },
    ])
  }
}
```

### `hasMany`: upsert many rows by a key

`updateOrCreateMany(rows, key)` updates the rows that match `key` and inserts the others. `fetchOrCreateMany(rows, key)` inserts the missing rows and leaves the others unchanged. Pass an array of attribute names for a compound key. The FK is set from the parent.

```ts title="app/services/user_posts_service.ts"
import type User from '#models/user'

export default class UserPostsService {
  async importPosts(user: User, rows: { slug: string; title: string; body: string }[]) {
    return user.related('posts').updateOrCreateMany(rows, 'slug')
  }
}
```

### `manyToMany`: attach and detach

```ts title="app/services/user_skills_service.ts"
import type User from '#models/user'

export default class UserSkillsService {
  async addSkills(user: User, skillIds: number[]) {
    await user.related('skills').attach(skillIds)
  }

  async removeSkills(user: User, skillIds: number[]) {
    await user.related('skills').detach(skillIds)
  }
}
```

### `manyToMany`: sync to the submitted set

```ts title="app/services/user_skills_service.ts"
import type User from '#models/user'

export default class UserSkillsService {
  async updateSkills(user: User, skillIds: number[]) {
    await user.related('skills').sync(skillIds)
  }
}
```

### `manyToMany`: attach with pivot attributes

```ts title="app/services/user_skills_service.ts"
import type User from '#models/user'

export default class UserSkillsService {
  async addSkill(user: User, skillId: number, proficiency: number) {
    await user.related('skills').attach({ [skillId]: { proficiency } })
  }
}
```

### `manyToMany`: save a prebuilt instance with pivot attributes

`save` / `saveMany` second arg `performSync`: `true` (default) avoids duplicate pivot rows via a sync step; `false` does a plain attach (faster, fails on duplicates).

```ts title="app/services/user_skills_service.ts"
import type Skill from '#models/skill'
import type User from '#models/user'

export default class UserSkillsService {
  async addSkill(user: User, skill: Skill, proficiency: number) {
    await user.related('skills').save(skill, true, { proficiency })
  }
}
```

### `manyToMany`: create the related row with pivot attributes

```ts title="app/services/user_skills_service.ts"
import type User from '#models/user'

export default class UserSkillsService {
  async createSkill(user: User, name: string, proficiency: number) {
    return user.related('skills').create({ name }, { proficiency })
  }
}
```

### `manyToMany`: querying pivot columns

Regular `where` targets the related model. Use `wherePivot` family for pivot-table constraints.

```ts title="app/services/user_skills_service.ts"
import User from '#models/user'

export default class UserSkillsService {
  async expertSkills(userId: number) {
    const user = await User.findOrFail(userId)
    return user
      .related('skills')
      .query()
      .wherePivot('proficiency', 5)
      .whereInPivot('category', ['languages', 'frameworks'])
      .orderBy('name', 'asc')
  }
}
```

For pivot-only reads without loading the related rows:

```ts title="app/services/user_skills_service.ts"
import type User from '#models/user'

export default class UserSkillsService {
  async expertSkillCount(user: User) {
    return user.related('skills').pivotQuery().wherePivot('proficiency', 5).count('* as total')
  }
}
```

### `manyToMany`: select additional pivot columns per query

`.pivotColumns([...])` supplements decorator pivot columns. Extras land on `$extras.pivot_<column>` for this query only.

```ts title="app/services/user_skills_service.ts"
import User from '#models/user'

export default class UserSkillsService {
  async listWithSkillNotes() {
    return User.query().preload('skills', (skillsQuery) => {
      skillsQuery.wherePivot('proficiency', '>=', 3).pivotColumns(['notes'])
    })
  }
}
```

### `hasManyThrough`: preload through the intermediate model

`related(name).query()`, `has` / `whereHas`, `withCount` and `withAggregate` work the same way.

```ts title="app/services/country_posts_service.ts"
import Country from '#models/country'

export default class CountryPostsService {
  async listWithPublishedPosts() {
    return Country.query().preload('posts', (postsQuery) => {
      postsQuery.where('is_published', true).orderBy('created_at', 'desc')
    })
  }
}
```
