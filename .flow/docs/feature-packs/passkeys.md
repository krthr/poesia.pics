# Passkeys

## Contents

This pack will add passkeys to your app as a way to sign in without a password. Signed-in users can add passkeys from the security area using their device's fingerprint, face, or screen lock, and can rename or remove them later. The login page gains a "Sign in with a passkey" button that lets the device pick the account, with no email to type. Adding or removing a passkey emails the account owner, and every sign-in keeps the user's password manager in sync with the passkeys the app still accepts.

## Depends on

**Auth.** This pack extends the auth User model, the login flow, and the transactional email setup. Auth is in place when:

- `app/models/user.ts` composes `withAuthFinder(...)` and `withManagedEmail()`, and `@adonisplus/persona` is installed — this pack adds `withPasskeyManagement(...)` to that chain.
- `app/controllers/session_controller.ts` `SessionController.store` verifies credentials and logs the user in with `auth.use('web')` — this pack adds the passkey signals to it.
- A web session guard and the `guest` and `auth` named middleware are registered, and the `session.create` route resolves.
- `resources/views/components/email_layout.edge` exists — the notification email extends it.
- `database/factories/user_factory.ts` exports `UserFactory` with a `verified` state — the tests create users with it.

## Foundation

**A security settings page to host the passkeys section.** Listing, adding, renaming, and removing passkeys lives on an authenticated Security page. Reuse it when the app has one, establish it when it does not. Two placeholders, resolved once from the app, carry that decision into the routes and screens below:

- `<prefix>` — the route prefix of the app's existing settings area (e.g. `settings`, giving `/settings/security`). A settings area exists only when the app defines routes for it. Without such routes, use `account`.
- `<folder>` — the Inertia page folder the app's settings pages live in (e.g. `inertia/pages/settings/`). Defaults to `account` when the app has no settings area.

The `security.show` route name and the `security` page are always present; only `<prefix>` / `<folder>` in front of them vary.

**Security page, when none exists.** When the app has no Security page, establish a minimal one: a `SecurityController.show` that renders `<folder>/security`, a `security.show` route under `middleware.auth()`, and the page — realized against the app's design system (`<harness>/design-system.md`). When a Security page already exists, reuse it and mirror its layout, and append the passkeys section to it.

## Desired shape

### Dependencies — Fixed

`@simplewebauthn/server` generates and verifies the WebAuthn requests on the server, and `@simplewebauthn/browser` asks the device to create or use a passkey in the browser. Both are public packages. `@adonisplus/persona`, installed by auth, must be a release that ships the `/passkeys` subpath, so upgrade it alongside.

```bash
npm install @adonisplus/persona@latest @simplewebauthn/server @simplewebauthn/browser
```

### `webauthn_user_handle` column — Fixed

Recommended reading: `<harness>/migrations.md`.

Create-if-absent — skip scaffolding when an existing migration already adds the column. The user handle is 64 random bytes, base64url encoded (86 characters), shared by all passkeys of a user. It is created on the first passkey registration and never changes.

`node ace make:migration add_webauthn_user_handle_to_users --alter=users`

```ts title="database/migrations/xxxx_add_webauthn_user_handle_to_users.ts"
import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'users'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.string('webauthn_user_handle', 86).nullable().unique()
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropUnique(['webauthn_user_handle'])
      table.dropColumn('webauthn_user_handle')
    })
  }
}
```

### `passkeys` table — Fixed

Recommended reading: `<harness>/migrations.md`.

Create-if-absent — skip scaffolding when an existing migration already creates the table. The credential id can be up to 1023 bytes, too long for a portable unique index, so its sha256 hash carries the uniqueness and the lookups. `counter` is the signature counter checked on every sign-in, `transports` a JSON array reported by the browser, `device_type` and `backed_up` whether the passkey syncs across devices, and `aaguid` the authenticator model used for the default name.

`node ace make:migration create_passkeys --create=passkeys`

```ts title="database/migrations/xxxx_create_passkeys.ts"
import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'passkeys'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table
        .integer('user_id')
        .unsigned()
        .notNullable()
        .references('id')
        .inTable('users')
        .onDelete('CASCADE')
        .index()
      table.text('credential_id').notNullable()
      table.string('credential_id_hash', 64).notNullable().unique()
      table.text('public_key').notNullable()
      table.bigInteger('counter').notNullable().defaultTo(0)
      table.text('transports').nullable()
      table.string('device_type', 16).notNullable()
      table.boolean('backed_up').notNullable()
      table.string('aaguid', 36).nullable()
      table.string('name', 100).notNullable()
      table.timestamp('last_used_at').nullable()
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').nullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
```

### `passkey_challenges` table — Fixed

Recommended reading: `<harness>/migrations.md`.

Create-if-absent — skip scaffolding when an existing migration already creates the table. Every challenge is single-use: it is deleted in the same query that looks it up, and expires after five minutes. `purpose` stops a login challenge from completing a registration, and `user_id` binds a registration challenge to its user (it stays null for a login, since the user is not known yet).

`node ace make:migration create_passkey_challenges --create=passkey_challenges`

```ts title="database/migrations/xxxx_create_passkey_challenges.ts"
import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'passkey_challenges'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table.string('challenge', 128).notNullable().unique()
      table.string('purpose', 16).notNullable()
      table
        .integer('user_id')
        .unsigned()
        .nullable()
        .references('id')
        .inTable('users')
        .onDelete('CASCADE')
      table.timestamp('expires_at').notNullable().index()
      table.timestamp('created_at').notNullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
```

### Passkey environment variables — Fixed

The relying party — the domain passkeys are bound to and the origins allowed to use them — differs per environment, so it lives in environment variables. Do not assume these values: ask the user for them, one environment at a time, offering the defaults below.

