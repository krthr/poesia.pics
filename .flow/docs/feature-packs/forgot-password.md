# Forgot password

## Contents

This pack will add password recovery to your app. A user who forgets their password requests a reset link by email, then follows a secure emailed link to a form where they set a new one. The request form always shows the same confirmation regardless of whether the email is registered, so it cannot be used to discover which addresses have accounts, and both the reset email and the request endpoint are throttled.

## Depends on

**Auth.** This pack extends the auth User model and the transactional email setup, and adds a "Forgot password?" link to its login page. Auth is in place when:

- `app/models/user.ts` composes `withAuthFinder(...)` and `withManagedEmail()` — this pack adds `withManagedPassword()` to that chain, and `@adonisplus/persona` (whose `/password` subpath ships the mixin) is already installed.
- The transactional email setup is wired: the `emailLayout` component and the `brandName` mail global exist, mail is configured, and `appUrl` is exposed from `config/app.ts` — the reset email extends the layout and builds an absolute link from it.
- A web session guard and the `guest` named middleware are registered, `formsThrottle` is defined in `start/limiter.ts`, and the login page and `session.create` route resolve — the request routes join the guest group and throttle with `formsThrottle`, the token routes are reached unauthenticated from the email link, and the flow links to the login page and redirects to it.

## Desired shape

### `password_reset_tokens` table — Fixed

Recommended reading: `<harness>/migrations.md`.

This pack owns the password-reset store. The token is hashed at rest and cascades with its user.

`node ace make:migration create_password_reset_tokens --create=password_reset_tokens`

```ts title="database/migrations/xxxx_create_password_reset_tokens.ts"
import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'password_reset_tokens'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments()
      table
        .integer('tokenable_id')
        .notNullable()
        .unsigned()
        .references('id')
        .inTable('users')
        .onDelete('CASCADE')
      table.string('hash', 80).notNullable()
      table.timestamp('created_at').notNullable()
      table.timestamp('expires_at').nullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
```

### User model — Fixed

Recommended reading: `<harness>/models.md`.

Add the `withManagedPassword()` mixin to the existing model. It reads and writes the `password_reset_tokens` table above and adds `createPasswordResetToken()`, `clearPasswordResetTokens()`, and the static `resetPassword()` the controller uses.

```ts title="app/models/user.ts"
import hash from '@adonisjs/core/services/hash'
import { compose } from '@adonisjs/core/helpers'
import { withAuthFinder } from '@adonisjs/auth/mixins/lucid'
import { withManagedEmail } from '@adonisplus/persona/email'
import { withManagedPassword } from '@adonisplus/persona/password'

export default class User extends compose(
  UserSchema,
  withAuthFinder(hash),
  withManagedEmail(),
  withManagedPassword()
) {}
```

### Validators — Fixed

Recommended reading: `<harness>/validation.md`, `<harness>/credential-validation.md`.

Add `forgotPasswordValidator` and `resetPasswordValidator` to the existing `app/validators/user.ts`. They reuse the `email()` and `password()` helpers already defined in that file, so a new password must meet whatever rules signup enforces. When the signup validation uses the `passwordPolicy` or `uncompromised` rules on its password, this validator must use them too.

```ts title="app/validators/user.ts"
export const forgotPasswordValidator = vine.create({
  email: email(),
})

export const resetPasswordValidator = vine.create({
  password: password().confirmed({
    confirmationField: 'passwordConfirmation',
  }),
})
```

### `PasswordResetsController` — Fixed

Recommended reading: `<harness>/controllers.md`.

`show` passes the app's password policy to the reset page, which renders the strength bar and requirements checklist from it. Do this when the app's password validation uses the `passwordPolicy` rule, passing the policy that rule uses; otherwise leave out the `passwordPolicy` import and value.

`store` looks the user up but flashes the same success message whether or not one is found, so the form never reveals which emails are registered; the email is sent only when the user exists, and `createPasswordResetToken(true, '1 minute')` throttles to one send per minute per address. `update` verifies the token and sets the new password in one operation, then clears the user's remaining tokens so no stale link stays live. An invalid or expired token throws `E_INVALID_PASSWORD_TOKEN`, which redirects back on its own — no handling needed. `show` passes the URL token to the page as a prop.

`node ace make:controller password_reset`

