# Social auth

## Contents

This pack will add social sign-in to your app. The login and signup pages gain provider buttons that run an OAuth round-trip and dispatch one of four outcomes — a returning user is signed in, a new signup with a provider-verified email is created and signed in, a new signup with an unverified email is routed through the existing email-verification flow, and an email that collides with an existing local account is refused rather than silently linked. A "Last used" hint marks whichever method the visitor signed in with last, and signed-in users get a connected-accounts area where they link additional providers and disconnect ones they no longer want, with a lockout that stops a password-less account from removing its last sign-in method.

## Depends on

**Auth.** This pack extends the auth User model and reuses the email-verification flow. Auth is in place when:

- `app/models/user.ts` composes `withAuthFinder(...)` and `withManagedEmail()` — this pack adds `withSocialIdentity()` to that chain, and `@adonisplus/persona` (whose `/social` subpath ships the mixin) is already installed.
- The email-verification flow is wired: the `account_activation_provision` mailer exists, mail is configured, the `email_verifications.create` route resolves, and the User model exposes `unverifiedEmail` and `createEmailVerificationToken` — the callback routes an unverified social signup through it.
- A web session guard, the `guest` and `auth` named middleware, and an authenticated landing route are registered — the callback logs the user in with `auth.use('web')` and redirects to that landing route.

## Foundation

**An account settings area to host the connected-accounts section.** The connect and disconnect controls live on an authenticated page that lists the user's social identities — reuse it when the app has one, establish it when it does not. Two placeholders, resolved once from the app, carry that decision into the routes and screens below:

- `<prefix>` — the route prefix of the app's existing settings area (e.g. `settings`, giving `/settings/profile`). A settings area exists only when the app defines routes for it. Without such routes, use `account`.
- `<folder>` — the Inertia page folder the app's settings pages live in (e.g. `inertia/pages/settings/`). Defaults to `account` when the app has no settings area.

The `profile.show` route name and the `profile` page are always present; only `<prefix>` / `<folder>` in front of them vary.

**Profile page, when none exists.** When the app has no page to host the section, establish a minimal one: a `ProfileController.show` that renders `<folder>/profile`, a `profile.show` route under `middleware.auth()`, and the page — realized against the app's design system (`<harness>/design-system.md`). When a settings page already exists, reuse it and mirror its layout, and append the connected-accounts section to it.

## Desired shape

### Dependencies — Fixed

`@adonisjs/ally` runs the OAuth round-trip. It is a public package, so no registry setup is needed; `@adonisplus/persona`, which provides `withSocialIdentity`, is already installed by auth.

`configure` takes the providers as flags, so choose them before running it. Show the user the full list below and ask which ones they want — tell them they can name several, and that `google` and `github` are the default if they have no preference. Then pass one `--providers=<name>` per chosen provider. Ask this as an open question that lists the options for the user, not a fixed-choice prompt — the list is longer than a short multiple-choice can show, so a capped picker would hide the rest.

- providers — `discord` | `facebook` | `github` | `google` | `linkedin` | `linkedinOpenidConnect` | `spotify` | `twitter` | `twitterX` (default `google` and `github`)

```bash
npm install @adonisjs/ally
node ace configure @adonisjs/ally --providers=google --providers=github
```

`configure` creates `config/ally.ts`, registers the ally provider in `adonisrc.ts`, adds the credential env vars to `start/env.ts`, and writes placeholder values to `.env`. Have the user replace each placeholder with the real client ID and secret issued by the provider's developer console, and register the callback URL exactly as it appears in `config/ally.ts` — for local development `http://localhost:3333/oauth/github/callback` and the same pattern per provider.

### `social_identities` table migration — Fixed

Recommended reading: `<harness>/migrations.md`.

Create-if-absent — skip scaffolding when an existing migration already creates the `social_identities` table. The unique constraint on `[provider, provider_user_id]` stops the same external account from attaching to two local users; each provider's IDs are namespaced by provider name.

`node ace make:migration social_identities`

