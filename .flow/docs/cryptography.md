# Cryptography

## Contents

Read when implementing any cryptographic behavior in an AdonisJS app, especially before importing `node:crypto`, `crypto`, Web Crypto, or a third-party crypto package.

- Store or verify an authentication password
- Generate a random secret, token, or identifier
- Encrypt confidential application data that must be recovered later
- Make readable data tamper-evident or compare secrets without timing leaks
- Find a record by an encrypted field without storing its plaintext
- Rotate encryption keys without invalidating existing values
- Implement an external protocol that explicitly requires a low-level cryptographic primitive

## Recommended Defaults

- Choose the primitive by outcome before writing code:
  - Reversible and confidential — `encryption.encrypt(...)` / `encryption.decrypt(...)`.
  - Readable but tamper-evident — `encryption.getMessageVerifier().sign(...)` / `.unsign(...)`.
  - Authentication passwords — the User model's `withAuthFinder(hash)` mixin for storage and `User.verifyCredentials(...)` for verification; passwords are not encrypted.
  - Random secrets and identifiers — `string.random(size)` / `string.uuid()` from `@adonisjs/core/helpers/string`.
  - Timing-safe equality — `safeEqual(...)` from `@adonisjs/core/helpers`.
  - Equality lookup over encrypted data — `encryption.blindIndex(...)` when storing and `encryption.blindIndexes(...)` when querying.
- Use `encryption` from `@adonisjs/core/services/encryption` for application-owned encryption, decryption, protected payloads, and signed values. Read this doc before considering a lower-level crypto API.
- Keep authentication password handling on the User model. Assign a changed plain password to the configured password column and save the model; `withAuthFinder(hash)` hashes it before persistence. Use `User.verifyCredentials(uid, password)` during login.
- Use the app's configured default encryption driver. Let the service own serialization, cipher selection, IVs, authentication tags, and key derivation.
- Add a distinct `purpose` to every application token or value that crosses a trust boundary. Supply the same purpose to `decrypt` or `unsign`.
- Add `expiresIn` to temporary encrypted or signed values such as invitation, verification, reset, and exchange tokens.
- Treat `decrypt<T>(...)` and `unsign<T>(...)` as nullable. Reject `null`; it represents malformed, tampered, expired, wrong-purpose, or wrong-key input.
- Use the typed generic on decryption and unsigning to state the expected payload shape.
- Normalize values before computing a blind index and use a stable, field-specific purpose such as `contacts.email`. Store the ciphertext and blind index in separate columns.
- Query with `blindIndexes(...)`, not only `blindIndex(...)`, so lookups continue to match values indexed with an older configured key.
- Rotate keys through `config/encryption.ts`: put the new key first and retain old keys after it. New values use the first key; decryption and `blindIndexes(...)` try every configured key.
- Keep every production key in the environment or secret manager. Never commit, log, return, or derive application keys in source code.
- Enforce one-time use separately in persistent state. Encryption, purpose binding, and expiration do not make a token single-use.

## Valid Alternatives

- Use `node:crypto` only when an external protocol mandates a primitive or byte-level format the AdonisJS services do not implement, such as PKCE `S256` or a provider-specific webhook signature. Prefer the provider's official SDK; otherwise implement the specification exactly and keep the low-level crypto inside that integration boundary.
- Use the hash service directly for one-way secrets that are not authentication passwords and are not owned by an existing framework mixin.
- Use `encryption.getMessageVerifier()` when the payload may remain readable but must not be modified. Do not use it when confidentiality is required.
- Use `encryption.use('<driver>')` when an external system requires a configured algorithm or while migrating existing ciphertext. Use the default driver for application-owned values.
- Use the configured legacy driver only to decrypt and migrate AdonisJS v6 ciphertext. Re-encrypt with the current default driver.
- Use `safeTiming(...)` from `@adonisjs/core/helpers` when an entire success/failure branch needs a minimum execution time, such as preventing user enumeration.

## Avoid By Default

- Do not import `node:crypto`, `crypto`, use `globalThis.crypto.subtle`, or add `crypto-js` for application-owned password hashing, encryption, signatures, random tokens, UUIDs, or timing-safe comparison — use the framework primitive for the outcome.
- Do not choose cipher modes, generate IVs, append authentication tags, derive keys, or compose Encrypt-then-MAC by hand — use the encryption service.
- Do not encrypt authentication passwords — store them through the User model's `AuthFinder` mixin.
- Do not call `hash.make(...)` before assigning `User.password` — the `AuthFinder` save hook owns hashing and manual hashing will be hashed again.
- Do not call `hash.verify(...)` during login — use `User.verifyCredentials(...)` for timing-safe user lookup and password verification.
- Do not use a general-purpose digest such as SHA-256 for passwords — use `AuthFinder`.
- Do not use a plain hash as a signature — use the message verifier for application-owned signed values or the exact external protocol implementation.
- Do not omit purpose binding from a token merely because it expires. Expiration limits time; purpose prevents cross-context reuse.
- Do not use encryption when the payload is intended to be readable — use the message verifier.
- Do not query ciphertext directly or implement a deterministic cipher for equality lookup — store a blind index alongside randomized ciphertext.
- Do not switch drivers per feature without an interoperability or migration requirement — use the configured default.
- Do not copy encrypted or signed values into logs. They may still be usable bearer credentials.
- Do not create a service merely to wrap one call to `string.random`, `safeEqual`, a verifier, or `encryption`. Use the primitive at the controller or integration boundary unless a real domain abstraction owns reusable issuance, redemption, rotation, or persistence rules.

