# Two-factor

## Contents

This pack will add two-factor authentication to your app. Signed-in users can enable it from the security area by scanning an authenticator QR code (or entering the secret by hand) and confirming a six-digit code, then saving a set of one-time recovery codes they can regenerate or disable later. Once it is enabled, signing in gains a verification step after the password — a TOTP code or a recovery code, entered on a rate-limited challenge before the session is created. Turning two-factor on or off, or regenerating the recovery codes, emails the account owner so an unexpected change is visible.

## Depends on

**Auth.** This pack extends the auth User model, the session guard, and the login flow. Auth is in place when:

- `app/models/user.ts` composes `withAuthFinder(...)` and `withManagedEmail()` — this pack adds `withTotpManagement(encryption, hash)` to that chain, and `@adonisplus/persona` (which ships the `/totp` subpath the mixin lives on) is already installed.
- `app/controllers/session_controller.ts` `SessionController.store` verifies credentials and logs the user in with `auth.use('web')` — this pack inserts the 2FA challenge branch into it.
- A web session guard and the `auth` named middleware are registered, and the `session.create` route resolves — the enrollment routes gate on `middleware.auth()`, and the challenge redirects to `session.create` when its session state is missing.

## Foundation

**A security settings page to host the 2FA controls and back the modals.** The management controls (enable, disable, regenerate) live on an authenticated Security page, and that same page is the backdrop the enrollment and recovery-codes modals open over. Reuse it when the app has one, establish it when it does not. Two placeholders, resolved once from the app, carry that decision into the routes and screens below:

- `<prefix>` — the route prefix of the app's existing settings area (e.g. `settings`, giving `/settings/security`). A settings area exists only when the app defines routes for it. Without such routes, use `account`.
- `<folder>` — the Inertia page folder the app's settings pages live in (e.g. `inertia/pages/settings/`). Defaults to `account` when the app has no settings area.

The `security.show` route name and the `security` page are always present; only `<prefix>` / `<folder>` in front of them vary.

**Security page, when none exists.** When the app has no Security page, establish a minimal one: a `SecurityController.show` that renders `<folder>/security`, a `security.show` route under `middleware.auth()`, and the page — realized against the app's design system (`<harness>/design-system.md`). When a Security page already exists, reuse it and mirror its layout, and append the 2FA section to it. No 2FA-specific data is added to `SecurityController.show`; the modal library renders the enrollment and recovery-codes screens directly.

## Desired shape

### Dependencies — Fixed

`otpauth` generates and verifies TOTP codes and `qrcode` renders the enrollment QR. `adonis-inertia-modal` renders the enrollment and recovery-codes screens as modals over the Security page — `inertia.modal(component, props, { route: name })` layers a page on a backdrop route with real URLs, deep-linking, and back-button close — and its configure step registers the provider. All three are public packages, so no registry setup is needed; `@adonisplus/persona`, which provides `withTotpManagement`, is already installed by auth.

```bash
npm install otpauth qrcode adonis-inertia-modal
npm install -D @types/qrcode
node ace configure adonis-inertia-modal
```

### Modal runtime — Fixed

Wire the `adonis-inertia-modal` Vue runtime once; reuse what is already wired.

- `inertia/app/app.ts`: import `adonis-inertia-modal/styles.css` and register the modal plugin in `setup`, passing the same page resolver the app's `resolve` option already uses so modal pages resolve identically.

```ts title="inertia/app/app.ts"
import 'adonis-inertia-modal/styles.css'
import { modal } from 'adonis-inertia-modal/vue'

createInertiaApp({
  // ...existing config, including the resolve option
  setup({ el, App, props, plugin }) {
    createApp({ render: () => h(App, props) })
      .use(plugin)
      .use(modal, { resolveComponent: (name) => resolvePageComponent(/* the app's existing resolver */) })
      .mount(el)
  },
})
```

- Render `<ModalRoot />` from `adonis-inertia-modal/vue` once inside the app's persistent/root layout, where Inertia's `usePage()` is available.

### TOTP columns migration — Fixed

Recommended reading: `<harness>/migrations.md`.

Create-if-absent — skip scaffolding when an existing migration already adds the TOTP columns. `totp_pending_secret` holds the encrypted secret during enrollment, `totp_secret` the confirmed secret, `recovery_codes` the hashed codes; the remaining two track when 2FA was enabled and the last consumed timestep (replay prevention).

`node ace make:migration add_totp_columns_to_users --alter=users`

```ts title="database/migrations/xxxx_add_totp_columns_to_users.ts"
import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'users'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.text('totp_pending_secret').nullable()
      table.text('totp_secret').nullable()
      table.timestamp('totp_enabled_at').nullable()
      table.bigInteger('totp_last_consumed_timestep').nullable()
      table.text('recovery_codes').nullable()
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('totp_pending_secret')
      table.dropColumn('totp_secret')
      table.dropColumn('totp_enabled_at')
      table.dropColumn('totp_last_consumed_timestep')
      table.dropColumn('recovery_codes')
    })
  }
}
```