```ts title="database/migrations/xxxx_create_social_identities_table.ts"
import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'social_identities'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id').notNullable()
      table.integer('user_id').unsigned().notNullable()
      table.string('provider').notNullable()
      table.string('provider_user_id').notNullable()
      table.string('email').nullable()
      table.boolean('email_verified').notNullable().defaultTo(false)
      table.string('avatar_url').nullable()
      table.string('nickname').nullable()
      table.string('name').nullable()
      table.text('meta').nullable()
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').notNullable()
      table.unique(['provider', 'provider_user_id'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
```

### `password` nullable migration — Fixed

Recommended reading: `<harness>/migrations.md`.

Create-if-absent — skip scaffolding when an existing migration already makes the `password` column nullable. A user who signs up through a provider may never set a local password, so a `NOT NULL` constraint would reject the insert during a provider signup.

`node ace make:migration make_password_nullable_in_users --alter=users`

```ts title="database/migrations/xxxx_make_password_nullable_in_users.ts"
import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'users'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.string('password').nullable().alter()
    })
  }
}
```

### User model — Fixed

Recommended reading: `<harness>/models.md`.

Add `withSocialIdentity()` to the compose chain. It adds `linkSocialIdentity`, `listSocialIdentities`, `getSocialIdentity`, `unlinkSocialIdentity`, and the static `resolveSocialIdentity` — all used by the controllers below. It accepts the `AllyUserContract` object ally returns and extracts the provider user ID, snapshot fields, and verification state itself, so adding another ally-supported provider needs no model change.

```ts title="app/models/user.ts"
import { UserSchema } from '#database/schema'
import hash from '@adonisjs/core/services/hash'
import { compose } from '@adonisjs/core/helpers'
import { withAuthFinder } from '@adonisjs/auth/mixins/lucid'
import { withManagedEmail } from '@adonisplus/persona/email'
// [!code ++]
import { withSocialIdentity } from '@adonisplus/persona/social'

export default class User extends compose(
  UserSchema,
  withAuthFinder(hash),
  withManagedEmail(),
  // [!code ++]
  withSocialIdentity()
) {}
```

### `SocialAuthController` — Fixed

Recommended reading: `<harness>/controllers.md`.

`redirect` starts the round-trip — it stashes the user id when a signed-in user is linking, remembers the previous URL, and hands off to ally. `callback` handles the response: an `oauth_state.userId` means an authenticated link (attach after re-checking the session still belongs to that user), otherwise `resolveSocialIdentity` returns one of four statuses the `switch` dispatches. `toIntendedRoute('home')` and `toRoute('home')` target the app's authenticated landing route — reconcile `home` to the app's actual landing route name, do not assume it. `AccountActivationProvision` and `email_verifications.create` are the auth pack's; this pack reuses them.

`node ace make:controller --singular social_auth`