- `PASSKEY_RP_ID` — the domain passkeys are bound to. Offer the hostname of `APP_URL` as the default. A parent domain (`example.com` for an app on `app.example.com`) makes the passkeys work across its subdomains. Warn the user that it cannot change once users register passkeys: every passkey registered under the old value stops working.
- `PASSKEY_ORIGINS` — the comma-separated origins (scheme, host, and port, no path) allowed to register passkeys and sign in with them. Offer the origin of `APP_URL` as the default. Every origin must be the `PASSKEY_RP_ID` domain or a subdomain of it.

In `.env` and `.env.example`, reference the app's own variables for development and tests rather than literal values — the test runner serves the app on a port of its own, so a hard-coded port makes every passkey sign-in fail in the tests. Set the literal values the user gave wherever the app configures production.

```ts title="start/env.ts"
PASSKEY_RP_ID: Env.schema.string({ format: 'host' }),
PASSKEY_ORIGINS: Env.schema.string(),
```

```sh title=".env"
PASSKEY_RP_ID=${HOST}
PASSKEY_ORIGINS=${APP_URL}
```

### User model — Fixed

Recommended reading: `<harness>/models.md`.

Add `withPasskeyManagement({ rpName, rpId, origins })` to the compose chain and define the `passkeys` provider as a static property. The provider stores passkeys and challenges; it is defined on the model itself because it binds to the final `User` class. The mixin adds `createChallengeForRegistration`, `registerPasskey`, `getPasskeySignals`, and the static `createChallengeForLogin` and `verifyPasskeyLogin`.

Ask the user for the `rpName` — the name the browser and password manager show when creating a passkey, normally the application or company name. Offer the `brandName` from `config/mail.ts` as the default. `rpId` and `origins` come from the environment variables above.

`getPasskeyUserDetails` sets the account name and display name stored inside each passkey and shown when the user picks one.

```ts title="app/models/user.ts"
import env from '#start/env'
import { UserSchema } from '#database/schema'
import hash from '@adonisjs/core/services/hash'
import { compose } from '@adonisjs/core/helpers'
import { withAuthFinder } from '@adonisjs/auth/mixins/lucid'
import { withManagedEmail } from '@adonisplus/persona/email'
import { DbPasskeysProvider, withPasskeyManagement } from '@adonisplus/persona/passkeys'

export default class User extends compose(
  UserSchema,
  withAuthFinder(hash),
  withManagedEmail(),
  withPasskeyManagement({
    rpName: '<rp name>',
    rpId: env.get('PASSKEY_RP_ID'),
    origins: env.get('PASSKEY_ORIGINS').split(','),
  })
) {
  static passkeys = DbPasskeysProvider.forModel(User)

  getPasskeyUserDetails() {
    return { name: this.email, displayName: this.fullName ?? this.email }
  }
}
```

### Passkey transformer — Fixed

Recommended reading: `<harness>/transformers.md`.

Exposes only what the passkeys list shows. The id is sent as a string, since a `BigInt` primary key cannot be serialized to JSON.

`node ace make:transformer passkey`

```ts title="app/transformers/passkey_transformer.ts"
import type { Passkey } from '@adonisplus/persona/passkeys'
import { BaseTransformer } from '@adonisjs/core/transformers'

export default class PasskeyTransformer extends BaseTransformer<Passkey> {
  toObject() {
    return {
      id: String(this.resource.identifier),
      ...this.pick(this.resource, ['name', 'backedUp', 'createdAt', 'lastUsedAt']),
    }
  }
}
```

### Validators — Fixed

Recommended reading: `<harness>/validation.md`.

Add the three passkey validators to the existing `app/validators/user.ts`. It already imports `vine`. The browser's responses are verified by SimpleWebAuthn, so the validators only check their shape; unknown properties browsers add over time are stripped. `1364` is the 1023-byte credential id cap in base64url. `transports` is not an enum, since browsers may report newer ones. `userHandle` is optional to match the browser's types — a response without one fails the ownership check in `verifyPasskeyLogin`.

```ts title="app/validators/user.ts"
export const passkeyRegistrationValidator = vine.create({
  response: vine.object({
    id: vine.string().maxLength(1364),
    rawId: vine.string().maxLength(1364),
    type: vine.literal('public-key'),
    response: vine.object({
      clientDataJSON: vine.string(),
      attestationObject: vine.string(),
      transports: vine.array(vine.string()).optional(),
    }),
    clientExtensionResults: vine.object({}),
  }),
})

export const passkeyAuthenticationValidator = vine.create({
  response: vine.object({
    id: vine.string().maxLength(1364),
    rawId: vine.string().maxLength(1364),
    type: vine.literal('public-key'),
    response: vine.object({
      clientDataJSON: vine.string(),
      authenticatorData: vine.string(),
      signature: vine.string(),
      userHandle: vine.string().optional(),
    }),
    clientExtensionResults: vine.object({}),
  }),
})

export const passkeyNameValidator = vine.create({
  name: vine.string().trim().minLength(1).maxLength(100),
})
```

### `PasskeyRegistrationChallengesController` — Fixed

Recommended reading: `<harness>/controllers.md`.

Issues a registration challenge bound to the signed-in user and returns the options for the browser as JSON. Every request stores a challenge row, so requests are throttled per user; `consume` throws a self-handled 429 once the limit is reached. Expired challenges of abandoned attempts are cleared before issuing a new one.

`node ace make:controller passkey_registration_challenges`

```ts title="app/controllers/passkey_registration_challenges_controller.ts"
import User from '#models/user'
import type { HttpContext } from '@adonisjs/core/http'
import limiter from '@adonisjs/limiter/services/main'

export default class PasskeyRegistrationChallengesController {
  async store({ auth }: HttpContext) {
    const user = auth.getUserOrFail()

    await limiter
      .use({ requests: 10, duration: '1 minute' })
      .consume(`passkey_registration_challenges_${user.id}`)

    await User.passkeys.clearExpiredChallenges()
    return user.createChallengeForRegistration()
  }
}
```