### User model — Fixed

Recommended reading: `<harness>/models.md`.

Add `withTotpManagement(encryption, hash, { issuer })` to the compose chain. It encrypts TOTP secrets at rest (`encryption`) and hashes recovery codes (`hash`), and adds `generateSecret`, `generateQRCode`, `getEnrollmentSecret`, `hasPendingTwoFactor`, `enableTwoFactor`, `disableTwoFactor`, `verifyTotpForLogin`, `generateRecoveryCodes`, `verifyRecoveryCode`, `isTwoFactorEnabled`, and `remainingRecoveryCodesCount`.

Ask the user for the `issuer` — the name shown next to the code in their users' authenticator app (Google Authenticator, Authy, etc.), normally the application or company name — and pass it as the option below. Without it the mixin falls back to a generic `AdonisJS App`.

```ts title="app/models/user.ts"
import hash from '@adonisjs/core/services/hash'
import { compose } from '@adonisjs/core/helpers'
import { withAuthFinder } from '@adonisjs/auth/mixins/lucid'
import { withManagedEmail } from '@adonisplus/persona/email'
import encryption from '@adonisjs/core/services/encryption'
import { withTotpManagement } from '@adonisplus/persona/totp'

export default class User extends compose(
  UserSchema,
  withAuthFinder(hash),
  withManagedEmail(),
  withTotpManagement(encryption, hash, { issuer: '<issuer>' })
) {}
```

### User transformer — Fixed

Recommended reading: `<harness>/transformers.md`.

Add `isTwoFactorEnabled` and `remainingRecoveryCodesCount` to the exposed fields so the frontend can read the 2FA state and the remaining-codes count.

```ts title="app/transformers/user_transformer.ts"
return {
  ...this.pick(this.resource, ['id', 'fullName', 'email', 'unverifiedEmail', 'createdAt', 'updatedAt', 'initials']),
  isTwoFactorEnabled: this.resource.isTwoFactorEnabled,
  remainingRecoveryCodesCount: this.resource.remainingRecoveryCodesCount,
}
```

### Validators — Fixed

Recommended reading: `<harness>/validation.md`.

Add `totpCodeValidator` and `recoveryCodeValidator` to the existing `app/validators/user.ts`. It already imports `vine`.

```ts title="app/validators/user.ts"
export const totpCodeValidator = vine.create({
  code: vine.string().fixedLength(6),
})

export const recoveryCodeValidator = vine.create({
  code: vine.string(),
})
```

### `TwoFactorEnrollmentController` — Fixed

Recommended reading: `<harness>/controllers.md`.

Two-phase enrollment: `store` creates a pending secret and redirects to `show`, which renders the QR + secret **as a modal over the Security page** and guards against direct navigation with no pending secret. `update` verifies the first code, promotes the secret, generates recovery codes, and hands off to the recovery-codes screen. `destroy` clears all TOTP data.

`node ace make:controller two_factor_enrollment --singular`

```ts title="app/controllers/two_factor_enrollment_controller.ts"
import mail from '@adonisjs/mail/services/main'
import { totpCodeValidator } from '#validators/user'
import type { HttpContext } from '@adonisjs/core/http'
import TwoFactorChangedNotification from '#mails/two_factor_changed_notification'

export default class TwoFactorEnrollmentController {
  async store({ auth, response }: HttpContext) {
    const user = auth.getUserOrFail()
    await user.generateSecret()

    response.redirect().toRoute('two_factor_enrollment.show')
  }

  async show({ auth, inertia, response }: HttpContext) {
    const user = auth.getUserOrFail()

    if (!user.hasPendingTwoFactor) {
      return response.redirect().toRoute('security.show')
    }

    const qrCode = await user.generateQRCode()
    const secret = user.getEnrollmentSecret()

    return inertia.modal('<folder>/two_factor_enroll', { qrCode, secret: secret.release() }, {
      route: 'security.show',
    })
  }

  async update({ auth, request, response, session }: HttpContext) {
    const user = auth.getUserOrFail()
    const { code } = await request.validateUsing(totpCodeValidator)

    await user.enableTwoFactor(code)
    const recoveryCodes = await user.generateRecoveryCodes()
    await mail.sendLater(new TwoFactorChangedNotification(user, 'enabled'))

    session.flash('recovery_codes', recoveryCodes)
    response.redirect().toRoute('recovery_codes.show')
  }

  async destroy({ auth, response, session }: HttpContext) {
    const user = auth.getUserOrFail()
    await user.disableTwoFactor()
    await mail.sendLater(new TwoFactorChangedNotification(user, 'disabled'))

    session.flash('success', 'Two-factor authentication has been disabled')
    response.redirect().toRoute('security.show')
  }
}
```