```ts title="app/controllers/social_auth_controller.ts"
import User from '#models/user'
import mail from '@adonisjs/mail/services/main'
import type { HttpContext } from '@adonisjs/core/http'
import AccountActivationProvision from '#mails/account_activation_provision'

export default class SocialAuthController {
  async redirect({ ally, request, params, auth, session }: HttpContext) {
    /**
     * Logged-in users always start a link flow. The userId is verified
     * again in the callback before attaching the provider account.
     */
    if (auth.user) {
      session.put('oauth_state', { userId: auth.user.id })
    }

    session.put('redirect.previousUrl', request.getPreviousUrl([]))
    return ally.use(params.provider).redirect()
  }

  async callback({ ally, params, auth, session, response }: HttpContext) {
    const provider = params.provider
    const socialUser = await ally.use(provider).user()
    const oauthState = session.pull('oauth_state')

    /**
     * A stored userId means an authenticated user is linking a provider.
     */
    if (oauthState?.userId) {
      const user = auth.getUserOrFail()

      // Abort if the active session changed during the round-trip.
      if (user.id !== oauthState.userId) {
        session.flash('error', 'Unable to link social identity. Try again')
        return response.redirect().back()
      }

      await user.linkSocialIdentity(provider, socialUser)
      session.flash('success', `Your ${provider} account has been linked`)
      return response.redirect().back()
    }

    /**
     * Guest callback. Here, either we will have a new user signup,
     * a returning user or an email collision.
     */
    const result = await User.resolveSocialIdentity(provider, socialUser, {
      onNewUser: async (trx) => {
        const isEmailVerified = socialUser.emailVerificationState === 'verified'

        // Create user and link their social identity
        const user = await User.create(
          {
            fullName: socialUser.name ?? socialUser.nickName ?? null,
            email: socialUser.email,
            unverifiedEmail: isEmailVerified ? null : socialUser.email,
          },
          { client: trx }
        )
        await user.linkSocialIdentity(provider, socialUser)

        // Email was verified by the provider, hence it can be trusted
        if (isEmailVerified) {
          return { status: 'signup_verified' as const, user }
        }

        // Perform self verification
        const token = await user.createEmailVerificationToken()
        return { status: 'signup_unverified' as const, user, token }
      },
    })

    switch (result.status) {
      case 'linked':
      case 'signup_verified':
        await auth.use('web').login(result.user)
        response.plainCookie('last_login_method', provider, {
          maxAge: '60 days',
        })
        return response.redirect().withQs(false).toIntendedRoute('home')

      case 'signup_unverified':
        await auth.use('web').login(result.user)
        response.plainCookie('last_login_method', provider, {
          maxAge: '60 days',
        })
        await mail.sendLater(new AccountActivationProvision(result.user, result.token))
        return response.redirect().toRoute('email_verifications.create')

      case 'link_required':
        session.flash(
          'error',
          'An account with this email already exists. Log in with your original provider and connect this one from your account settings.'
        )
        return response.redirect().back()
    }
  }
}
```

### `SocialAuthController` 2FA branch — Fixed, conditional

Recommended reading: `<harness>/controllers.md`.

Apply this element **only if the app already has two-factor wired** — the `two_factor_challenge.create` route resolves and the User model exposes `isTwoFactorEnabled`; skip it entirely otherwise. A returning user who signs in through a social provider must also pass the 2FA challenge when they have it enabled, otherwise a provider login silently bypasses their second factor. Add the branch to the `linked` and `signup_verified` cases, stashing the provider name as the `method` so the challenge writes it to the `last_login_method` cookie on success. The surrounding login and redirect lines are the controller's existing ones — only the `if (result.user.isTwoFactorEnabled)` block is added.

```ts title="app/controllers/social_auth_controller.ts"
switch (result.status) {
  case 'linked':
  case 'signup_verified':
    if (result.user.isTwoFactorEnabled) {
      session.put('two_factor_challenge', { userId: result.user.id, method: provider })
      return response.redirect().toRoute('two_factor_challenge.create')
    }

    // ...existing login + redirect for these cases, unchanged

  // ...other cases unchanged
}
```

### Email/password last-used wiring — Fixed

Recommended reading: `<harness>/controllers.md`.

The "Last used" badge is this pack's, so this pack also owns the wiring it depends on — the login and signup pages receiving a `lastLoginMethod` prop, and the email/password path recording itself as the last method. Do not assume the app's login and signup controllers already do this; a hand-rolled auth flow will not. Reconcile it into whichever controllers render and handle the app's login and signup, adding only what is missing (a controller that already writes the cookie and passes the prop needs no change).

- The actions that render the login and signup pages pass `lastLoginMethod: request.plainCookie('last_login_method') ?? null` to the Inertia render.
- After a successful email/password login, and after a signup that logs the new user in, write `response.plainCookie('last_login_method', 'email', { maxAge: '60 days' })`.

The cookie name `last_login_method`, its `'email'` value, and the `lastLoginMethod` prop name are the contract the badge and the `SocialAuthController` callback share — the callback writes the same cookie with the provider name instead.

```ts title="app/controllers/session_controller.ts"
// The action that renders the login page — pass the prop:
return inertia.render('auth/login', {
  lastLoginMethod: request.plainCookie('last_login_method') ?? null,
})

// After the credential login succeeds, alongside auth.use('web').login(user):
response.plainCookie('last_login_method', 'email', { maxAge: '60 days' })
```

Apply the same two edits to the controller that handles signup — the prop on its page render, and the cookie after it logs the new user in.

### `SocialIdentityTransformer` — Fixed