### `PasskeysController` — Fixed

Recommended reading: `<harness>/controllers.md`.

`store` verifies the browser's registration response and stores the passkey; verification failures are self-handled exceptions that flash an error. `update` renames and `destroy` removes a passkey; both are scoped to the signed-in user, so another user's passkey id is a 404. `destroy` emails the owner only when this request deleted the row, so a double click sends one email.

`node ace make:controller passkeys`

```ts title="app/controllers/passkeys_controller.ts"
import User from '#models/user'
import { errors } from '@adonisjs/lucid'
import mail from '@adonisjs/mail/services/main'
import type { HttpContext } from '@adonisjs/core/http'
import PasskeyChangedNotification from '#mails/passkey_changed_notification'
import { passkeyNameValidator, passkeyRegistrationValidator } from '#validators/user'

export default class PasskeysController {
  async store({ auth, request, response, session }: HttpContext) {
    const user = auth.getUserOrFail()
    const payload = await request.validateUsing(passkeyRegistrationValidator)

    const passkey = await user.registerPasskey(payload.response)
    await mail.sendLater(new PasskeyChangedNotification(user, 'added', passkey.name))

    session.flash('success', 'Passkey added')
    response.redirect().back()
  }

  async update({ auth, params, request, response, session }: HttpContext) {
    const user = auth.getUserOrFail()
    const { name } = await request.validateUsing(passkeyNameValidator)

    if (!(await User.passkeys.rename(user, params.id, name))) {
      throw new errors.E_ROW_NOT_FOUND()
    }

    session.flash('success', 'Passkey renamed')
    response.redirect().back()
  }

  async destroy({ auth, params, response, session }: HttpContext) {
    const user = auth.getUserOrFail()
    const passkey = await User.passkeys.findById(user, params.id)
    if (!passkey) {
      throw new errors.E_ROW_NOT_FOUND()
    }

    if (!(await User.passkeys.delete(user, passkey.identifier))) {
      throw new errors.E_ROW_NOT_FOUND()
    }

    await mail.sendLater(new PasskeyChangedNotification(user, 'removed', passkey.name))

    session.flash('success', 'Passkey removed')
    response.redirect().back()
  }
}
```

### `PasskeyLoginChallengesController` — Fixed

Recommended reading: `<harness>/controllers.md`.

Issues an anonymous login challenge and returns the options for the browser as JSON. The user is not known yet, so the device lists the accounts it holds for the site. Anyone can request one, so requests are throttled per IP.

`node ace make:controller passkey_login_challenges`

```ts title="app/controllers/passkey_login_challenges_controller.ts"
import User from '#models/user'
import type { HttpContext } from '@adonisjs/core/http'
import limiter from '@adonisjs/limiter/services/main'

export default class PasskeyLoginChallengesController {
  async store({ request }: HttpContext) {
    await limiter
      .use({ requests: 10, duration: '1 minute' })
      .consume(`passkey_login_challenges_${request.ip()}`)

    await User.passkeys.clearExpiredChallenges()
    return User.createChallengeForLogin()
  }
}
```

### `PasskeySessionController` — Fixed

Recommended reading: `<harness>/controllers.md`.

Verifies the browser's authentication response and logs in the owner of the passkey. A passkey sign-in already combines the device with the user's fingerprint, face, or screen lock, so it completes the login on its own. Every failure is a self-handled exception with the same generic message; a passkey removed on the server also flashes a signal that lets the password manager delete it from the device. After login it flashes the signals that re-sync the password manager, records `passkey` as the `last_login_method`, and redirects to the app's authenticated landing route (discover it, do not assume `home`).

`node ace make:controller passkey_session --singular`

```ts title="app/controllers/passkey_session_controller.ts"
import User from '#models/user'
import type { HttpContext } from '@adonisjs/core/http'
import { passkeyAuthenticationValidator } from '#validators/user'

export default class PasskeySessionController {
  async store({ auth, request, response, session }: HttpContext) {
    const payload = await request.validateUsing(passkeyAuthenticationValidator)
    const user = await User.verifyPasskeyLogin(payload.response)

    await auth.use('web').login(user)
    session.flash('passkeySignals', await user.getPasskeySignals())
    response.plainCookie('last_login_method', 'passkey', { maxAge: '60 days' })

    response.redirect().toRoute('<app authenticated landing route>')
  }
}
```

### Passkey signals on every login — Fixed

Recommended reading: `<harness>/controllers.md`.

Every sign-in re-syncs the password manager, not only a passkey sign-in, so passkeys removed on another device disappear from this one. Insert this single line right after `auth.use('web').login(user)` in `SessionController.store`, and in every other action that completes a login (a second-factor challenge, a social sign-in callback), adding `session` to each destructured context. Everything else in those actions stays as it is. The signals are empty for users without passkeys.

```ts title="app/controllers/session_controller.ts"
// After auth.use('web').login(user):
session.flash('passkeySignals', await user.getPasskeySignals())
```

### `SecurityController.show` passkeys — Fixed

Recommended reading: `<harness>/controllers.md`.

Load the user's passkeys inside the `passkeys` prop, and pass them, transformed, to the page. Merge into the app's existing `SecurityController.show` — or the minimal one the Foundation establishes — keeping whatever else it already renders. The rendered page path uses `<folder>` from Foundation.

```ts title="app/controllers/security_controller.ts"
import User from '#models/user'
import type { HttpContext } from '@adonisjs/core/http'
import PasskeyTransformer from '#transformers/passkey_transformer'

export default class SecurityController {
  async show({ auth, inertia }: HttpContext) {
    return inertia.render('<folder>/security', {
      passkeys: async () => {
        const passkeys = await User.passkeys.all(auth.getUserOrFail())
        return PasskeyTransformer.transform(passkeys)
      },
    })
  }
}
```