## Invalid Patterns

- Do not assume `decrypt` or `unsign` throws for invalid input — both return `null`; branch on it.
- Do not decrypt a purpose-bound value without its purpose or with a different purpose — the result is `null`.
- Do not invent `encryption.verifier` — obtain the verifier with `encryption.getMessageVerifier()`.
- Do not use `hash.make(...)` as an application signature or general-purpose digest — it is a one-way secret-hashing service.
- Do not add a second password `beforeSave` hashing hook to a model that uses `withAuthFinder(hash)`.
- Do not treat Base64 encoding as encryption or signing.
- Do not remove an old encryption key while values encrypted or indexed with it remain in use — those values become unreadable or unfindable.
- Do not treat a successfully decrypted token as proof it has not already been redeemed — enforce one-time use in the database.
- Do not use the legacy driver to encrypt new application values.

## Recipes

### Keep user password handling on `AuthFinder`

```ts title="app/models/user.ts"
import { UserSchema } from '#database/schema'
import hash from '@adonisjs/core/services/hash'
import { compose } from '@adonisjs/core/helpers'
import { withAuthFinder } from '@adonisjs/auth/mixins/lucid'

export default class User extends compose(UserSchema, withAuthFinder(hash)) {}
```

Assign changed plain passwords to the model and save it; the mixin hashes them before persistence. Verify login credentials with `User.verifyCredentials(uid, password)`, which returns the User or throws `E_INVALID_CREDENTIALS`.

### Create a purpose-bound, expiring token

Password-reset token issuance and verification form one reusable domain boundary, so a focused service is appropriate here. The controller remains responsible for the HTTP workflow and delegates this invariant to the service.

```ts title="app/services/password_reset_token_service.ts"
import encryption from '@adonisjs/core/services/encryption'

type PasswordResetPayload = {
  requestId: string
  userId: number
}

export default class PasswordResetTokenService {
  create(userId: number, requestId: string) {
    return encryption.encrypt(
      { requestId, userId } satisfies PasswordResetPayload,
      { expiresIn: '1h', purpose: 'password-reset' }
    )
  }

  verify(token: string): PasswordResetPayload | null {
    return encryption.decrypt<PasswordResetPayload>(token, 'password-reset')
  }
}
```

The redemption flow must reject `null` and atomically record that the token has been used.

### Sign readable state

Use the verifier when confidentiality is unnecessary. The encoded payload remains readable.

```ts title="app/controllers/oauth_redirects_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'
import encryption from '@adonisjs/core/services/encryption'
import { oauthRedirectValidator } from '#validators/oauth_redirect'

type OAuthState = {
  provider: string
  returnTo: string
}

const verifier = encryption.getMessageVerifier()

export default class OAuthRedirectsController {
  async store({ request }: HttpContext) {
    const state = await request.validateUsing(oauthRedirectValidator)

    return {
      state: verifier.sign(state satisfies OAuthState, '10m', 'oauth-state'),
    }
  }
}
```

### Generate random values without `node:crypto`

```ts title="app/controllers/recovery_codes_controller.ts"
import string from '@adonisjs/core/helpers/string'

export default class RecoveryCodesController {
  store() {
    return {
      id: string.uuid(),
      secret: string.random(32),
    }
  }
}
```

### Compare secrets without `crypto.timingSafeEqual`

```ts title="app/controllers/provider_webhooks_controller.ts"
import env from '#start/env'
import { safeEqual } from '@adonisjs/core/helpers'
import type { HttpContext } from '@adonisjs/core/http'

export default class ProviderWebhooksController {
  async store({ request, response }: HttpContext) {
    const received = request.header('x-provider-secret')

    if (!received || !safeEqual(env.get('PROVIDER_WEBHOOK_SECRET'), received)) {
      return response.unauthorized()
    }

    // Process the verified webhook payload.
  }
}
```

### Store and query a blind index

A blind index enables equality lookup but still reveals equality and frequency. It does not replace ciphertext.

```ts title="app/controllers/contacts_controller.ts"
import encryption from '@adonisjs/core/services/encryption'
import type { HttpContext } from '@adonisjs/core/http'
import Contact from '#models/contact'
import { createContactValidator, findContactValidator } from '#validators/contact'

const purpose = 'contacts.email'

export default class ContactsController {
  async store({ request }: HttpContext) {
    const { email } = await request.validateUsing(createContactValidator)
    const normalized = email.trim().toLowerCase()

    return Contact.create({
      emailEncrypted: encryption.encrypt(normalized, { purpose }),
      emailBlindIndex: encryption.blindIndex(normalized, purpose),
    })
  }

  async index({ request }: HttpContext) {
    const { email } = await request.validateUsing(findContactValidator)
    const normalized = email.trim().toLowerCase()
    const indexes = encryption.blindIndexes(normalized, purpose)

    return Contact.query().whereIn('emailBlindIndex', indexes).first()
  }
}
```

### Rotate keys without invalidating existing values

```ts title="config/encryption.ts"
import env from '#start/env'
import { defineConfig, drivers } from '@adonisjs/core/encryption'

export default defineConfig({
  default: 'app',
  list: {
    app: drivers.chacha20({
      id: 'app',
      keys: [
        env.get('APP_KEY'), // Encrypt new values
        env.get('OLD_APP_KEY'), // Decrypt old values during rotation
      ],
    }),
  },
})
```

The first key encrypts new values. Keep each old key until all dependent ciphertext and blind indexes have expired or been migrated.