### `RecoveryCodesController` — Fixed

Recommended reading: `<harness>/controllers.md`.

Recovery codes are passed via session flash so they are visible exactly once — `show` renders them **as a modal over the Security page** and redirects away when the flash is empty (a refresh or direct visit). `store` regenerates a fresh set for a user who already has 2FA enabled and notifies them by email that their old codes no longer work.

`node ace make:controller recovery_codes`

```ts title="app/controllers/recovery_codes_controller.ts"
import mail from '@adonisjs/mail/services/main'
import type { HttpContext } from '@adonisjs/core/http'
import TwoFactorChangedNotification from '#mails/two_factor_changed_notification'

export default class RecoveryCodesController {
  show({ inertia, session, response }: HttpContext) {
    const recoveryCodes = session.flashMessages.get('recovery_codes')
    if (!recoveryCodes) {
      return response.redirect().toRoute('security.show')
    }

    return inertia.modal('<folder>/two_factor_recovery_codes', { recoveryCodes }, {
      route: 'security.show',
    })
  }

  async store({ auth, response, session }: HttpContext) {
    const user = auth.getUserOrFail()
    const recoveryCodes = await user.generateRecoveryCodes()
    await mail.sendLater(new TwoFactorChangedNotification(user, 'recovery_regenerated'))

    session.flash('recovery_codes', recoveryCodes)
    response.redirect().toRoute('recovery_codes.show')
  }
}
```

### 2FA change notification mailer — Fixed

Recommended reading: `<harness>/mail.md`.

Enabling, disabling, or regenerating recovery codes is a security-sensitive change, so the user is emailed out-of-band each time — a compromised session that silently strips 2FA is then at least visible to the account owner ([OWASP MFA cheat sheet](https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html)). One mailer covers the three events; it sends to the user's current verified address.

`node ace make:mail two_factor_changed --intent=notification`

```ts title="app/mails/two_factor_changed_notification.ts"
import type User from '#models/user'
import { BaseMail } from '@adonisjs/mail'

export default class TwoFactorChangedNotification extends BaseMail {
  declare subject: string

  constructor(
    public user: User,
    public event: 'enabled' | 'disabled' | 'recovery_regenerated'
  ) {
    super()
    switch (event) {
      case 'enabled':
        this.subject = 'Two-factor authentication was enabled'
        break
      case 'disabled':
        this.subject = 'Two-factor authentication was disabled'
        break
      case 'recovery_regenerated':
        this.subject = 'Your two-factor recovery codes were regenerated'
        break
    }
  }

  prepare() {
    this
      .message
      .to(this.user.email)
      .htmlView('emails/two_factor_changed', {
        title: this.subject,
        event: this.event,
      })
  }
}
```

### 2FA change notification email view — Fixed

Recommended reading: `<harness>/mail.md`.

Extends the `emailLayout` component auth established. The copy switches on the event; every variant carries the "if you didn't do this" security line.

`node ace make:view emails/two_factor_changed`

```edge title="resources/views/emails/two_factor_changed.edge"
@emailLayout({ title })
  <mj-section>
    <mj-column>
      @if(event === 'enabled')
        <mj-text mj-class="title">Two-factor authentication is on</mj-text>
        <mj-spacer height="30px" />
        <mj-text mj-class="text">
          Two-factor authentication was just enabled on your account. You'll enter a code from your authenticator app the next time you sign in.
        </mj-text>
      @elseif(event === 'disabled')
        <mj-text mj-class="title">Two-factor authentication is off</mj-text>
        <mj-spacer height="30px" />
        <mj-text mj-class="text">
          Two-factor authentication was just disabled on your account. Your account is now protected by your password alone.
        </mj-text>
      @else
        <mj-text mj-class="title">Your recovery codes changed</mj-text>
        <mj-spacer height="30px" />
        <mj-text mj-class="text">
          A new set of two-factor recovery codes was just generated. Your previous codes no longer work.
        </mj-text>
      @end
      <mj-spacer height="15px" />
      <mj-text mj-class="help">
        If you didn't make this change, your account may be compromised — reset your password right away.
      </mj-text>
      <mj-spacer height="15px" />
      <mj-divider />
    </mj-column>
  </mj-section>
@end
```

### `SessionController.store` 2FA branch — Fixed

Recommended reading: `<harness>/controllers.md`.

Insert this single branch into `SessionController.store`, after the credentials are verified and immediately before `auth.use('web').login(user)`, and add `session` to the destructured context. It stashes the user id and login method and redirects to the challenge instead of logging in. Everything else in the action stays exactly as auth left it — the rate-limiter, the cookie, and the post-login redirect are untouched.

```ts title="app/controllers/session_controller.ts"
// After User.verifyCredentials(...) succeeds, before auth.use('web').login(user):
if (user.isTwoFactorEnabled) {
  session.put('two_factor_challenge', { userId: user.id, method: 'email' })
  return response.redirect().toRoute('two_factor_challenge.create')
}
```