### Passkey change notification mailer — Fixed

Recommended reading: `<harness>/mail.md`.

Adding or removing a passkey changes how someone can sign in, so the owner is emailed out-of-band each time. An added passkey keeps working after a password reset, so this email is often the only way an owner notices a passkey added by someone who hijacked their session. Renaming is cosmetic and sends nothing.

`node ace make:mail passkey_changed --intent=notification`

```ts title="app/mails/passkey_changed_notification.ts"
import type User from '#models/user'
import { BaseMail } from '@adonisjs/mail'

export default class PasskeyChangedNotification extends BaseMail {
  declare subject: string

  constructor(
    public user: User,
    public event: 'added' | 'removed',
    public passkeyName: string
  ) {
    super()
    switch (event) {
      case 'added':
        this.subject = 'A passkey was added to your account'
        break
      case 'removed':
        this.subject = 'A passkey was removed from your account'
        break
    }
  }

  prepare() {
    this.message.to(this.user.email).htmlView('emails/passkey_changed', {
      title: this.subject,
      event: this.event,
      passkeyName: this.passkeyName,
    })
  }
}
```

### Passkey change notification email view — Fixed

Recommended reading: `<harness>/mail.md`.

Extends the `emailLayout` component auth established. The copy switches on the event; both variants carry the "if you didn't do this" line, which also tells the owner that resetting the password does not remove passkeys.

`node ace make:view emails/passkey_changed`

```edge title="resources/views/emails/passkey_changed.edge"
@emailLayout({ title })
  <mj-section>
    <mj-column>
      @if(event === 'added')
        <mj-text mj-class="title">A passkey was added</mj-text>
        <mj-spacer height="30px" />
        <mj-text mj-class="text">
          The passkey "{{ passkeyName }}" was just added to your {{ brandName }} account. It can be used to sign in without your password.
        </mj-text>
      @else
        <mj-text mj-class="title">A passkey was removed</mj-text>
        <mj-spacer height="30px" />
        <mj-text mj-class="text">
          The passkey "{{ passkeyName }}" was just removed from your {{ brandName }} account. It can no longer be used to sign in.
        </mj-text>
      @end
      <mj-spacer height="15px" />
      <mj-text mj-class="help">
        If you didn't make this change, your account may be compromised. Reset your password right away and remove any passkeys you don't recognize, since resetting the password does not remove them.
      </mj-text>
      <mj-spacer height="15px" />
      <mj-divider />
    </mj-column>
  </mj-section>
@end
```

### Inertia middleware flash — Fixed

Recommended reading: `<harness>/frontend.md`.

Share the `passkeySignals` flash message with the frontend. Add it to the existing `flash()` method, keeping the messages it already returns.

```ts title="app/middleware/inertia_middleware.ts"
import type { PasskeySignal } from '@adonisplus/persona/passkeys/types'

flash(ctx: HttpContext) {
  const { session } = ctx as Partial<HttpContext>

  // ...existing flash messages
  const passkeySignals: PasskeySignal[] | undefined = session?.flashMessages.get('passkeySignals')

  return { /* ...existing flash messages, */ passkeySignals }
}
```

### Routes — Fixed

Recommended reading: `<harness>/routing.md`.

Merge the login routes into the app's existing guest group and the passkey management routes into the existing authenticated group — do not create second groups. The two challenge routes return JSON; the others redirect. `<prefix>` is from Foundation.

```ts title="start/routes.ts"
router
  .group(() => {
    router.post('login/passkey/challenge', [controllers.PasskeyLoginChallenges, 'store'])
    router.post('login/passkey', [controllers.PasskeySession, 'store'])
  })
  .use(middleware.guest())

router
  .group(() => {
    router.post('<prefix>/passkeys/challenge', [controllers.PasskeyRegistrationChallenges, 'store'])
    router.post('<prefix>/passkeys', [controllers.Passkeys, 'store'])
    router.put('<prefix>/passkeys/:id', [controllers.Passkeys, 'update'])
    router.delete('<prefix>/passkeys/:id', [controllers.Passkeys, 'destroy'])
  })
  .use(middleware.auth())
```

### Passkey signals component — Fixed

Recommended reading: `<harness>/frontend.md`.

Forwards the flashed signals to the browser, which passes them on to the password manager. It renders nothing. Signals are best effort: browsers without the Signal API throw, which is safe to ignore. Render `<PasskeySignals />` once in every layout that wraps the login page and the authenticated landing route, since signals arrive on both.

```vue title="inertia/components/passkey_signals.vue"
<script setup lang="ts">
import { watch } from 'vue'
import { usePage } from '@inertiajs/vue3'
import { sendSignal } from '@simplewebauthn/browser'

const page = usePage()

watch(
  () => page.flash,
  (flash) => {
    for (const signal of flash.passkeySignals ?? []) {
      sendSignal(signal).catch(() => {})
    }
  },
  { immediate: true }
)
</script>

<template></template>
```

### Screens — Adaptive

Recommended reading: `<harness>/design-system.md`, `<harness>/frontend.md`.

The two components below are **bare templates** — semantic markup with no styling — and are the functional source of truth. Each fetches a challenge as JSON with `useHttp`, hands it to the device through `@simplewebauthn/browser`, and submits the device's response with an Inertia visit (`useRouter`) so the redirect and flash messages work like a form submission. Create each component, drop it into the page named below, then upgrade it to the app's design system: swap the bare `<input>`, `<button>`, list, and inline error for the app's own components (a toast for the error, if that is how the app reports errors), mirroring its spacing and typography. Reuse and adapt a component the app already has instead of creating a second one.

