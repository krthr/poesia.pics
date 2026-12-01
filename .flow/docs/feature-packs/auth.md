# Auth

## Contents

This pack will add email and password authentication to your app, letting users sign up, log in, and log out, with every new signup getting a verification email to confirm their address. Credential endpoints are rate-limited and email is sent transactionally. You choose how strict passwords and email addresses must be, and a live strength meter shows users those rules as they type.

## Foundation

- **Session `web` auth guard backed by the User model.** Login and logout use `auth.use('web')`. Establish it if the app has no auth guard. Read `<harness>/authentication.md`.
- **`guest` and `auth` named middleware.** The routes gate on them. Register them if absent. Read `<harness>/middleware.md`.
- **An authenticated landing route.** `SessionController.store` redirects here after login. Establish a minimal one if the app has none.

## Desired shape

### Dependencies — Fixed

`@adonisplus/persona` is on the AdonisJS Plus private registry. If `.npmrc` is absent, create it:

```sh title=".npmrc"
@adonisplus:registry=https://plus.adonisjs.com/registry/
```

Then have the user create an access token — guide them to https://plus.adonisjs.com/docs/packages/installation#creating-an-access-token — and ask them to paste it. Set it once per machine with the token they provide:

```sh
npm config set "//plus.adonisjs.com/registry/:_authToken" <token>
```

Configure mail and limiter non-interactively — decide these choices before running configure, then pass each as its flag. `@adonisplus/persona` takes no flags; its configure step registers the provider that adds the credential rules to VineJS. `mjml` needs no configure step.

- mail transport — show the user the full list and ask which they want (they can name more than one; `smtp` is the default), then pass one `--transports=<name>` per choice. Ask this as an open question that lists the options, not a fixed-choice prompt — the list is longer than a short multiple-choice can show. Options: `smtp` | `ses` | `mailgun` | `sparkpost` | `resend` | `brevo` | `postmark`.
- limiter store — `database` | `redis` (default `database`).

```bash
npm install @adonisjs/mail @adonisjs/limiter @adonisplus/persona mjml
node ace configure @adonisjs/mail --transports=<transport>
node ace configure @adonisjs/limiter --store=<store>
node ace configure @adonisplus/persona
```

### `unverified_email` column — Fixed

Recommended reading: `<harness>/migrations.md`.

`node ace make:migration add_unverified_email_to_users --alter=users`

```ts title="database/migrations/xxxx_alter_users_table.ts"
import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'users'

  async up() {
    if (await this.schema.hasColumn(this.tableName, 'unverified_email')) {
      return
    }

    this.schema.alterTable(this.tableName, (table) => {
      table.string('unverified_email', 254).nullable().after('email').index()
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('unverified_email')
    })
  }
}
```

### `email_verification_tokens` table — Fixed

Recommended reading: `<harness>/migrations.md`.

`node ace make:migration create_email_verification_tokens --create=email_verification_tokens`

```ts title="database/migrations/xxxx_create_email_verification_tokens_table.ts"
import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'email_verification_tokens'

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
      table.string('email', 254).notNullable()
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

```ts title="app/models/user.ts"
import { UserSchema } from '#database/schema'
import hash from '@adonisjs/core/services/hash'
import { compose } from '@adonisjs/core/helpers'
import { withAuthFinder } from '@adonisjs/auth/mixins/lucid'
import { withManagedEmail } from '@adonisplus/persona/email'

