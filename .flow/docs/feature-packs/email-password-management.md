# Email & password management

## Contents

This pack will add an account settings area where signed-in users can update their name and email address and change their account password. Changing the email keeps the current address active for login until the new one is confirmed through a verification email, and the current password must be entered before a new one is set.

## Depends on

**Auth.** This pack extends the managed-email User model, the session guard, and the email-verification flow auth establishes. Auth is in place when:

- `app/models/user.ts` composes `withAuthFinder(...)` and `withManagedEmail()` — this pack's controllers rely on `validatePassword`, `lockForUpdate`, `hasEmailChanged`, `hasEmailReverted`, `withEmail`, and `createEmailVerificationToken`.
- The email-verification flow is wired: the `account_activation_provision` mailer and the `emailLayout` email component exist, mail is configured, and the `email_verifications.show` / `email_verifications.update` routes resolve (the change-email link lands there).
- A web session guard and the `auth` named middleware are registered — this pack's routes gate on `middleware.auth()`.

## Foundation

**A settings area to host the screens.** This pack's profile and password forms live in an authenticated settings area — reuse it when the app has one, establish it when it does not. Two placeholders, resolved once from the app, carry that decision into the routes and screens below:

- `<prefix>` — the route prefix of the app's existing settings area (e.g. `settings`, giving `/settings/profile`). A settings area exists only when the app defines routes for it. Without such routes, use `account`.
- `<folder>` — the Inertia page folder the app's existing settings pages live in (e.g. `inertia/pages/settings/`). Defaults to `account` when the app has no settings area.

The `/profile`, `/security`, and `/password` route suffixes and the `profile` / `security` page names are always present; only `<prefix>` and `<folder>` in front of them vary. Route names (`profile.show`, `profile.update`, `security.show`, `account_password.update`) are unchanged regardless.

**Settings layout, when none exists.** When the app has no settings area, establish it as a layout: a sidebar of section links beside a content pane the section pages render into, realized against the app's design system (`<harness>/design-system.md`). The Profile page and the Security page are its first two sections. When a settings area already exists, reuse its layout and nav, and mirror them.

## Desired shape

### Validators — Fixed

Recommended reading: `<harness>/validation.md`, `<harness>/credential-validation.md`.

Add `updateProfileValidator` and `changePasswordValidator` to the existing `app/validators/user.ts`. They reuse the `newEmail()` and `password()` helpers already defined in that file, so an email change and a new password must meet whatever rules signup enforces. When the signup validation uses the `nonDisposable` rule on its email, or the `passwordPolicy` and `uncompromised` rules on its password, these validators must use them too. `updateProfileValidator` checks email uniqueness against every row except the user's own, so submitting the unchanged email is not a duplicate.

```ts title="app/validators/user.ts"
export const updateProfileValidator = vine.withMetaData<{ userId: number }>().create({
  fullName: vine.string().nullable(),
  email: newEmail().unique({
    table: 'users',
    column: 'email',
    filter: async (db, _, field) => {
      db.whereNot('id', field.meta.userId)
    },
  }),
})

export const changePasswordValidator = vine.create({
  currentPassword: vine.string(),
  password: password().confirmed({
    confirmationField: 'passwordConfirmation',
  }),
})
```

### `ProfileController` — Fixed

Recommended reading: `<harness>/controllers.md`.

Locks the row before comparing email states, so a concurrent update cannot double-send verification. A verification email is sent only when the email actually changes; an inactive account still gets the activation email, an active one gets the change email. Submitting the current verified email while a change is pending reverts it — the profile page's Cancel action reuses this by posting the verified email. The rendered page path uses `<folder>` from Foundation.

`node ace make:controller profile --singular`