Preserve when upgrading; everything else is yours to restyle:

- Button text, pending labels, the `Passkey name` label, the `Passkeys` list label, the `Synced` / `Never used` / `Last used` / empty-state copy, and the client-side error messages — the tests assert them.
- The `useHttp` route names and the `useRouter` `post` routes — they fetch the challenge and submit the device's response.
- The `NotAllowedError` handling — the user dismissed the prompt or it timed out, which is a cancellation, not an error.
- The `ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED` handling — the device already holds a passkey for this account.
- The rename and remove `Form` `route` / `params` props, the rename form's `@success`, the rename field's `name`, and the `#default="{ errors }"` slot bindings.
- Each button's `:disabled` binding and pending label — they prevent double submits, and keep the add and sign-in buttons disabled while the device prompt is open.

**Passkeys section** — create the component, then render `<PasskeysSettings :passkeys="passkeys" />` on the `<folder>/security` page, declaring the `passkeys` prop `SecurityController.show` passes with `defineProps`.

```vue title="inertia/components/passkeys_settings.vue"
<script setup lang="ts">
import { ref } from 'vue'
import type { Data } from '@generated/data'
import { Form, useHttp, useRouter } from '@adonisjs/inertia/vue'
import { startRegistration, WebAuthnError } from '@simplewebauthn/browser'

defineProps<{ passkeys: Data.Passkey[] }>()

const router = useRouter()
const processing = ref(false)
const error = ref<string | null>(null)
const renamingId = ref<string | null>(null)
const challenge = useHttp({ route: 'passkey_registration_challenges.store' })

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })
const formatDate = (value: string | null) => (value ? dateFormat.format(new Date(value)) : null)

async function addPasskey() {
  processing.value = true
  error.value = null

  try {
    const optionsJSON = await challenge.submit()
    const response = await startRegistration({ optionsJSON })

    router.post(
      { route: 'passkeys.store' },
      { response },
      { preserveScroll: true, onFinish: () => (processing.value = false) }
    )
  } catch (caught) {
    processing.value = false

    if (
      caught instanceof WebAuthnError &&
      caught.code === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED'
    ) {
      error.value = 'This device already has a passkey for your account'
      return
    }

    if (caught instanceof Error && caught.name === 'NotAllowedError') {
      return
    }

    error.value = 'Unable to add the passkey. Please try again'
  }
}
</script>

<template>
  <section>
    <h2>Passkeys</h2>
    <p>
      Sign in with your fingerprint, face, or screen lock instead of a password. Passkeys are
      stored by your device or password manager and cannot be phished.
    </p>

    <ul v-if="passkeys.length > 0" aria-label="Passkeys">
      <li v-for="passkey in passkeys" :key="passkey.id">
        <Form
          v-if="renamingId === passkey.id"
          :options="{ preserveScroll: true }"
          route="passkeys.update"
          :params="{ id: passkey.id }"
          @success="renamingId = null"
          #default="{ errors, processing: saving }"
        >
          <label :for="`passkey-name-${passkey.id}`">Passkey name</label>
          <input
            type="text"
            name="name"
            :id="`passkey-name-${passkey.id}`"
            :value="passkey.name"
            :data-invalid="errors.name ? 'true' : undefined"
          />
          <div v-if="errors.name">{{ errors.name }}</div>
          <button type="submit" :disabled="saving">{{ saving ? 'Saving…' : 'Save' }}</button>
          <button type="button" @click="renamingId = null">Cancel</button>
        </Form>

        <template v-else>
          <strong>{{ passkey.name }}</strong> <span v-if="passkey.backedUp">Synced</span>
          <div>
            Added {{ formatDate(passkey.createdAt) }} ·
            {{ passkey.lastUsedAt ? `Last used ${formatDate(passkey.lastUsedAt)}` : 'Never used' }}
          </div>
          <button type="button" @click="renamingId = passkey.id">Rename</button>
          <Form
            :options="{ preserveScroll: true }"
            route="passkeys.destroy"
            :params="{ id: passkey.id }"
            #default="{ processing: removing }"
          >
            <button type="submit" :disabled="removing">
              {{ removing ? 'Removing…' : 'Remove' }}
            </button>
          </Form>
        </template>
      </li>
    </ul>
    <p v-else>You have not added any passkeys yet.</p>

    <p v-if="error" role="alert">{{ error }}</p>

    <button type="button" :disabled="processing" @click="addPasskey">
      {{ processing ? 'Waiting for your device…' : 'Add a passkey' }}
    </button>
  </section>
</template>
```

**Sign-in button** — create the component, then render `<PasskeySignIn />` on the `auth/login` page, below the email and password form.

```vue title="inertia/components/passkey_sign_in.vue"
<script setup lang="ts">
import { ref } from 'vue'
import { startAuthentication } from '@simplewebauthn/browser'
import { useHttp, useRouter } from '@adonisjs/inertia/vue'

const router = useRouter()
const processing = ref(false)
const error = ref<string | null>(null)
const challenge = useHttp({ route: 'passkey_login_challenges.store' })

async function signIn() {
  processing.value = true
  error.value = null

  try {
    const optionsJSON = await challenge.submit()
    const response = await startAuthentication({ optionsJSON })

    router.post(
      { route: 'passkey_session.store' },
      { response },
      { preserveScroll: true, onFinish: () => (processing.value = false) }
    )
  } catch (caught) {
    processing.value = false

    if (caught instanceof Error && caught.name === 'NotAllowedError') {
      return
    }

    error.value = 'Unable to sign in with this passkey'
  }
}
</script>

<template>
  <div>
    <p v-if="error" role="alert">{{ error }}</p>

    <button type="button" :disabled="processing" @click="signIn">
      {{ processing ? 'Waiting for your device…' : 'Sign in with a passkey' }}
    </button>
  </div>
</template>
```