export default class User extends compose(UserSchema, withAuthFinder(hash), withManagedEmail()) {}
```

Merge into the existing model — keep its `UserSchema` base and add `withManagedEmail()` (and `withAuthFinder(hash)` if absent) to the `compose(...)` call.

`withManagedEmail()` adds `createEmailVerificationToken()`, `verifyEmail()`, `clearEmailVerificationTokens()`, and `hasInactiveAccount`.

### User transformer — Fixed

Recommended reading: `<harness>/transformers.md`.

Add `unverifiedEmail` to the exposed fields.

```ts title="app/transformers/user_transformer.ts"
this.pick(this.resource, ['id', 'fullName', 'email', 'unverifiedEmail', 'createdAt', 'updatedAt', 'initials'])
```

### Credential rules — Fixed

Recommended reading: `<harness>/credential-validation.md`.

Signup is where the app decides how strict its passwords and email addresses must be, and every later screen that sets a password or an email inherits that decision. Before writing the validators, present the rules below to the user in the same two groups and ask which ones they want. For every rule, show its name, the one-line explanation of what it does, and its default — never a bare list of option names. Ask this as an open question that lists the rules, not a fixed-choice prompt — any combination is valid, and a capped picker would hide most of them. When they have no preference, keep the defaults.

**Passwords**

- `minLength` — the fewest characters a password may have. Longer minimums are the most effective way to make passwords harder to guess. Default `8`.
- `maxLength` — the most characters a password may have. Keep it generous so passphrases and password managers are not cut off. Default `32`.
- `minScore` — the minimum strength a password must reach, from `0` to `4`, estimated from its length and variety of characters (`1` weak, `2` medium, `3` strong, `4` very strong). It rewards long passphrases without forcing specific characters. Default `0`, which turns it off.
- `letters` — the password must contain at least one letter, so it cannot be digits only. Default off.
- `mixedCase` — the password must contain both an uppercase and a lowercase letter. Default off.
- `numbers` — the password must contain at least one digit. Default off.
- `symbols` — the password must contain at least one symbol, such as `!`, `#`, or a space. Default off.
- Leaked-password check — rejects a password that has appeared in a known data leak, using the Have I Been Pwned service. Only the first five characters of the password's hash leave the server, one outgoing request is made for each chosen password, and the password is accepted when the service cannot be reached. Default off.

**Email addresses**

- Disposable-email check — rejects signups and email changes that use a throwaway email provider, such as a ten-minute inbox, using a list bundled with the package. No outgoing request is made. Existing users can still log in with such an address. Default off.

Record the chosen password rules as one policy. Write `minLength` and `maxLength` always, and every other option only when the user turned it on.

```ts title="app/validators/password_policy.ts"
import { definePasswordPolicy } from '@adonisplus/persona/password_policy'

export const passwordPolicy = definePasswordPolicy({
  minLength: 8,
  maxLength: 32,
})
```

### Validators — Fixed

Recommended reading: `<harness>/validation.md`, `<harness>/credential-validation.md`.

Add `loginValidator` and `signupValidator`. `loginValidator`'s email and password stay unconstrained beyond their format — existing accounts may predate the rules — while `signupValidator` enforces the password policy and confirmation on new accounts. `newEmail()` and `password()` are the two helpers every screen that sets an email or a password reuses, so the rules live in one place.

When the user chose the leaked-password check, end `password()` with `.uncompromised()`. When they chose the disposable-email check, end `newEmail()` with `.nonDisposable()`. Leave both off otherwise.

```ts title="app/validators/user.ts"
import vine from '@vinejs/vine'
import { passwordPolicy } from '#validators/password_policy'

const email = () => vine.string().email().maxLength(254)
const newEmail = () => email()
const password = () => vine.string().passwordPolicy(passwordPolicy)

export const loginValidator = vine.create({
  email: email(),
  password: vine.string(),
})

export const signupValidator = vine.create({
  fullName: vine.string().nullable(),
  email: newEmail().unique({ table: 'users', column: 'email' }),
  password: password().confirmed({
    confirmationField: 'passwordConfirmation',
  }),
})
```

### `SessionController` — Fixed

Recommended reading: `<harness>/controllers.md`.

The post-login redirect targets the app's authenticated landing route — discover it (see Foundation), do not assume `home`.

```ts title="app/controllers/session_controller.ts"
import User from '#models/user'
import { loginValidator } from '#validators/user'
import limiter from '@adonisjs/limiter/services/main'
import type { HttpContext } from '@adonisjs/core/http'

export default class SessionController {
  create({ inertia, request }: HttpContext) {
    return inertia.render('auth/login', {
      lastLoginMethod: request.plainCookie('last_login_method') ?? null,
    })
  }

  async store({ request, auth, response }: HttpContext) {
    const payload = await request.validateUsing(loginValidator)

    const ipKey = `login_${request.ip()}`
    const emailKey = `login_${request.ip()}_${payload.email}`

    const loginLimiter = limiter.multi([
      { duration: '1 min', requests: 10, key: ipKey },
      { duration: '1 min', requests: 5, blockDuration: '20 mins', key: emailKey },
    ])

    const [error, user] = await loginLimiter.penalize(() => {
      return User.verifyCredentials(payload.email, payload.password)
    })
    if (error) {
      throw error
    }

    await auth.use('web').login(user)
    response.plainCookie('last_login_method', 'email', { maxAge: '60 days' })

    response.redirect().toRoute('<app authenticated landing route>')
  }

  async destroy({ auth, response }: HttpContext) {
    await auth.use('web').logout()
    response.redirect().toRoute('session.create')
  }
}
```