```ts title="app/controllers/profile_controller.ts"
import mail from '@adonisjs/mail/services/main'
import type { HttpContext } from '@adonisjs/core/http'
import { updateProfileValidator } from '#validators/user'
import EmailChangeProvision from '#mails/email_change_provision'
import AccountActivationProvision from '#mails/account_activation_provision'

export default class ProfileController {
  show({ inertia }: HttpContext) {
    return inertia.render('<folder>/profile', {})
  }

  async update({ auth, request, response, session }: HttpContext) {
    const user = auth.getUserOrFail()

    const { email, ...rest } = await request.validateUsing(updateProfileValidator, {
      meta: {
        userId: user.id,
      },
    })

    const { lockedUser, token } = await user.lockForUpdate(async (locked) => {
      if (!locked.hasEmailChanged(email)) {
        await locked.merge(rest).save()
        return { lockedUser: locked }
      }

      if (locked.hasEmailReverted(email)) {
        locked.unverifiedEmail = null
        await locked.merge(rest).save()
        return { lockedUser: locked }
      }

      await locked.withEmail(email).merge(rest).save()
      const verificationToken = await locked.createEmailVerificationToken()
      return { lockedUser: locked, token: verificationToken }
    })

    if (token) {
      await mail.sendLater(
        lockedUser.hasInactiveAccount
          ? new AccountActivationProvision(lockedUser, token)
          : new EmailChangeProvision(lockedUser, token)
      )
    }

    session.flash('success', 'Profile updated successfully')
    return response.redirect().back()
  }
}
```

### `SecurityController` — Fixed

Recommended reading: `<harness>/controllers.md`.

`show` passes the app's password policy to the security page, which renders the strength bar and requirements checklist for the new password from it. Do this when the app's password validation uses the `passwordPolicy` rule, passing the policy that rule uses; otherwise leave out the `passwordPolicy` import and value.

Renders the security page, which hosts the change-password form (and is where later security settings land). The rendered page path uses `<folder>` from Foundation.

`node ace make:controller security --singular`

```ts title="app/controllers/security_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'
import { passwordPolicy } from '#validators/password_policy'

export default class SecurityController {
  show({ inertia }: HttpContext) {
    return inertia.render('<folder>/security', { passwordPolicy })
  }
}
```

### `AccountPasswordController` — Fixed

Recommended reading: `<harness>/controllers.md`.

Verifies the current password with constant-time comparison before setting the new one; a wrong current password throws and redirects back. Assigning `user.password` re-hashes on save.

`node ace make:controller account_password --singular`

```ts title="app/controllers/account_password_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'
import { changePasswordValidator } from '#validators/user'

export default class AccountPasswordController {
  async update({ response, auth, session, request }: HttpContext) {
    const payload = await request.validateUsing(changePasswordValidator)

    const user = auth.getUserOrFail()
    await user.validatePassword(payload.currentPassword)

    user.password = payload.password
    await user.save()

    session.flash('success', 'Password updated successfully')
    response.redirect().back()
  }
}
```

### Email-change mailer — Fixed

Recommended reading: `<harness>/mail.md`.

`node ace make:mail email_change --intent=provision`

```ts title="app/mails/email_change_provision.ts"
import type User from '#models/user'
import { appUrl } from '#config/app'
import { BaseMail } from '@adonisjs/mail'
import { urlFor } from '@adonisjs/core/services/url_builder'
import type { EmailVerificationToken } from '@adonisplus/persona/email'

export default class EmailChangeProvision extends BaseMail {
  subject = 'Confirm your email address'
  template = 'emails/change_email'

  constructor(
    public user: User,
    public token: EmailVerificationToken
  ) {
    super()
  }

  prepare() {
    this.message.to(this.token.email).htmlView(this.template, {
      title: this.subject,
      oldEmail: this.user.email,
      newEmail: this.user.unverifiedEmail!,
      verificationLink: urlFor('email_verifications.show', [this.token.value!.release()], {
        prefixUrl: appUrl,
      }),
    })
  }
}
```

### Email-change email view — Fixed

Recommended reading: `<harness>/mail.md`.

Extends the `emailLayout` component and shows both the old and new addresses.

`node ace make:view emails/change_email`