### `TwoFactorChallengeController` — Fixed

Recommended reading: `<harness>/controllers.md`.

Reads the stashed user id, validates the submitted code (TOTP or recovery, selected by the `mode` field), and completes the login. Failed attempts are rate-limited with the same dual-key `penalize` pattern as login, so only failures count. On success it logs in, writes the stashed method to the `last_login_method` cookie, and redirects to the app's authenticated landing route (discover it, do not assume `home`).

`node ace make:controller two_factor_challenge --singular`

```ts title="app/controllers/two_factor_challenge_controller.ts"
import User from '#models/user'
import { totpCodeValidator, recoveryCodeValidator } from '#validators/user'
import limiter from '@adonisjs/limiter/services/main'
import type { HttpContext } from '@adonisjs/core/http'

export default class TwoFactorChallengeController {
  create({ inertia, session, response }: HttpContext) {
    if (!session.get('two_factor_challenge')) {
      return response.redirect().toRoute('session.create')
    }

    return inertia.render('auth/two_factor_challenge', {})
  }

  async store({ request, auth, session, response }: HttpContext) {
    const challenge = session.get('two_factor_challenge')
    if (!challenge?.userId) {
      return response.redirect().toRoute('session.create')
    }

    const isRecoveryCode = request.input('mode') === 'recovery'
    const { code } = isRecoveryCode
      ? await request.validateUsing(recoveryCodeValidator)
      : await request.validateUsing(totpCodeValidator)

    const ipKey = `two_factor_${request.ip()}`
    const userKey = `two_factor_${request.ip()}_${challenge.userId}`

    const challengeLimiter = limiter.multi([
      { duration: '1 min', requests: 10, key: ipKey },
      { duration: '1 min', requests: 5, blockDuration: '20 mins', key: userKey },
    ])

    const user = await User.find(challenge.userId)
    if (!user) {
      session.forget('two_factor_challenge')
      return response.redirect().toRoute('session.create')
    }

    const [error] = await challengeLimiter.penalize(async () => {
      if (isRecoveryCode) {
        await user.verifyRecoveryCode(code)
      } else {
        await user.verifyTotpForLogin(code)
      }
    })
    if (error) {
      throw error
    }

    session.forget('two_factor_challenge')

    await auth.use('web').login(user)
    response.plainCookie('last_login_method', challenge.method, { maxAge: '60 days' })

    response.redirect().toRoute('<app authenticated landing route>')
  }
}
```

### `SocialAuthController` 2FA branch — Fixed, conditional

Recommended reading: `<harness>/controllers.md`.

Apply this element **only if `app/controllers/social_auth_controller.ts` exists**; skip it entirely otherwise. A returning user who signs in through a social provider must also pass the 2FA challenge when they have it enabled. Add the branch to the `linked` and `signup_verified` cases, stashing the provider name as the `method` so the challenge writes it to the `last_login_method` cookie on success. The surrounding login and redirect lines are the controller's existing ones — only the `if (result.user.isTwoFactorEnabled)` block is added.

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

### Routes — Fixed

Recommended reading: `<harness>/routing.md`.

Merge the enrollment and recovery-codes routes into the app's existing authenticated group, and the challenge routes into the existing guest group — do not create second groups. `<prefix>` is from Foundation.

```ts title="start/routes.ts"
router
  .group(() => {
    router.post('<prefix>/two-factor/enrollment', [controllers.TwoFactorEnrollment, 'store'])
    router.get('<prefix>/two-factor/enrollment', [controllers.TwoFactorEnrollment, 'show'])
    router.put('<prefix>/two-factor/enrollment', [controllers.TwoFactorEnrollment, 'update'])
    router.delete('<prefix>/two-factor/enrollment', [controllers.TwoFactorEnrollment, 'destroy'])

    router.get('<prefix>/two-factor/recovery-codes', [controllers.RecoveryCodes, 'show'])
    router.post('<prefix>/two-factor/recovery-codes', [controllers.RecoveryCodes, 'store'])
  })
  .use(middleware.auth())

router
  .group(() => {
    router.get('two-factor-challenge', [controllers.TwoFactorChallenge, 'create'])
    router.post('two-factor-challenge', [controllers.TwoFactorChallenge, 'store'])
  })
  .use(middleware.guest())
```

### Screens — Adaptive

Recommended reading: `<harness>/design-system.md`, `<harness>/frontend.md`.