### `NewAccountController` — Fixed

Recommended reading: `<harness>/controllers.md`.

```ts title="app/controllers/new_account_controller.ts"
import User from '#models/user'
import mail from '@adonisjs/mail/services/main'
import { signupValidator } from '#validators/user'
import type { HttpContext } from '@adonisjs/core/http'
import { passwordPolicy } from '#validators/password_policy'
import AccountActivationProvision from '#mails/account_activation_provision'

export default class NewAccountController {
  create({ inertia, request }: HttpContext) {
    return inertia.render('auth/signup', {
      passwordPolicy,
      lastLoginMethod: request.plainCookie('last_login_method') ?? null,
    })
  }

  async store({ request, response, auth }: HttpContext) {
    const { fullName, email, password } = await request.validateUsing(signupValidator)

    const { user, token } = await User.transaction(async (trx) => {
      const newUser = await User.create(
        { fullName, email, password, unverifiedEmail: email },
        { client: trx }
      )
      const verificationToken = await newUser.createEmailVerificationToken()
      return { user: newUser, token: verificationToken }
    })

    await mail.sendLater(new AccountActivationProvision(user, token))

    await auth.use('web').login(user)
    response.plainCookie('last_login_method', 'email', { maxAge: '60 days' })

    response.redirect().toRoute('email_verifications.create')
  }
}
```

### `EmailVerificationsController` — Fixed

Recommended reading: `<harness>/controllers.md`.

Activation only. A signed-in user who verifies goes to the app's authenticated landing route — the same one `SessionController.store` redirects to.

`node ace make:controller email_verification`

```ts title="app/controllers/email_verifications_controller.ts"
import User from '#models/user'
import mail from '@adonisjs/mail/services/main'
import type { HttpContext } from '@adonisjs/core/http'
import AccountActivationProvision from '#mails/account_activation_provision'

export default class EmailVerificationsController {
  create({ inertia }: HttpContext) {
    return inertia.render('account/activate', {})
  }

  async store({ session, response, auth }: HttpContext) {
    const user = auth.getUserOrFail()
    const token = await user.createEmailVerificationToken(true, '1 minute')

    if (token) {
      await mail.sendLater(new AccountActivationProvision(user, token))
    }

    session.flash('success', 'We sent you instructions to verify your email address')
    return response.redirect().back()
  }

  show({ inertia, params }: HttpContext) {
    return inertia.render('auth/verify_email', { token: params.token })
  }

  async update({ params, session, response, auth }: HttpContext) {
    const user = await User.verifyEmail(params.token, { redirectTo: '/login' })
    await user.clearEmailVerificationTokens()

    session.flash('success', 'Email verified')

    if (auth.user) {
      return response.redirect().toRoute('<app authenticated landing route>')
    }
    response.redirect().toRoute('session.create')
  }
}
```

### Routes — Fixed

Recommended reading: `<harness>/routing.md`.

Merge into the app's guest and authenticated groups.

```ts title="start/routes.ts"
import { formsThrottle } from '#start/limiter'

router.get('email-verifications/:token', [controllers.EmailVerifications, 'show'])
router.put('email-verifications/:token', [controllers.EmailVerifications, 'update'])

router
  .group(() => {
    router.get('signup', [controllers.NewAccount, 'create'])
    router.post('signup', [controllers.NewAccount, 'store']).use(formsThrottle)

    router.get('login', [controllers.Session, 'create'])
    router.post('login', [controllers.Session, 'store'])
  })
  .use(middleware.guest())

router
  .group(() => {
    router.post('email-verifications', [controllers.EmailVerifications, 'store'])
    router.get('account/activate', [controllers.EmailVerifications, 'create'])
    router.post('logout', [controllers.Session, 'destroy'])
  })
  .use(middleware.auth())
```

### `VerifiedAccountMiddleware` — Fixed

Recommended reading: `<harness>/middleware.md`.

Register as `verifiedAccount`. Apply it to routes that require a verified account, starting with the authenticated landing route, so an unverified user who logs in is sent to the activation screen.

`node ace make:middleware verified_account --stack=named`

