# Workspaces & members

## Contents

This pack will add workspaces to your app, so that people work together in shared spaces, each with its own members and roles. Every user gets a personal workspace at signup. Owners invite people by email, change a member's role between owner and member, and remove members, and every member can leave, but a workspace always keeps at least one owner. An invited person joins from the link in the email, by signing in or by creating an account that needs no separate email verification. Users switch between their workspaces from the header, create new workspaces with up to eight invites, and owners rename a workspace from its General settings.

## Depends on

**Auth.** This pack extends the auth User model, the login and signup flows, and the transactional email setup. Auth is in place when:

- `app/models/user.ts` composes `withAuthFinder(...)` and `withManagedEmail()`, and `@adonisplus/persona` is installed — this pack adds the Membership relations and the workspace queries to that model.
- `app/controllers/session_controller.ts` `SessionController.store` verifies credentials, logs the user in with `auth.use('web')`, and redirects to the authenticated landing route — this pack adds the invite redirect to it.
- `app/controllers/new_account_controller.ts` `NewAccountController.store` creates the user in `User.transaction(...)` and sends `AccountActivationProvision` — this pack adds the Personal Workspace and the invited signup to it.
- `app/validators/user.ts` exports `loginValidator` and `signupValidator` and defines the `email()` helper — this pack adds the `invite` field to both and reuses `email()`.
- The `guest`, `auth`, and `verifiedAccount` named middleware are registered, and the `session.create`, `new_account.create`, and `email_verifications.create` routes resolve.
- `resources/views/components/email_layout.edge` exists, `config/app.ts` exports `appUrl`, and `config/mail.ts` defines the `brandName` global — the invite email uses all three.
- `database/factories/user_factory.ts` exports `UserFactory` with a `verified` state — the tests create users with it.

## Foundation

**The authenticated landing route.** `<app authenticated landing route>` is the route that `SessionController.store` and `EmailVerificationsController.update` redirect to after login and verification. Resolve its name once from the app; do not assume `dashboard` or `home`. `<landing path>` is the path that route already has. This pack maps it to `LandingWorkspaceController`, which only redirects to a Workspace. It renders no page. Content that belongs inside a Workspace goes on the `workspaces/show` page.

- The page the landing route rendered before, such as the starter's `inertia/pages/dashboard.vue`, is no longer rendered. Delete it when it holds only the starter content.
- Keep the app's nav link to the landing route, such as `Dashboard`. It now redirects to the Workspace the User opened last.

Replace both placeholders in each place they appear:

- `SessionController` invite redirect: the comment that marks where the branch goes.
- Routes: `<landing path>` and `.as('<app authenticated landing route>')`.
- `MembershipController`: `toRoute('<app authenticated landing route>')`.
- Auth specs: the `assertPath` that the two login tests replace, and `visit(route(...))` in `logging out clears the browser history` and in `an unverified user who opens a workspace page is sent to verification`.
- Specs: `visit(route(...))` in `the dashboard opens the workspace the user opened last` of `tests/browser/workspaces/switcher.spec.ts`.

**An app layout with a header.** The Workspace switcher sits in the header of the layout that wraps the authenticated pages. Reuse the app's layout. Establish a minimal one with a header when the app has none.

**A settings layout for the Workspace settings pages.** The members page and the General page live under `/w/:slug/settings` and share a settings layout with a sidebar of links. Reuse the app's settings layout when it has one, and add a Workspace section to its sidebar. Establish a minimal one when it has none. The Workspace section renders only when the shared `workspace` prop is set, so settings pages outside a Workspace keep working.

**Typed shared props in the browser.** The switcher and the settings layout read `workspace` and `workspaces` through `usePage().props`. The client types those props from the server's shared props:

```ts title="inertia/types.ts"
import type { Data } from '@generated/data'

declare module '@inertiajs/core' {
  interface InertiaConfig {
    sharedPageProps: Data.SharedProps
    flashDataType: Data.FlashMessages
  }
}
```

Establish it when absent. Read `<harness>/frontend.md`.

## Desired shape

### Dependencies — Fixed

`@adonisjs/bouncer` runs the per-row policy checks, and `@adonisplus/permissions` stores permission keys on Roles and checks them. `@adonisjs/lucid-slugify` makes the Workspace slug. `@adonisplus/permissions` is on the AdonisJS Plus private registry that auth configured in `.npmrc`. `@adonisplus/persona`, installed by auth, must be a release that ships the `/invitations` subpath, so upgrade it alongside.

Neither configure step asks a question. The bouncer step registers its provider, its commands, the `indexPolicies()` hook, and `initialize_bouncer_middleware`. The permissions step writes `start/permissions.ts`, `app/middleware/authorize_middleware.ts`, and `inertia/utils/permissions.vue` (the `Guard` component), and registers the `authorize` named middleware and the `indexPermissions()` hook. `@adonisjs/lucid-slugify` needs no configure step.

```bash
npm install @adonisjs/bouncer @adonisplus/permissions @adonisjs/lucid-slugify @adonisplus/persona@latest
node ace configure @adonisjs/bouncer
node ace configure @adonisplus/permissions
```

The bouncer step also writes `app/abilities/main.ts` with a sample `editUser` ability. This pack registers the permission abilities in its place, so delete that file when it holds only the sample.

Add the two import aliases the pack's files use:

```json title="package.json"
"imports": {
  "#types/*": "./types/*.js",
  "#values/*": "./app/values/*.js"
}
```

### Workspace context doc — Fixed

An app doc that tells the agent what the workspace middleware already loads, so later code reads `ctx.workspace` and `ctx.membership` and does not load them again. Write it verbatim, then run the Flow install. The install takes the agents and the stack from `flow.lock`, and `-y` adds the harness docs of the packages the Dependencies element installed, such as `authorization.md`, which later elements read. The custom doc enters the docs index of `AGENTS.md` / `CLAUDE.md`, and its `description` is the index entry.

````md title=".flow/custom/docs/workspace-context.md"
---
description: Read each time code works with the current Workspace, or with the Membership of the signed-in User in that Workspace. Gives what the workspace middleware already loads on each request, `ctx.workspace`, `ctx.membership` and the Roles of the Membership, so the code reads them from `ctx` and does not load them again.
---

# Workspace context

The `workspace` middleware runs on each `/w/:slug` route. It loads these values once for each request:

- `ctx.workspace`: the Workspace of the slug.
- `ctx.membership`: the Membership of the signed-in User in that Workspace.
- `ctx.membership.roles`: the Roles of that Membership.

Read these values from `ctx`. Do not load them again.

```ts
const isOwner = membership.roles.some((role) => role.name === 'owner')
```

Do not query or load the Roles of `ctx.membership`:

```ts
await membership.related('roles').query().where('name', 'owner').first()
await membership.load('roles')
```
````

```bash
npx @adonisplus/flow install -y
```

### `workspaces` table — Fixed

Recommended reading: `<harness>/migrations.md`.

Create-if-absent — skip scaffolding when an existing migration already creates the table. The slug is unique, because the `/w/:slug` routes find the Workspace by it.

`node ace make:migration workspaces`

```ts title="database/migrations/xxxx_create_workspaces_table.ts"
import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'workspaces'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id').notNullable()
      table.string('name').notNullable()
      table.string('slug').notNullable().unique()
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').nullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
```

### `memberships` table — Fixed

Recommended reading: `<harness>/migrations.md`.

Create-if-absent. A Membership joins one User to one Workspace, and the unique pair stops a second Membership for the same User.

`node ace make:migration memberships`

```ts title="database/migrations/xxxx_create_memberships_table.ts"
import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'memberships'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id').notNullable()
      table.integer('user_id').unsigned().notNullable().references('users.id').onDelete('CASCADE')
      table
        .integer('workspace_id')
        .unsigned()
        .notNullable()
        .references('workspaces.id')
        .onDelete('CASCADE')
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').nullable()

      table.unique(['user_id', 'workspace_id'])
      table.index(['workspace_id'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
```

### `roles` table — Fixed

Recommended reading: `<harness>/migrations.md`, `<harness>/authorization.md`.

Create-if-absent. Roles are shared reference data. They belong to no Workspace. `permissions` holds a JSON array of permission keys.

`node ace make:migration roles`

```ts title="database/migrations/xxxx_create_roles_table.ts"
import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'roles'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id').notNullable()
      table.string('name').notNullable().unique()
      table.text('permissions').notNullable().defaultTo('[]')
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').nullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
```

### `membership_roles` table — Fixed

Recommended reading: `<harness>/migrations.md`, `<harness>/authorization.md`.

Create-if-absent. The pivot of the Roles of a Membership. Scaffold it after the `memberships` and `roles` migrations.

`node ace make:migration membership_roles`

```ts title="database/migrations/xxxx_create_membership_roles_table.ts"
import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'membership_roles'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id').notNullable()
      table
        .integer('membership_id')
        .unsigned()
        .notNullable()
        .references('memberships.id')
        .onDelete('CASCADE')
      table.integer('role_id').unsigned().notNullable().references('roles.id').onDelete('CASCADE')

      table.unique(['membership_id', 'role_id'])
      table.index(['role_id'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
```

### `invitations` table — Fixed

Recommended reading: `<harness>/migrations.md`.

Create-if-absent. `withInvitations` stores one pending Invitation per email and Workspace, the hash of its token, its expiry, the Role ids in `metadata`, and the inviter as a polymorphic pair.

`node ace make:migration invitations`

```ts title="database/migrations/xxxx_create_invitations_table.ts"
import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'invitations'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id').notNullable()
      table
        .integer('workspace_id')
        .unsigned()
        .notNullable()
        .references('workspaces.id')
        .onDelete('CASCADE')
      table.string('email', 254).notNullable()
      table.text('metadata').notNullable()
      // flow-allow flow-schema-design: @adonisplus/persona withInvitations stores the inviter as a polymorphic pair
      table.string('inviter_type').nullable()
      table.string('inviter_id').nullable()
      table.string('hash', 80).notNullable()
      table.timestamp('expires_at').notNullable()
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').notNullable()

      table.unique(['workspace_id', 'email'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
```

### Schema rules — Fixed

Recommended reading: `<harness>/schema-rules.md`.

`withPermissions()` keeps `roles.permissions` as a list of keys. Without this rule the generated `RoleSchema` types the column as `string`. Merge the `roles` entry into the existing rules.

```ts title="database/schema_rules.ts"
import { type SchemaRules } from '@adonisjs/lucid/types/schema_generator'

export default {
  tables: {
    roles: {
      columns: {
        /**
         * The `withPermissions` mixin keeps this column as a JSON list of
         * permission keys. Without this rule the schema types it as `string`.
         */
        permissions: { tsType: 'string[]', decorators: [{ name: '@column' }] },
      },
    },
  },
} satisfies SchemaRules
```

### Permissions — Fixed

Recommended reading: `<harness>/authorization.md`.

The permission keys that Roles hold. Replace the placeholder body of `start/permissions.ts` that the configure step wrote. `PermissionKey` lives in its own types file.

```ts title="start/permissions.ts"
import { definePermissions } from '@adonisplus/permissions'

export const permissions = definePermissions({
  workspace: {
    update: 'Rename the workspace',
  },
  member: {
    update: 'Change the roles of members',
    remove: 'Remove members',
  },
  invitation: {
    view: 'See pending invitations',
    create: 'Invite people and resend invitations',
    revoke: 'Revoke invitations',
  },
})
```

```ts title="types/permissions.ts"
import type { permissions } from '#start/permissions'

export type PermissionKey = ReturnType<typeof permissions.keys>[number]
```

### Role model — Fixed

Recommended reading: `<harness>/models.md`, `<harness>/authorization.md`.

`node ace make:model role`

```ts title="app/models/role.ts"
import { RoleSchema } from '#database/schema'
import { compose } from '@adonisjs/core/helpers'
import { withPermissions } from '@adonisplus/permissions'

export default class Role extends compose(RoleSchema, withPermissions()) {}
```

### Membership model — Fixed

Recommended reading: `<harness>/models.md`, `<harness>/model-relationships.md`, `<harness>/authorization.md`.

The Membership is the authorization subject: a User holds different Roles in each Workspace. `withRoles` adds `roles`, `assignRole`, `assignRoles`, and `syncRoles`.

`node ace make:model membership`

```ts title="app/models/membership.ts"
import Role from '#models/role'
import User from '#models/user'
import Workspace from '#models/workspace'
import { belongsTo } from '@adonisjs/lucid/orm'
import { MembershipSchema } from '#database/schema'
import { compose } from '@adonisjs/core/helpers'
import { withRoles } from '@adonisplus/permissions'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'

export default class Membership extends compose(
  MembershipSchema,
  withRoles({
    roleModel: () => Role,
    pivotTable: 'membership_roles',
    pivotForeignKey: 'membership_id',
  })
) {
  @belongsTo(() => User)
  declare user: BelongsTo<typeof User>

  @belongsTo(() => Workspace)
  declare workspace: BelongsTo<typeof Workspace>
}
```

### Workspace model — Fixed

Recommended reading: `<harness>/models.md`, `<harness>/model-relationships.md`, `<harness>/transactions.md`.

`withInvitations` adds `invite`, the `invitations` manager (`all`, `resend`, `revoke`), and the static `findInvitation` and `acceptInvitation`. The slug is set once from the name. `changeMemberships` runs a change to the Memberships inside a lock on the Workspace row, and rolls it back when no Owner is left.

`node ace make:model workspace`