Each screen below is a **bare template** — semantic markup with no styling — and is the functional source of truth. The enrollment and recovery-codes screens are real pages wrapped in `<Modal>` from `adonis-inertia-modal/vue`. `<Modal>` handles the dialog behaviour (focus trap, backdrop, Escape), but it also renders a default panel — a plain white, padded surface — that clashes with a themed UI, so restyle that surface rather than keep it. Scaffold each screen (`node ace make:page <path>`) when the app lacks it, then upgrade it to the app's design system: override the Modal's default panel with its `panel-classes` / `padding-classes` (and `max-width` / `position`) props or compose the app's own dialog/card inside it, and swap the bare input and button for the app's own components, mirroring its spacing and typography. Reuse and adapt a screen the app already has instead of scaffolding a second one.

Preserve when upgrading; everything else is yours to restyle:

- Field `name` attributes — `code` and, on the challenge, the hidden `mode`. Controllers and validators depend on them.
- Field labels and button text — the tests assert them as accessible names.
- The recovery-codes modal's `Recovery Codes` heading — the enrollment tests locate the modal with `getByRole('heading', { name: 'Recovery Codes' })` (the backdrop stays live, so this name is what disambiguates it from the Security page's heading). Keep the heading text exactly.
- The `<Modal>` wrapper on the enroll and recovery-codes screens, and its `close` scoped-slot binding. The recovery-codes modal keeps `closeExplicitly` and `:close-button="false"` so a stray backdrop/Escape click cannot dismiss it — only the explicit Done closes it.
- The `Form` `route` props — they wire form submissions to the app's routes.
- The `#default="{ errors }"` slot bindings — they display server-side validation errors.
- The challenge's `ref` mode toggle and the `mode === 'recovery'` hidden input — they switch between TOTP and recovery-code entry.
- The QR `<img :src="qrCode">` and the manual `<code>{{ secret }}</code>` on the enroll screen, and the recovery-codes `v-for`.
- The recovery-codes Copy and Download actions and their inline confirmation — the transient `copied` / `downloaded` state, the `Copied!` / `Downloaded!` label swap, and the `data-confirmed` hook. The codes are shown only once, so the user needs a way to save them and see that it worked; the upgrade animates the confirmation but keeps the transient feedback.
- Each submit's `:disabled="processing"` and pending label — they prevent double submits.

Form handling: keep flow's `<Form :options="{ preserveScroll: true }" route=…>`. If the modal library needs its own submit path, swap to `useForm` (`@inertiajs/vue3`) with `useModal()`'s `errors` — this leaves the field names, labels, and buttons above intact.

**`<folder>/two_factor_enroll`** — `node ace make:page <folder>/two_factor_enroll`

```vue title="inertia/pages/<folder>/two_factor_enroll.vue"
<script setup lang="ts">
import { Form } from '@adonisjs/inertia/vue'
import { Modal } from 'adonis-inertia-modal/vue'

defineProps<{
  qrCode: string
  secret: string
}>()
</script>

<template>
  <Modal #default="{ close }">
    <div class="form-container">
      <h1>Set Up Two-Factor Authentication</h1>

      <p>
        Scan the QR code below with your authenticator app (Google Authenticator, Authy, etc.),
        then enter the verification code to complete setup.
      </p>

      <div>
        <img :src="qrCode" alt="QR Code for Two-Factor Authentication" width="200" height="200" />
      </div>

      <p>Or enter this secret manually: <code>{{ secret }}</code></p>

      <Form :options="{ preserveScroll: true }" route="two_factor_enrollment.update" #default="{ errors, processing }">
        <div>
          <label for="code">Verification Code</label>
          <input
            type="text"
            name="code"
            id="code"
            autocomplete="one-time-code"
            inputmode="numeric"
            :data-invalid="errors.code ? 'true' : undefined"
          />
          <div v-if="errors.code">{{ errors.code }}</div>
        </div>

        <div>
          <button type="submit" :disabled="processing">
            {{ processing ? 'Verifying…' : 'Verify and Enable' }}
          </button>
          <button type="button" @click="close">Cancel</button>
        </div>
      </Form>
    </div>
  </Modal>
</template>
```

**`<folder>/two_factor_recovery_codes`** — `node ace make:page <folder>/two_factor_recovery_codes`

The recovery-codes modal is shown exactly once, so it must not be dismissed by accident: `closeExplicitly` disables backdrop and Escape close, and `:close-button="false"` removes the auto-dismiss control — the only way out is the explicit Done. Copy and Download let the user save the codes before leaving, and each confirms inline — the button swaps to a transient `Copied!` / `Downloaded!` label (auto-resetting after ~2s) and toggles a `data-confirmed` attribute that the design-system upgrade should animate with a brief transition or checkmark, so the click gets visible feedback.