```ts title="app/controllers/password_resets_controller.ts"
import User from '#models/user'
import mail from '@adonisjs/mail/services/main'
import type { HttpContext } from '@adonisjs/core/http'
import { passwordPolicy } from '#validators/password_policy'
import { forgotPasswordValidator, resetPasswordValidator } from '#validators/user'
import PasswordResetProvision from '#mails/password_reset_provision'

export default class PasswordResetsController {
  create({ inertia }: HttpContext) {
    return inertia.render('auth/forgot_password', {})
  }

  async store({ session, request, response }: HttpContext) {
    const payload = await request.validateUsing(forgotPasswordValidator)
    const user = await User.findBy('email', payload.email)

    if (user) {
      const token = await user.createPasswordResetToken(true, '1 minute')
      if (token) {
        await mail.sendLater(new PasswordResetProvision(user, token))
      }
    }

    session.flash('success', 'We have sent you the instructions to reset your password')
    response.redirect().back()
  }

  show({ inertia, params }: HttpContext) {
    return inertia.render('auth/reset_password', { token: params.token, passwordPolicy })
  }

  async update({ response, session, request }: HttpContext) {
    const payload = await request.validateUsing(resetPasswordValidator)
    const user = await User.resetPassword(request.param('token'), payload.password)
    await user.clearPasswordResetTokens()

    session.flash('success', 'Password reset completed. You can login now')
    response.redirect().toRoute('session.create')
  }
}
```

### Password-reset mailer — Fixed

Recommended reading: `<harness>/mail.md`.

Sends to the user's verified `email` and builds the reset link from the token and `appUrl`.

`node ace make:mail password_reset --intent=provision`

```ts title="app/mails/password_reset_provision.ts"
import type User from '#models/user'
import { appUrl } from '#config/app'
import { BaseMail } from '@adonisjs/mail'
import { urlFor } from '@adonisjs/core/services/url_builder'
import type { PasswordResetToken } from '@adonisplus/persona/password'

export default class PasswordResetProvision extends BaseMail {
  subject = 'Reset your account password'
  template = 'emails/reset_password'

  constructor(
    public user: User,
    public token: PasswordResetToken
  ) {
    super()
  }

  prepare() {
    this.message.to(this.user.email).htmlView(this.template, {
      title: this.subject,
      passwordResetLink: urlFor('password_resets.show', [this.token.value!.release()], {
        prefixUrl: appUrl,
      }),
    })
  }
}
```

### Reset-password email view — Fixed

Recommended reading: `<harness>/mail.md`.

Extends the `emailLayout` component.

`node ace make:view emails/reset_password`

```edge title="resources/views/emails/reset_password.edge"
@emailLayout({ title })
  <mj-section>
    <mj-column>
      <mj-text mj-class="title">Need a new password?</mj-text>
      <mj-spacer height="30px" />
      <mj-text mj-class="text">
        Someone recently requested a password change for your
        {{ brandName }}
        account. If this were you, you could set a new password here:
      </mj-text>
      <mj-spacer height="15px" />
      <mj-button href="{{ passwordResetLink }}">Reset password</mj-button>
      <mj-spacer height="15px" />
      <mj-text mj-class="help">
        If you don't want to change your password or didn't request this change, simply ignore and delete this message.
      </mj-text>
      <mj-spacer height="8px" />
      <mj-text mj-class="help">
        To keep your account secure, please don't forward this email to anyone.
      </mj-text>
      <mj-spacer height="15px" />
      <mj-divider />
      <mj-spacer height="15px" />
      <mj-text mj-class="footer"></mj-text>
    </mj-column>
  </mj-section>
@end
```

### Routes — Fixed

Recommended reading: `<harness>/routing.md`.

Add the token routes at the top level — they are reached from the email link without a session. Add the request routes inside the app's existing guest group (`middleware.guest()`) — do not create a second one — and throttle the submit with `formsThrottle`. Add the `formsThrottle` import if it is not already there.

```ts title="start/routes.ts"
import { formsThrottle } from '#start/limiter'

router.get('password-resets/:token', [controllers.PasswordResets, 'show'])
router.put('password-resets/:token', [controllers.PasswordResets, 'update'])

router
  .group(() => {
    router.get('forgot-password', [controllers.PasswordResets, 'create'])
    router.post('password-resets', [controllers.PasswordResets, 'store']).use(formsThrottle)
  })
  .use(middleware.guest())
```