```ts title="app/middleware/verified_account_middleware.ts"
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'

export default class VerifiedAccountMiddleware {
  async handle({ auth, response }: HttpContext, next: NextFn) {
    if (auth.user && auth.user.hasInactiveAccount) {
      return response.redirect().toRoute('email_verifications.create')
    }

    return next()
  }
}
```

### Activation mailer — Fixed

Recommended reading: `<harness>/mail.md`.

`node ace make:mail account_activation --intent=provision`

```ts title="app/mails/account_activation_provision.ts"
import type User from '#models/user'
import { appUrl } from '#config/app'
import { BaseMail } from '@adonisjs/mail'
import { urlFor } from '@adonisjs/core/services/url_builder'
import type { EmailVerificationToken } from '@adonisplus/persona/email'

export default class AccountActivationProvision extends BaseMail {
  subject = 'Confirm your email address'
  template = 'emails/account_activation'

  constructor(
    public user: User,
    public token: EmailVerificationToken
  ) {
    super()
  }

  prepare() {
    this.message.to(this.token.email).htmlView(this.template, {
      title: this.subject,
      verificationLink: urlFor('email_verifications.show', [this.token.value!.release()], {
        prefixUrl: appUrl,
      }),
    })
  }
}
```

### Email views — Fixed

Recommended reading: `<harness>/mail.md`.

```bash
node ace make:view components/email_layout
node ace make:view emails/account_activation
```

```edge title="resources/views/components/email_layout.edge"
@mjml()
  <mjml>
    <mj-head>
      <mj-preview>{{ title }}</mj-preview>
      <mj-title>{{ title }}</mj-title>
      <mj-attributes>
        <mj-text padding="0" color="#202020" />
        <mj-divider padding="0" border-width="2px" border-color="#cecece" />
        <mj-button padding="0" align="left" />
        <mj-class name="title" font-size="28px" font-weight="600" />
        <mj-class name="text" font-size="16px" line-height="22px" />
        <mj-class name="help" font-size="14px" line-height="18px" color="#646464" />
        <mj-class name="footer" font-size="14px" line-height="18px" color="#8d8d8d" />
        <mj-all font-family="Arial" />
      </mj-attributes>
    </mj-head>
    <mj-body>{{{ await $slots.main() }}}</mj-body>
  </mjml>
@end
```

```edge title="resources/views/emails/account_activation.edge"
@emailLayout({ title })
  <mj-section>
    <mj-column>
      <mj-text mj-class="title">Welcome to {{ brandName }} - just one more step!</mj-text>
      <mj-spacer height="30px" />
      <mj-text mj-class="text">
        To get started, we need to confirm your email address, so please click this link to finish creating your account:
      </mj-text>
      <mj-spacer height="15px" />
      <mj-button href="{{ verificationLink }}">Verify your email address</mj-button>
      <mj-spacer height="15px" />
      <mj-text mj-class="help">
        If you didn't request this email, there's no need to worry. You can safely ignore it.
      </mj-text>
      <mj-spacer height="15px" />
      <mj-divider />
    </mj-column>
  </mj-section>
@end
```

### Config — Fixed

Recommended reading: `<harness>/mail.md`.

- `config/mail.ts`: ask the user for the brand name to show in emails and add it as a `brandName` global; set `from` from `MAIL_FROM_NAME` / `MAIL_FROM_ADDRESS`.
- `config/app.ts`: expose `appUrl` from `APP_URL` — the mailer builds absolute verification links from it.
- `start/limiter.ts`: define `formsThrottle`.

```ts title="start/limiter.ts"
export const formsThrottle = limiter.define('forms', (ctx) => {
  return limiter
    .allowRequests(10)
    .every('1 minute')
    .usingKey(`${ctx.route?.name ?? 'global'}_${ctx.request.ip()}`)
})
```

### Password strength components — Adaptive

Recommended reading: `<harness>/credential-validation.md`, `<harness>/design-system.md`.

A live strength bar and a checklist of the chosen rules, shown under every field where a user picks a password. The components below are **bare templates** — semantic markup with no styling — and are the functional source of truth. They call the same `checkPassword` function the validator uses, with the policy the controller passes, so the screen and the server never disagree. The leaked-password check is not part of it; it runs on the server only.

Create each file, then upgrade it to the app's design system. Preserve when upgrading; everything else is yours to restyle:

- The `data-acceptable`, `data-score`, `data-filled`, and `data-met` attributes — style the bar and the strength label green together when `data-acceptable` is `true`, color both by `data-score` before that, and tick a requirement when `data-met` is `true`.
- The `role="meter"` element with its `Password strength` label, the strength labels, and the requirement texts — the tests assert them.
- The single `checkPassword` call in the wrapper. The bar turns acceptable from `result.valid`, never from the score alone, and keeps showing the strength label afterwards.

**Strength bar component**

The bar fills one step per score point. `data-acceptable` and `data-score` sit on the element that wraps both the bar and the strength label, so the label changes color together with the bar. `data-acceptable` turns `true` once the whole policy is met, while the label keeps reporting the strength.

```vue title="inertia/components/password_meter.vue"
<script setup lang="ts">
import { computed } from 'vue'
import type { PasswordScore } from '@adonisplus/persona/password_policy/types'

const LABELS = ['Very weak', 'Weak', 'Medium', 'Strong', 'Very strong'] as const

const props = defineProps<{ score: PasswordScore; valid: boolean }>()
const label = computed(() => LABELS[props.score])
</script>

<template>
  <div :data-acceptable="valid" :data-score="score">
    <div
      role="meter"
      aria-label="Password strength"
      aria-valuemin="0"
      aria-valuemax="4"
      :aria-valuenow="score"
      :aria-valuetext="label"
    >
      <span v-for="step in 4" :key="step" :data-filled="score >= step" />
    </div>
    <p aria-live="polite">{{ label }}</p>
  </div>
</template>
```

**Requirements checklist component**

```vue title="inertia/components/password_requirements.vue"
<script setup lang="ts">
import type { PasswordRequirement } from '@adonisplus/persona/password_policy/types'

defineProps<{ requirements: PasswordRequirement[] }>()

function describe(requirement: PasswordRequirement) {
  switch (requirement.rule) {
    case 'minLength':
      return `At least ${requirement.min} characters`
    case 'maxLength':
      return `At most ${requirement.max} characters`
    case 'letters':
      return 'At least one letter'
    case 'mixedCase':
      return 'Uppercase and lowercase letters'
    case 'numbers':
      return 'At least one number'
    case 'symbols':
      return 'At least one symbol'
    case 'minScore':
      return 'Hard to guess'
  }
}
</script>

<template>
  <ul aria-label="Password requirements">
    <li v-for="requirement in requirements" :key="requirement.rule" :data-met="requirement.met">
      <span aria-hidden="true">{{ requirement.met ? '✓' : '○' }}</span>
      <span>{{ describe(requirement) }}</span>
    </li>
  </ul>
</template>
```

**Wrapper component that checks the password**

The wrapper takes the password field as its slot. The field's `input` events bubble to the wrapper, so the input needs no `v-model` and keeps working with `Form`.

```vue title="inertia/components/password_strength.vue"
<script setup lang="ts">
import { computed, ref } from 'vue'
import { checkPassword } from '@adonisplus/persona/password_policy'
import type { PasswordPolicy } from '@adonisplus/persona/password_policy/types'
import PasswordMeter from '~/components/password_meter.vue'
import PasswordRequirements from '~/components/password_requirements.vue'

const props = defineProps<{ policy: PasswordPolicy }>()

const password = ref('')
const result = computed(() => checkPassword(password.value, props.policy))

function handleInput(event: Event) {
  password.value = (event.target as HTMLInputElement).value
}
</script>

<template>
  <div @input="handleInput">
    <slot />
    <PasswordMeter :score="result.score" :valid="result.valid" />
    <PasswordRequirements :requirements="result.requirements" />
  </div>
</template>
```

### Screens — Adaptive

Recommended reading: `<harness>/design-system.md`, `<harness>/frontend.md`.

Each screen below is a **bare template** — semantic markup with no styling — and is the functional source of truth. Scaffold it (`node ace make:page <path>`) when the app lacks it, then upgrade it to the app's design system: swap the bare `<input>`, `<button>`, and layout for the app's own components and layouts, and mirror its spacing and typography. Reuse and adapt a screen the app already has instead of scaffolding a second one.

Preserve when upgrading; everything else is yours to restyle:

- Field `name` attributes — `email`, `password`, `fullName`, `passwordConfirmation`. Controllers and validators depend on them.
- Field labels and button text — the tests assert them as accessible names. A reused login or signup screen keeps its own submit button text; the specs match it instead.
- The `Form` and `Link` `route` / `params` props — they wire form submissions and cross-page navigation to the app's routes.
- The `#default="{ errors }"` slot bindings — they display server-side validation errors.
- The submit button's `:disabled="processing"` and pending label — they prevent double submits.
- The `PasswordStrength` wrapper around the signup password field and its `policy` prop — it drives the strength bar and the requirements checklist.

**`auth/login`** — `node ace make:page auth/login`

```vue title="inertia/pages/auth/login.vue"
<script setup lang="ts">
import { Form, Link } from '@adonisjs/inertia/vue'
</script>

<template>
  <div class="form-container">
    <div>
      <h1>Login</h1>
      <p>Enter your details below to login to your account</p>
    </div>

    <div>
      <Form :options="{ preserveScroll: true }" route="session.store" #default="{ errors, processing }">
        <div>
          <label for="email">Email</label>
          <input
            type="email"
            name="email"
            id="email"
            autocomplete="username"
            :data-invalid="errors.email ? 'true' : undefined"
          />
          <div v-if="errors.email">{{ errors.email }}</div>
        </div>

        <div>
          <label for="password">Password</label>
          <input
            type="password"
            name="password"
            id="password"
            autocomplete="current-password"
            :data-invalid="errors.password ? 'true' : undefined"
          />
          <div v-if="errors.password">{{ errors.password }}</div>
        </div>

        <div>
          <button type="submit" class="button" :disabled="processing">
            {{ processing ? 'Logging in…' : 'Login' }}
          </button>
        </div>
      </Form>
    </div>

    <p>
      Need an account? <Link route="new_account.create">Sign up</Link>
    </p>
  </div>
</template>
```

**`auth/signup`** — `node ace make:page auth/signup`

```vue title="inertia/pages/auth/signup.vue"
<script setup lang="ts">
import { Form, Link } from '@adonisjs/inertia/vue'
import type { PasswordPolicy } from '@adonisplus/persona/password_policy/types'
import PasswordStrength from '~/components/password_strength.vue'

defineProps<{ passwordPolicy: PasswordPolicy }>()
</script>

<template>
  <div class="form-container">
    <div>
      <h1>Signup</h1>
      <p>Enter your details below to create your account</p>
    </div>

    <div>
      <Form :options="{ preserveScroll: true }" route="new_account.store" #default="{ errors, processing }">
        <div>
          <label for="fullName">Full name</label>
          <input
            type="text"
            name="fullName"
            id="fullName"
            :data-invalid="errors.fullName ? 'true' : undefined"
          />
          <div v-if="errors.fullName">{{ errors.fullName }}</div>
        </div>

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
          <button type="submit" class="button" :disabled="processing">
            {{ processing ? 'Signing up…' : 'Sign up' }}
          </button>
        </div>
      </Form>
    </div>

    <p>
      Already have an account? <Link route="session.create">Login</Link>
    </p>
  </div>
</template>
```

**`account/activate`** — `node ace make:page account/activate`

Reads the signed-in user from the generated shared props via `usePage()`. The app's `<harness>/frontend.md` bridge types `page.props` from `Data.SharedProps`.

```vue title="inertia/pages/account/activate.vue"
<script setup lang="ts">
import { Form } from '@adonisjs/inertia/vue'
import { usePage } from '@inertiajs/vue3'

const page = usePage()
</script>

<template>
  <div class="form-container">
    <h1>Verify your account</h1>
    <p>
      Check <strong>{{ page.props.user?.unverifiedEmail }}</strong> inbox for instructions from us
      on how to verify your account.
    </p>

    <div>
      <Form :options="{ preserveScroll: true }" route="email_verifications.store" #default="{ processing }">
        <button type="submit" :disabled="processing">
          {{ processing ? 'Sending…' : 'Resend activation link' }}
        </button>
      </Form>
    </div>

    <Form route="session.destroy">
      <p>
        Wrong account? <button type="submit">Logout</button>
      </p>
    </Form>
  </div>
</template>
```

**`auth/verify_email`** — `node ace make:page auth/verify_email`