```vue title="inertia/pages/<folder>/two_factor_recovery_codes.vue"
<script setup lang="ts">
import { ref } from 'vue'
import { Modal } from 'adonis-inertia-modal/vue'

const props = defineProps<{
  recoveryCodes: string[]
}>()

const codesText = props.recoveryCodes.join('\n')
const copied = ref(false)
const downloaded = ref(false)

function copyCodes() {
  navigator.clipboard.writeText(codesText)
  copied.value = true
  setTimeout(() => (copied.value = false), 2000)
}

function downloadCodes() {
  const blob = new Blob([codesText], { type: 'text/plain' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'recovery-codes.txt'
  link.click()
  URL.revokeObjectURL(url)
  downloaded.value = true
  setTimeout(() => (downloaded.value = false), 2000)
}
</script>

<template>
  <Modal close-explicitly :close-button="false" #default="{ close }">
    <div class="form-container">
      <h1>Recovery Codes</h1>

      <p>
        Store these recovery codes in a safe place. Each code can only be used once. If you lose
        access to your authenticator app, you can use one of these codes to sign in.
      </p>

      <ul>
        <li v-for="code in recoveryCodes" :key="code">
          <code>{{ code }}</code>
        </li>
      </ul>

      <div>
        <button type="button" :data-confirmed="copied ? 'true' : undefined" @click="copyCodes">
          {{ copied ? 'Copied!' : 'Copy' }}
        </button>
        <button
          type="button"
          :data-confirmed="downloaded ? 'true' : undefined"
          @click="downloadCodes"
        >
          {{ downloaded ? 'Downloaded!' : 'Download' }}
        </button>
      </div>

      <p><strong>Warning:</strong> These codes will not be shown again.</p>

      <div>
        <button type="button" @click="close">Done</button>
      </div>
    </div>
  </Modal>
</template>
```

**`<folder>/security` — 2FA section** — append below the change-password form on the existing Security page.

The section reads `user` from the generated shared props via `usePage()` — if the Security page does not already read them, add `const page = usePage()` to its `<script setup>`. The app's `<harness>/frontend.md` bridge types `page.props` from `Data.SharedProps`. The `Form` import is already present on that page.

```vue title="inertia/pages/<folder>/security.vue"
<hr />

<h2>Two-Factor Authentication</h2>

<template v-if="page.props.user?.isTwoFactorEnabled">
  <p>Two-factor authentication is <strong>enabled</strong>.</p>
  <p>Recovery codes remaining: <strong>{{ page.props.user?.remainingRecoveryCodesCount }}</strong></p>

  <Form :options="{ preserveScroll: true }" route="recovery_codes.store" #default="{ processing }">
    <button type="submit" :disabled="processing">
      {{ processing ? 'Regenerating…' : 'Regenerate Recovery Codes' }}
    </button>
  </Form>

  <Form :options="{ preserveScroll: true }" route="two_factor_enrollment.destroy" #default="{ processing }">
    <button type="submit" :disabled="processing">
      {{ processing ? 'Disabling…' : 'Disable Two-Factor Authentication' }}
    </button>
  </Form>
</template>

<template v-else>
  <p>Two-factor authentication is <strong>not enabled</strong>.</p>
  <p>Add an extra layer of security to your account by enabling two-factor authentication.</p>

  <Form :options="{ preserveScroll: true }" route="two_factor_enrollment.store" #default="{ processing }">
    <button type="submit" :disabled="processing">
      {{ processing ? 'Enabling…' : 'Enable Two-Factor Authentication' }}
    </button>
  </Form>
</template>
```

**`auth/two_factor_challenge`** — `node ace make:page auth/two_factor_challenge`

Standalone guest page — the user is not signed in yet. Reuse the `auth/login` and `auth/signup` pages' layout, wrapper, and styling so this screen looks like part of the same signed-out set.

```vue title="inertia/pages/auth/two_factor_challenge.vue"
<script setup lang="ts">
import { ref } from 'vue'
import { Form } from '@adonisjs/inertia/vue'

const mode = ref<'totp' | 'recovery'>('totp')
</script>

<template>
  <div class="form-container">
    <h1>Two-Factor Authentication</h1>

    <p v-if="mode === 'totp'">Enter the code from your authenticator app.</p>
    <p v-else>Enter one of your recovery codes.</p>

    <Form :options="{ preserveScroll: true }" route="two_factor_challenge.store" #default="{ errors, processing }">
      <input v-if="mode === 'recovery'" type="hidden" name="mode" value="recovery" />

      <div>
        <label for="code">{{ mode === 'totp' ? 'Authentication Code' : 'Recovery Code' }}</label>
        <input
          type="text"
          name="code"
          id="code"
          :autocomplete="mode === 'totp' ? 'one-time-code' : undefined"
          :inputmode="mode === 'totp' ? 'numeric' : undefined"
          :data-invalid="errors.code ? 'true' : undefined"
        />
        <div v-if="errors.code">{{ errors.code }}</div>
      </div>

      <div>
        <button type="submit" :disabled="processing">
          {{ processing ? 'Verifying…' : 'Verify' }}
        </button>
      </div>
    </Form>

    <div>
      <button v-if="mode === 'totp'" type="button" @click="mode = 'recovery'">
        Use a recovery code
      </button>
      <button v-else type="button" @click="mode = 'totp'">Use authenticator code</button>
    </div>
  </div>
</template>
```