```ts title="app/models/workspace.ts"
import Role from '#models/role'
import { errors } from '@vinejs/vine'
import type User from '#models/user'
import Membership from '#models/membership'
import { WorkspaceSchema } from '#database/schema'
import { hasMany } from '@adonisjs/lucid/orm'
import { compose } from '@adonisjs/core/helpers'
import { slugify } from '@adonisjs/lucid-slugify'
import type { HasMany } from '@adonisjs/lucid/types/relations'
import { withInvitations } from '@adonisplus/persona/invitations'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'

export default class Workspace extends compose(
  WorkspaceSchema,
  withInvitations<{ roleIds: number[] }>()
) {
  /**
   * The slug is fixed when the Workspace is created. A rename does not
   * change it, so links to the Workspace keep working.
   */
  @slugify({ strategy: 'dbIncrement', fields: ['name'] })
  declare slug: string

  @hasMany(() => Membership)
  declare memberships: HasMany<typeof Membership>

  /**
   * The Memberships of the Workspace with their User and Roles, oldest
   * first, so the creator is at the top.
   */
  listMembers(this: Workspace) {
    // flow-allow review-query-cost: a Workspace has tens of Members, so the list has no paging
    return this.related('memberships')
      .query()
      .preload('user')
      .preload('roles')
      .orderBy('created_at', 'asc')
      .orderBy('id', 'asc')
  }

  /**
   * The Membership with this id in the Workspace, or null when the
   * Workspace has none.
   */
  getMember(this: Workspace, id: number | string) {
    return this.related('memberships').query().where('id', id).first()
  }

  /**
   * The Membership with this id in the Workspace. Throws a 404 error when
   * the Workspace has none.
   */
  getMemberOrFail(this: Workspace, id: number | string) {
    return this.related('memberships').query().where('id', id).firstOrFail()
  }

  /**
   * Checks that the User is a Member of the Workspace. The query runs in
   * the transaction of the Workspace, when it has one.
   */
  async hasMember(this: Workspace, user: User) {
    const membership = await this.related('memberships').query().where('user_id', user.id).first()
    return membership !== null
  }

  /**
   * Runs a change to the Memberships of the Workspace, then checks that
   * the Workspace still has an Owner. Without one, the change is rolled
   * back and the validation error is reported on the given field. The
   * Workspace row is locked first, so two changes at the same time cannot
   * both remove the last Owner.
   */
  async changeMemberships(
    field: string,
    change: (client: TransactionClientContract) => Promise<void>
  ) {
    await this.lockForUpdate(async (lockedWorkspace) => {
      await change(lockedWorkspace.$trx!)

      if (!(await lockedWorkspace.hasOwner())) {
        throw new errors.E_VALIDATION_ERROR([
          { field, rule: 'owner', message: 'A workspace needs at least one owner' },
        ])
      }
    })
  }

  /**
   * Checks that at least one Member of the Workspace has the "owner"
   * Role. Run it after a change to the Memberships, inside
   * "lockForUpdate" on the Workspace. The lock makes two changes at the
   * same time wait for each other, so they cannot both remove the last
   * Owner.
   */
  async hasOwner() {
    const owner = await Membership.query({ client: this.$trx })
      .where('workspace_id', this.id)
      .whereHas('roles', (query) => query.where('name', 'owner'))
      .first()
    return owner !== null
  }

  /**
   * Creates a Workspace with the given User as its Owner. The Workspace,
   * the Membership and its Role are written in the given transaction.
   */
  static async createOwnedBy(
    owner: User,
    name: string,
    options: { client: TransactionClientContract }
  ) {
    const workspace = await Workspace.create({ name }, { client: options.client })
    const membership = await workspace.related('memberships').create({ userId: owner.id })
    await membership.assignRole(
      await Role.findByOrFail('name', 'owner', { client: options.client })
    )

    return workspace
  }

  /**
   * Creates the Personal Workspace of a User. It is named after the first
   * name, or after the part of the email before the "@" when the full name
   * is empty.
   */
  static createPersonalFor(user: User, options: { client: TransactionClientContract }) {
    const firstName = user.fullName?.trim().split(/\s+/)[0] || user.email.split('@')[0]
    return Workspace.createOwnedBy(user, `${firstName}'s Workspace`, options)
  }
}
```

### User model — Fixed

Recommended reading: `<harness>/models.md`, `<harness>/model-relationships.md`.

Merge into the existing model. Keep its `compose(...)` chain and its other members, and add the relations, the two queries, and `displayName`. `getMembershipOrFail` loads the Membership with its Workspace and Roles in one place, so the workspace middleware loads them once.

```ts title="app/models/user.ts"
import Workspace from '#models/workspace'
import Membership from '#models/membership'
import { UserSchema } from '#database/schema'
import { hasMany, hasManyThrough } from '@adonisjs/lucid/orm'
import hash from '@adonisjs/core/services/hash'
import { compose } from '@adonisjs/core/helpers'
import type { HasMany, HasManyThrough } from '@adonisjs/lucid/types/relations'
import { withAuthFinder } from '@adonisjs/auth/mixins/lucid'
import { withManagedEmail } from '@adonisplus/persona/email'

export default class User extends compose(UserSchema, withAuthFinder(hash), withManagedEmail()) {
  @hasMany(() => Membership)
  declare memberships: HasMany<typeof Membership>

  /**
   * The Workspaces the User is a Member of, through their Memberships,
   * sorted by name. The Workspace is the parent of the Membership, so the
   * keys are set: it joins `memberships.workspace_id` to `workspaces.id`.
   */
  @hasManyThrough([() => Workspace, () => Membership], {
    throughLocalKey: 'workspaceId',
    throughForeignKey: 'id',
    onQuery: (query) => query.orderBy('workspaces.name', 'asc'),
  })
  declare workspaces: HasManyThrough<typeof Workspace>

  /**
   * The Membership of the User in the Workspace of the slug, with the
   * Workspace and the Roles. Throws a 404 error when the User is not a
   * Member of that Workspace.
   */
  getMembershipOrFail(this: User, slug: string) {
    return this.related('memberships')
      .query()
      .whereHas('workspace', (query) => query.where('slug', slug))
      .preload('workspace')
      .preload('roles')
      .firstOrFail()
  }

  /**
   * The Workspace that the User opened last, when they are still a Member
   * of it. Otherwise the Workspace they joined first. Null when the User
   * is a Member of no Workspace. It is one query: the last-used Workspace
   * sorts first, and the others follow by the date they joined.
   */
  getLandingWorkspace(lastUsedSlug: string | undefined) {
    return Workspace.query()
      .select('workspaces.*')
      .join('memberships', 'memberships.workspace_id', 'workspaces.id')
      .where('memberships.user_id', this.id)
      .orderByRaw('case when workspaces.slug = ? then 0 else 1 end', [lastUsedSlug ?? ''])
      .orderBy('memberships.created_at', 'asc')
      .orderBy('memberships.id', 'asc')
      .first()
  }

  /**
   * The name shown for the User: the full name, or the email when the
   * full name is empty.
   */
  get displayName() {
    return this.fullName || this.email
  }
}
```

### Role seeder — Fixed

Recommended reading: `<harness>/models.md`.

The Roles `owner` and `member` and their permission keys are data the app needs to run: a signup assigns `owner`, and every Role select lists them. The seeder upserts by name, so it is safe to run again after a change to the keys.

Run the migrations first, then the seeder. `migration:run` also writes the `WorkspaceSchema`, `MembershipSchema`, `RoleSchema`, and `InvitationSchema` classes into `database/schema.ts`, which the models extend. Run the seeder after the migrations in each environment the app runs in.

`node ace make:seeder role`

```ts title="database/seeders/role_seeder.ts"
import Role from '#models/role'
import { BaseSeeder } from '@adonisjs/lucid/seeders'
import type { PermissionKey } from '#types/permissions'

export default class extends BaseSeeder {
  async run() {
    await Role.updateOrCreateMany('name', [
      {
        name: 'owner',
        permissions: [
          'workspace.update',
          'member.update',
          'member.remove',
          'invitation.view',
          'invitation.create',
          'invitation.revoke',
        ] satisfies PermissionKey[],
      },
      { name: 'member', permissions: [] },
    ])
  }
}
```

```bash
node ace migration:run
node ace db:seed --files database/seeders/role_seeder.ts
```

### Session keys — Fixed

The session key of the Workspace the User opened last. The workspace middleware writes it, and the landing route reads it.

```ts title="app/values/session_keys.ts"
/**
 * Keys of the values the app stores in the session.
 */
export const SessionKeys = {
  /**
   * The slug of the Workspace the User opened last. It only picks where
   * login lands. It never decides which Workspace a request acts on.
   */
  LAST_USED_WORKSPACE: 'lastUsedWorkspaceSlug',
} as const
```

### Role and Workspace transformers — Fixed

Recommended reading: `<harness>/transformers.md`.

```bash
node ace make:transformer role
node ace make:transformer workspace
```

```ts title="app/transformers/role_transformer.ts"
import type Role from '#models/role'
import { BaseTransformer } from '@adonisjs/core/transformers'

export default class RoleTransformer extends BaseTransformer<Role> {
  toObject() {
    return this.pick(this.resource, ['id', 'name'])
  }
}
```

```ts title="app/transformers/workspace_transformer.ts"
import type Workspace from '#models/workspace'
import { BaseTransformer } from '@adonisjs/core/transformers'

export default class WorkspaceTransformer extends BaseTransformer<Workspace> {
  toObject() {
    return this.pick(this.resource, ['name', 'slug'])
  }
}
```

### Invitation transformer — Fixed

Recommended reading: `<harness>/transformers.md`.

The page takes the Role names from the shared `roles` prop, so the transformer sends only the Role ids.

`node ace make:transformer invitation`

```ts title="app/transformers/invitation_transformer.ts"
import { BaseTransformer } from '@adonisjs/core/transformers'
import type { Invitation } from '@adonisplus/persona/invitations'

/**
 * A pending or expired Invitation of a Workspace. The page takes the
 * names of its Roles from the shared `roles` prop.
 */
export default class InvitationTransformer extends BaseTransformer<
  Invitation<{ roleIds: number[] }>
> {
  toObject() {
    const isExpired = this.resource.isExpired()
    const daysLeft = Math.ceil((this.resource.expiresAt.getTime() - Date.now()) / 86_400_000)

    return {
      id: Number(this.resource.identifier),
      email: this.resource.email,
      roleIds: this.resource.metadata.roleIds,
      isExpired,
      expiresAt: {
        raw: this.resource.expiresAt.toISOString(),
        formatted: isExpired
          ? 'This invitation has expired'
          : `Expires in ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}`,
      },
    }
  }
}
```

### Member transformer — Fixed

Recommended reading: `<harness>/transformers.md`, `<harness>/authorization.md`.

Computes the per-row policy results in `can`. `MemberPolicy` runs no query, and the controller passes `ownersCount`, so the rows add no data calls.

`node ace make:transformer member`

```ts title="app/transformers/member_transformer.ts"
import { inject } from '@adonisjs/core'
import type Membership from '#models/membership'
import { HttpContext } from '@adonisjs/core/http'
import MemberPolicy from '#policies/member_policy'
import RoleTransformer from '#transformers/role_transformer'
import { BaseTransformer } from '@adonisjs/core/transformers'

/**
 * A Member of a Workspace, read from their Membership. Needs the `user`
 * and `roles` relations preloaded. `can` holds the actions that the
 * signed-in Member may take on this Member. `ownersCount` is the number
 * of Owners of the Workspace, which MemberPolicy needs to decide `leave`.
 */
export default class MemberTransformer extends BaseTransformer<Membership> {
  #ownersCount: number

  constructor(resource: Membership, ownersCount: number) {
    super(resource)
    this.#ownersCount = ownersCount
  }

  @inject()
  async toObject({ auth, bouncer }: HttpContext) {
    const user = this.resource.user
    const policy = bouncer.with(MemberPolicy)

    return {
      id: this.resource.id,
      name: user.displayName,
      email: user.email,
      roles: RoleTransformer.transform(this.resource.roles),
      isCurrentUser: user.id === auth.user?.id,
      can: {
        update: await policy.allows('update', this.resource),
        remove: await policy.allows('remove', this.resource),
        leave: await policy.allows('leave', this.resource, this.#ownersCount),
      },
    }
  }
}
```

### `MemberPolicy` — Fixed

Recommended reading: `<harness>/authorization.md`.

Each method holds the whole check: the permission key, then the row condition. A Member cannot change their own Role or remove themselves. `leave` hides the Leave button from the last Owner. The leave action checks the rule again in its transaction.

`node ace make:policy member`

```ts title="app/policies/member_policy.ts"
import type Membership from '#models/membership'
import { BasePolicy } from '@adonisjs/bouncer'
import { permissions } from '#start/permissions'
import type { AuthorizerResponse } from '@adonisjs/bouncer/types'

/**
 * What a Member may do to another Member of the same Workspace. A Member
 * never changes their own Role and never removes themselves. Leaving is
 * a separate action, open to every Member except the last Owner.
 */
export default class MemberPolicy extends BasePolicy {
  async update(membership: Membership, member: Membership): Promise<AuthorizerResponse> {
    const access = await permissions.createAccessFor(membership)
    if (access.denies('member.update')) {
      return false
    }
    return member.id !== membership.id
  }

  async remove(membership: Membership, member: Membership): Promise<AuthorizerResponse> {
    const access = await permissions.createAccessFor(membership)
    if (access.denies('member.remove')) {
      return false
    }
    return member.id !== membership.id
  }