### Screens — Adaptive

Recommended reading: `<harness>/design-system.md`, `<harness>/frontend.md`.

The screens below are **bare templates** — semantic markup with no styling — and are the functional source of truth. Two new pages live in the `auth/` folder beside login and signup: **Forgot password** (request a link) and **Reset password** (set a new password). Scaffold each at `inertia/pages/auth/…` when the app lacks it, then upgrade to the app's design system — swap the bare `<input>`, `<button>`, and wrapper for the app's own components and layouts, and mirror the login and signup pages' spacing and typography. Reuse and adapt a screen the app already has instead of scaffolding a second one.

On the existing **login page**, add a `Forgot password?` link to `password_resets.create` — place it with the password field or beside the Sign up link, styled to match. Import `Link` from `@adonisjs/inertia/vue` if it is not already imported.

```vue title="inertia/pages/auth/login.vue"
<Link route="password_resets.create">Forgot password?</Link>
```

Preserve when upgrading; everything else is yours to restyle:

- The `PasswordStrength` wrapper around the new password field and its `policy` prop — it drives the strength bar and the requirements checklist. Use it when the app's password validation uses the `passwordPolicy` rule, reusing the app's strength component or building it from `<harness>/credential-validation.md`; otherwise leave out the wrapper and the `passwordPolicy` prop.
- Field `name` attributes — `email` (Forgot password), `password` and `passwordConfirmation` (Reset password). Controllers and validators depend on them.
- Field labels and button text — `Email`, `Send instructions`, `Password`, `Confirm password`, `Reset password`. The tests assert them as accessible names.
- The `Form` `route` / `params` props — `password_resets.store`, and `password_resets.update` with the `token` prop — and the `Link` `route` on the login page. They wire submissions and navigation to the app's routes.
- The `#default="{ errors, processing }"` slot bindings — `errors` displays server-side validation errors; `processing` disables the submit button and swaps its label to a pending state to prevent double submits.

**`auth/forgot_password`** — `node ace make:page auth/forgot_password`

```vue title="inertia/pages/auth/forgot_password.vue"
<script setup lang="ts">
import { Form } from '@adonisjs/inertia/vue'
</script>

<template>
  <div class="form-container">
    <div>
      <h1>Forgot password</h1>
      <p>
        Enter the email address you registered with, and we'll send you instructions to reset your
        password
      </p>
    </div>

    <Form :options="{ preserveScroll: true }" route="password_resets.store" #default="{ errors, processing }">
      <div>
        <label for="email">Email</label>
        <input
          type="email"
          name="email"
          id="email"
          autocomplete="email"
          :data-invalid="errors.email ? 'true' : undefined"
        />
        <div v-if="errors.email">{{ errors.email }}</div>
      </div>

      <div>
        <button type="submit" :disabled="processing">
          {{ processing ? 'Sending…' : 'Send instructions' }}
        </button>
      </div>
    </Form>
  </div>
</template>
```

**`auth/reset_password`** — `node ace make:page auth/reset_password`

```vue title="inertia/pages/auth/reset_password.vue"
<script setup lang="ts">
import { Form } from '@adonisjs/inertia/vue'
import type { PasswordPolicy } from '@adonisplus/persona/password_policy/types'
import PasswordStrength from '~/components/password_strength.vue'

defineProps<{
  token: string
  passwordPolicy: PasswordPolicy
}>()
</script>

<template>
  <div class="form-container">
    <div>
      <h1>Reset password</h1>
      <p>Choose a new password for your account</p>
    </div>

    <Form :options="{ preserveScroll: true }" route="password_resets.update" :params="[token]" #default="{ errors, processing }">
      <PasswordStrength :policy="passwordPolicy">
        <label for="password">Password</label>
        <input
          type="password"
          name="password"
          id="password"
          autocomplete="new-password"
          :data-invalid="errors.password ? 'true' : undefined"
        />
        <div v-if="errors.password">{{ errors.password }}</div>
      </PasswordStrength>

      <div>
        <label for="passwordConfirmation">Confirm password</label>
        <input
          type="password"
          name="passwordConfirmation"
          id="passwordConfirmation"
          autocomplete="new-password"
        />
      </div>

      <div>
        <button type="submit" :disabled="processing">
          {{ processing ? 'Resetting…' : 'Reset password' }}
        </button>
      </div>
    </Form>
  </div>
</template>
```