## Tests

Recommended reading: `<harness>/testing.md`.

`route('<app authenticated landing route>')` is the app's authenticated landing route — the same one login and the challenge redirect to; substitute the app's actual route name, do not assume `home`.

### User factory — Fixed

Add a `twoFactorEnabled` state and an `after('create')` hook to the existing `UserFactory`. The hook enables 2FA and stores the plain-text secret and recovery codes on `user.$extras` so tests can complete the challenge.

```ts title="database/factories/user_factory.ts"
import factory from '@adonisjs/lucid/factories'
import User from '#models/user'
import { TOTP } from 'otpauth'
import encryption from '@adonisjs/core/services/encryption'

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
  .state('twoFactorEnabled', (user) => {
    user.$extras.enableTwoFactor = true
  })
  .after('create', async (_, user) => {
    if (user.$extras.enableTwoFactor) {
      await user.generateSecret()
      const secret = encryption.decrypt<string>(user.totpPendingSecret!)!
      const totp = new TOTP({ secret })
      await user.enableTwoFactor(totp.generate())
      const recoveryCodes = await user.generateRecoveryCodes()
      user.$extras.totpSecret = secret
      user.$extras.recoveryCodes = recoveryCodes
    }
  })
  .build()
```

### Specs — Fixed

The recovery-codes assertions target the heading by role and name (`getByRole('heading', { name: 'Recovery Codes' })`), not a bare `h1` selector: the modal library keeps the Security backdrop mounted behind the modal, so a plain `h1` matches two elements and trips Playwright's strict mode.

```bash
node ace make:test two_factor/enrollment --suite=browser
node ace make:test two_factor/login_challenge --suite=browser
```

```ts title="tests/browser/two_factor/enrollment.spec.ts"
import { TOTP } from 'otpauth'
import { test } from '@japa/runner'
import mail from '@adonisjs/mail/services/main'
import { UserFactory } from '#database/factories/user_factory'
import testUtils from '@adonisjs/core/services/test_utils'
import TwoFactorChangedNotification from '#mails/two_factor_changed_notification'

test.group('2FA Enrollment', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('can enable two-factor authentication', async ({ visit, route, browserContext }) => {
    const user = await UserFactory.apply('verified').create()
    await browserContext.loginAs(user)

    using mailFake = mail.fake()

    const page = await visit(route('security.show'))
    await page
      .getByRole('button', { name: 'Enable Two-Factor Authentication', exact: true })
      .click()
    await page.waitForURL('**/<prefix>/two-factor/enrollment')

    const secret = await page.locator('code').textContent()
    const totp = new TOTP({ secret: secret! })

    await page.getByLabel('Verification Code', { exact: true }).fill(totp.generate())
    await page.getByRole('button', { name: 'Verify and Enable', exact: true }).click()

    await page.getByRole('heading', { name: 'Recovery Codes', exact: true }).waitFor()
    mailFake.mails.assertQueued(TwoFactorChangedNotification)
  })

  test('can disable two-factor authentication', async ({ visit, route, browserContext }) => {
    const user = await UserFactory.apply('verified').apply('twoFactorEnabled').create()
    await browserContext.loginAs(user)

    using mailFake = mail.fake()

    const page = await visit(route('security.show'))
    await page
      .getByRole('button', { name: 'Disable Two-Factor Authentication', exact: true })
      .click()

    await page.assertVisible(
      page.getByText('Two-factor authentication has been disabled', { exact: true })
    )
    mailFake.mails.assertQueued(TwoFactorChangedNotification)
  })

  test('can regenerate recovery codes', async ({ visit, route, browserContext }) => {
    const user = await UserFactory.apply('verified').apply('twoFactorEnabled').create()
    await browserContext.loginAs(user)

    using mailFake = mail.fake()

    const page = await visit(route('security.show'))
    await page.getByRole('button', { name: 'Regenerate Recovery Codes', exact: true }).click()

    await page.getByRole('heading', { name: 'Recovery Codes', exact: true }).waitFor()
    mailFake.mails.assertQueued(TwoFactorChangedNotification)
  })
})
```