## Tests

Recommended reading: `<harness>/testing.md`.

`route('<app authenticated landing route>')` is the app's authenticated landing route — the same one login redirects to; substitute the app's actual route name, do not assume `home`.

The specs drive a Chromium **virtual authenticator** over the DevTools protocol, which approves every prompt on its own the way Touch ID would. Specs that need an existing passkey create it on the server and hand the matching private key to the virtual authenticator, instead of registering it through the UI.

### Test helpers — Fixed

`createPasskey` stores a passkey directly for specs that never sign in with it. `addVirtualAuthenticator` attaches the virtual authenticator, and its `addPasskey` creates a passkey the device can sign in with. `recordPasskeySignals` replaces the browser's Signal API methods with recorders, so specs can assert which signals the page sent. `addPasskey` (the standalone one) clicks "Add a passkey" and waits for the passkey to be saved.

The type of a recorded signal goes in the shared test types file. Append it, creating the file when absent.

```ts title="tests/helpers/types.ts"
/**
 * A Signal API call captured by "recordPasskeySignals"
 */
export type RecordedSignal = { name: string; options: Record<string, unknown> }
```

```ts title="tests/helpers/passkeys.ts"
import env from '#start/env'
import User from '#models/user'
import type { Page } from 'playwright'
import { isoCBOR } from '@simplewebauthn/server/helpers'
import type { RecordedSignal } from '#tests/helpers/types'
import { generateKeyPairSync, randomBytes } from 'node:crypto'

/**
 * Stores a passkey directly, for tests that do not depend on the
 * credential being real
 */
export async function createPasskey(user: User, name: string) {
  const credentialId = `credential-${user.id}-${name}`
  await User.passkeys.create(user, {
    credentialId,
    publicKey: new Uint8Array([1, 2, 3]),
    counter: 0,
    transports: ['internal'],
    deviceType: 'multiDevice',
    backedUp: true,
    aaguid: '00000000-0000-0000-0000-000000000000',
    name,
  })

  return (await User.passkeys.findByCredentialId(credentialId))!
}

/**
 * Attaches a Chromium virtual authenticator that behaves like Touch ID
 * and approves prompts on its own
 */
export async function addVirtualAuthenticator(page: Page) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('WebAuthn.enable')
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  })

  return {
    /**
     * Creates a passkey for the user without going through the
     * registration UI. The public key is stored on the server and
     * the signing key on the authenticator.
     */
    async addPasskey(user: User) {
      if (!user.webauthnUserHandle) {
        user.webauthnUserHandle = randomBytes(64).toString('base64url')
        await user.save()
      }

      const credentialId = randomBytes(32)
      const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
      const jwk = publicKey.export({ format: 'jwk' })

      await User.passkeys.create(user, {
        credentialId: credentialId.toString('base64url'),
        publicKey: isoCBOR.encode(
          new Map<number, number | Uint8Array>([
            [1, 2],
            [3, -7],
            [-1, 1],
            [-2, Buffer.from(jwk.x!, 'base64url')],
            [-3, Buffer.from(jwk.y!, 'base64url')],
          ])
        ),
        counter: 0,
        transports: ['internal'],
        deviceType: 'multiDevice',
        backedUp: true,
        aaguid: '00000000-0000-0000-0000-000000000000',
        name: 'Passkey',
      })

      await cdp.send('WebAuthn.addCredential', {
        authenticatorId,
        credential: {
          credentialId: credentialId.toString('base64'),
          isResidentCredential: true,
          rpId: env.get('PASSKEY_RP_ID'),
          privateKey: privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64'),
          userHandle: Buffer.from(user.webauthnUserHandle, 'base64url').toString('base64'),
          signCount: 0,
        },
      })

      return (await User.passkeys.findByCredentialId(credentialId.toString('base64url')))!
    },
  }
}

/**
 * Replaces the Signal API methods with recorders, so tests can assert
 * which signals the page sent. Init scripts run on the next full page
 * load, hence the reload.
 */
export async function recordPasskeySignals(page: Page) {
  await page.context().addInitScript(`
    window.__passkeySignals = []
    for (const name of [
      'signalUnknownCredential',
      'signalAllAcceptedCredentials',
      'signalCurrentUserDetails',
    ]) {
      PublicKeyCredential[name] = async (options) => {
        window.__passkeySignals.push({ name, options })
      }
    }
  `)
  await page.reload()

  return {
    /**
     * Waits until at least "count" signals were sent and returns them
     */
    async waitFor(count: number): Promise<RecordedSignal[]> {
      await page.waitForFunction(`window.__passkeySignals.length >= ${count}`)
      return page.evaluate('window.__passkeySignals')
    },
  }
}

/**
 * Clicks "Add a passkey" and waits for the passkey to be saved. Waits
 * on the request rather than the toast, since a toast from a previous
 * attempt may still be visible.
 */
export async function addPasskey(page: Page) {
  const saved = page.waitForResponse(
    (response) =>
      response.url().endsWith('/<prefix>/passkeys') && response.request().method() === 'POST'
  )
  await page.getByRole('button', { name: 'Add a passkey', exact: true }).click()
  await saved
}
```

### Specs — Fixed

```bash
node ace make:test passkeys/registration --suite=browser
node ace make:test passkeys/management --suite=browser
node ace make:test passkeys/login --suite=browser
```