  /**
   * Whether the signed-in Member may leave from this row. Only the own row
   * can leave, and the last Owner may not. `ownersCount` is the number of
   * Owners of the Workspace. The leave action checks the rule again in its
   * transaction.
   */
  leave(membership: Membership, member: Membership, ownersCount: number): AuthorizerResponse {
    if (member.id !== membership.id) {
      return false
    }

    if (!membership.roles.some((role) => role.name === 'owner')) {
      return true
    }

    return ownersCount > 1
  }
}
```

### Validators — Fixed

Recommended reading: `<harness>/validation.md`.

Change the existing `app/validators/user.ts` in three places. Add the `invite` field as the last field of `loginValidator` and of `signupValidator`, and keep every field auth gave them. Change the `vine` import to also import `SimpleMessagesProvider`. Add the two Workspace validators, which reuse the `email()` helper.

```ts title="app/validators/user.ts"
import vine, { SimpleMessagesProvider } from '@vinejs/vine'

/**
 * The "invite" field holds an Invitation token when the User came from an
 * invite link. Login and signup then send the User back to that link.
 */
export const loginValidator = vine.create({
  // ...the fields auth gave it
  invite: vine.string().optional(),
})

export const signupValidator = vine.create({
  // ...the fields auth gave it
  invite: vine.string().optional(),
})

/**
 * Validator to use when a Member invites someone to a Workspace. The form
 * picks one Role. The Invitation stores a list, so an app can allow more
 * Roles later.
 */
export const createInvitationValidator = vine.withMetaData<{ workspaceId: number }>().create({
  email: email().unique(async (db, value, field) => {
    const member = await db
      .from('memberships')
      .join('users', 'users.id', 'memberships.user_id')
      .where('memberships.workspace_id', field.meta.workspaceId)
      .whereRaw('lower(users.email) = ?', [value.toLowerCase()])
      .first()
    return !member
  }),
  // Roles are shared reference data, not owned by a Workspace
  roleId: vine.number().exists({ table: 'roles', column: 'id' }),
})

createInvitationValidator.messagesProvider = new SimpleMessagesProvider({
  'email.database.unique': 'The user is already a member of this workspace',
})

/**
 * Validator to use when a User creates a Workspace. The invitations are
 * optional, and a row with an empty email is skipped. It lives here
 * because it reuses the email rule of the auth feature pack.
 */
export const createWorkspaceValidator = vine.withMetaData<{ userEmail: string }>().create({
  name: vine.string().trim().minLength(1).maxLength(100),
  invitations: vine
    .array(
      vine.object({
        email: email()
          .toLowerCase()
          .notIn((field) => [field.meta.userEmail.toLowerCase()])
          .unique(async (_db, value, field) => {
            const index = Number(field.getFieldPath().split('.')[1])
            const earlierRows: { email?: unknown }[] = field.data.invitations.slice(0, index)
            return !earlierRows.some(
              (row) =>
                typeof row.email === 'string' && row.email.toLowerCase() === value.toLowerCase()
            )
          })
          .nullable()
          .optional(),
        // Roles are shared reference data, not owned by a Workspace
        roleId: vine.number().exists({ table: 'roles', column: 'id' }),
      })
    )
    .maxLength(8)
    .optional(),
})

createWorkspaceValidator.messagesProvider = new SimpleMessagesProvider({
  'invitations.*.email.notIn': 'You cannot invite yourself to the workspace',
  'invitations.*.email.database.unique': 'The email is duplicated in the list',
})
```

`node ace make:validator member`

```ts title="app/validators/member.ts"
import vine from '@vinejs/vine'

/**
 * Validator to use when a Member changes the Role of another Member. The
 * form picks one Role, and it replaces the Roles of the Member.
 */
export const updateMemberValidator = vine.create({
  // Roles are shared reference data, not owned by a Workspace
  roleId: vine.number().exists({ table: 'roles', column: 'id' }),
})
```

`node ace make:validator workspace`

```ts title="app/validators/workspace.ts"
import vine from '@vinejs/vine'

/**
 * Validator to use when a Member renames the Workspace. A rename does not
 * change the slug.
 */
export const updateWorkspaceValidator = vine.create({
  name: vine.string().trim().minLength(1).maxLength(100),
})
```

### `InvitationRolesMissingException` — Fixed

Recommended reading: `<harness>/exception-handling.md`.

Accepting an Invitation whose Roles no longer exist fails with a 400. The Invitation stays, and the invite page shows "The invitation is not valid anymore". It is a fault of the app, so it reports a fatal log.

`node ace make:exception invitation_roles_missing`

```ts title="app/exceptions/invitation_roles_missing_exception.ts"
import type { HttpContext } from '@adonisjs/core/http'
import { Exception } from '@adonisjs/core/exceptions'

/**
 * Raised when an Invitee accepts an Invitation and none of its Roles
 * exist any more. The Invitation stays, and no Membership is created.
 * The Invitee sees that the invitation is not valid. It is a fault of
 * the app, so it is logged as fatal for the developers to check why the
 * Roles are missing.
 */
export default class InvitationRolesMissingException extends Exception {
  static status = 400
  static code = 'E_INVITATION_ROLES_MISSING'
  static message = 'The invitation is not valid anymore'

  constructor(
    public invitationId: string | number | BigInt,
    public roleIds: number[]
  ) {
    super()
  }

  /**
   * Shown like the errors of an invalid invitation token: a flash
   * message on the invite page. The exception handler does not report
   * errors with status 400, so this method reports it.
   */
  async handle(error: this, ctx: HttpContext) {
    await this.report(error, ctx)
    ctx.session.flash('error', error.message)
    ctx.response.redirect().back()
  }

  async report(error: this, ctx: HttpContext) {
    ctx.logger.fatal(
      { err: error, invitationId: String(error.invitationId), roleIds: error.roleIds },
      `None of the Roles of Invitation "${error.invitationId}" exist: ${error.roleIds.join(', ')}`
    )
  }
}
```

### `WorkspaceMiddleware` — Fixed

Recommended reading: `<harness>/middleware.md`, `<harness>/http-context.md`.

Register as `workspace`. It runs on each `/w/:slug` route and loads `ctx.workspace`, `ctx.membership`, and the Roles of the Membership once for each request. A User who is not a Member gets a 404.

`node ace make:middleware workspace --stack=named`

```ts title="app/middleware/workspace_middleware.ts"
import type Workspace from '#models/workspace'
import { SessionKeys } from '#values/session_keys'
import type Membership from '#models/membership'
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'

declare module '@adonisjs/core/http' {
  interface HttpContext {
    workspace?: Workspace
    membership?: Membership
  }
}

export default class WorkspaceMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    const membership = await ctx.auth.getUserOrFail().getMembershipOrFail(ctx.params.slug)

    ctx.membership = membership
    ctx.workspace = membership.workspace
    ctx.session.put(SessionKeys.LAST_USED_WORKSPACE, membership.workspace.slug)
    return next()
  }
}
```

### `InitializeBouncerMiddleware` — Fixed

Recommended reading: `<harness>/authorization.md`.

Replace the file the bouncer configure step wrote. The subject is `ctx.membership`, not the User. The resolver runs at check time, so it reads the Membership that the workspace middleware sets later.

```ts title="app/middleware/initialize_bouncer_middleware.ts"
import { policies } from '#generated/policies'
import type Membership from '#models/membership'
import { permissions } from '#start/permissions'
import { Bouncer } from '@adonisjs/bouncer'
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'

const permissionAbilities = permissions.abilities()

/**
 * Init bouncer middleware is used to create a bouncer instance
 * during an HTTP request. The subject is the Membership of the signed-in
 * User in the Workspace of the route, set later by the workspace
 * middleware. The resolver runs at check time, so it reads that value.
 */
export default class InitializeBouncerMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    ctx.bouncer = new Bouncer(
      () => ctx.membership ?? null,
      permissionAbilities,
      policies
    ).setContainerResolver(ctx.containerResolver)

    /**
     * Share bouncer helpers with Edge templates.
     */
    if ('view' in ctx) {
      ctx.view.share(ctx.bouncer.edgeHelpers)
    }

    return next()
  }
}

declare module '@adonisjs/core/http' {
  export interface HttpContext {
    bouncer: Bouncer<Membership, typeof permissionAbilities, typeof policies>
  }
}
```

### `AuthorizeMiddleware` — Fixed

Recommended reading: `<harness>/authorization.md`.

Replace the file the permissions configure step wrote. It checks the keys of `ctx.membership`, so it runs after the workspace middleware.

```ts title="app/middleware/authorize_middleware.ts"
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import { AuthorizationResponse, errors } from '@adonisjs/bouncer'
import { permissions } from '#start/permissions'
import type { PermissionKey } from '#types/permissions'

/**
 * Middleware to authorize an HTTP request against a
 * permission key. Accepts a single permission or an
 * array (OR — passes if the user has any of the
 * listed permissions).
 */
export default class AuthorizeMiddleware {
  /**
   * Creates the denial response. Override in a subclass
   * to customize the error message or status code.
   */
  protected createAccessDeniedResponse() {
    return AuthorizationResponse.deny('Access denied', 403)
  }

  /**
   * Accepts a single permission key or an array.
   * An array is treated as OR — passes if the user
   * holds any of the listed permissions.
   */
  async handle(ctx: HttpContext, next: NextFn, ability: PermissionKey | PermissionKey[]) {
    const membership = ctx.membership
    if (!membership) {
      throw new errors.E_AUTHORIZATION_FAILURE(this.createAccessDeniedResponse())
    }

    /**
     * Resolve the membership's access once. The Access instance
     * is cached on the entity, so subsequent checks within
     * the same request are free.
     */
    const access = await permissions.createAccessFor(membership)
    const allowed = Array.isArray(ability)
      ? ability.some((a) => access.allows(a))
      : access.allows(ability)

    if (!allowed) {
      throw new errors.E_AUTHORIZATION_FAILURE(this.createAccessDeniedResponse())
    }
    return next()
  }
}
```

### Inertia middleware shared props — Fixed

Recommended reading: `<harness>/frontend.md`, `<harness>/authorization.md`.

Make `share()` async and add `workspace`, `userPermissions`, `roles`, and `workspaces` to the props it returns, keeping the props it already shares. `userPermissions` differs for each Workspace, so it resolves on each visit. `roles` is the same for every User, so the browser keeps it.

```ts title="app/middleware/inertia_middleware.ts"
import Role from '#models/role'
import { permissions } from '#start/permissions'
import RoleTransformer from '#transformers/role_transformer'
import WorkspaceTransformer from '#transformers/workspace_transformer'

async share(ctx: HttpContext) {
  // Add workspace and membership to the existing destructure of ctx:
  const { auth, workspace, membership } = ctx as Partial<HttpContext>

  /**
   * The permissions of the signed-in User's Membership in the Workspace
   * of the route, read by `<Guard>`. They differ per Workspace, so they
   * are resolved on every visit.
   */
  const access = membership ? await permissions.createAccessFor(membership) : null
  const userPermissions = access?.permissions() ?? []

  return {
    // ...existing shared props

    /**
     * The Workspace of a `/w/:slug` route, set by the Workspace
     * middleware. It is null on every other route.
     */
    workspace: ctx.inertia.always(workspace ? WorkspaceTransformer.transform(workspace) : null),
    userPermissions: ctx.inertia.always(userPermissions),

    /**
     * The Roles for the Role selects. They are the same for every User,
     * so the browser keeps them across visits.
     */
    roles: ctx.inertia.once(async () => {
      // Roles are shared reference data, not owned by a Workspace
      const roles = await Role.query().select('id', 'name').orderBy('id', 'asc')
      return RoleTransformer.transform(roles)
    }),

    /**
     * The Workspaces of the signed-in User, for the Workspace switcher.
     * Other Members can change this list, so it is loaded on each visit.
     * It is a function, so a partial reload that does not ask for it
     * skips the query.
     */
    workspaces: async () => {
      if (!workspace || !auth?.user) {
        return []
      }
      await auth.user.loadOnce('workspaces')
      return WorkspaceTransformer.transform(auth.user.workspaces)
    },
  }
}
```

### History encryption — Fixed

Recommended reading: `<harness>/frontend.md`.

Each page after login holds Workspace data, so the browser history of each page is encrypted. `SessionController.destroy` clears it at logout.

```ts title="config/inertia.ts"
const inertiaConfig = defineConfig({
  /**
   * Every page after login holds data that only the signed-in User may
   * see, so the history of each page is encrypted. Logout clears it.
   */
  encryptHistory: true,
})
```

### `LandingWorkspaceController` — Fixed

Recommended reading: `<harness>/controllers.md`.

The authenticated landing route (see Foundation). It sends the User to the Workspace they opened last, else to the one they joined first. A User with no Workspace left gets a new one.

`node ace make:controller landing_workspace --singular`

```ts title="app/controllers/landing_workspace_controller.ts"
import Workspace from '#models/workspace'
import db from '@adonisjs/lucid/services/db'
import { SessionKeys } from '#values/session_keys'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * Sends the User to the Workspace they opened last. When the session has
 * no slug, or the User is no longer a Member of that Workspace, it sends
 * them to the Workspace they joined first. A User who has no Workspace
 * any more, after they left or were removed, gets a new one.
 */
export default class LandingWorkspaceController {
  async handle({ auth, response, session }: HttpContext) {
    const user = auth.getUserOrFail()

    /**
     * This page only redirects, so the flash messages of the request
     * that sent the User here go on to the Workspace page.
     */
    session.reflash()

    const lastUsedSlug = session.get(SessionKeys.LAST_USED_WORKSPACE)
    const workspace =
      (await user.getLandingWorkspace(lastUsedSlug)) ??
      (await db.transaction((trx) => Workspace.createPersonalFor(user, { client: trx })))

    return response.redirect().toRoute('workspaces.show', { slug: workspace.slug })
  }
}
```

### `WorkspacesController` — Fixed

Recommended reading: `<harness>/controllers.md`, `<harness>/transactions.md`.

`store` creates the Workspace, the Owner's Membership, and the Invitations in one transaction, and queues the invite mails after it commits. `update` renames the Workspace. The slug stays.

`node ace make:controller workspaces`

```ts title="app/controllers/workspaces_controller.ts"
import Workspace from '#models/workspace'
import db from '@adonisjs/lucid/services/db'
import mail from '@adonisjs/mail/services/main'
import type { HttpContext } from '@adonisjs/core/http'
import { createWorkspaceValidator } from '#validators/user'
import { updateWorkspaceValidator } from '#validators/workspace'
import InvitationProvision from '#mails/invitation_provision'

export default class WorkspacesController {
  /**
   * The page to create a Workspace and, optionally, invite people to it.
   */
  async create({ inertia }: HttpContext) {
    return inertia.render('workspaces/create', {})
  }

  /**
   * Creates a Workspace with the User as its Owner, and invites each
   * email of the form. Everything is written in one transaction, and the
   * invite mails are sent after it commits.
   */
  async store({ request, response, session, auth }: HttpContext) {
    const user = auth.getUserOrFail()
    const { name, invitations = [] } = await request.validateUsing(createWorkspaceValidator, {
      meta: { userEmail: user.email },
    })

    const invites = invitations.flatMap((invitation) =>
      invitation.email ? [{ email: invitation.email, roleId: invitation.roleId }] : []
    )

    const { workspace, sent } = await db.transaction(async (trx) => {
      const newWorkspace = await Workspace.createOwnedBy(user, name, { client: trx })
      const created = []
      for (const invite of invites) {
        created.push(
          await newWorkspace.invite(invite.email, {
            inviter: user,
            metadata: { roleIds: [invite.roleId] },
          })
        )
      }
      return { workspace: newWorkspace, sent: created }
    })

    for (const { invitation, token } of sent) {
      await mail.sendLater(
        new InvitationProvision(invitation.email, user.displayName, workspace.name, token)
      )
    }

    session.flash('success', 'Workspace created')
    response.redirect().toRoute('members.index', { slug: workspace.slug })
  }

  /**
   * The home page of the Workspace. The Workspace middleware sets
   * `ctx.workspace` on every `/w/:slug` route.
   */
  async show({ inertia }: HttpContext) {
    return inertia.render('workspaces/show', {})
  }

  /**
   * The General settings page. Only a Member who may rename the
   * Workspace sees it, because it holds nothing else.
   */
  async edit({ inertia }: HttpContext) {
    return inertia.render('workspaces/edit', {})
  }

  /**
   * Renames the Workspace. The slug stays, so links keep working.
   */
  async update({ request, response, session, workspace }: HttpContext) {
    const { name } = await request.validateUsing(updateWorkspaceValidator)
    workspace!.name = name
    await workspace!.save()

    session.flash('success', 'Workspace updated')
    response.redirect().toRoute('workspaces.edit', { slug: workspace!.slug })
  }
}
```

### `MembersController` — Fixed

Recommended reading: `<harness>/controllers.md`, `<harness>/authorization.md`.

`index` passes `ownersCount` to `MemberTransformer`, and loads the Invitations only for a Member with `invitation.view`. `update` and `destroy` authorize through `MemberPolicy` before they validate, and change the Memberships through `changeMemberships`. A Membership that is already gone is a silent success.

`node ace make:controller members`

```ts title="app/controllers/members_controller.ts"
import { permissions } from '#start/permissions'
import MemberPolicy from '#policies/member_policy'
import type { HttpContext } from '@adonisjs/core/http'
import { updateMemberValidator } from '#validators/member'
import MemberTransformer from '#transformers/member_transformer'
import InvitationTransformer from '#transformers/invitation_transformer'