Recommended reading: `<harness>/transformers.md`.

Maps a `SocialIdentity` row into the JSON shape the profile page consumes, so internal columns (`meta`, `providerUserId`) never leak into the page props.

`node ace make:transformer social_identity`

```ts title="app/transformers/social_identity_transformer.ts"
import { BaseTransformer } from '@adonisjs/core/transformers'
import type { SocialIdentity } from '@adonisplus/persona/social'

export default class SocialIdentityTransformer extends BaseTransformer<SocialIdentity> {
  toObject() {
    return this.pick(this.resource, [
      'identifier',
      'provider',
      'email',
      'nickname',
      'name',
      'avatarUrl',
    ])
  }
}
```

### `SocialIdentitiesController` — Fixed

Recommended reading: `<harness>/controllers.md`.

A single `destroy` that unlinks an identity. It refuses when the account has no password and this is the last identity, so a provider-only user cannot lock themselves out. It is separate from `SocialAuthController` because the lasting linked record and the transient OAuth round-trip have different lifecycles and middleware needs.

`node ace make:controller social_identities`

```ts title="app/controllers/social_identities_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'

export default class SocialIdentitiesController {
  async destroy({ params, auth, session, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const identities = await user.listSocialIdentities()

    /**
     * Refuse if this is the only login factor the user
     * has left and their account does not have a password.
     */
    if (user.password === null && identities.length === 1) {
      session.flash('error', 'Set a password before disconnecting your last social account')
      return response.redirect().back()
    }

    await user.unlinkSocialIdentity(params.id)
    session.flash('success', 'Social account has been disconnected')
    return response.redirect().back()
  }
}
```

### Connected-identities helper — Fixed

Indexes the user's identities by provider name so the profile page checks for a provider with a single property access. Create the file directly.

```ts title="inertia/lib/social_identities.ts"
import type { Data } from '@generated/data'

export function getConnectedIdentities(
  identities: Data.SocialIdentity[]
): Record<string, Data.SocialIdentity | undefined> {
  const byProvider: Record<string, Data.SocialIdentity | undefined> = {}
  for (const identity of identities) {
    byProvider[identity.provider] = identity
  }
  return byProvider
}
```

### `ProfileController.show` update — Fixed

Recommended reading: `<harness>/controllers.md`.

Load the user's identities inside the `identities` prop, and pass them, transformed, to the page, along with `hasPassword` so the connected-accounts section can disable disconnecting the account's only login factor. Merge into the app's existing `ProfileController.show` — or the minimal one the Foundation establishes — keeping whatever else it already renders. The rendered page path uses `<folder>` from Foundation.

```ts title="app/controllers/profile_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'
// [!code ++]
import SocialIdentityTransformer from '#transformers/social_identity_transformer'

export default class ProfileController {
  async show({ inertia, auth }: HttpContext) {
    const user = auth.getUserOrFail()

    return inertia.render('<folder>/profile', {
      // [!code ++:5]
      identities: async () => {
        const identities = await user.listSocialIdentities()
        return SocialIdentityTransformer.transform(identities)
      },
      hasPassword: user.password !== null,
    })
  }
}
```

### Routes — Fixed

Recommended reading: `<harness>/routing.md`.