## Tests

Recommended reading: `<harness>/testing.md`.

The fixture passwords in the specs (`Corr3ct-Horse-Battery-Staple!` and `N3w-Purple-Monkey-Dishwasher!`) satisfy every combination of the credential rules at the default length bounds. Replace them with passwords that fit when the app's password rules set a minimum length above `29` or a maximum length below `29`.

When the app's password validation uses the `uncompromised` rule, swap the leaked-password lookup for a fake in every group that submits a new password, so the specs never call the third-party service:

```ts
import app from '@adonisjs/core/services/app'
import { fakePwnedPasswords } from '@adonisplus/persona/password'

group.each.setup(() => {
  const pwned = fakePwnedPasswords(app.container)
  return () => pwned.restore()
})
```

Reuses the `UserFactory` and its `verified` state established by auth. `route('<app authenticated landing route>')` is the app's authenticated landing route — the same one login redirects to; substitute the app's actual route name, do not assume `home`.

`node ace make:test auth/forgot_password --suite=browser`

```ts title="tests/browser/auth/forgot_password.spec.ts"
import { test } from '@japa/runner'
import mail from '@adonisjs/mail/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import PasswordResetProvision from '#mails/password_reset_provision'

test.group('Forgot Password', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('can request password reset email', async ({ visit, route }) => {
    const user = await UserFactory.apply('verified').create()

    using mailFake = mail.fake()

    const page = await visit(route('password_resets.create'))
    await page.getByLabel('Email', { exact: true }).fill(user.email)
    await page.getByRole('button', { name: 'Send instructions', exact: true }).click()
    await page.assertVisible(
      page.getByText('We have sent you the instructions to reset your password', { exact: true })
    )

    mailFake.mails.assertQueued(PasswordResetProvision)
  })

  test('does not reveal whether an email is registered', async ({ visit, route }) => {
    using mailFake = mail.fake()

    const page = await visit(route('password_resets.create'))
    await page.getByLabel('Email', { exact: true }).fill('ghost@example.com')
    await page.getByRole('button', { name: 'Send instructions', exact: true }).click()
    await page.assertVisible(
      page.getByText('We have sent you the instructions to reset your password', { exact: true })
    )

    mailFake.mails.assertNoneQueued()
  })

  test('can reset password and log in', async ({ visit, route }) => {
    const user = await UserFactory.apply('verified').create()
    const token = await user.createPasswordResetToken()

    const page = await visit(route('password_resets.show', { token: token.value!.release() }))
    await page.getByLabel('Password', { exact: true }).fill('N3w-Purple-Monkey-Dishwasher!')
    await page.getByLabel('Confirm password', { exact: true }).fill('N3w-Purple-Monkey-Dishwasher!')
    await page.getByRole('button', { name: 'Reset password', exact: true }).click()
    await page.assertPath(route('session.create'))

    await page.getByLabel('Email', { exact: true }).fill(user.email)
    await page.getByLabel('Password', { exact: true }).fill('N3w-Purple-Monkey-Dishwasher!')
    await page.getByRole('button', { name: 'Login', exact: true }).click()

    await page.assertPath(route('<app authenticated landing route>'))
  })

  test('sees an error with an invalid reset token', async ({ visit, route }) => {
    const page = await visit(route('password_resets.show', { token: 'invalid-token' }))
    await page.getByLabel('Password', { exact: true }).fill('N3w-Purple-Monkey-Dishwasher!')
    await page.getByLabel('Confirm password', { exact: true }).fill('N3w-Purple-Monkey-Dishwasher!')
    await page.getByRole('button', { name: 'Reset password', exact: true }).click()

    await page.assertVisible(
      page.getByText('Invalid or expired password reset token', { exact: true })
    )
  })
})
```

## Walkthrough

Boot the app and screenshot each step: from the login page, follow the Forgot password link → on the request page, submit an email → success message; open the reset email from wherever the app delivers development mail → follow the reset link → set a new password → land on login; log in with the new password → landing.