export default class MembersController {
  /**
   * The Members of the Workspace, oldest first, so the creator is at the
   * top. Every Member may see this page. The Invitations are loaded only
   * for a Member who may see them.
   */
  async index({ inertia, workspace, membership }: HttpContext) {
    return inertia.render('members/index', {
      members: async () => {
        const memberships = await workspace!.listMembers()
        const ownersCount = memberships.filter((row) =>
          row.roles.some((role) => role.name === 'owner')
        ).length
        return MemberTransformer.transform(memberships, ownersCount)
      },
      invitations: async () => {
        const access = await permissions.createAccessFor(membership!)
        if (access.denies('invitation.view')) {
          return null
        }

        // flow-allow review-query-cost: a Workspace has few pending Invitations, so the page lists them all without paging
        const invitations = await workspace!.invitations.all()
        return InvitationTransformer.transform(invitations)
      },
    })
  }

  /**
   * Replaces the Roles of another Member with the chosen Role. A Member
   * cannot change their own Role. The change is rolled back when the
   * Workspace would have no Owner.
   */
  async update({ params, request, response, session, bouncer, workspace }: HttpContext) {
    const member = await workspace!.getMemberOrFail(params.id)

    await bouncer.with(MemberPolicy).authorize('update', member)

    const { roleId } = await request.validateUsing(updateMemberValidator)

    await workspace!.changeMemberships('roleId', async (client) => {
      member.useTransaction(client)
      await member.syncRoles([roleId])
    })

    session.flash('success', 'Role updated')
    response.redirect().toRoute('members.index', { slug: workspace!.slug })
  }

  /**
   * Removes another Member from the Workspace. A Member cannot remove
   * themselves. The removal is rolled back when the Workspace would have
   * no Owner. A Membership that is already gone is ignored.
   */
  async destroy({ params, response, session, bouncer, workspace }: HttpContext) {
    const member = await workspace!.getMember(params.id)

    if (!member) {
      session.flash('success', 'Member removed')
      return response.redirect().toRoute('members.index', { slug: workspace!.slug })
    }

    await bouncer.with(MemberPolicy).authorize('remove', member)

    await workspace!.changeMemberships('member', async (client) => {
      member.useTransaction(client)
      await member.delete()
    })

    session.flash('success', 'Member removed')
    response.redirect().toRoute('members.index', { slug: workspace!.slug })
  }
}
```

### `MembershipController` — Fixed

Recommended reading: `<harness>/controllers.md`.

The signed-in User leaves the Workspace of the route. The last Owner cannot leave. The landing route then picks another Workspace, or makes a new one.

`node ace make:controller membership --singular`

```ts title="app/controllers/membership_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'

export default class MembershipController {
  /**
   * The User leaves the Workspace. Every Member may leave. Leaving is
   * rolled back when the Workspace would have no Owner. The landing page
   * then picks another Workspace, or creates one when none is left.
   */
  async destroy({ response, session, workspace, membership }: HttpContext) {
    await workspace!.changeMemberships('member', async (client) => {
      membership!.useTransaction(client)
      await membership!.delete()
    })

    session.flash('success', 'You left the workspace')
    response.redirect().toRoute('<app authenticated landing route>')
  }
}
```

### `InvitationsController` — Fixed

Recommended reading: `<harness>/controllers.md`, `<harness>/mail.md`.

The flash messages are generic, so they hold no email. A resend within a minute of the last send queues no mail and shows the same "Invitation sent". A resend of a missing Invitation shows persona's own error. A revoke of a missing Invitation is ignored.

`node ace make:controller invitations`

```ts title="app/controllers/invitations_controller.ts"
import mail from '@adonisjs/mail/services/main'
import InvitationProvision from '#mails/invitation_provision'
import type { HttpContext } from '@adonisjs/core/http'
import { createInvitationValidator } from '#validators/user'

export default class InvitationsController {
  /**
   * Invites an email to the Workspace. A second invite to the same email
   * replaces the pending Invitation.
   */
  async store({ request, response, session, auth, workspace }: HttpContext) {
    const { email, roleId } = await request.validateUsing(createInvitationValidator, {
      meta: { workspaceId: workspace!.id },
    })

    const inviter = auth.getUserOrFail()
    const { invitation, token } = await workspace!.invite(email, {
      inviter,
      metadata: { roleIds: [roleId] },
    })

    await mail.sendLater(
      new InvitationProvision(invitation.email, inviter.displayName, workspace!.name, token)
    )

    session.flash('success', 'Invitation sent')
    response.redirect().toRoute('members.index', { slug: workspace!.slug })
  }

  /**
   * Sends an Invitation again, with a new token and a new expiry. The
   * old link stops working. Within a minute of the last send, nothing
   * is sent, and the page shows the same message. For a missing
   * Invitation, persona's error goes back with "This invitation no longer
   * exists".
   */
  async update({ params, response, session, auth, workspace }: HttpContext) {
    const resent = await workspace!.invitations.resend(params.id, true, '1 minute')
    if (resent) {
      const inviter = auth.getUserOrFail()
      await mail.sendLater(
        new InvitationProvision(
          resent.invitation.email,
          inviter.displayName,
          workspace!.name,
          resent.token
        )
      )
    }

    session.flash('success', 'Invitation sent')
    response.redirect().toRoute('members.index', { slug: workspace!.slug })
  }

  /**
   * Revokes an Invitation. Its link stops working. A missing Invitation
   * is ignored.
   */
  async destroy({ params, response, session, workspace }: HttpContext) {
    await workspace!.invitations.revoke(params.id)

    session.flash('success', 'Invitation revoked')
    response.redirect().toRoute('members.index', { slug: workspace!.slug })
  }
}
```

### `InvitesController` — Fixed

Recommended reading: `<harness>/controllers.md`, `<harness>/transactions.md`.

The page of the link in the invite mail. A wrong, expired, or revoked token, and a signed-in User with another email, all see the same invalid-invitation page. `update` creates the Membership and its Roles in the transaction that uses up the token. A User who is already a Member keeps their Membership.

`node ace make:controller invites`

```ts title="app/controllers/invites_controller.ts"
import Role from '#models/role'
import Workspace from '#models/workspace'
import type { HttpContext } from '@adonisjs/core/http'
import InvitationRolesMissingException from '#exceptions/invitation_roles_missing_exception'

export default class InvitesController {
  /**
   * The page of the link in the invite mail. A guest gets links to log in
   * or sign up, which bring them back here. A logged-in User with another
   * email sees the same message as for a wrong or expired token.
   */
  async show({ inertia, params, auth }: HttpContext) {
    return inertia.render('invites/show', {
      invitation: async () => {
        const invitation = await Workspace.findInvitation(params.token)
        const user = auth.user
        if (!invitation || (user && user.email.toLowerCase() !== invitation.email)) {
          return null
        }

        const workspace = await Workspace.findOrFail(invitation.invitableId)
        return {
          token: params.token as string,
          email: invitation.email,
          workspaceName: workspace.name,
        }
      },
    })
  }

  /**
   * Accepts the Invitation for the logged-in User. The Membership and its
   * Roles are created in the transaction that uses the token up. A User
   * who is already a Member keeps their Membership. When none of the
   * Roles exist, accept fails and the Invitation stays.
   */
  async update({ params, auth, response }: HttpContext) {
    const user = auth.getUserOrFail()

    const workspace = await Workspace.acceptInvitation(
      params.token,
      user.email,
      async (invitation, trx) => {
        const invitedWorkspace = await Workspace.findOrFail(invitation.invitableId, {
          client: trx,
        })

        if (await invitedWorkspace.hasMember(user)) {
          return invitedWorkspace
        }

        // Roles are shared reference data, not owned by a Workspace
        const roles = await Role.query({ client: trx }).whereIn('id', invitation.metadata.roleIds)
        if (roles.length === 0) {
          throw new InvitationRolesMissingException(
            invitation.identifier,
            invitation.metadata.roleIds
          )
        }

        const membership = await invitedWorkspace.related('memberships').create({ userId: user.id })
        await membership.assignRoles(roles)

        return invitedWorkspace
      }
    )

    response.redirect().toRoute('workspaces.show', { slug: workspace.slug })
  }
}
```

### `SessionController` invite redirect — Fixed

Recommended reading: `<harness>/controllers.md`.

Enhance the methods the login and logout routes map to. Everything else in them stays as auth left it. `create` passes the `invite` query string to the login page, next to the props it already passes. `store` sends a User who came from an invite link back to it: insert this branch right before the final redirect to the landing route. `destroy` clears the encrypted history: add `inertia` to the destructured context and call `inertia.clearHistory()` after the logout.

```ts title="app/controllers/session_controller.ts"
create({ inertia, request }: HttpContext) {
  return inertia.render('auth/login', {
    lastLoginMethod: request.plainCookie('last_login_method') ?? null,
    invite: request.qs().invite ?? null,
  })
}

// In store, before response.redirect().toRoute('<app authenticated landing route>'):
if (payload.invite) {
  return response.redirect().toRoute('invites.show', { token: payload.invite })
}

async destroy({ auth, inertia, response }: HttpContext) {
  await auth.use('web').logout()
  inertia.clearHistory()
  response.redirect().toRoute('session.create')
}
```

### `NewAccountController` Personal Workspace and invite — Fixed

Recommended reading: `<harness>/controllers.md`, `<harness>/transactions.md`.

Enhance the methods the signup routes map to. `create` passes the Invitation of a valid `invite` token, so the form shows the invited email as fixed text. `store` creates the Personal Workspace in the signup transaction, also for an invited signup. A signup with the email of a valid Invitation needs no email verification, because the invite link already proves the email: it gets no verification token and no activation mail, and goes back to the invite link.

```ts title="app/controllers/new_account_controller.ts"
import Workspace from '#models/workspace'

/**
 * With a valid "invite" token, the form shows the invited email as
 * fixed text.
 */
async create({ inertia, request }: HttpContext) {
  return inertia.render('auth/signup', {
    passwordPolicy,
    lastLoginMethod: request.plainCookie('last_login_method') ?? null,
    invitation: async () => {
      const token: string | undefined = request.qs().invite
      const invitation = token ? await Workspace.findInvitation(token) : null
      return invitation && token ? { token, email: invitation.email } : null
    },
  })
}

/**
 * A signup with the email of a valid Invitation needs no email
 * verification, because the invite link already proves the email. The
 * User goes back to the invite link to accept it.
 */
async store({ request, response, auth }: HttpContext) {
  const { fullName, email, password, invite } = await request.validateUsing(signupValidator)

  const invitation = invite ? await Workspace.findInvitation(invite) : null
  const isInvitedEmail = invitation?.email === email.toLowerCase()

  const { user, token } = await User.transaction(async (trx) => {
    const newUser = await User.create(
      { fullName, email, password, unverifiedEmail: isInvitedEmail ? null : email },
      { client: trx }
    )

    /**
     * Every User gets a Personal Workspace, also when they sign up
     * through an Invitation. So leaving or being removed from another
     * Workspace never leaves the account with no Workspace.
     */
    await Workspace.createPersonalFor(newUser, { client: trx })

    const verificationToken = isInvitedEmail ? null : await newUser.createEmailVerificationToken()
    return { user: newUser, token: verificationToken }
  })

  if (token) {
    await mail.sendLater(new AccountActivationProvision(user, token))
  }

  await auth.use('web').login(user)
  response.plainCookie('last_login_method', 'email', { maxAge: '60 days' })

  if (isInvitedEmail) {
    return response.redirect().toRoute('invites.show', { token: invite! })
  }
  response.redirect().toRoute('email_verifications.create')
}
```

### Invitation mailer — Fixed

Recommended reading: `<harness>/mail.md`.

Sent when a Member invites an email and when they resend the Invitation. The link opens the invite page.

`node ace make:mail invitation --intent=provision`

```ts title="app/mails/invitation_provision.ts"
import { appUrl } from '#config/app'
import { BaseMail } from '@adonisjs/mail'
import { urlFor } from '@adonisjs/core/services/url_builder'
import type { InvitationToken } from '@adonisplus/persona/invitations'

/**
 * The invite mail. It is sent when a Member invites an email and when
 * they resend the Invitation. The link opens the invite page.
 */
export default class InvitationProvision extends BaseMail {
  template = 'emails/invitation'

  constructor(
    public email: string,
    public inviterName: string,
    public workspaceName: string,
    public token: InvitationToken
  ) {
    super()
    this.subject = `${inviterName} invited you to ${workspaceName}`
  }

  prepare() {
    this.message.to(this.email).htmlView(this.template, {
      title: this.subject,
      inviterName: this.inviterName,
      workspaceName: this.workspaceName,
      invitationLink: urlFor('invites.show', [this.token.value!.release()], {
        prefixUrl: appUrl,
      }),
    })
  }
}
```

### Invitation email view — Fixed

Recommended reading: `<harness>/mail.md`.

Extends the `emailLayout` component auth established.

`node ace make:view emails/invitation`

```edge title="resources/views/emails/invitation.edge"
@emailLayout({ title })
  <mj-section>
    <mj-column>
      <mj-text mj-class="title">Join {{ workspaceName }} on {{ brandName }}</mj-text>
      <mj-spacer height="30px" />
      <mj-text mj-class="text">
        {{ inviterName }}
        invited you to join
        {{ workspaceName }}. Please click this link to accept the invitation:
      </mj-text>
      <mj-spacer height="15px" />
      <mj-button href="{{ invitationLink }}">Accept the invitation</mj-button>
      <mj-spacer height="15px" />
      <mj-text mj-class="help">
        If you were not expecting this invitation, there's no need to worry. You can safely ignore it.
      </mj-text>
      <mj-spacer height="15px" />
      <mj-divider />
    </mj-column>
  </mj-section>
@end
```

### Routes — Fixed

Recommended reading: `<harness>/routing.md`.

Add these routes in a group that uses `middleware.auth()` and `middleware.verifiedAccount()`. The invite page is public, and accepting needs a verified login. Map the authenticated landing route to `LandingWorkspaceController` in this group, in place of its old definition. `<landing path>` is the path that route already has, and the route keeps its name.

```ts title="start/routes.ts"
router.get('invite/:token', [controllers.Invites, 'show'])
router
  .put('invite/:token', [controllers.Invites, 'update'])
  .use([middleware.auth(), middleware.verifiedAccount()])