```edge title="resources/views/emails/change_email.edge"
@emailLayout({ title })
  <mj-section>
    <mj-column>
      <mj-text mj-class="title">Update email address</mj-text>
      <mj-spacer height="30px" />
      <mj-text mj-class="text">
        Follow this link to confirm the update of your email address from
        {{ oldEmail }}
        to
        {{ newEmail }}:
      </mj-text>
      <mj-spacer height="15px" />
      <mj-button href="{{ verificationLink }}">Verify your email address</mj-button>
      <mj-spacer height="15px" />
      <mj-text mj-class="help">
        If you didn't request this email, there's no need to worry. You can safely ignore it.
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

### `EmailVerificationsController.store` — Fixed

Recommended reading: `<harness>/controllers.md`.

The shared resend action sends the change email when the account is already active, and the activation email otherwise — so the profile page's Resend re-sends a pending email change. Add the `EmailChangeProvision` import.

```ts title="app/controllers/email_verifications_controller.ts"
async store({ session, response, auth }: HttpContext) {
  const user = auth.getUserOrFail()
  const token = await user.createEmailVerificationToken(true, '1 minute')

  if (token) {
    await mail.sendLater(
      user.hasInactiveAccount
        ? new AccountActivationProvision(user, token)
        : new EmailChangeProvision(user, token)
    )
  }

  session.flash('success', 'We sent you instructions to verify your email address')
  return response.redirect().back()
}
```

### Routes — Fixed

Recommended reading: `<harness>/routing.md`.

Add these inside the app's existing authenticated group (`middleware.auth()`) — do not create a second one. Resend reuses Auth's `email_verifications.store` route, so nothing new is needed for it. `<prefix>` is from Foundation.

```ts title="start/routes.ts"
router
  .group(() => {
    router.get('<prefix>/profile', [controllers.Profile, 'show'])
    router.put('<prefix>/profile', [controllers.Profile, 'update'])
    router.get('<prefix>/security', [controllers.Security, 'show'])
    router.put('<prefix>/password', [controllers.AccountPassword, 'update'])
  })
  .use(middleware.auth())
```

### Screens — Adaptive

Recommended reading: `<harness>/design-system.md`, `<harness>/frontend.md`.

The screens below are **bare templates** — semantic markup with no styling — and are the functional source of truth. Two pages render inside the settings layout (Foundation), each with a sidebar link: **Profile** (name and email, with the pending-email card) and **Security** (change password). Scaffold each at `inertia/pages/<folder>/…` when the app lacks it, then upgrade to the app's design system — swap the bare `<input>`, `<button>`, and wrapper for the app's own components and layouts, and mirror its spacing and typography. Reuse and adapt an existing settings page instead of scaffolding a second one.

Design hints — the pending-email card is a calm notice, not an error: name the verified address in its copy so the user sees which email still signs them in, with Resend and Cancel as quiet secondary actions below it. On the Security page, present the password form as its own titled section.

Preserve when upgrading; everything else is yours to restyle:

- The `PasswordStrength` wrapper around the new password field and its `policy` prop — it drives the strength bar and the requirements checklist. Use it when the app's password validation uses the `passwordPolicy` rule, reusing the app's strength component or building it from `<harness>/credential-validation.md`; otherwise leave out the wrapper and the `passwordPolicy` prop.
- Field `name` attributes — `fullName`, `email`, `currentPassword`, `password`, `passwordConfirmation`. Controllers and validators depend on them.
- Field labels and button text — `Full name`, `Email`, `Update Profile`, `Current Password`, `New Password`, `Confirm Password`, `Update Password`, `Resend link`, `Cancel change`. The tests assert them as accessible names.
- The pending-email card — its `v-if="page.props.user?.unverifiedEmail"` condition, the verified address named in its copy, the Resend `Form` (`email_verifications.store`), and the Cancel `Form` (`profile.update` submitting the verified email as hidden fields, which reverts the change).
- The email input's `:value="page.props.user?.unverifiedEmail ?? page.props.user?.email"` — it preloads the pending address when one exists, so submitting is a no-op rather than a revert.
- The `Form` `route` props — `profile.update` and `account_password.update`.
- The `#default="{ errors, processing }"` slot bindings — `errors` displays server-side validation errors; `processing` disables each submit button and swaps its label to a pending state (`Saving…`, `Sending…`, `Cancelling…`) to prevent double submits.

**`<folder>/profile`** — `node ace make:page <folder>/profile`

Reads the signed-in user from the generated shared props via `usePage()`. The app's `<harness>/frontend.md` bridge types `page.props` from `Data.SharedProps`.