```ts title="tests/browser/passkeys/registration.spec.ts"
import { test } from '@japa/runner'
import mail from '@adonisjs/mail/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { addPasskey, addVirtualAuthenticator } from '#tests/helpers/passkeys'
import PasskeyChangedNotification from '#mails/passkey_changed_notification'

test.group('Passkey Registration', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('can add a passkey', async ({ visit, route, browserContext }) => {
    const user = await UserFactory.apply('verified').create()
    await browserContext.loginAs(user)

    using mailFake = mail.fake()

    const page = await visit(route('security.show'))
    await addVirtualAuthenticator(page)
    await addPasskey(page)

    await page.assertVisible(page.getByText('Passkey added', { exact: true }))
    const list = page.getByRole('list', { name: 'Passkeys', exact: true })
    await page.assertVisible(list.getByText('Passkey', { exact: true }))
    mailFake.mails.assertQueued(PasskeyChangedNotification, (message) => {
      return message.event === 'added' && message.passkeyName === 'Passkey'
    })
  })

  test('refuses a second passkey from the same authenticator', async ({
    visit,
    route,
    browserContext,
  }) => {
    const user = await UserFactory.apply('verified').create()
    await browserContext.loginAs(user)

    using mailFake = mail.fake()

    const page = await visit(route('security.show'))
    await addVirtualAuthenticator(page)
    await addPasskey(page)

    await page.getByRole('button', { name: 'Add a passkey', exact: true }).click()
    await page.assertVisible(
      page.getByText('This device already has a passkey for your account', { exact: true })
    )

    /**
     * Only the first passkey was added
     */
    mailFake.mails.assertQueuedCount(PasskeyChangedNotification, 1)
  })
})
```

```ts title="tests/browser/passkeys/management.spec.ts"
import { test } from '@japa/runner'
import mail from '@adonisjs/mail/services/main'
import { createPasskey } from '#tests/helpers/passkeys'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import PasskeyChangedNotification from '#mails/passkey_changed_notification'

test.group('Passkey Management', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('lists the passkeys of the user', async ({ visit, route, browserContext }) => {
    const user = await UserFactory.apply('verified').create()
    await createPasskey(user, 'Work laptop')
    await browserContext.loginAs(user)

    const page = await visit(route('security.show'))
    const list = page.getByRole('list', { name: 'Passkeys', exact: true })

    await page.assertVisible(list.getByText('Work laptop', { exact: true }))
    await page.assertVisible(list.getByText('Synced', { exact: true }))
    await page.assertVisible(list.getByText('Never used', { exact: false }))
  })

  test('can rename a passkey', async ({ visit, route, browserContext }) => {
    const user = await UserFactory.apply('verified').create()
    await createPasskey(user, 'Passkey')
    await browserContext.loginAs(user)

    using mailFake = mail.fake()

    const page = await visit(route('security.show'))
    await page.getByRole('button', { name: 'Rename', exact: true }).click()
    await page.getByLabel('Passkey name', { exact: true }).fill('Personal phone')
    await page.getByRole('button', { name: 'Save', exact: true }).click()

    await page.assertVisible(page.getByText('Passkey renamed', { exact: true }))
    await page.assertVisible(
      page
        .getByRole('list', { name: 'Passkeys', exact: true })
        .getByText('Personal phone', { exact: true })
    )

    /**
     * Renaming is cosmetic, so the owner is not emailed
     */
    mailFake.mails.assertNoneQueued()
  })

  test('rejects an empty name', async ({ visit, route, browserContext }) => {
    const user = await UserFactory.apply('verified').create()
    await createPasskey(user, 'Passkey')
    await browserContext.loginAs(user)

    const page = await visit(route('security.show'))
    await page.getByRole('button', { name: 'Rename', exact: true }).click()
    await page.getByLabel('Passkey name', { exact: true }).fill('')
    await page.getByRole('button', { name: 'Save', exact: true }).click()

    await page.assertVisible(page.getByText('The name field must be defined', { exact: true }))
  })

  test('can remove a passkey', async ({ visit, route, browserContext }) => {
    const user = await UserFactory.apply('verified').create()
    await createPasskey(user, 'Work laptop')
    await browserContext.loginAs(user)

    using mailFake = mail.fake()

    const page = await visit(route('security.show'))
    await page.getByRole('button', { name: 'Remove', exact: true }).click()

    await page.assertVisible(page.getByText('Passkey removed', { exact: true }))
    await page.assertVisible(
      page.getByText('You have not added any passkeys yet.', { exact: true })
    )
    mailFake.mails.assertQueued(PasskeyChangedNotification, (message) => {
      return message.event === 'removed' && message.passkeyName === 'Work laptop'
    })
  })

  test('cannot rename or remove the passkey of another user', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    const [user, otherUser] = await UserFactory.apply('verified').createMany(2)
    const otherPasskey = await createPasskey(otherUser, 'Passkey')
    await browserContext.loginAs(user)

    const page = await visit(route('security.show'))

    /**
     * Requests share the browser's cookies, so the session and CSRF
     * token of the signed-in user are valid
     */
    const cookies = await browserContext.cookies()
    const xsrfToken = decodeURIComponent(cookies.find((c) => c.name === 'XSRF-TOKEN')!.value)
    const headers = { 'X-XSRF-TOKEN': xsrfToken }

    const url = `/<prefix>/passkeys/${otherPasskey.identifier}`
    const rename = await page.request.put(url, { headers, data: { name: 'Hijacked' } })
    const remove = await page.request.delete(url, { headers })

    assert.deepEqual([rename.status(), remove.status()], [404, 404])
  })

  test('emails the owner once when a passkey is removed twice in parallel', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    const user = await UserFactory.apply('verified').create()
    const passkey = await createPasskey(user, 'Work laptop')
    await browserContext.loginAs(user)

    using mailFake = mail.fake()

    const page = await visit(route('security.show'))

    const cookies = await browserContext.cookies()
    const xsrfToken = decodeURIComponent(cookies.find((c) => c.name === 'XSRF-TOKEN')!.value)
    const headers = { 'X-XSRF-TOKEN': xsrfToken }

    /**
     * A double click, sent as two parallel requests. Redirects are not
     * followed, so the statuses show which request removed the row.
     */
    const url = `/<prefix>/passkeys/${passkey.identifier}`
    const responses = await Promise.all([
      page.request.delete(url, { headers, maxRedirects: 0 }),
      page.request.delete(url, { headers, maxRedirects: 0 }),
    ])

    assert.sameMembers(
      responses.map((response) => response.status()),
      [302, 404]
    )
    assert.lengthOf(mailFake.mails.queued(), 1)
  })
})
```