router
  .group(() => {
    router.get('<landing path>', [controllers.LandingWorkspace]).as('<app authenticated landing route>')
    router.resource('workspaces', controllers.Workspaces).only(['create', 'store'])

    router
      .group(() => {
        router.get('/', [controllers.Workspaces, 'show'])
        router
          .group(() => {
            router.get('settings/general', [controllers.Workspaces, 'edit'])
            router.put('settings/general', [controllers.Workspaces, 'update'])
          })
          .use(middleware.authorize('workspace.update'))

        /**
         * MemberPolicy gates update and destroy, because a Member may not
         * change or remove their own Membership.
         */
        router
          .resource('settings/members', controllers.Members)
          .only(['index', 'update', 'destroy'])
          .as('members')
        router.delete('settings/membership', [controllers.Membership, 'destroy'])

        // flow-allow flow-cruddy-controllers: the pending Invitations are listed on the members page, settled by the product owner
        router
          .resource('settings/invitations', controllers.Invitations)
          .only(['store', 'update', 'destroy'])
          .use(['store', 'update'], middleware.authorize('invitation.create'))
          .use('destroy', middleware.authorize('invitation.revoke'))
          .as('invitations')
      })
      .prefix('/w/:slug')
      .use(middleware.workspace())
  })
  .use([middleware.auth(), middleware.verifiedAccount()])
```

### Workspace components — Adaptive

Recommended reading: `<harness>/design-system.md`, `<harness>/frontend.md`.

The components below are **bare templates** — semantic markup with no styling — and are the functional source of truth. Create each one, then upgrade it to the app's design system: swap the bare `<button>`, `<dialog>`, menu, and links for the app's own components, and mirror its spacing and typography. Reuse and adapt a component the app already has instead of creating a second one.

Preserve when upgrading; everything else is yours to restyle:

- The confirm dialog's accessible name, which is its title, and its button text — the tests find the dialog by `Leave <workspace>?` and `Remove <name>?` and click its confirm button.
- The confirm button is a `type="submit"` inside the `Form` of the action, so confirming submits that form.
- The switcher button's `Workspace: <name>` accessible label, the Workspace links, and the `Settings` and `Create workspace` links — the tests assert them.
- The switcher renders nothing when the shared `workspace` prop is null.
- The settings links' text `General` and `Members`, the `Guard` around `General`, and the slug `params` on both links. When the app has a styled nav link component, use it inline. It must take the typed props of `Link`, so each route name still checks its params. When it takes only a route name, change it to take them.

**Confirm dialog** — opens from a button and confirms an action. Place it inside the `Form` of the action.

```vue title="inertia/components/confirm_dialog.vue"
<script setup lang="ts">
import { useId, useTemplateRef } from 'vue'

/**
 * A button that opens a dialog to confirm an action. The confirm button
 * submits the form around it, so place the dialog inside the form of the
 * action.
 */
defineProps<{
  label: string
  title: string
  description: string
  confirmLabel: string
  processing: boolean
}>()

const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const titleId = useId()
</script>

<template>
  <button type="button" @click="dialog?.showModal()">{{ label }}</button>
  <dialog ref="dialog" :aria-labelledby="titleId">
    <h2 :id="titleId">{{ title }}</h2>
    <p>{{ description }}</p>
    <div>
      <button type="button" @click="dialog?.close()">Cancel</button>
      <button type="submit" :disabled="processing" @click="dialog?.close()">
        {{ confirmLabel }}
      </button>
    </div>
  </dialog>
</template>
```

**Workspace switcher** — create the component, then render `<WorkspaceSwitcher />` in the header of the app layout (see Foundation).

```vue title="inertia/components/workspace_switcher.vue"
<script setup lang="ts">
import { computed, useId, useTemplateRef } from 'vue'
import { usePage } from '@inertiajs/vue3'
import { Link } from '@adonisjs/inertia/vue'

/**
 * The name of the current Workspace, as a button that opens a menu with
 * the other Workspaces of the User and a link to the settings. It renders
 * only on the routes of a Workspace.
 */
const page = usePage()
const workspace = computed(() => page.props.workspace)
const workspaces = computed(() => page.props.workspaces)
const button = useTemplateRef<HTMLButtonElement>('button')
const menu = useTemplateRef<HTMLDivElement>('menu')
const menuId = useId()

/**
 * A popover opens in the top layer, away from its button. This places
 * the menu below the button each time it opens. It runs before the menu
 * shows, so the menu never shows in the wrong place for a frame.
 */
function placeMenu(event: ToggleEvent) {
  if (event.newState !== 'open' || !button.value || !menu.value) {
    return
  }
  const rect = button.value.getBoundingClientRect()
  menu.value.style.top = `${rect.bottom + 6}px`
  menu.value.style.left = `${rect.left}px`
}

function closeMenu() {
  menu.value?.hidePopover()
}
</script>

<template>
  <template v-if="workspace">
    <button
      ref="button"
      type="button"
      :popovertarget="menuId"
      :aria-label="`Workspace: ${workspace.name}`"
    >
      <span>{{ workspace.name }}</span>
    </button>
    <div :id="menuId" ref="menu" popover="auto" @beforetoggle="placeMenu">
      <p>Workspaces</p>
      <Link
        v-for="item in workspaces"
        :key="item.slug"
        v-bind="{ 'aria-current': item.slug === workspace.slug ? 'true' : undefined }"
        route="workspaces.show"
        :params="{ slug: item.slug }"
        @click="closeMenu"
      >
        {{ item.name }}
      </Link>
      <hr />
      <Link route="members.index" :params="{ slug: workspace.slug }" @click="closeMenu">
        Settings
      </Link>
      <Link route="workspaces.create" @click="closeMenu">Create workspace</Link>
    </div>
  </template>
</template>
```

**Settings navigation** — add the Workspace section to the sidebar of the settings layout (see Foundation), with the app's own nav link component. Keep the app's other settings links.

```vue title="inertia/layouts/settings.vue"
<script setup lang="ts">
import { computed } from 'vue'
import { usePage } from '@inertiajs/vue3'
import { Link } from '@adonisjs/inertia/vue'
import Guard from '~/utils/permissions.vue'

const page = usePage()
const workspace = computed(() => page.props.workspace)
</script>

<template>
  <div>
    <nav aria-label="Settings">
      <template v-if="workspace">
        <p>Workspace</p>
        <Guard for="workspace.update">
          <Link route="workspaces.edit" :params="{ slug: workspace.slug }">General</Link>
        </Guard>
        <Link route="members.index" :params="{ slug: workspace.slug }">Members</Link>
      </template>
    </nav>
    <div><slot /></div>
  </div>
</template>
```

### Screens — Adaptive

Recommended reading: `<harness>/design-system.md`, `<harness>/frontend.md`, `<harness>/authorization.md`.

Each screen below is a **bare template** — semantic markup with no styling — and is the functional source of truth. Scaffold it (`node ace make:page <path>`) when the app lacks it, then upgrade it to the app's design system: swap the bare `<input>`, `<select>`, `<button>`, list, and layout for the app's own components and layouts, and mirror its spacing and typography. Reuse and adapt a screen the app already has instead of scaffolding a second one.

Attach the layouts of each screen as persistent layouts, for example `defineOptions({ layout: [AppLayout, SettingsLayout] })`. Do not wrap the page in a layout in its template, as some starter pages do. That layout mounts again on each visit, and the flash message of the redirect is lost.

The screens and the components above need these UI pieces: a select, a popover menu, a confirm dialog, list rows, badges for the Role and the `You` and `Expired` labels, and a danger button for Remove and Leave. A starter often has no style for some of them. When the app has none, add each one with the app's existing tokens, as `<harness>/design-system.md` says.

Preserve when upgrading; everything else is yours to restyle:

- Field `name` attributes — `email`, `roleId`, `name`, `invitations[<row>][email]`, `invitations[<row>][roleId]`, and the hidden `invite` and `email` fields on login and signup. Controllers and validators depend on them.
- Field labels, accessible labels, headings, button and link text, and the static copy — the tests assert them as accessible names and text. This includes `Role of <name>` on each Role select, the `You` and `Expired` labels, and the `This invitation is invalid or has expired` heading. The submit buttons of an existing login or signup screen keep their own text.
- The `Members` and `Pending invitations` list labels — the tests find the rows through them.
- The Role names as stored, `owner` and `member`. Capitalize them only with styling — the tests match the stored text.
- The Workspace home page heading is the Workspace name.
- The `Form` and `Link` `route` / `params` / `qs` props — they wire submissions and navigation to the routes and carry the `invite` token between the invite, login, and signup pages.
- The `v-slot="{ errors }"` render logic, including the `member` error key that the leave and remove forms read for the last-Owner rule.
- On the members page: the `error-bag` of each row, `reset-on-error` on the Role form, `:reset-on-success="['email']"` on the invite form, and the Role select that submits on change.
- Each `Guard` and each `member.can.*` check — the tests assert the controls a Member does not see.
- The limit of eight invite rows on Create Workspace.
- Each submit's `:disabled="processing"` and pending label — they prevent double submits.

**`members/index`** — `node ace make:page members/index`. Render it in the app layout and the settings layout.

```vue title="inertia/pages/members/index.vue"
<script setup lang="ts">
import { computed } from 'vue'
import type { Data } from '@generated/data'
import { usePage } from '@inertiajs/vue3'
import { Form } from '@adonisjs/inertia/vue'
import Guard from '~/utils/permissions.vue'
import ConfirmDialog from '~/components/confirm_dialog.vue'

defineProps<{
  members: Data.Member[]
  /**
   * Null when the Member may not see Invitations. Then the page shows no
   * Invitations section.
   */
  invitations: Data.Invitation[] | null
}>()

const page = usePage()
const workspace = computed(() => page.props.workspace!)
const roles = computed(() => page.props.roles)
const defaultRole = computed(() => roles.value.find((role) => role.name === 'member'))

/**
 * The Roles of an Invitation, with their names from the shared `roles`
 * prop.
 */
function rolesOf(invitation: Data.Invitation) {
  return roles.value.filter((role) => invitation.roleIds.includes(role.id))
}

/**
 * The leave and remove requests have no body, so their forms type no
 * error fields. The server reports the last-Owner rule as "member".
 */
function memberError(errors: object) {
  return (errors as { member?: string }).member
}
</script>

<template>
  <Guard for="invitation.create">
    <Form
      v-slot="{ errors, processing }"
      route="invitations.store"
      :params="{ slug: workspace.slug }"
      :options="{ preserveScroll: true }"
      :reset-on-success="['email']"
    >
      <div>
        <div>
          <label for="email">Invite by email</label>
          <input
            id="email"
            name="email"
            type="email"
            :data-invalid="errors.email ? 'true' : undefined"
          />
          <div v-if="errors.email">{{ errors.email }}</div>
        </div>

        <div>
          <label for="roleId">Role</label>
          <select id="roleId" name="roleId" :data-invalid="errors.roleId ? 'true' : undefined">
            <option
              v-for="role in roles"
              :key="role.id"
              :value="role.id"
              :selected="role.id === defaultRole?.id"
            >
              {{ role.name }}
            </option>
          </select>
          <div v-if="errors.roleId">{{ errors.roleId }}</div>
        </div>

        <button type="submit" :disabled="processing">
          {{ processing ? 'Sending…' : 'Send invite' }}
        </button>
      </div>
    </Form>
  </Guard>

  <ul aria-label="Members">
    <li v-for="member in members" :key="member.id">
      <div>
        <div>
          {{ member.name }} <span v-if="member.isCurrentUser">You</span>
        </div>
        <div>{{ member.email }}</div>
      </div>
      <div>
        <Form
          v-if="member.can.update"
          v-slot="{ errors, submit, processing }"
          route="members.update"
          :params="{ slug: workspace.slug, id: member.id }"
          :options="{ preserveScroll: true }"
          :error-bag="`member-${member.id}`"
          reset-on-error
        >
          <div>
            <select
              name="roleId"
              :aria-label="`Role of ${member.name}`"
              :disabled="processing"
              :data-invalid="errors.roleId ? 'true' : undefined"
              @change="submit()"
            >
              <option
                v-for="role in roles"
                :key="role.id"
                :value="role.id"
                :selected="role.id === member.roles[0]?.id"
              >
                {{ role.name }}
              </option>
            </select>
            <div v-if="errors.roleId">{{ errors.roleId }}</div>
          </div>
        </Form>
        <template v-else>
          <span v-for="role in member.roles" :key="role.id">{{ role.name }}</span>
        </template>

        <Form
          v-if="member.can.leave"
          v-slot="{ errors, processing }"
          route="membership.destroy"
          :params="{ slug: workspace.slug }"
          :options="{ preserveScroll: true }"
          :error-bag="`member-${member.id}`"
        >
          <div>
            <ConfirmDialog
              label="Leave"
              :title="`Leave ${workspace.name}?`"
              :description="`You will lose access to ${workspace.name}.`"
              confirm-label="Leave"
              :processing="processing"
            />
            <div v-if="memberError(errors)">{{ memberError(errors) }}</div>
          </div>
        </Form>

        <Form
          v-if="member.can.remove"
          v-slot="{ errors, processing }"
          route="members.destroy"
          :params="{ slug: workspace.slug, id: member.id }"
          :options="{ preserveScroll: true }"
          :error-bag="`member-${member.id}`"
        >
          <div>
            <ConfirmDialog
              label="Remove"
              :title="`Remove ${member.name}?`"
              :description="`${member.name} will lose access to ${workspace.name}.`"
              confirm-label="Remove"
              :processing="processing"
            />
            <div v-if="memberError(errors)">{{ memberError(errors) }}</div>
          </div>
        </Form>
      </div>
    </li>
  </ul>

  <Guard for="invitation.view">
    <template v-if="invitations && invitations.length > 0">
      <h2>Pending invitations</h2>
      <ul aria-label="Pending invitations">
        <li v-for="invitation in invitations" :key="invitation.id">
          <div>
            <div>
              {{ invitation.email }} <span v-if="invitation.isExpired">Expired</span>
            </div>
            <div>{{ invitation.expiresAt.formatted }}</div>
          </div>
          <div>
            <span v-for="role in rolesOf(invitation)" :key="role.id">{{ role.name }}</span>
            <Guard for="invitation.create">
              <Form
                v-slot="{ processing }"
                route="invitations.update"
                :params="{ slug: workspace.slug, id: invitation.id }"
                :options="{ preserveScroll: true }"
              >
                <button type="submit" :disabled="processing">Resend</button>
              </Form>
            </Guard>
            <Guard for="invitation.revoke">
              <Form
                v-slot="{ processing }"
                route="invitations.destroy"
                :params="{ slug: workspace.slug, id: invitation.id }"
                :options="{ preserveScroll: true }"
              >
                <button type="submit" :disabled="processing">Revoke</button>
              </Form>
            </Guard>
          </div>
        </li>
      </ul>
    </template>
  </Guard>