```vue title="inertia/pages/auth/verify_email.vue"
<script setup lang="ts">
import { Form } from '@adonisjs/inertia/vue'

defineProps<{
  token: string
}>()
</script>

<template>
  <div class="form-container">
    <h1>Verify your email</h1>
    <p>Click the button below to confirm your email address.</p>

    <Form :options="{ preserveScroll: true }" route="email_verifications.update" :params="[token]" #default="{ processing }">
      <button type="submit" :disabled="processing">
        {{ processing ? 'Verifying…' : 'Verify my email' }}
      </button>
    </Form>
  </div>
</template>
```

## Tests

Recommended reading: `<harness>/testing.md`.

### User factory — Fixed

The fixture passwords in the factory and specs (`Corr3ct-Horse-Battery-Staple!` and `N3w-Purple-Monkey-Dishwasher!`) satisfy every combination of the credential rules at the default length bounds. Replace them with passwords that fit when the user chose a `minLength` above `29` or a `maxLength` below `29`.

When the user chose the leaked-password check, swap the lookup for a fake in every group that submits a new password, so the specs never call the third-party service:

```ts
import app from '@adonisjs/core/services/app'
import { fakePwnedPasswords } from '@adonisplus/persona/password'

group.each.setup(() => {
  const pwned = fakePwnedPasswords(app.container)
  return () => pwned.restore()
})
```

`<minLength>` in the signup spec is the minimum length the user chose.

`node ace make:factory User`

```ts title="database/factories/user_factory.ts"
import factory from '@adonisjs/lucid/factories'
import User from '#models/user'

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
  .build()
```

### Specs — Fixed

`route('<app authenticated landing route>')` is the app's authenticated landing route — the same one `SessionController.store` redirects to. Substitute the app's actual route name in `SessionController`, `EmailVerificationsController`, and here; do not assume `home`, which may be a public route or absent. The `Logout` button the log-out spec clicks is the app's existing sign-out control — match its label if it differs. Likewise, the `Login` and `Sign up` buttons the specs click are the submit buttons of the login and signup screens — match their labels when the app already had those screens.

```bash
node ace make:test auth/login --suite=browser
node ace make:test auth/signup --suite=browser
node ace make:test auth/email_verification --suite=browser
```

```ts title="tests/browser/auth/login.spec.ts"
import { test } from '@japa/runner'
import { UserFactory } from '#database/factories/user_factory'
import testUtils from '@adonisjs/core/services/test_utils'

test.group('Login', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('can log in with valid credentials', async ({ visit, route }) => {
    const user = await UserFactory.apply('verified').create()

    const page = await visit(route('session.create'))
    await page.getByLabel('Email', { exact: true }).fill(user.email)
    await page.getByLabel('Password', { exact: true }).fill('Corr3ct-Horse-Battery-Staple!')
    await page.getByRole('button', { name: 'Login', exact: true }).click()

    await page.assertPath(route('<app authenticated landing route>'))
  })

  test('writes the last_login_method cookie after a successful login', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    const user = await UserFactory.apply('verified').create()

    const page = await visit(route('session.create'))
    await page.getByLabel('Email', { exact: true }).fill(user.email)
    await page.getByLabel('Password', { exact: true }).fill('Corr3ct-Horse-Battery-Staple!')
    await page.getByRole('button', { name: 'Login', exact: true }).click()
    await page.assertPath(route('<app authenticated landing route>'))

    const lastLoginMethod = await browserContext.getPlainCookie('last_login_method')
    assert.equal(lastLoginMethod, 'email')
  })

  test('sees error with invalid credentials', async ({ visit, route }) => {
    const user = await UserFactory.apply('verified').create()

    const page = await visit(route('session.create'))
    await page.getByLabel('Email', { exact: true }).fill(user.email)
    await page.getByLabel('Password', { exact: true }).fill('wrongpassword')
    await page.getByRole('button', { name: 'Login', exact: true }).click()

    await page.assertVisible(page.getByText('Invalid user credentials', { exact: true }))
  })

  test('can log out', async ({ visit, route, browserContext }) => {
    const user = await UserFactory.apply('verified').create()
    await browserContext.loginAs(user)

    const page = await visit(route('<app authenticated landing route>'))
    await page.getByRole('button', { name: 'Logout', exact: true }).click()

    await page.assertPath(route('session.create'))
  })
})
```