```ts title="tests/browser/two_factor/login_challenge.spec.ts"
import { TOTP } from 'otpauth'
import { test } from '@japa/runner'
import { UserFactory } from '#database/factories/user_factory'
import testUtils from '@adonisjs/core/services/test_utils'

test.group('2FA Login Challenge', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('can log in with TOTP code', async ({ visit, route }) => {
    const user = await UserFactory.apply('verified').apply('twoFactorEnabled').create()

    const page = await visit(route('session.create'))
    await page.getByLabel('Email', { exact: true }).fill(user.email)
    await page.getByLabel('Password', { exact: true }).fill('Corr3ct-Horse-Battery-Staple!')
    await page.getByRole('button', { name: 'Login', exact: true }).click()
    await page.assertPath(route('two_factor_challenge.create'))

    const totp = new TOTP({ secret: user.$extras.totpSecret })
    await page.getByLabel('Authentication Code', { exact: true }).fill(totp.generate())
    await page.getByRole('button', { name: 'Verify', exact: true }).click()

    await page.assertPath(route('<app authenticated landing route>'))
  })

  test('can log in with recovery code', async ({ visit, route }) => {
    const user = await UserFactory.apply('verified').apply('twoFactorEnabled').create()

    const page = await visit(route('session.create'))
    await page.getByLabel('Email', { exact: true }).fill(user.email)
    await page.getByLabel('Password', { exact: true }).fill('Corr3ct-Horse-Battery-Staple!')
    await page.getByRole('button', { name: 'Login', exact: true }).click()
    await page.assertPath(route('two_factor_challenge.create'))

    await page.getByRole('button', { name: 'Use a recovery code', exact: true }).click()
    await page.getByLabel('Recovery Code', { exact: true }).fill(user.$extras.recoveryCodes[0])
    await page.getByRole('button', { name: 'Verify', exact: true }).click()

    await page.assertPath(route('<app authenticated landing route>'))
  })

  test('writes the last_login_method cookie after the challenge succeeds', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    const user = await UserFactory.apply('verified').apply('twoFactorEnabled').create()

    const page = await visit(route('session.create'))
    await page.getByLabel('Email', { exact: true }).fill(user.email)
    await page.getByLabel('Password', { exact: true }).fill('Corr3ct-Horse-Battery-Staple!')
    await page.getByRole('button', { name: 'Login', exact: true }).click()
    await page.assertPath(route('two_factor_challenge.create'))

    const totp = new TOTP({ secret: user.$extras.totpSecret })
    await page.getByLabel('Authentication Code', { exact: true }).fill(totp.generate())
    await page.getByRole('button', { name: 'Verify', exact: true }).click()
    await page.assertPath(route('<app authenticated landing route>'))

    const lastLoginMethod = await browserContext.getPlainCookie('last_login_method')
    assert.equal(lastLoginMethod, 'email')
  })

  test('keeps the challenge session intact after a wrong code', async ({ visit, route }) => {
    const user = await UserFactory.apply('verified').apply('twoFactorEnabled').create()

    const page = await visit(route('session.create'))
    await page.getByLabel('Email', { exact: true }).fill(user.email)
    await page.getByLabel('Password', { exact: true }).fill('Corr3ct-Horse-Battery-Staple!')
    await page.getByRole('button', { name: 'Login', exact: true }).click()
    await page.assertPath(route('two_factor_challenge.create'))

    await page.getByLabel('Authentication Code', { exact: true }).fill('000000')
    await page.getByRole('button', { name: 'Verify', exact: true }).click()
    await page.assertPath(route('two_factor_challenge.create'))

    const totp = new TOTP({ secret: user.$extras.totpSecret })
    await page.getByLabel('Authentication Code', { exact: true }).fill(totp.generate())
    await page.getByRole('button', { name: 'Verify', exact: true }).click()
    await page.assertPath(route('<app authenticated landing route>'))
  })

  test('writes the social provider as last_login_method through the challenge', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    const user = await UserFactory.apply('verified').apply('twoFactorEnabled').create()

    await browserContext.setSession({
      two_factor_challenge: { userId: user.id, method: 'github' },
    })

    const page = await visit(route('two_factor_challenge.create'))
    const totp = new TOTP({ secret: user.$extras.totpSecret })
    await page.getByLabel('Authentication Code', { exact: true }).fill(totp.generate())
    await page.getByRole('button', { name: 'Verify', exact: true }).click()
    await page.assertPath(route('<app authenticated landing route>'))

    const lastLoginMethod = await browserContext.getPlainCookie('last_login_method')
    assert.equal(lastLoginMethod, 'github')
  })

  test('redirects to login when the challenge session lacks userId', async ({
    visit,
    route,
    browserContext,
  }) => {
    await browserContext.setSession({ two_factor_challenge: { method: 'email' } })

    const page = await visit(route('two_factor_challenge.create'))
    await page.getByLabel('Authentication Code', { exact: true }).fill('000000')
    await page.getByRole('button', { name: 'Verify', exact: true }).click()

    await page.assertPath(route('session.create'))
  })
})
```

## Walkthrough

Boot the app and screenshot each step: from the Security page, Enable → the enrollment modal (QR + manual secret) → scan and enter a code → the recovery-codes modal → Done → the Security page now shows enabled with the remaining count; Regenerate → a fresh recovery-codes modal; Disable → disabled. After enable / disable / regenerate, check wherever the app delivers development mail for the 2FA-changed notification. Then log out and log in as a 2FA-enabled user → the challenge page → enter a TOTP code → landing (and the recovery-code path via "Use a recovery code").