</template>
```

**`workspaces/edit`** — `node ace make:page workspaces/edit`. The General settings page. Render it in the app layout and the settings layout.

```vue title="inertia/pages/workspaces/edit.vue"
<script setup lang="ts">
import { computed } from 'vue'
import { usePage } from '@inertiajs/vue3'
import { Form } from '@adonisjs/inertia/vue'

const page = usePage()
const workspace = computed(() => page.props.workspace!)
</script>

<template>
  <Form
    v-slot="{ errors, processing }"
    route="workspaces.update"
    :params="{ slug: workspace.slug }"
  >
    <section>
      <h2>General</h2>
      <p>The name of your workspace.</p>
      <div>
        <label for="name">Workspace name</label>
        <input
          id="name"
          name="name"
          type="text"
          :value.attr="workspace.name"
          :data-invalid="errors.name ? 'true' : undefined"
        />
        <div v-if="errors.name">{{ errors.name }}</div>
      </div>
      <div>
        <button type="submit" :disabled="processing">
          {{ processing ? 'Saving…' : 'Save' }}
        </button>
      </div>
    </section>
  </Form>
</template>
```

**`workspaces/create`** — `node ace make:page workspaces/create`. Render it in the app layout.

```vue title="inertia/pages/workspaces/create.vue"
<script setup lang="ts">
import { computed, ref } from 'vue'
import { usePage } from '@inertiajs/vue3'
import { Form } from '@adonisjs/inertia/vue'

const page = usePage()
const roles = computed(() => page.props.roles)
const defaultRole = computed(() => roles.value.find((role) => role.name === 'member'))
const rows = ref([0])

/**
 * The errors of the invite rows are keyed by their path, for example
 * "invitations.0.email".
 */
function fieldError(errors: object, path: string) {
  return (errors as Record<string, string | undefined>)[path]
}
</script>

<template>
  <div>
    <h1>Create a workspace</h1>
    <Form v-slot="{ errors, processing }" route="workspaces.store">
      <section>
        <div>
          <label for="name">Workspace name</label>
          <input
            id="name"
            name="name"
            type="text"
            :data-invalid="fieldError(errors, 'name') ? 'true' : undefined"
          />
          <div v-if="fieldError(errors, 'name')">{{ fieldError(errors, 'name') }}</div>
        </div>
      </section>

      <section>
        <h2>Invite members</h2>
        <p>Optional. You can also invite people later.</p>
        <div v-for="row in rows" :key="row">
          <div>
            <label :for="`invitation-${row}-email`">Email</label>
            <input
              :id="`invitation-${row}-email`"
              :name="`invitations[${row}][email]`"
              type="email"
              :data-invalid="fieldError(errors, `invitations.${row}.email`) ? 'true' : undefined"
            />
            <div v-if="fieldError(errors, `invitations.${row}.email`)">
              {{ fieldError(errors, `invitations.${row}.email`) }}
            </div>
          </div>
          <div>
            <label :for="`invitation-${row}-role`">Role</label>
            <select
              :id="`invitation-${row}-role`"
              :name="`invitations[${row}][roleId]`"
              :data-invalid="fieldError(errors, `invitations.${row}.roleId`) ? 'true' : undefined"
            >
              <option
                v-for="role in roles"
                :key="role.id"
                :value="role.id"
                :selected="role.id === defaultRole?.id"
              >
                {{ role.name }}
              </option>
            </select>
            <div v-if="fieldError(errors, `invitations.${row}.roleId`)">
              {{ fieldError(errors, `invitations.${row}.roleId`) }}
            </div>
          </div>
        </div>
        <div v-if="rows.length < 8">
          <button type="button" @click="rows.push(rows.length)">Add another</button>
        </div>
      </section>

      <div>
        <button type="submit" :disabled="processing">
          {{ processing ? 'Creating…' : 'Create workspace' }}
        </button>
      </div>
    </Form>
  </div>
</template>
```

**`workspaces/show`** — `node ace make:page workspaces/show`. The home page of a Workspace. Render it in the app layout.

```vue title="inertia/pages/workspaces/show.vue"
<script setup lang="ts">
import { usePage } from '@inertiajs/vue3'

const page = usePage()
</script>

<template>
  <h1>{{ page.props.workspace!.name }}</h1>
</template>
```

**`invites/show`** — `node ace make:page invites/show`. Render it in the layout of the app's login and signup pages.

```vue title="inertia/pages/invites/show.vue"
<script setup lang="ts">
import { usePage } from '@inertiajs/vue3'
import { Form, Link } from '@adonisjs/inertia/vue'

defineProps<{
  invitation: { token: string; email: string; workspaceName: string } | null
}>()

const page = usePage()
</script>

<template>
  <div v-if="!invitation">
    <h1>This invitation is invalid or has expired</h1>
    <p>Ask the person who invited you to send a new one.</p>
  </div>

  <div v-else>
    <h1>Join {{ invitation.workspaceName }}</h1>
    <p>You were invited as {{ invitation.email }}.</p>

    <Form
      v-if="page.props.user"
      v-slot="{ processing }"
      route="invites.update"
      :params="{ token: invitation.token }"
    >
      <button type="submit" :disabled="processing">
        {{ processing ? 'One moment…' : `Join ${invitation.workspaceName}` }}
      </button>
    </Form>
    <div v-else>
      <Link route="new_account.create" :qs="{ invite: invitation.token }">Create an account</Link>
      <Link route="session.create" :qs="{ invite: invitation.token }">Sign in</Link>
    </div>
  </div>
</template>
```

**`auth/login` invite token** — merge into the app's login page. Keep everything else on it, also the text of its links.

```vue title="inertia/pages/auth/login.vue"
<script setup lang="ts">
// The page props, as SessionController.create passes them:
defineProps<{ invite: string | null; lastLoginMethod: string | null }>()
</script>

<!-- First child inside the login Form: -->
<input v-if="invite" type="hidden" name="invite" :value="invite" />

<!-- Add this prop to the existing link to the signup page, and keep its text: -->
:qs="invite ? { invite } : undefined"
```

**`auth/signup` invited email** — merge into the app's signup page. Keep everything else on it, also the text of its links. With an Invitation, the email is fixed text and travels in a hidden field.

```vue title="inertia/pages/auth/signup.vue"
<script setup lang="ts">
// The page props, as NewAccountController.create passes them:
defineProps<{
  passwordPolicy: PasswordPolicy
  lastLoginMethod: string | null
  invitation: { token: string; email: string } | null
}>()
</script>

<!-- First child inside the signup Form: -->
<input v-if="invitation" type="hidden" name="invite" :value="invitation.token" />

<!-- The email field: -->
<div>
  <label for="email">Email</label>
  <template v-if="invitation">
    <input type="hidden" name="email" :value="invitation.email" />
    <span id="email">{{ invitation.email }}</span>
  </template>
  <input
    v-else
    type="email"
    name="email"
    id="email"
    autocomplete="email"
    :data-invalid="errors.email ? 'true' : undefined"
  />
  <div v-if="errors.email">{{ errors.email }}</div>
</div>

<!-- Add this prop to the existing link to the login page, and keep its text: -->
:qs="invitation ? { invite: invitation.token } : undefined"
```

## Tests

Recommended reading: `<harness>/testing.md`.

`route('<app authenticated landing route>')` is the app's authenticated landing route (see Foundation); substitute the app's actual route name in `MembershipController` and here. The `Sign in`, `Create account`, and `Log out` buttons the specs click are the login submit, the signup submit, and the sign-out control of the app — match their labels when the app's differ. The `Create an account` and `Sign in` links belong to the invite page above.

Every spec group truncates the database before each test, and the truncate also deletes the seeded Roles, so each test seeds them again.

### Test runner seed — Fixed

Seed the Roles once after the migrations, before the first test. Add the seed step to the existing runner setup.

```ts title="tests/bootstrap.ts"
export const runnerHooks: Required<Pick<Config, 'setup' | 'teardown'>> = {
  setup: [() => testUtils.db().migrate(), () => testUtils.db().seed()],
  teardown: [],
}
```

### User factory — Fixed

Every User has a Personal Workspace, as after signup. Add the `after('create')` hook to the existing `UserFactory`, keeping its fields and states.

```ts title="database/factories/user_factory.ts"
import factory from '@adonisjs/lucid/factories'
import User from '#models/user'
import Workspace from '#models/workspace'

export const UserFactory = factory
  .define(User, ({ faker }) => ({
    fullName: faker.person.fullName(),
    email: faker.internet.email(),
    password: 'Corr3ct-Horse-Battery-Staple!',
    unverifiedEmail: faker.internet.email(),
  }))
  .state('verified', (user) => {
    user.unverifiedEmail = null
  })
  /**
   * Every User has a Personal Workspace, as after signup.
   */
  .after('create', async (_, user, { $trx }) => {
    await Workspace.createPersonalFor(user, { client: $trx! })
  })
  .build()
```

### Test helpers — Fixed

`setupWorkspaceWithMember` makes a Workspace with its Owner, `Ada Owner`, and one Member with the `member` Role, `Cy Member`. The Member also has the Workspace of their own signup.

```ts title="tests/helpers/workspaces.ts"
import Role from '#models/role'
import { UserFactory } from '#database/factories/user_factory'

/**
 * A Workspace with its Owner and one Member who has the "member" Role.
 * The Owner is the User whose signup created the Workspace. The Member
 * also has the Workspace of their own signup.
 */
export async function setupWorkspaceWithMember() {
  const owner = await UserFactory.apply('verified').merge({ fullName: 'Ada Owner' }).create()
  const ownerMembership = await owner
    .related('memberships')
    .query()
    .preload('workspace')
    .firstOrFail()

  const member = await UserFactory.apply('verified').merge({ fullName: 'Cy Member' }).create()
  const membership = await ownerMembership.workspace
    .related('memberships')
    .create({ userId: member.id })
  await membership.assignRole(await Role.findByOrFail('name', 'member'))

  return { owner, ownerMembership, workspace: ownerMembership.workspace, member, membership }
}
```

### Auth specs — Fixed

The Workspaces change where login and verification land, so the auth specs change too. In each group of `tests/browser/auth/login.spec.ts`, `signup.spec.ts`, and `email_verification.spec.ts`, replace the `group.each.setup` with the one that seeds again:

```ts
/**
 * The truncate after each test also deletes the seeded Roles, so each
 * test seeds them again.
 */
group.each.setup(async () => {
  const truncate = await testUtils.db().truncate()
  await testUtils.db().seed()
  return truncate
})
```

In `login.spec.ts`, a login now lands on the User's Workspace. In `can log in with valid credentials` and `writes the last_login_method cookie after a successful login`, replace `await page.assertPath(route('<app authenticated landing route>'))` with:

```ts
const { workspace } = await user
  .related('memberships')
  .query()
  .preload('workspace')
  .firstOrFail()
await page.assertPath(route('workspaces.show', { slug: workspace.slug }))
```

Append these tests to their groups:

```ts title="tests/browser/auth/login.spec.ts"
test('logging out clears the browser history', async ({
  visit,
  route,
  browserContext,
  assert,
}) => {
  const user = await UserFactory.apply('verified').create()
  await browserContext.loginAs(user)

  const page = await visit(route('<app authenticated landing route>'))
  const loginPage = page.waitForResponse(
    (response) =>
      response.request().method() === 'GET' &&
      new URL(response.url()).pathname === route('session.create')
  )
  await page.getByRole('button', { name: 'Log out', exact: true }).click()

  const loginResponse = await loginPage
  const pageObject = await loginResponse.json()
  assert.isTrue(pageObject.clearHistory)
})
```

```ts title="tests/browser/auth/signup.spec.ts"
test('signup creates a workspace for the new user', async ({ visit, route }) => {
  using fake = mail.fake()

  const page = await visit(route('new_account.create'))
  await page.getByLabel('Full name', { exact: true }).fill('Nia New')
  await page.getByLabel('Email', { exact: true }).fill('nia@example.com')
  await page.getByLabel('Password', { exact: true }).fill('Corr3ct-Horse-Battery-Staple!')
  await page.getByLabel('Confirm password', { exact: true }).fill('Corr3ct-Horse-Battery-Staple!')
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await page.assertPath(route('email_verifications.create'))

  const [activation] = fake.mails.queued(
    (queued) => queued instanceof AccountActivationProvision
  ) as AccountActivationProvision[]
  const verify = await visit(
    route('email_verifications.show', { token: activation.token.value!.release() })
  )
  await verify.getByRole('button', { name: 'Verify my email', exact: true }).click()

  await verify.assertVisible(
    verify.getByRole('heading', { name: "Nia's Workspace", exact: true })
  )
})
```

```ts title="tests/browser/auth/email_verification.spec.ts"
test('an unverified user who opens a workspace page is sent to verification', async ({
  visit,
  route,
  browserContext,
}) => {
  const email = 'unverified@example.com'
  const user = await UserFactory.merge({ email, unverifiedEmail: email }).create()
  await browserContext.loginAs(user)

  const page = await visit(route('<app authenticated landing route>'))

  await page.assertPath(route('email_verifications.create'))
})

test('a signed-in user who verifies lands on their workspace', async ({
  visit,
  route,
  browserContext,
}) => {
  const email = 'unverified@example.com'
  const user = await UserFactory.merge({ email, unverifiedEmail: email }).create()
  const { workspace } = await user
    .related('memberships')
    .query()
    .preload('workspace')
    .firstOrFail()
  const token = await user.createEmailVerificationToken()
  await browserContext.loginAs(user)

  const page = await visit(route('email_verifications.show', { token: token.value!.release() }))
  await page.getByRole('button', { name: 'Verify my email', exact: true }).click()

  await page.assertPath(route('workspaces.show', { slug: workspace.slug }))
})
```

### Specs — Fixed

```bash
node ace make:test workspaces/accept --suite=browser
node ace make:test workspaces/access --suite=browser
node ace make:test workspaces/create --suite=browser
node ace make:test workspaces/general --suite=browser
node ace make:test workspaces/invitations --suite=browser
node ace make:test workspaces/members --suite=browser
node ace make:test workspaces/switcher --suite=browser
```

```ts title="tests/browser/workspaces/accept.spec.ts"
import Role from '#models/role'
import { test, timeTravel } from '@japa/runner'
import Membership from '#models/membership'
import mail from '@adonisjs/mail/services/main'
import InvitationProvision from '#mails/invitation_provision'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { setupWorkspaceWithMember } from '#tests/helpers/workspaces'
import AccountActivationProvision from '#mails/account_activation_provision'