```vue title="inertia/pages/<folder>/profile.vue"
<script setup lang="ts">
import { Form } from '@adonisjs/inertia/vue'
import { usePage } from '@inertiajs/vue3'

const page = usePage()
</script>

<template>
  <div class="form-container">
    <h1>Profile Settings</h1>

    <Form :options="{ preserveScroll: true }" route="profile.update" #default="{ errors, processing }">
      <div>
        <label for="fullName">Full name</label>
        <input
          type="text"
          name="fullName"
          id="fullName"
          :value="page.props.user?.fullName ?? ''"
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
          :value="page.props.user?.unverifiedEmail ?? page.props.user?.email"
          :data-invalid="errors.email ? 'true' : undefined"
        />
        <div v-if="errors.email">{{ errors.email }}</div>
      </div>

      <div>
        <button type="submit" :disabled="processing">
          {{ processing ? 'Saving…' : 'Update Profile' }}
        </button>
      </div>
    </Form>

    <div v-if="page.props.user?.unverifiedEmail">
      <p>Verify your new email address to switch to it.</p>
      <p>You'll keep signing in with {{ page.props.user?.email }} until it's confirmed.</p>

      <Form :options="{ preserveScroll: true }" route="email_verifications.store" #default="{ processing }">
        <button type="submit" :disabled="processing">
          {{ processing ? 'Sending…' : 'Resend link' }}
        </button>
      </Form>

      <Form :options="{ preserveScroll: true }" route="profile.update" #default="{ processing }">
        <input type="hidden" name="fullName" :value="page.props.user?.fullName ?? ''" />
        <input type="hidden" name="email" :value="page.props.user?.email" />
        <button type="submit" :disabled="processing">
          {{ processing ? 'Cancelling…' : 'Cancel change' }}
        </button>
      </Form>
    </div>
  </div>
</template>
```

**`<folder>/security`** — `node ace make:page <folder>/security`

```vue title="inertia/pages/<folder>/security.vue"
<script setup lang="ts">
import { Form } from '@adonisjs/inertia/vue'
import type { PasswordPolicy } from '@adonisplus/persona/password_policy/types'
import PasswordStrength from '~/components/password_strength.vue'

defineProps<{ passwordPolicy: PasswordPolicy }>()
</script>

<template>
  <div class="form-container">
    <h1>Security</h1>

    <h2>Change Password</h2>

    <Form :options="{ preserveScroll: true }" route="account_password.update" #default="{ errors, processing }">
      <div>
        <label for="currentPassword">Current Password</label>
        <input
          type="password"
          name="currentPassword"
          id="currentPassword"
          :data-invalid="errors.currentPassword ? 'true' : undefined"
        />
        <div v-if="errors.currentPassword">{{ errors.currentPassword }}</div>
      </div>

      <PasswordStrength :policy="passwordPolicy">
        <label for="password">New Password</label>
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
        <label for="passwordConfirmation">Confirm Password</label>
        <input
          type="password"
          name="passwordConfirmation"
          id="passwordConfirmation"
          autocomplete="new-password"
        />
      </div>

      <div>
        <button type="submit" :disabled="processing">
          {{ processing ? 'Saving…' : 'Update Password' }}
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

Reuses the `UserFactory` and its `verified` state established by auth. `route('<app authenticated landing route>')` is the app's authenticated landing route — the same one login redirects to; substitute the app's actual route name, do not assume `home`. The `Logout` button the change-password spec clicks is the app's existing sign-out control — match its label if it differs.

```bash
node ace make:test auth/profile_management --suite=browser
node ace make:test auth/change_password --suite=browser
```

```ts title="tests/browser/auth/profile_management.spec.ts"
import { test } from '@japa/runner'
import mail from '@adonisjs/mail/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import EmailChangeProvision from '#mails/email_change_provision'