```ts title="tests/browser/auth/signup.spec.ts"
import { test } from '@japa/runner'
import mail from '@adonisjs/mail/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import AccountActivationProvision from '#mails/account_activation_provision'

test.group('Signup', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('can sign up and receive verification email', async ({ visit, route }) => {
    using mailFake = mail.fake()

    const page = await visit(route('new_account.create'))
    await page.getByLabel('Full name', { exact: true }).fill('John Doe')
    await page.getByLabel('Email', { exact: true }).fill('john@example.com')
    await page.getByLabel('Password', { exact: true }).fill('Corr3ct-Horse-Battery-Staple!')
    await page.getByLabel('Confirm password', { exact: true }).fill('Corr3ct-Horse-Battery-Staple!')
    await page.getByRole('button', { name: 'Sign up', exact: true }).click()

    await page.assertPath(route('email_verifications.create'))
    mailFake.mails.assertQueued(AccountActivationProvision)
  })

  test('writes the last_login_method cookie after signup', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    using mailFake = mail.fake()

    const page = await visit(route('new_account.create'))
    await page.getByLabel('Full name', { exact: true }).fill('Jane Doe')
    await page.getByLabel('Email', { exact: true }).fill('jane@example.com')
    await page.getByLabel('Password', { exact: true }).fill('Corr3ct-Horse-Battery-Staple!')
    await page.getByLabel('Confirm password', { exact: true }).fill('Corr3ct-Horse-Battery-Staple!')
    await page.getByRole('button', { name: 'Sign up', exact: true }).click()
    await page.assertPath(route('email_verifications.create'))

    const lastLoginMethod = await browserContext.getPlainCookie('last_login_method')
    assert.equal(lastLoginMethod, 'email')
    mailFake.mails.assertQueued(AccountActivationProvision)
  })

  test('sees validation error when using existing email', async ({ visit, route }) => {
    const existingUser = await UserFactory.apply('verified').create()

    const page = await visit(route('new_account.create'))
    await page.getByLabel('Full name', { exact: true }).fill('Another User')
    await page.getByLabel('Email', { exact: true }).fill(existingUser.email)
    await page.getByLabel('Password', { exact: true }).fill('Corr3ct-Horse-Battery-Staple!')
    await page.getByLabel('Confirm password', { exact: true }).fill('Corr3ct-Horse-Battery-Staple!')
    await page.getByRole('button', { name: 'Sign up', exact: true }).click()

    await page.assertVisible(page.getByText('The email has already been taken', { exact: true }))
  })

  test('sees the password requirements while typing', async ({ visit, route }) => {
    const page = await visit(route('new_account.create'))
    await page.getByLabel('Password', { exact: true }).fill('abc')

    await page.assertVisible(page.getByRole('meter', { name: 'Password strength', exact: true }))
    await page.assertVisible(page.getByText('Very weak', { exact: true }))
    await page.assertVisible(page.getByText('At least <minLength> characters', { exact: true }))
  })
})
```

```ts title="tests/browser/auth/email_verification.spec.ts"
import { test } from '@japa/runner'
import mail from '@adonisjs/mail/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import AccountActivationProvision from '#mails/account_activation_provision'

test.group('Email Verification', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('can verify email with valid token', async ({ visit, route }) => {
    const user = await UserFactory.create()
    const token = await user.createEmailVerificationToken()

    const page = await visit(route('email_verifications.show', { token: token.value!.release() }))
    await page.getByRole('button', { name: 'Verify my email', exact: true }).click()

    await page.assertPath(route('session.create'))
  })

  test('can resend verification email', async ({ visit, route, browserContext }) => {
    const email = 'unverified@example.com'
    const user = await UserFactory.merge({ email, unverifiedEmail: email }).create()
    await browserContext.loginAs(user)

    using mailFake = mail.fake()

    const page = await visit(route('email_verifications.create'))
    await page.getByRole('button', { name: 'Resend activation link', exact: true }).click()
    await page.assertVisible(
      page.getByText('We sent you instructions to verify your email address', { exact: true })
    )

    mailFake.mails.assertQueued(AccountActivationProvision)
  })
})
```

## Walkthrough

Development mail must land somewhere you can open. When the mailer points at a local SMTP port with nothing listening (the `smtp` default is `localhost:1025`), start a mail catcher such as Mailpit on that port first.

Apply the scaffolded migrations first (`node ace migration:run`) so the live schema exists, then boot the app and screenshot each step: signup → activation screen; open the activation email from wherever the app delivers development mail → verify link → confirm → landing; log out → login; login → landing; login with bad credentials → error.