test.group('Workspaces / Accept invitation', (group) => {
  /**
   * The truncate after each test also deletes the seeded Roles, so each
   * test seeds them again.
   */
  group.each.setup(async () => {
    const truncate = await testUtils.db().truncate()
    await testUtils.db().seed()
    return truncate
  })

  test('a guest signs up through the invite without email verification', async ({
    visit,
    route,
  }) => {
    const { owner, workspace } = await setupWorkspaceWithMember()
    const memberRole = await Role.findByOrFail('name', 'member')
    const { token } = await workspace.invite('new@example.com', {
      inviter: owner,
      metadata: { roleIds: [memberRole.id] },
    })
    const value = token.value!.release()
    using fake = mail.fake()

    const page = await visit(route('invites.show', { token: value }))
    await page.getByRole('link', { name: 'Create an account', exact: true }).click()
    await page.getByLabel('Full name', { exact: true }).fill('Nia New')
    await page.getByLabel('Password', { exact: true }).fill('Corr3ct-Horse-Battery-Staple!')
    await page.getByLabel('Confirm password', { exact: true }).fill('Corr3ct-Horse-Battery-Staple!')
    await page.getByRole('button', { name: 'Create account', exact: true }).click()

    await page.assertPath(route('invites.show', { token: value }))
    fake.mails.assertNotQueued(AccountActivationProvision)
  })

  test('joining adds a membership with the invited role', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    const { owner, workspace } = await setupWorkspaceWithMember()
    const invitee = await UserFactory.apply('verified').create()
    const memberRole = await Role.findByOrFail('name', 'member')
    const { token } = await workspace.invite(invitee.email, {
      inviter: owner,
      metadata: { roleIds: [memberRole.id] },
    })
    await browserContext.loginAs(invitee)

    const page = await visit(route('invites.show', { token: token.value!.release() }))
    await page.getByRole('button', { name: `Join ${workspace.name}`, exact: true }).click()
    await page.assertPath(route('workspaces.show', { slug: workspace.slug }))

    const membership = await Membership.query()
      .where('user_id', invitee.id)
      .where('workspace_id', workspace.id)
      .preload('roles')
      .firstOrFail()
    assert.deepEqual(
      membership.roles.map((role) => role.name),
      ['member']
    )
  })

  test('an existing user signs in through the invite', async ({ visit, route }) => {
    const { owner, workspace } = await setupWorkspaceWithMember()
    const invitee = await UserFactory.apply('verified').create()
    const memberRole = await Role.findByOrFail('name', 'member')
    const { token } = await workspace.invite(invitee.email, {
      inviter: owner,
      metadata: { roleIds: [memberRole.id] },
    })
    const value = token.value!.release()

    const page = await visit(route('invites.show', { token: value }))
    await page.getByRole('link', { name: 'Sign in', exact: true }).click()
    await page.getByLabel('Email', { exact: true }).fill(invitee.email)
    await page.getByLabel('Password', { exact: true }).fill('Corr3ct-Horse-Battery-Staple!')
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()

    await page.assertPath(route('invites.show', { token: value }))
  })

  test('a user with another email sees an invalid invitation', async ({
    visit,
    route,
    browserContext,
  }) => {
    const { owner, workspace } = await setupWorkspaceWithMember()
    const other = await UserFactory.apply('verified').create()
    const memberRole = await Role.findByOrFail('name', 'member')
    const { token } = await workspace.invite('someone@example.com', {
      inviter: owner,
      metadata: { roleIds: [memberRole.id] },
    })
    await browserContext.loginAs(other)

    const page = await visit(route('invites.show', { token: token.value!.release() }))

    await page.assertVisible(
      page.getByText('This invitation is invalid or has expired', { exact: true })
    )
  })

  test('a wrong token shows an invalid invitation', async ({ visit, route }) => {
    const page = await visit(route('invites.show', { token: 'wrong.token' }))

    await page.assertVisible(
      page.getByText('This invitation is invalid or has expired', { exact: true })
    )
  })

  test('a revoked invitation cannot be accepted', async ({ visit, route, browserContext }) => {
    const { owner, workspace } = await setupWorkspaceWithMember()
    const invitee = await UserFactory.apply('verified').create()
    const memberRole = await Role.findByOrFail('name', 'member')
    const { token } = await workspace.invite(invitee.email, {
      inviter: owner,
      metadata: { roleIds: [memberRole.id] },
    })
    await browserContext.loginAs(owner)

    const members = await visit(route('members.index', { slug: workspace.slug }))
    await members
      .getByRole('listitem')
      .filter({ hasText: invitee.email.toLowerCase() })
      .getByRole('button', { name: 'Revoke', exact: true })
      .click()
    await members.assertVisible(members.getByText('Invitation revoked', { exact: true }))

    await browserContext.clearCookies()
    await browserContext.loginAs(invitee)
    const page = await visit(route('invites.show', { token: token.value!.release() }))

    await page.assertVisible(
      page.getByText('This invitation is invalid or has expired', { exact: true })
    )
  })

  test('a resent invitation makes the old link invalid', async ({
    visit,
    route,
    browserContext,
  }) => {
    const { owner, workspace } = await setupWorkspaceWithMember()
    const invitee = await UserFactory.apply('verified').create()
    const memberRole = await Role.findByOrFail('name', 'member')
    const { token } = await workspace.invite(invitee.email, {
      inviter: owner,
      metadata: { roleIds: [memberRole.id] },
    })
    timeTravel('2 minutes')
    await browserContext.loginAs(owner)

    const members = await visit(route('members.index', { slug: workspace.slug }))
    await members
      .getByRole('listitem')
      .filter({ hasText: invitee.email.toLowerCase() })
      .getByRole('button', { name: 'Resend', exact: true })
      .click()
    await members.assertVisible(members.getByText('Invitation sent', { exact: true }))

    await browserContext.clearCookies()
    await browserContext.loginAs(invitee)
    const page = await visit(route('invites.show', { token: token.value!.release() }))

    await page.assertVisible(
      page.getByText('This invitation is invalid or has expired', { exact: true })
    )
  })

  test('an expired invitation cannot be accepted', async ({ visit, route, browserContext }) => {
    const { owner, workspace } = await setupWorkspaceWithMember()
    const invitee = await UserFactory.apply('verified').create()
    const memberRole = await Role.findByOrFail('name', 'member')
    const { token } = await workspace.invite(invitee.email, {
      inviter: owner,
      metadata: { roleIds: [memberRole.id] },
    })
    timeTravel('8 days')
    await browserContext.loginAs(invitee)

    const page = await visit(route('invites.show', { token: token.value!.release() }))

    await page.assertVisible(
      page.getByText('This invitation is invalid or has expired', { exact: true })
    )
  })

  test('the role chosen in the invite form is the role after joining', async ({
    visit,
    route,
    browserContext,
  }) => {
    const { owner, workspace } = await setupWorkspaceWithMember()
    const invitee = await UserFactory.apply('verified').merge({ fullName: 'Ivy Invitee' }).create()
    await browserContext.loginAs(owner)
    using fake = mail.fake()

    const members = await visit(route('members.index', { slug: workspace.slug }))
    await members.getByLabel('Invite by email', { exact: true }).fill(invitee.email)
    await members.getByLabel('Role', { exact: true }).selectOption({ label: 'owner' })
    await members.getByRole('button', { name: 'Send invite', exact: true }).click()
    await members.assertVisible(members.getByText('Invitation sent', { exact: true }))
    const [invite] = fake.mails.queued(
      (queued) => queued instanceof InvitationProvision
    ) as InvitationProvision[]

    await browserContext.clearCookies()
    await browserContext.loginAs(invitee)
    const page = await visit(route('invites.show', { token: invite.token.value!.release() }))
    await page.getByRole('button', { name: `Join ${workspace.name}`, exact: true }).click()
    await page.assertPath(route('workspaces.show', { slug: workspace.slug }))

    const list = await visit(route('members.index', { slug: workspace.slug }))
    await list.assertVisible(
      list
        .getByRole('listitem')
        .filter({ hasText: 'Ivy Invitee' })
        .getByText('owner', { exact: true })
    )
  })
})
```

```ts title="tests/browser/workspaces/access.spec.ts"
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { setupWorkspaceWithMember } from '#tests/helpers/workspaces'

test.group('Workspaces / Access', (group) => {
  /**
   * The truncate after each test also deletes the seeded Roles, so each
   * test seeds them again.
   */
  group.each.setup(async () => {
    const truncate = await testUtils.db().truncate()
    await testUtils.db().seed()
    return truncate
  })

  test('a user from another workspace cannot see its members', async ({
    visit,
    route,
    browserContext,
  }) => {
    const { workspace } = await setupWorkspaceWithMember()
    const stranger = await UserFactory.apply('verified').create()
    await browserContext.loginAs(stranger)

    const page = await visit(route('members.index', { slug: workspace.slug }))

    await page.assertNotExists(page.getByRole('list', { name: 'Members', exact: true }))
    await page.assertNotExists(page.getByText('Ada Owner', { exact: true }))
    await page.assertNotExists(page.getByText('Cy Member', { exact: true }))
  })

  test('a member cannot open the general settings', async ({ visit, route, browserContext }) => {
    const { member, workspace } = await setupWorkspaceWithMember()
    await browserContext.loginAs(member)

    const page = await visit(route('workspaces.edit', { slug: workspace.slug }))

    await page.assertNotExists(page.getByLabel('Workspace name', { exact: true }))
  })
})
```

```ts title="tests/browser/workspaces/create.spec.ts"
import { test } from '@japa/runner'
import mail from '@adonisjs/mail/services/main'
import InvitationProvision from '#mails/invitation_provision'
import Workspace from '#models/workspace'
import Membership from '#models/membership'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'

test.group('Workspaces / Create', (group) => {
  /**
   * The truncate after each test also deletes the seeded Roles, so each
   * test seeds them again.
   */
  group.each.setup(async () => {
    const truncate = await testUtils.db().truncate()
    await testUtils.db().seed()
    return truncate
  })

  test('a user creates a workspace and becomes its owner', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    const user = await UserFactory.apply('verified').create()
    await browserContext.loginAs(user)

    const page = await visit(route('workspaces.create'))
    await page.getByLabel('Workspace name', { exact: true }).fill('Solo')
    await page.getByRole('button', { name: 'Create workspace', exact: true }).click()
    await page.assertVisible(page.getByText('Workspace created', { exact: true }))

    const workspace = await Workspace.findByOrFail('name', 'Solo')
    await page.assertPath(route('members.index', { slug: workspace.slug }))
    const membership = await Membership.query()
      .where('user_id', user.id)
      .where('workspace_id', workspace.id)
      .preload('roles')
      .firstOrFail()
    assert.deepEqual(
      membership.roles.map((role) => role.name),
      ['owner']
    )
  })

  test('a user creates a workspace with invites', async ({ visit, route, browserContext }) => {
    const user = await UserFactory.apply('verified').create()
    await browserContext.loginAs(user)

    const page = await visit(route('workspaces.create'))
    await page.getByLabel('Workspace name', { exact: true }).fill('Acme Labs')
    await page.getByRole('button', { name: 'Add another', exact: true }).click()
    await page.getByLabel('Email', { exact: true }).nth(0).fill('grace@example.com')
    await page.getByLabel('Email', { exact: true }).nth(1).fill('linus@example.com')
    await page.getByRole('button', { name: 'Create workspace', exact: true }).click()

    const pending = page.getByRole('list', { name: 'Pending invitations', exact: true })
    await page.assertVisible(pending.getByText('grace@example.com', { exact: true }))
    await page.assertVisible(pending.getByText('linus@example.com', { exact: true }))
  })

  test('the {case} shows an error')
    .with([
      { case: 'own email', emails: ['own'], error: 'You cannot invite yourself to the workspace' },
      {
        case: 'repeated email',
        emails: ['grace@example.com', 'GRACE@example.com'],
        error: 'The email is duplicated in the list',
      },
    ])
    .run(async ({ visit, route, browserContext }, { emails, error }) => {
      const user = await UserFactory.apply('verified').create()
      await browserContext.loginAs(user)

      const page = await visit(route('workspaces.create'))
      await page.getByLabel('Workspace name', { exact: true }).fill('Acme Labs')
      for (const [index, email] of emails.entries()) {
        if (index > 0) {
          await page.getByRole('button', { name: 'Add another', exact: true }).click()
        }
        await page
          .getByLabel('Email', { exact: true })
          .nth(index)
          .fill(email === 'own' ? user.email : email)
      }
      await page.getByRole('button', { name: 'Create workspace', exact: true }).click()

      await page.assertVisible(page.getByText(error, { exact: true }))
    })

  test('creating a workspace with invites queues a mail for each email', async ({
    visit,
    route,
    browserContext,
  }) => {
    const user = await UserFactory.apply('verified').create()
    await browserContext.loginAs(user)
    using fake = mail.fake()

    const page = await visit(route('workspaces.create'))
    await page.getByLabel('Workspace name', { exact: true }).fill('Acme Labs')
    await page.getByRole('button', { name: 'Add another', exact: true }).click()
    await page.getByLabel('Email', { exact: true }).nth(0).fill('grace@example.com')
    await page.getByLabel('Email', { exact: true }).nth(1).fill('linus@example.com')
    await page.getByRole('button', { name: 'Create workspace', exact: true }).click()
    await page.assertVisible(page.getByText('Workspace created', { exact: true }))

    fake.mails.assertQueued(InvitationProvision, (invite) =>
      invite.message.hasTo('grace@example.com')
    )
    fake.mails.assertQueued(InvitationProvision, (invite) =>
      invite.message.hasTo('linus@example.com')
    )
  })
})
```

```ts title="tests/browser/workspaces/general.spec.ts"
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { setupWorkspaceWithMember } from '#tests/helpers/workspaces'