test.group('Profile Management', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('can update name', async ({ visit, route, browserContext }) => {
    const user = await UserFactory.apply('verified').create()
    await browserContext.loginAs(user)

    const page = await visit(route('profile.show'))
    await page.getByLabel('Full name', { exact: true }).fill('Updated Name')
    await page.getByRole('button', { name: 'Update Profile', exact: true }).click()

    await page.assertVisible(page.getByText('Profile updated successfully', { exact: true }))
  })

  test('can update email and receive verification', async ({ visit, route, browserContext }) => {
    const user = await UserFactory.apply('verified').create()
    await browserContext.loginAs(user)

    using mailFake = mail.fake()

    const page = await visit(route('profile.show'))
    await page.getByLabel('Email', { exact: true }).fill('newemail@example.com')
    await page.getByRole('button', { name: 'Update Profile', exact: true }).click()

    await page.assertVisible('text=Verify your new email address')
    mailFake.mails.assertQueued(EmailChangeProvision)
  })

  test('reverting to the original verified email queues no mail', async ({
    visit,
    route,
    browserContext,
  }) => {
    const user = await UserFactory.apply('verified').create()
    user.unverifiedEmail = 'pending@example.com'
    await user.save()
    await browserContext.loginAs(user)

    using mailFake = mail.fake()

    const page = await visit(route('profile.show'))
    await page.getByLabel('Email', { exact: true }).fill(user.email)
    await page.getByRole('button', { name: 'Update Profile', exact: true }).click()

    await page.assertVisible(page.getByText('Profile updated successfully', { exact: true }))
    mailFake.mails.assertNoneQueued()
  })

  test('can resend the pending verification email', async ({ visit, route, browserContext }) => {
    const user = await UserFactory.apply('verified').create()
    user.unverifiedEmail = 'pending@example.com'
    await user.save()
    await browserContext.loginAs(user)

    using mailFake = mail.fake()

    const page = await visit(route('profile.show'))
    await page.getByRole('button', { name: 'Resend link', exact: true }).click()
    await page.assertVisible(
      page.getByText('We sent you instructions to verify your email address', { exact: true })
    )

    mailFake.mails.assertQueued(EmailChangeProvision)
  })

  test('can cancel a pending email change', async ({ visit, route, browserContext }) => {
    const user = await UserFactory.apply('verified').create()
    user.unverifiedEmail = 'pending@example.com'
    await user.save()
    await browserContext.loginAs(user)

    using mailFake = mail.fake()

    const page = await visit(route('profile.show'))
    await page.getByRole('button', { name: 'Cancel change', exact: true }).click()

    await page.assertVisible(page.getByText('Profile updated successfully', { exact: true }))
    mailFake.mails.assertNoneQueued()
  })
})
```

```ts title="tests/browser/auth/change_password.spec.ts"
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'

test.group('Change Password', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('can change password and log in with new password', async ({
    visit,
    route,
    browserContext,
  }) => {
    const user = await UserFactory.apply('verified').create()
    await browserContext.loginAs(user)

    const page = await visit(route('security.show'))
    await page.getByLabel('Current Password', { exact: true }).fill('Corr3ct-Horse-Battery-Staple!')
    await page.getByLabel('New Password', { exact: true }).fill('N3w-Purple-Monkey-Dishwasher!')
    await page.getByLabel('Confirm Password', { exact: true }).fill('N3w-Purple-Monkey-Dishwasher!')
    await page.getByRole('button', { name: 'Update Password', exact: true }).click()
    await page.assertVisible(page.getByText('Password updated successfully', { exact: true }))
    await page.getByRole('button', { name: 'Logout', exact: true }).click()
    await page.assertPath(route('session.create'))

    await page.getByLabel('Email', { exact: true }).fill(user.email)
    await page.getByLabel('Password', { exact: true }).fill('N3w-Purple-Monkey-Dishwasher!')
    await page.getByRole('button', { name: 'Login', exact: true }).click()

    await page.assertPath(route('<app authenticated landing route>'))
  })

  test('sees error with wrong current password', async ({ visit, route, browserContext }) => {
    const user = await UserFactory.apply('verified').create()
    await browserContext.loginAs(user)

    const page = await visit(route('security.show'))
    await page.getByLabel('Current Password', { exact: true }).fill('wrongpassword')
    await page.getByLabel('New Password', { exact: true }).fill('N3w-Purple-Monkey-Dishwasher!')
    await page.getByLabel('Confirm Password', { exact: true }).fill('N3w-Purple-Monkey-Dishwasher!')
    await page.getByRole('button', { name: 'Update Password', exact: true }).click()

    await page.assertVisible(page.getByText('The current password is incorrect', { exact: true }))
  })
})
```

## Walkthrough

Boot the app and screenshot each step: from the signed-in navigation, open the settings area → on the Profile page, update the name → success, then change the email → the pending-email card with Resend and Cancel; open the change-email message from wherever the app delivers development mail → verify link → confirm → login; on the Security page, change the password → logout → login with the new password.