Register the OAuth round-trip routes outside any group (guests and logged-in users both hit them) and merge the destroy route into the app's existing authenticated group — do not create a second group. `redirect` is POST behind `formsThrottle`: POST is protected by Shield's XSRF token so a cross-site page cannot silently start a round-trip against a logged-in victim ([CVE-2015-9284](https://github.com/omniauth/omniauth/wiki/Resolving-CVE-2015-9284)), and it is the one method browser prefetchers and link unfurlers never touch. `callback` is GET because the provider redirects the browser back with the authorization code in the query string.

```ts title="start/routes.ts"
import { middleware } from '#start/kernel'
import { formsThrottle } from '#start/limiter'
import { controllers } from '#generated/controllers'
import router from '@adonisjs/core/services/router'

// [!code ++:2]
router.post('oauth/:provider/redirect', [controllers.SocialAuth, 'redirect']).use(formsThrottle)
router.get('oauth/:provider/callback', [controllers.SocialAuth, 'callback'])

router
  .group(() => {
    router.get('<prefix>/profile', [controllers.Profile, 'show'])
    router.put('<prefix>/profile', [controllers.Profile, 'update'])
    // [!code ++]
    router.delete('<prefix>/social-identities/:id', [controllers.SocialIdentities, 'destroy'])
  })
  .use(middleware.auth())
```

### Screens — Adaptive

Recommended reading: `<harness>/design-system.md`, `<harness>/frontend.md`.

Each screen below is a **bare template** — semantic markup with no styling — and is the functional source of truth. All three extend pages that already exist (login and signup from auth, the profile page from Foundation), so reuse and adapt each page, adding the markup below additively; do not scaffold a second copy. After reproducing the markup, upgrade it to the app's design system: compose the app's own button, input, and layout components and mirror its spacing and typography.

Preserve when upgrading; everything else is yours to restyle:

- The `Form` `route` and `params` props — `social_auth.redirect` with the provider name (`['google']`, `['github']`), and `social_identities.destroy` with `connected.<provider>.identifier`. They wire each button to the right route and account.
- Button text — `Continue with Google`, `Continue with GitHub`, `Connect Google`, `Connect GitHub`, `Disconnect Google`, `Disconnect GitHub`. The tests assert them as accessible names.
- The `lastLoginMethod` prop on login and signup and the `lastLoginMethod === '<provider>'` / `=== 'email'` badge conditions — they render the "Last used" hint.
- The `getConnectedIdentities` lookup and the `connected.<provider>` conditional — connected renders the account and a Disconnect form, otherwise a Connect button — and the connected account's email in the copy.
- Each submit's `:disabled="processing"` and its pending label — they prevent double submits. The provider buttons carry no fields, so their slot binds only `processing`, with no `errors` to display.
- The `hasPassword` prop, the `isOnlyFactor` disable on the last remaining Disconnect, and its inline note — they mirror the server's last-factor lockout so the control cannot fail on click.

Render one static block per provider you configured, mirrored across login, signup, and the profile section. Add or drop a provider by copying a block and swapping the name.

Design hints:

- Provider buttons carry the provider's brand mark before the label and follow that provider's button guidance — Google's "Sign in with Google" branding (the Google `G` mark and an approved button style) is required, not optional; the others expect their logo too. A plain text button is not an acceptable end state.
- Separate the provider buttons from the email and password form with a labelled divider (e.g. "or continue with email"), so the two paths read as distinct choices rather than one stack of buttons.
- Render the "Last used" marker as a small floating pill pinned to the button's top-right corner, overlapping its edge — not inline text inside the label.
- Disconnect is destructive: confirm before submitting, wrapping the Disconnect form in the app's confirm dialog. When `isOnlyFactor` disables it, surface the inline note as the reason rather than leaving a bare disabled button.

**Provider buttons — `inertia/pages/auth/login.vue`** — add above the existing email and password form, and take the `lastLoginMethod` prop on the page.

```vue title="inertia/pages/auth/login.vue"
<script setup lang="ts">
import { Form } from '@adonisjs/inertia/vue'

defineProps<{
  lastLoginMethod: string | null
}>()
</script>

<template>
  <div class="form-container">
    <!-- ...heading -->

    <div>
      <Form :options="{ preserveScroll: true }" route="social_auth.redirect" :params="['google']" #default="{ processing }">
        <button type="submit" :disabled="processing">
          {{ processing ? 'Redirecting…' : 'Continue with Google' }}
          <span v-if="lastLoginMethod === 'google'" class="badge">Last used</span>
        </button>
      </Form>
      <Form :options="{ preserveScroll: true }" route="social_auth.redirect" :params="['github']" #default="{ processing }">
        <button type="submit" :disabled="processing">
          {{ processing ? 'Redirecting…' : 'Continue with GitHub' }}
          <span v-if="lastLoginMethod === 'github'" class="badge">Last used</span>
        </button>
      </Form>
    </div>

    <!-- ...existing email/password form -->
  </div>
</template>
```

**Last-used badge on the login email form** — add the `email` badge inside the existing login submit button so a returning visitor who used credentials last sees the hint next to that form.

```vue title="inertia/pages/auth/login.vue"
<button type="submit" class="button" :disabled="processing">
  {{ processing ? 'Logging in…' : 'Login' }}
  <!-- [!code ++] -->
  <span v-if="lastLoginMethod === 'email'" class="badge">Last used</span>
</button>
```

**Provider buttons — `inertia/pages/auth/signup.vue`** — the same block; the route is identical, and the controller tells signups and sign-ins apart internally.

```vue title="inertia/pages/auth/signup.vue"
<script setup lang="ts">
import { Form } from '@adonisjs/inertia/vue'

defineProps<{
  lastLoginMethod: string | null
}>()
</script>

<template>
  <div class="form-container">
    <!-- ...heading -->

    <div>
      <Form :options="{ preserveScroll: true }" route="social_auth.redirect" :params="['google']" #default="{ processing }">
        <button type="submit" :disabled="processing">
          {{ processing ? 'Redirecting…' : 'Continue with Google' }}
          <span v-if="lastLoginMethod === 'google'" class="badge">Last used</span>
        </button>
      </Form>
      <Form :options="{ preserveScroll: true }" route="social_auth.redirect" :params="['github']" #default="{ processing }">
        <button type="submit" :disabled="processing">
          {{ processing ? 'Redirecting…' : 'Continue with GitHub' }}
          <span v-if="lastLoginMethod === 'github'" class="badge">Last used</span>
        </button>
      </Form>
    </div>

    <!-- ...existing email/password form -->
  </div>
</template>
```

**Connected accounts section — `inertia/pages/<folder>/profile.vue`** — append to the profile page (Foundation). Add `identities` and `hasPassword` to the page's `defineProps`, index the identities with the helper, and render a connect-or-disconnect block per provider.

```vue title="inertia/pages/<folder>/profile.vue"
<script setup lang="ts">
import { computed } from 'vue'
import type { Data } from '@generated/data'
import { Form } from '@adonisjs/inertia/vue'
import { getConnectedIdentities } from '~/lib/social_identities'

const props = defineProps<{
  identities: Data.SocialIdentity[]
  hasPassword: boolean
}>()

const connected = computed(() => getConnectedIdentities(props.identities))
// Disconnecting the only login factor would lock a password-less user out.
const isOnlyFactor = computed(() => !props.hasPassword && props.identities.length === 1)
</script>

<template>
  <div class="form-container">
    <!-- ...existing profile sections -->

    <section>
      <h2>Connected accounts</h2>

      <div v-if="connected.google">
        <span>Google ({{ connected.google.email }})</span>
        <Form :options="{ preserveScroll: true }"
          route="social_identities.destroy"
          :params="[connected.google.identifier]"
          #default="{ processing }"
        >
          <button type="submit" :disabled="processing || isOnlyFactor">
            {{ processing ? 'Disconnecting…' : 'Disconnect Google' }}
          </button>
        </Form>
        <p v-if="isOnlyFactor">Set a password before disconnecting your last social account.</p>
      </div>
      <Form :options="{ preserveScroll: true }"
        v-else
        route="social_auth.redirect"
        :params="['google']"
        #default="{ processing }"
      >
        <button type="submit" :disabled="processing">
          {{ processing ? 'Redirecting…' : 'Connect Google' }}
        </button>
      </Form>

      <div v-if="connected.github">
        <span>GitHub ({{ connected.github.email }})</span>
        <Form :options="{ preserveScroll: true }"
          route="social_identities.destroy"
          :params="[connected.github.identifier]"
          #default="{ processing }"
        >
          <button type="submit" :disabled="processing || isOnlyFactor">
            {{ processing ? 'Disconnecting…' : 'Disconnect GitHub' }}
          </button>
        </Form>
        <p v-if="isOnlyFactor">Set a password before disconnecting your last social account.</p>
      </div>
      <Form :options="{ preserveScroll: true }"
        v-else
        route="social_auth.redirect"
        :params="['github']"
        #default="{ processing }"
      >
        <button type="submit" :disabled="processing">
          {{ processing ? 'Redirecting…' : 'Connect GitHub' }}
        </button>
      </Form>
    </section>
  </div>
</template>
```

## Tests

Recommended reading: `<harness>/testing.md`.

The tests seed `social_identities` rows directly with a factory, so they exercise the controllers without an OAuth round-trip or any mocking of `@adonisjs/ally`. `route('profile.show')` targets the connected-accounts page (Foundation). The guest sign-in round-trip itself needs a live provider and is covered by the walkthrough, not a test.

### `SocialIdentityFactory` — Fixed

Uses the auto-generated `SocialIdentitySchema` from `#database/schema` for its columns, bound to the `social_identities` table through a minimal local class — no app model file is added (persona manages the rows through its own provider). Tests merge `userId` (and optionally `provider`) when creating rows.

`node ace make:factory social_identity`

```ts title="database/factories/social_identity_factory.ts"
import factory from '@adonisjs/lucid/factories'
import { SocialIdentitySchema } from '#database/schema'

/**
 * The generated schema class carries the `social_identities` columns but
 * derives its table name from the class name. Bind it to the real table
 * so the factory can persist rows.
 */
class SocialIdentity extends SocialIdentitySchema {
  static table = 'social_identities'
}

export const SocialIdentityFactory = factory
  .define(SocialIdentity, ({ faker }) => ({
    provider: 'google',
    providerUserId: faker.string.uuid(),
    email: faker.internet.email(),
    emailVerified: true,
    name: faker.person.fullName(),
    nickname: faker.internet.username(),
    avatarUrl: faker.image.avatar(),
    meta: null,
  }))
  .build()
```

### Linking specs — Fixed

`node ace make:test social_auth/linking --suite=browser`

```ts title="tests/browser/social_auth/linking.spec.ts"
import { test } from '@japa/runner'
import User from '#models/user'
import testUtils from '@adonisjs/core/services/test_utils'
import { SocialIdentityFactory } from '#database/factories/social_identity_factory'

test.group('Social linking', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('cannot disconnect the last social account when the user has no password', async ({
    visit,
    route,
    browserContext,
  }) => {
    const user = await User.create({
      fullName: 'John Doe',
      email: 'john@example.com',
      password: null,
      unverifiedEmail: null,
    } as any)
    await SocialIdentityFactory.merge({
      userId: user.id,
      email: user.email,
    }).create()
    await browserContext.loginAs(user)

    const page = await visit(route('profile.show'))
    await page.assertDisabled(page.getByRole('button', { name: 'Disconnect Google', exact: true }))
    await page.assertVisible(
      page.getByText('Set a password before disconnecting your last social account.', {
        exact: true,
      })
    )
  })

  test('disconnects a social account when there is another login factor', async ({
    visit,
    route,
    browserContext,
  }) => {
    const user = await User.create({
      fullName: 'John Doe',
      email: 'john@example.com',
      password: null,
      unverifiedEmail: null,
    } as any)
    await SocialIdentityFactory.merge({
      userId: user.id,
      provider: 'google',
      email: user.email,
    }).create()
    await SocialIdentityFactory.merge({
      userId: user.id,
      provider: 'github',
      email: user.email,
    }).create()
    await browserContext.loginAs(user)

    const page = await visit(route('profile.show'))
    await page.getByRole('button', { name: 'Disconnect Google', exact: true }).click()

    /**
     * Google is unlinked, so the page now shows a Connect button for
     * Google and the GitHub disconnect button still works.
     */
    await page.assertVisible('button:has-text("Connect Google")')
    await page.assertVisible('button:has-text("Disconnect GitHub")')
  })
})
```

## Walkthrough

Valid OAuth credentials must be in `.env` and each provider's callback URL registered before the sign-in paths work. Boot the app and screenshot each step: from the signup page, click Continue with a provider → complete the provider authorization → returned and signed in; repeat from the login page for a returning user. When the app has two-factor wired and the returning user has it enabled, the provider login lands on the two-factor challenge before it completes. Then, signed in, open the connected-accounts page → Connect a provider you have not linked → it appears under Connected accounts → Disconnect it → it is removed and its Connect button returns.