test.group('Workspaces / General settings', (group) => {
  /**
   * The truncate after each test also deletes the seeded Roles, so each
   * test seeds them again.
   */
  group.each.setup(async () => {
    const truncate = await testUtils.db().truncate()
    await testUtils.db().seed()
    return truncate
  })

  test('an owner renames the workspace and the slug stays', async ({
    visit,
    route,
    browserContext,
  }) => {
    const { owner, workspace } = await setupWorkspaceWithMember()
    await browserContext.loginAs(owner)

    const page = await visit(route('workspaces.edit', { slug: workspace.slug }))
    await page.getByLabel('Workspace name', { exact: true }).fill('Acme Labs')
    await page.getByRole('button', { name: 'Save', exact: true }).click()

    await page.assertVisible(page.getByText('Workspace updated', { exact: true }))
    await page.assertVisible(
      page.getByRole('button', { name: 'Workspace: Acme Labs', exact: true })
    )
    await page.assertPath(route('workspaces.edit', { slug: workspace.slug }))
  })

  test('an empty name shows an error', async ({ visit, route, browserContext }) => {
    const { owner, workspace } = await setupWorkspaceWithMember()
    await browserContext.loginAs(owner)

    const page = await visit(route('workspaces.edit', { slug: workspace.slug }))
    await page.getByLabel('Workspace name', { exact: true }).fill('')
    await page.getByRole('button', { name: 'Save', exact: true }).click()

    await page.assertVisible(page.getByText('The name field must be defined', { exact: true }))
  })

  test('a member sees no general link', async ({ visit, route, browserContext }) => {
    const { member, workspace } = await setupWorkspaceWithMember()
    await browserContext.loginAs(member)

    const page = await visit(route('members.index', { slug: workspace.slug }))

    await page.assertVisible(page.getByRole('link', { name: 'Members', exact: true }))
    await page.assertNotExists(page.getByRole('link', { name: 'General', exact: true }))
  })
})
```

```ts title="tests/browser/workspaces/invitations.spec.ts"
import Role from '#models/role'
import { test, timeTravel } from '@japa/runner'
import mail from '@adonisjs/mail/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import InvitationProvision from '#mails/invitation_provision'
import { setupWorkspaceWithMember } from '#tests/helpers/workspaces'

test.group('Workspaces / Invitations', (group) => {
  /**
   * The truncate after each test also deletes the seeded Roles, so each
   * test seeds them again.
   */
  group.each.setup(async () => {
    const truncate = await testUtils.db().truncate()
    await testUtils.db().seed()
    return truncate
  })

  test('an owner invites an email and it shows as pending', async ({
    visit,
    route,
    browserContext,
  }) => {
    const { owner, workspace } = await setupWorkspaceWithMember()
    await browserContext.loginAs(owner)

    const page = await visit(route('members.index', { slug: workspace.slug }))
    await page.getByLabel('Invite by email', { exact: true }).fill('grace@example.com')
    await page.getByRole('button', { name: 'Send invite', exact: true }).click()

    await page.assertVisible(
      page
        .getByRole('list', { name: 'Pending invitations', exact: true })
        .getByText('grace@example.com', { exact: true })
    )
  })

  test('an invite queues the invite mail', async ({ visit, route, browserContext }) => {
    const { owner, workspace } = await setupWorkspaceWithMember()
    await browserContext.loginAs(owner)
    using fake = mail.fake()

    const page = await visit(route('members.index', { slug: workspace.slug }))
    await page.getByLabel('Invite by email', { exact: true }).fill('grace@example.com')
    await page.getByRole('button', { name: 'Send invite', exact: true }).click()
    await page.assertVisible(page.getByText('Invitation sent', { exact: true }))

    fake.mails.assertQueued(InvitationProvision, (invite) =>
      invite.message.hasTo('grace@example.com')
    )
  })

  test('inviting the email of a member shows an error', async ({
    visit,
    route,
    browserContext,
  }) => {
    const { owner, member, workspace } = await setupWorkspaceWithMember()
    await browserContext.loginAs(owner)

    const page = await visit(route('members.index', { slug: workspace.slug }))
    await page.getByLabel('Invite by email', { exact: true }).fill(member.email.toUpperCase())
    await page.getByRole('button', { name: 'Send invite', exact: true }).click()

    await page.assertVisible(
      page.getByText('The user is already a member of this workspace', { exact: true })
    )
  })

  test('a member sees no invite form', async ({ visit, route, browserContext }) => {
    const { member, workspace } = await setupWorkspaceWithMember()
    await browserContext.loginAs(member)

    const page = await visit(route('members.index', { slug: workspace.slug }))

    await page.assertVisible(page.getByRole('list', { name: 'Members', exact: true }))
    await page.assertNotExists(page.getByLabel('Invite by email', { exact: true }))
  })

  test('a resend after a minute queues a new mail', async ({ visit, route, browserContext }) => {
    const { owner, workspace } = await setupWorkspaceWithMember()
    const memberRole = await Role.findByOrFail('name', 'member')
    await workspace.invite('grace@example.com', {
      inviter: owner,
      metadata: { roleIds: [memberRole.id] },
    })
    timeTravel('2 minutes')
    await browserContext.loginAs(owner)
    using fake = mail.fake()

    const page = await visit(route('members.index', { slug: workspace.slug }))
    await page
      .getByRole('listitem')
      .filter({ hasText: 'grace@example.com' })
      .getByRole('button', { name: 'Resend', exact: true })
      .click()
    await page.assertVisible(page.getByText('Invitation sent', { exact: true }))

    fake.mails.assertQueuedCount(1)
  })

  test('a resend within a minute queues no mail', async ({ visit, route, browserContext }) => {
    const { owner, workspace } = await setupWorkspaceWithMember()
    const memberRole = await Role.findByOrFail('name', 'member')
    await workspace.invite('grace@example.com', {
      inviter: owner,
      metadata: { roleIds: [memberRole.id] },
    })
    await browserContext.loginAs(owner)
    using fake = mail.fake()

    const page = await visit(route('members.index', { slug: workspace.slug }))
    await page
      .getByRole('listitem')
      .filter({ hasText: 'grace@example.com' })
      .getByRole('button', { name: 'Resend', exact: true })
      .click()
    await page.assertVisible(page.getByText('Invitation sent', { exact: true }))

    fake.mails.assertNoneQueued()
  })

  test('revoke removes the invitation from the list', async ({ visit, route, browserContext }) => {
    const { owner, workspace } = await setupWorkspaceWithMember()
    const memberRole = await Role.findByOrFail('name', 'member')
    await workspace.invite('grace@example.com', {
      inviter: owner,
      metadata: { roleIds: [memberRole.id] },
    })
    await browserContext.loginAs(owner)

    const page = await visit(route('members.index', { slug: workspace.slug }))
    await page
      .getByRole('listitem')
      .filter({ hasText: 'grace@example.com' })
      .getByRole('button', { name: 'Revoke', exact: true })
      .click()
    await page.assertVisible(page.getByText('Invitation revoked', { exact: true }))

    await page.assertNotExists(page.getByText('grace@example.com', { exact: true }))
  })

  test('an invitation older than 7 days shows as expired', async ({
    visit,
    route,
    browserContext,
  }) => {
    const { owner, workspace } = await setupWorkspaceWithMember()
    const memberRole = await Role.findByOrFail('name', 'member')
    await workspace.invite('grace@example.com', {
      inviter: owner,
      metadata: { roleIds: [memberRole.id] },
    })
    timeTravel('8 days')
    await browserContext.loginAs(owner)

    const page = await visit(route('members.index', { slug: workspace.slug }))

    await page.assertVisible(
      page
        .getByRole('listitem')
        .filter({ hasText: 'grace@example.com' })
        .getByText('Expired', { exact: true })
    )
  })
})
```

```ts title="tests/browser/workspaces/members.spec.ts"
import Role from '#models/role'
import { test } from '@japa/runner'
import Membership from '#models/membership'
import testUtils from '@adonisjs/core/services/test_utils'
import { setupWorkspaceWithMember } from '#tests/helpers/workspaces'

test.group('Workspaces / Members', (group) => {
  /**
   * The truncate after each test also deletes the seeded Roles, so each
   * test seeds them again.
   */
  group.each.setup(async () => {
    const truncate = await testUtils.db().truncate()
    await testUtils.db().seed()
    return truncate
  })

  test('an owner changes the role of a member', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    const { owner, workspace, membership } = await setupWorkspaceWithMember()
    await browserContext.loginAs(owner)

    const page = await visit(route('members.index', { slug: workspace.slug }))
    await page.getByLabel('Role of Cy Member', { exact: true }).selectOption({ label: 'owner' })
    await page.assertVisible(page.getByText('Role updated', { exact: true }))

    await membership.load('roles')
    assert.deepEqual(
      membership.roles.map((role) => role.name),
      ['owner']
    )
  })

  test('the own row has no role select and no remove button', async ({
    visit,
    route,
    browserContext,
  }) => {
    const { owner, workspace } = await setupWorkspaceWithMember()
    await browserContext.loginAs(owner)

    const page = await visit(route('members.index', { slug: workspace.slug }))
    const ownRow = page.getByRole('listitem').filter({ hasText: 'Ada Owner' })

    await page.assertVisible(ownRow)
    await page.assertNotExists(page.getByLabel('Role of Ada Owner', { exact: true }))
    await page.assertNotExists(ownRow.getByRole('button', { name: 'Remove', exact: true }))
  })

  test('an owner removes a member after confirming', async ({
    visit,
    route,
    browserContext,
    db,
  }) => {
    const { owner, workspace, membership } = await setupWorkspaceWithMember()
    await browserContext.loginAs(owner)

    const page = await visit(route('members.index', { slug: workspace.slug }))
    await page
      .getByRole('listitem')
      .filter({ hasText: 'Cy Member' })
      .getByRole('button', { name: 'Remove', exact: true })
      .click()
    await page
      .getByRole('dialog', { name: 'Remove Cy Member?', exact: true })
      .getByRole('button', { name: 'Remove', exact: true })
      .click()
    await page.assertVisible(page.getByText('Member removed', { exact: true }))

    await db.assertModelMissing(membership)
  })

  test('a member leaves and lands in their own workspace', async ({
    visit,
    route,
    browserContext,
  }) => {
    const { member, workspace } = await setupWorkspaceWithMember()
    const own = await Membership.query()
      .where('user_id', member.id)
      .whereNot('workspace_id', workspace.id)
      .preload('workspace')
      .firstOrFail()
    await browserContext.loginAs(member)

    const page = await visit(route('members.index', { slug: workspace.slug }))
    await page
      .getByRole('listitem')
      .filter({ hasText: 'Cy Member' })
      .getByRole('button', { name: 'Leave', exact: true })
      .click()
    await page
      .getByRole('dialog', { name: `Leave ${workspace.name}?`, exact: true })
      .getByRole('button', { name: 'Leave', exact: true })
      .click()

    await page.assertVisible(page.getByText('You left the workspace', { exact: true }))
    await page.assertPath(route('workspaces.show', { slug: own.workspace.slug }))
  })

  test('the last owner sees no leave button', async ({ visit, route, browserContext }) => {
    const { owner, workspace } = await setupWorkspaceWithMember()
    await browserContext.loginAs(owner)

    const page = await visit(route('members.index', { slug: workspace.slug }))
    const ownRow = page.getByRole('listitem').filter({ hasText: 'Ada Owner' })

    await page.assertVisible(ownRow)
    await page.assertNotExists(ownRow.getByRole('button', { name: 'Leave', exact: true }))
  })

  test('a user who leaves their only workspace gets a new one', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    const { owner, workspace, membership } = await setupWorkspaceWithMember()
    await membership.syncRoles([await Role.findByOrFail('name', 'owner')])
    await browserContext.loginAs(owner)

    const page = await visit(route('members.index', { slug: workspace.slug }))
    await page
      .getByRole('listitem')
      .filter({ hasText: 'Ada Owner' })
      .getByRole('button', { name: 'Leave', exact: true })
      .click()
    await page
      .getByRole('dialog', { name: `Leave ${workspace.name}?`, exact: true })
      .getByRole('button', { name: 'Leave', exact: true })
      .click()
    await page.assertVisible(page.getByText('You left the workspace', { exact: true }))

    const memberships = await Membership.query().where('user_id', owner.id).preload('workspace')
    assert.lengthOf(memberships, 1)
    assert.notEqual(memberships[0].workspaceId, workspace.id)
    await page.assertPath(route('workspaces.show', { slug: memberships[0].workspace.slug }))
  })
})
```

```ts title="tests/browser/workspaces/switcher.spec.ts"
import { test } from '@japa/runner'
import Membership from '#models/membership'
import testUtils from '@adonisjs/core/services/test_utils'
import { setupWorkspaceWithMember } from '#tests/helpers/workspaces'

test.group('Workspaces / Switcher', (group) => {
  /**
   * The truncate after each test also deletes the seeded Roles, so each
   * test seeds them again.
   */
  group.each.setup(async () => {
    const truncate = await testUtils.db().truncate()
    await testUtils.db().seed()
    return truncate
  })

  test('the switcher opens another workspace of the user', async ({
    visit,
    route,
    browserContext,
  }) => {
    const { member, workspace } = await setupWorkspaceWithMember()
    const own = await Membership.query()
      .where('user_id', member.id)
      .whereNot('workspace_id', workspace.id)
      .preload('workspace')
      .firstOrFail()
    await browserContext.loginAs(member)

    const page = await visit(route('workspaces.show', { slug: own.workspace.slug }))
    await page
      .getByRole('button', { name: `Workspace: ${own.workspace.name}`, exact: true })
      .click()
    await page.getByRole('link', { name: workspace.name, exact: true }).click()

    await page.assertPath(route('workspaces.show', { slug: workspace.slug }))
  })

  test('the dashboard opens the workspace the user opened last', async ({
    visit,
    route,
    browserContext,
  }) => {
    const { member, workspace } = await setupWorkspaceWithMember()
    await browserContext.loginAs(member)

    const page = await visit(route('workspaces.show', { slug: workspace.slug }))
    await page.assertVisible(
      page.getByRole('button', { name: `Workspace: ${workspace.name}`, exact: true })
    )

    const dashboard = await visit(route('<app authenticated landing route>'))
    await dashboard.assertPath(route('workspaces.show', { slug: workspace.slug }))
  })
})
```

## Walkthrough

Development mail must land somewhere you can open. When the mailer points at a local SMTP port with nothing listening (the `smtp` default is `localhost:1025`), start a mail catcher such as Mailpit on that port first.

Apply the migrations and seed the Roles first (`node ace migration:run`, then `node ace db:seed --files database/seeders/role_seeder.ts`), then boot the app and screenshot each step:

- Sign up and verify → the landing route opens the new Personal Workspace.
- Open Settings from the switcher → the members page. Invite an email as `member` → it shows under Pending invitations.
- Open the invite mail in a private window → the invite page → Create an account → the email is fixed text → the invite page again → Join → the Workspace.
- Invite an existing user → open the link signed out → Sign in → the invite page → Join → the Workspace.
- As the Owner, change the Role of a member with the Role select, then Remove a member → the confirm dialog → Remove.
- As the only Owner, see that the own row has no Leave button. As a member, Leave → the confirm dialog → the landing route opens another Workspace.
- Create workspace from the switcher → fill the name and two invite rows → the members page with both pending.
- Switch Workspaces from the header.
- As an Owner, open General → rename the Workspace → the switcher shows the new name, and the URL keeps its slug.