```ts title="tests/browser/passkeys/login.spec.ts"
import env from '#start/env'
import User from '#models/user'
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { addVirtualAuthenticator, recordPasskeySignals } from '#tests/helpers/passkeys'

const rpId = env.get('PASSKEY_RP_ID')

test.group('Passkey Login', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('can sign in with a passkey', async ({ visit, route }) => {
    const user = await UserFactory.apply('verified').create()
    const page = await visit(route('session.create'))
    const authenticator = await addVirtualAuthenticator(page)
    await authenticator.addPasskey(user)

    await page.getByRole('button', { name: 'Sign in with a passkey', exact: true }).click()
    await page.assertPath(route('<app authenticated landing route>'))
  })

  test('writes the last_login_method cookie', async ({ visit, route, browserContext, assert }) => {
    const user = await UserFactory.apply('verified').create()
    const page = await visit(route('session.create'))
    const authenticator = await addVirtualAuthenticator(page)
    await authenticator.addPasskey(user)

    await page.getByRole('button', { name: 'Sign in with a passkey', exact: true }).click()
    await page.assertPath(route('<app authenticated landing route>'))

    const lastLoginMethod = await browserContext.getPlainCookie('last_login_method')
    assert.equal(lastLoginMethod, 'passkey')
  })

  test('re-syncs the passkey provider after signing in with a passkey', async ({
    visit,
    route,
    assert,
  }) => {
    const user = await UserFactory.apply('verified').create()
    const page = await visit(route('session.create'))
    const authenticator = await addVirtualAuthenticator(page)
    const passkey = await authenticator.addPasskey(user)
    const signals = await recordPasskeySignals(page)

    await page.getByRole('button', { name: 'Sign in with a passkey', exact: true }).click()
    await page.assertPath(route('<app authenticated landing route>'))

    assert.deepEqual(await signals.waitFor(2), [
      {
        name: 'signalAllAcceptedCredentials',
        options: {
          rpId,
          userId: user.webauthnUserHandle,
          allAcceptedCredentialIds: [passkey.credentialId],
        },
      },
      {
        name: 'signalCurrentUserDetails',
        options: {
          rpId,
          userId: user.webauthnUserHandle,
          name: user.email,
          displayName: user.fullName,
        },
      },
    ])
  })

  test('re-syncs the passkey provider after signing in with a password', async ({
    visit,
    route,
    assert,
  }) => {
    const user = await UserFactory.apply('verified').create()
    const page = await visit(route('session.create'))
    const authenticator = await addVirtualAuthenticator(page)
    const passkey = await authenticator.addPasskey(user)
    const signals = await recordPasskeySignals(page)

    await page.getByLabel('Email', { exact: true }).fill(user.email)
    await page.getByLabel('Password', { exact: true }).fill('Corr3ct-Horse-Battery-Staple!')
    await page.getByRole('button', { name: 'Login', exact: true }).click()
    await page.assertPath(route('<app authenticated landing route>'))

    const [allAccepted] = await signals.waitFor(2)
    assert.equal(allAccepted.name, 'signalAllAcceptedCredentials')
    assert.deepEqual(allAccepted.options.allAcceptedCredentialIds, [passkey.credentialId])
  })

  test('refuses a passkey that was removed on the server', async ({ visit, route, assert }) => {
    const user = await UserFactory.apply('verified').create()
    const page = await visit(route('session.create'))
    const authenticator = await addVirtualAuthenticator(page)
    const passkey = await authenticator.addPasskey(user)
    await User.passkeys.delete(user, passkey.identifier)
    const signals = await recordPasskeySignals(page)

    await page.getByRole('button', { name: 'Sign in with a passkey', exact: true }).click()
    await page.assertVisible(
      page.getByText('Unable to verify the passkey. Please try again', { exact: true })
    )
    await page.assertPath(route('session.create'))

    /**
     * Lets the passkey provider remove the passkey from the device
     */
    assert.deepEqual(await signals.waitFor(1), [
      {
        name: 'signalUnknownCredential',
        options: { rpId, credentialId: passkey.credentialId },
      },
    ])
  })

  test('throttles sign-in challenge requests per IP', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    const page = await visit(route('session.create'))

    const cookies = await browserContext.cookies()
    const xsrfToken = decodeURIComponent(cookies.find((c) => c.name === 'XSRF-TOKEN')!.value)
    const headers = { 'X-XSRF-TOKEN': xsrfToken }

    const statuses: number[] = []
    for (let attempt = 0; attempt < 11; attempt++) {
      const response = await page.request.post('/login/passkey/challenge', { headers })
      statuses.push(response.status())
    }

    assert.deepEqual(statuses, [...Array(10).fill(200), 429])
  })
})
```

## Walkthrough

Boot the app and screenshot each step. A real device prompt is needed, so use a browser with a platform authenticator or password manager (Touch ID, Windows Hello, iCloud Keychain, Google Password Manager, 1Password). From the Security page, Add a passkey → the device prompt → the passkey appears in the list with its default name; Rename it → the new name; add it again from the same device → the "already has a passkey" error. Check wherever the app delivers development mail for the passkey-added notification. Log out, then on the login page Sign in with a passkey → the device lists the account → the authenticated landing route. Back on the Security page, Remove the passkey → the empty state and the passkey-removed notification.
