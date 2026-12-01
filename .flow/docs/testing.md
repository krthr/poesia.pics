# Testing: Inertia Vue

## Contents

Read when authoring or editing tests for an AdonisJS Inertia Vue app.

- Bootstrapping the Japa test runner (plugins, hooks, suites)
- Writing browser tests with `visit(route(...))` and Playwright locators
- Authenticating users via `browserContext.loginAs`
- Driving forms and interactions with `getByLabel` / `getByRole`
- Asserting on rendered DOM with `page.assert*`
- Asserting on thrown errors and rejected promises
- Parameterizing a test across many rows with datasets
- Lifecycle hooks: per-test vs per-group, cleanup-from-setup
- Filtering, tagging, skipping, pinning, retrying tests
- Testing Ace commands (logger output, tables, prompts)
- Async patterns beyond `async/await` (event-driven, callbacks)
- Pre-populating cookies and session state
- Resetting database state between tests
- Organizing test setup with factories and scenario helpers
- Faking mail, events, hash, drive, and own services via container swap
- Reusable test resources via `test.macro` and `getActiveTest`
- Working with the file-system plugin for file I/O tests
- Asserting on TypeScript types when type-safety is critical

## Recommended Defaults

- App boots once per `node ace test`; tests run sequentially in one long-lived process driving a real HTTP server. No parallel execution, no fresh container per test — mirrors production.
- Tests must be order-independent and restore any mutated state before exit. `using` (fakes) and `swap` (container) handle restoration automatically; anything else must be cleaned up by the test.
- Run tests with `node ace test` — never the Japa CLI directly.
- Filter by suite with `node ace test <suite>` (typically `browser`).
- Filter by file or folder with `--files="users/register"` — matches by suffix, so a folder name narrows scope without a glob.
- Filter by title with `--tests="<exact title>"` or by group with `--groups="<exact title>"`. Both require an exact match.
- Filter by tag with `--tags="@tag"`. Negate with `--tags="~@slow"`. Require every tag with `--tags="@a,@b" --match-all`.
- Re-run only the last failed tests with `--failed`.
- Stop on the first failure with `--bail`.
- Re-run on file change with `--watch`.
- If the test process does not exit after the suite finishes, an open handle (timer, socket, listener) survived the run. Pass `--force-exit` (`node ace test --force-exit`) so CI does not stall, then find and close the handle.
- Browser-only flags: `--browser=<chromium|firefox|webkit>`, `--headed`, `--devtools`, `--slow=<ms>`, `--trace=<onError|onTest>`. Traces land in `browsers/`; replay with `npx playwright show-trace browsers/<file>.zip`.
- Suites live in `adonisrc.ts` under `tests.suites`. Starter kit pre-configures `unit` and `browser`. Add new suites there.
- Override env vars per test run in `.env.test`. Loaded automatically. Set `SESSION_DRIVER=memory` so `browserContext.loginAs` and `setSession` work without external storage.
- Always run tests against a separate, dedicated test database, never the development DB — override `DB_*` in `.env.test`. The suite migrates and truncates this database every run; pointed at the development DB it destroys real data.
- Bootstrap plugins are pre-wired in `tests/bootstrap.ts` by the starter kit: `assert()`, `pluginAdonisJS(app)`, `browserClient({ runInSuites: ['browser'] })`, `sessionBrowserClient(app)`, `authBrowserClient(app)`. The `configureSuite` hook starts the HTTP server before browser/functional/e2e suites.
- Run migrations once in `runnerHooks.setup` via `() => testUtils.db().migrate()`. Add `() => testUtils.db().seed()` only when seed data is required.
- Reset DB between tests via `group.each.setup(() => testUtils.db().truncate())`. Apply at group scope, not file scope.
- Pick hook scope by how often the side effect must repeat:
  - `group.each.setup(fn)` / `group.each.teardown(fn)` run before/after every test in the group. Use for per-test resets (DB truncate, container restore).
  - `group.setup(fn)` / `group.teardown(fn)` run once per group. Use for expensive group-wide prep every test reuses (seed reference data, start a long-lived sidecar).
- Return a cleanup function from `setup` instead of writing a separate `teardown` — Japa pairs the cleanup with its own setup, so a failed earlier setup never runs an orphaned teardown.
- Skip a test with `.skip(condition, 'reason?')`. Pass a boolean for static skips and a `() => boolPromise` callback for runtime checks (service ping, env probe).
- Tag tests with `.tags(['@slow'])` so `--tags="@slow"` and `--tags="~@slow"` can include or exclude them.
- Mark a known-failing regression with `.fails('reason')` — Japa fails the test if it stops throwing, so the bug ticket auto-closes when the fix lands.
- Retry a flaky external-dependent test with `.retry(n)`. Use only when the flake is in the dependency, not the code under test.
- Pin tests with `.pin()` during local debug — Japa runs only pinned tests when any exist. List them with `node ace test --list-pinned`.
- Disable the per-test timeout for a single long-running case with `.disableTimeout()`. Extend it mid-run with `ctx.test.resetTimeout(ms)`.
- Register the `dbAssertions(app)` plugin from `@adonisjs/lucid/plugins/db` in `tests/bootstrap.ts` to expose `db` on the test context for row-level assertions.
- Destructure `db` from the test context to assert against table rows by column-value pairs: `db.assertHas(table, data, count?)`, `db.assertMissing(table, data)`, `db.assertCount(table, n)`, `db.assertEmpty(table)`.
- Assert against a row by model primary key with `db.assertModelExists(instance)` / `db.assertModelMissing(instance)`. Scope any of the above to a non-default connection with `db.connection(name).assertHas(...)`.
- Visit pages by composing `visit(route(routeName, params?))`. The `route` helper is typed via the AdonisJS routes registry. `visit` itself is not typed — always wrap with `route(...)`.
- Authenticate before the first `visit` with `await browserContext.loginAs(user)`. User must exist in the DB. Session persists across every `visit` in the test.
- Locate elements via Playwright's user-facing selectors in this order of preference: `page.getByRole(role, { name, exact: true })`, `page.getByLabel(text, { exact: true })`, `page.getByText(text, { exact: true })`, `page.getByPlaceholder(text, { exact: true })`, `page.getByTestId(id)`. Fall back to CSS / text engine selectors (`'text=...'`, `'.class'`, `'#id'`) only when user-facing selectors do not fit.
- Always pass `exact` to text-based locators. Playwright otherwise matches a case-insensitive substring, so `'Sign in'` also matches `'Sign in with a passkey'`. Use `exact: false` only for an intended partial match.
- Drive forms by chaining `await page.getByLabel('<label>', { exact: true }).fill('<value>')` then `await page.getByRole('button', { name: '<button text>', exact: true }).click()`. Interact with what the user sees.
- Assert on rendered output and navigation with `page.assert*` methods (all async, await each):
  - DOM presence: `assertExists(selectorOrLocator)`, `assertNotExists(selectorOrLocator)`, `assertElementsCount(selector, n)`, `assertVisible(selectorOrLocator)`, `assertNotVisible(selectorOrLocator)`.
  - Text: `assertText(selector, exactText)`, `assertTextContains(selector, substring)`.
  - Title: `assertTitle(exactTitle)`, `assertTitleContains(substring)`.
  - URL: `assertUrl(fullUrl)`, `assertUrlContains(substring)`, `assertUrlMatches(regex)`.
  - Path: `assertPath(pathname)`, `assertPathContains(substring)`, `assertPathMatches(regex)`.
  - Query string: `assertQueryString({ key: value })`.
  - Cookies: `assertCookie(name, value?)`, `assertCookieMissing(name)`.
  - For "page rendered some text", prefer `page.assertVisible(page.getByText('<copy>', { exact: true }))` over a loose `page.assertVisible('text=<copy>')` — a substring `text=` can match more than one node (an `aria-live` mirror, repeated copy) and fails Playwright strict mode.
- Assert Inertia validation errors via the rendered DOM, not session/flash storage. Errors are flashed and rendered by the page — locate the printed text (`page.assertVisible(page.getByText('The email field is required', { exact: true }))`).
- Assert thrown errors with `assert.throws` (sync) and `assert.rejects` (async). For a test whose entire purpose is verifying the throw, chain `.throws('msg' | /regex/)` on the test builder instead of try/catch.
- Parameterize a test across rows with `test('...').with([...]).run((ctx, row) => {...})`. Use the chained `.with(dataset).run(fn)` form so TypeScript infers the row type. Reference fields in the title with `{field}`, `{$self}`, `{$i}`.
- Test Ace commands via `ace.create(CommandClass, args)` + `command.exec()` + `command.assert*`. Switch `ace.ui` into raw mode in a group hook so logger/table output is captured.
- Pre-populate browser context state when tests need to start mid-flow:
  - `await browserContext.setCookie(name, value)` / `setEncryptedCookie(name, value)` / `setPlainCookie(name, value)` — match the cookie type the app reads.
  - `await browserContext.setSession({ key: value })` — populate session keys before the first visit.
- Declare fakes **inside the test body** with `using` so assertion methods stay in scope. Fakes auto-restore at scope exit.
  - `using fake = mail.fake()` exposes two assertion surfaces:
    - `fake.mails.*` for emails sent via a `BaseMail` class — `fake.mails.assertSent(MailClass, finder?)` / `assertNotSent` / `assertSentCount(MailClass, n)` / `assertNoneSent` / `assertQueued` / `assertNotQueued` / `assertQueuedCount` / `assertNoneQueued`. The optional `finder` is a callback receiving the mail instance.
    - `fake.messages.*` for emails sent via a `mail.send((message) => {...})` callback — `fake.messages.assertSent({ to, from, subject, attachments })` / `assertNotSent` / `assertSentCount` / `assertNoneSent` and matching `Queued` variants. Pass a search-options object or a callback receiving the `Message`.
  - `using fakeEmitter = emitter.fake()` then `fakeEmitter.assertEmitted(event)` / `assertNotEmitted` / `assertEmittedCount(event, n)` / `assertNoneEmitted`.
  - `using hashFake = hash.fake()` (precede with `// @ts-ignore` because `using` requires the binding to be referenced and an unused-variable lint or TS check will flag it) skips slow bcrypt/argon2 when creating users in bulk. No assertion methods. Stores plain text — never use when hashing is what the test verifies.
  - `using fakeDisk = drive.fake('<diskName>')` then `fakeDisk.assertExists(key)` / `fakeDisk.assertMissing(key)`. Files land in `./tmp/drive-fakes` and are cleaned on restore.
- Swap own injected services with `swap(Binding, fakeInstance)` from the test context — auto-restored at test end. Pass `swap(Binding, () => new Fake())` when each resolution needs a fresh instance.
- Define Lucid factories under `database/factories/`. Use `UserFactory.create()`, `UserFactory.createMany(n)`, `UserFactory.merge({...}).create()`, `UserFactory.apply('<state>').create()` to build test data.
- Group setup that describes a meaningful situation into a scenario helper under `tests/helpers/`, grouped by domain:
  - Name the situation the helper guarantees (`setupSubscribedOrganization()`), not the records it creates (`setupUserAndOrganizationAndSubscription()`).
  - Extract for meaning. A helper can serve one test and use one factory.
  - Guarantee what the name promises. Keep related dates and records consistent.
  - Before writing setup, look for an existing helper for that situation and use it.
  - Build on factories and smaller helpers.
  - Accept one options object for values the test chooses and existing records it reuses. Create missing dependencies and return named records the caller needs.
  - Keep different situations distinct: an expired subscription is `setupExpiredSubscription()`, not an option on `setupSubscribedOrganization()`.
  - Keep simple setup simple: call `UserFactory.create()` directly, not a `createUser()` helper that only forwards it.
- Put shared test helpers in `tests/helpers.ts` (or grouped under `tests/helpers/`). Import from there. Never declare helpers at the top of a test file.

## Valid Alternatives

- Use `group.each.setup(() => testUtils.db().wrapInGlobalTransaction())` when truncation is too slow or when each test must be fully isolated inside a transaction. Rolls back instead of deleting. Not safe when the test shells out to a subprocess that must see committed state, or when the test simulates multiple concurrent transactions — fall back to `truncate()`.
- Use `useFake(Binding, fakeInstance)` from `@japa/plugin-adonisjs/helpers` when extracting swap logic into a reusable test helper outside the test callback. Same lifecycle as `swap`.
- Call `app.container.swap(Binding, factory)` + `cleanup(() => app.container.restore(Binding))` only when a swap must be set in a group hook or restored before the test ends. Otherwise prefer `swap`.
- Add the `fileSystem()` plugin from `@japa/file-system` when tests read or write files. Test context exposes `fs` for `fs.create(path, contents)`, `fs.contents(path)`, `fs.cleanup()` and assertions like `assert.fileExists(path)`, `assert.fileContains(path, substring)`. Files auto-clean per test.
- Add the `expectTypeOf()` plugin from `@japa/expect-type` only when an API surface (typed registry, generic helper, framework type) is mission-critical and a regression would silently break consumers. Rare.
- Use `freezeTime(date)` or `timeTravel('<n> days')` from `@japa/runner` for time-dependent flows (token expiry, subscription windows). Both auto-restore. Affect `Date` only, not timers.
- Use `await browserContext.getCookie(name)` / `getPlainCookie(name)` / `getEncryptedCookie(name)` to inspect cookies the app wrote during the test.
- Wrap a reusable create-resource-with-cleanup pattern in `test.macro(...)` when several tests share the same setup→cleanup pair and need to pass arguments. Plain helpers stay fine when no cleanup is needed.
- For an argument-less helper that still needs per-test cleanup, call `getActiveTest()` inside the helper and register `test.cleanup(...)`. Same effect as `test.macro` but reads as a normal function call.
- Use the `(ctx, done) => {...}` signature with `.waitForDone()` when the code under test fires a Node event or invokes a callback. Otherwise promisify with `node:util.promisify`, `node:timers/promises.setTimeout`, `p-event`, or `get-stream` and stay on `async/await`.

## Avoid By Default

- Do not call `page.goto(url)` directly — `visit(route(routeName, params?))` keeps tests in sync with route changes.
- Do not assert on Inertia validation errors via session/flash storage — assert on the rendered DOM with a user-facing locator (`page.assertVisible(page.getByText('...', { exact: true }))`).
- Do not import or use Playwright's `expect` — it is not configured in this stack. Use `page.assert*` for DOM/URL assertions and `assert.*` from `@japa/assert` for plain values.
- Do not place fakes in `group.each.setup` / `teardown` — the fake's assertion methods are needed inside the test body. Declare the fake there with `using`.
- Do not call `mail.restore()` / `emitter.restore()` / `hash.restore()` / `drive.restore()` manually — the `using` keyword handles it.
- Do not register Sinon, Jest mocks, or other generic mocking libraries — built-in fakes plus `swap` cover the supported path.
- Do not pick locators by deep CSS paths or auto-generated class names — prefer `getByRole` / `getByLabel` / `getByText` / `getByTestId`. Tests should mirror how a user identifies the element, not how the framework rendered it.

## Invalid Patterns

- Do not assume parallel-runner isolation — tests run sequentially. Use `swap` / `using` to scope state changes.
- Do not assume a fresh container per test — bindings persist across tests in a run. Use `swap(Binding, fake)` so the binding restores at test end.
- Do not rely on rows created by another test — the group truncates the database between tests. Use `UserFactory.create()` or a scenario helper inside each test to create the rows it needs.
- Do not mutate container singletons, module-scope variables, or framework services without restoring at scope exit — the next test sees the leak.
- Do not assert on Vue component instances, props, or composables. Use `page.assert*` with a user-facing locator on the rendered DOM.
- Do not insert hard-coded sleeps or fixed timeouts (`page.waitForTimeout`, `setTimeout`) to wait for a render or navigation — they are flaky when short and slow when long. Drive the next step by asserting the expected end state with `page.assert*`.
- Do not call `visit(routeName)` with the route name as a string — `visit` takes a URL; compose with `route(routeName)`.
- Do not run `await browserContext.loginAs(user)` after the first `visit` and expect the visited page to be authenticated — login before the first visit.
- Do not declare a fake in one test and assert in another — fakes are scoped to the test that opens them via `using` and auto-restore at scope exit.
- Do not subscribe to a Node event or pass a callback inside a plain `async` test without `.waitForDone()` — the test resolves before the listener fires and the assertion is silently skipped. Either await a promise, or use the `(ctx, done) => {...}` + `.waitForDone()` form.
- Do not hand-roll a `for` loop to run the same test against many inputs — use `.with(rows).run(fn)` so Japa reports each row as its own pass/fail.
- Do not assert how a page looks, such as a computed style through `page.evaluate()` or a size and position through `locator.boundingBox()`. A test cannot judge the look. The person checks it.

## Recipes

### Group-level DB truncate

```ts title="tests/browser/posts/index.spec.ts"
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'

test.group('Posts index', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('renders posts', async ({ visit, route }) => {
    // ...
  })
})
```

### Register the DB assertions plugin

```ts title="tests/bootstrap.ts"
import app from '@adonisjs/core/services/app'
import type { Config } from '@japa/runner/types'
import { dbAssertions } from '@adonisjs/lucid/plugins/db'

export const plugins: Config['plugins'] = [
  // ...other plugins
  dbAssertions(app),
]
```

### Assert DB rows after a browser interaction

```ts title="tests/browser/users/destroy.spec.ts"
import { test } from '@japa/runner'
import { UserFactory } from '#database/factories/user_factory'

test('destroys the user', async ({ visit, route, db }) => {
  const user = await UserFactory.create()

  const page = await visit(route('users.show', { id: user.id }))
  await page.getByRole('button', { name: 'Delete account', exact: true }).click()
  await page.assertPath(route('login'))

  await db.assertModelMissing(user)
})
```

### Visit a page and assert rendered content

```ts title="tests/browser/posts/index.spec.ts"
import { test } from '@japa/runner'
import { UserFactory } from '#database/factories/user_factory'
import { PostFactory } from '#database/factories/post_factory'

test('renders posts', async ({ visit, route }) => {
  const user = await UserFactory.create()
  await PostFactory.merge({ userId: user.id, title: 'My first post' }).create()

  const page = await visit(route('posts.index'))

  await page.assertVisible(page.getByText('My first post', { exact: true }))
  await page.assertElementsCount('[data-testid="post-card"]', 1)
})
```

### Authenticated visit

```ts title="tests/browser/posts/create.spec.ts"
import { test } from '@japa/runner'
import { UserFactory } from '#database/factories/user_factory'

test('renders the create form for an authenticated user', async ({
  visit,
  route,
  browserContext,
}) => {
  const user = await UserFactory.create()
  await browserContext.loginAs(user)

  const page = await visit(route('posts.create'))

  await page.assertPath(route('posts.create'))
  await page.assertVisible(page.getByRole('heading', { name: 'New post', exact: true }))
})
```

### Drive a form and assert navigation

```ts title="tests/browser/auth/signup.spec.ts"
import { test } from '@japa/runner'

test('signs up and lands on email verification', async ({ visit, route }) => {
  const page = await visit(route('new_account.create'))
  await page.getByLabel('Full name', { exact: true }).fill('John Doe')
  await page.getByLabel('Email', { exact: true }).fill('john@example.com')
  await page.getByLabel('Password', { exact: true }).fill('secret1234')
  await page.getByLabel('Confirm password', { exact: true }).fill('secret1234')
  await page.getByRole('button', { name: 'Sign up', exact: true }).click()

  await page.assertPath(route('email_verifications.create'))
})
```

### Inertia validation error rendered in the DOM

```ts title="tests/browser/auth/signup.spec.ts"
import { test } from '@japa/runner'
import { UserFactory } from '#database/factories/user_factory'

test('shows email-taken error', async ({ visit, route }) => {
  const existing = await UserFactory.apply('verified').create()

  const page = await visit(route('new_account.create'))
  await page.getByLabel('Full name', { exact: true }).fill('Another User')
  await page.getByLabel('Email', { exact: true }).fill(existing.email)
  await page.getByLabel('Password', { exact: true }).fill('secret1234')
  await page.getByLabel('Confirm password', { exact: true }).fill('secret1234')
  await page.getByRole('button', { name: 'Sign up', exact: true }).click()

  await page.assertVisible(page.getByText('The email has already been taken', { exact: true }))
})
```

### Pre-populate session before visit

```ts title="tests/browser/onboarding.spec.ts"
import { test } from '@japa/runner'

test('resumes onboarding from step 3', async ({ visit, route, browserContext }) => {
  await browserContext.setSession({
    onboarding: { currentStep: 3, completedSteps: [1, 2] },
  })

  const page = await visit(route('onboarding'))
  await page.assertVisible(page.getByText('Step 3', { exact: true }))
})
```

### Mail fake — class-based send

Use `fake.mails.*` when the controller sends a mail by passing a `BaseMail` subclass to `mail.send(new MailClass(...))` or `mail.sendLater(new MailClass(...))`.

```ts title="tests/browser/auth/signup.spec.ts"
import { test } from '@japa/runner'
import mail from '@adonisjs/mail/services/main'
import VerifyEmailNotification from '#mails/verify_email'

test('queues verification email on signup', async ({ visit, route }) => {
  using fake = mail.fake()

  const page = await visit(route('new_account.create'))
  await page.getByLabel('Full name', { exact: true }).fill('Jane Doe')
  await page.getByLabel('Email', { exact: true }).fill('jane@example.com')
  await page.getByLabel('Password', { exact: true }).fill('secret1234')
  await page.getByLabel('Confirm password', { exact: true }).fill('secret1234')
  await page.getByRole('button', { name: 'Sign up', exact: true }).click()

  fake.mails.assertQueued(VerifyEmailNotification, (mail) => {
    return mail.message.hasTo('jane@example.com')
  })
})
```

### Mail fake — callback-based send

Use `fake.messages.*` when the controller sends a mail via `mail.send((message) => { message.to(...).subject(...) })`. Pass a search-options object (`to`, `from`, `subject`, `attachments`) or a callback receiving the `Message`.

```ts title="tests/browser/auth/reset.spec.ts"
import { test } from '@japa/runner'
import mail from '@adonisjs/mail/services/main'

test('emails a password-reset link', async ({ visit, route }) => {
  using fake = mail.fake()

  const page = await visit(route('password.forgot'))
  await page.getByLabel('Email', { exact: true }).fill('jane@example.com')
  await page.getByRole('button', { name: 'Send reset link', exact: true }).click()

  fake.messages.assertSent({
    to: 'jane@example.com',
    subject: 'Reset your password',
  })
})
```

### Emitter fake

```ts title="tests/browser/users/register.spec.ts"
import { test } from '@japa/runner'
import emitter from '@adonisjs/core/services/emitter'
import { events } from '#generated/events'

test('emits registration event', async ({ visit, route }) => {
  using fakeEmitter = emitter.fake()

  const page = await visit(route('new_account.create'))
  await page.getByLabel('Full name', { exact: true }).fill('Jane Doe')
  await page.getByLabel('Email', { exact: true }).fill('jane@example.com')
  await page.getByLabel('Password', { exact: true }).fill('secret1234')
  await page.getByLabel('Confirm password', { exact: true }).fill('secret1234')
  await page.getByRole('button', { name: 'Sign up', exact: true }).click()

  fakeEmitter.assertEmitted(events.UserRegistered)
})
```

### Hash fake during bulk user creation

Wrap setup in `hash.fake()` when the test needs many users and hashing is not what is being verified. Skips bcrypt/argon2 per factory call.

```ts title="tests/browser/users/list.spec.ts"
import { test } from '@japa/runner'
import { UserFactory } from '#database/factories/user_factory'
import hash from '@adonisjs/core/services/hash'

test('paginates users', async ({ visit, route }) => {
  // @ts-ignore
  using hashFake = hash.fake()
  await UserFactory.createMany(50)

  const page = await visit(route('users.index'))
  await page.assertElementsCount('[data-testid="user-row"]', 25)
})
```

### Container swap for an injected service

```ts title="app/services/fake_payment_gateway.ts"
import PaymentGateway from './payment_gateway.js'

export default class FakePaymentGateway extends PaymentGateway {
  charges: Array<{ amount: number; token: string }> = []

  async charge(amount: number, token: string) {
    this.charges.push({ amount, token })
    return { id: 'fake_charge_123', status: 'succeeded' as const }
  }

  assertCharged(amount: number) {
    if (!this.charges.find((c) => c.amount === amount)) {
      throw new Error(`Expected charge of ${amount} but none found`)
    }
  }
}
```

```ts title="tests/browser/checkout.spec.ts"
import { test } from '@japa/runner'
import { UserFactory } from '#database/factories/user_factory'
import PaymentGateway from '#services/payment_gateway'
import FakePaymentGateway from '#services/fake_payment_gateway'

test('charges the customer on checkout', async ({ visit, route, browserContext, swap }) => {
  const user = await UserFactory.create()
  await browserContext.loginAs(user)

  const fakePayment = swap(PaymentGateway, new FakePaymentGateway())

  const page = await visit(route('checkout.create'))
  await page.getByLabel('Card number', { exact: true }).fill('4242424242424242')
  await page.getByRole('button', { name: 'Pay', exact: true }).click()

  await page.assertPath(route('checkout.success'))
  fakePayment.assertCharged(9999)
})
```

### File-system plugin

```ts title="tests/bootstrap.ts"
import { fileSystem } from '@japa/file-system'
import type { Config } from '@japa/runner/types'

export const plugins: Config['plugins'] = [
  // ... existing plugins
  fileSystem(),
]
```

```ts title="tests/browser/imports/process.spec.ts"
import { test } from '@japa/runner'
import { UserFactory } from '#database/factories/user_factory'

test('processes an uploaded csv', async ({ visit, route, fs, browserContext, assert }) => {
  const user = await UserFactory.create()
  await browserContext.loginAs(user)

  await fs.create('orders.csv', 'id,total\n1,99\n2,199')

  const page = await visit(route('imports.create'))
  await page.getByLabel('File', { exact: true }).setInputFiles(fs.basePath + '/orders.csv')
  await page.getByRole('button', { name: 'Import', exact: true }).click()

  await page.assertVisible(page.getByText('Imported 2 orders', { exact: true }))
  await assert.fileExists('processed/orders.csv')
})
```

### Parameterized test with a dataset

```ts title="tests/browser/auth/signup.spec.ts"
import { test } from '@japa/runner'

test('shows "{error}" for an invalid password')
  .with([
    { password: 'short', error: 'The password field must have at least 8 characters' },
    { password: 'a'.repeat(33), error: 'The password field must not be greater than 32 characters' },
  ])
  .run(async ({ visit, route }, { password, error }) => {
    const page = await visit(route('new_account.create'))
    await page.getByLabel('Full name', { exact: true }).fill('Jane Doe')
    await page.getByLabel('Email', { exact: true }).fill('jane@example.com')
    await page.getByLabel('Password', { exact: true }).fill(password)
    await page.getByLabel('Confirm password', { exact: true }).fill(password)
    await page.getByRole('button', { name: 'Sign up', exact: true }).click()

    await page.assertVisible(page.getByText(error, { exact: true }))
  })
```

### Assert a thrown exception

```ts title="tests/functional/users/store.spec.ts"
import { test } from '@japa/runner'
import { UserFactory } from '#database/factories/user_factory'
import vine from '@vinejs/vine'

test('rejects a duplicate email')
  .with([{ email: 'jane@example.com' }])
  .run(async ({ assert }, { email }) => {
    await UserFactory.merge({ email }).create()

    await assert.rejects(
      () => UserFactory.merge({ email }).create(),
      /UNIQUE constraint failed/
    )
  })

test('throws when email is malformed', async () => {
  const validator = vine.create({ email: vine.string().email() })
  await validator.validate({ email: 'not-an-email' })
}).throws('Validation failure')
```

### Ace command test

Switch to raw mode in `group.each.setup` so logger output, tables, and prompts are captured in memory. Trap prompts before `exec()`.

```ts title="tests/unit/commands/seed_demo.spec.ts"
import { test } from '@japa/runner'
import ace from '@adonisjs/core/services/ace'
import SeedDemo from '#commands/seed_demo'

test.group('Commands seed:demo', (group) => {
  group.each.setup(() => {
    ace.ui.switchMode('raw')
    return () => ace.ui.switchMode('normal')
  })

  test('seeds the demo workspace when confirmed', async () => {
    const command = await ace.create(SeedDemo, ['--workspace=demo'])
    command.prompt.trap('Drop existing rows?').accept()

    await command.exec()

    command.assertSucceeded()
    command.assertLog('[ blue(info) ] Seeded 12 rows')
  })

  test('exits with code 1 when the workspace is missing', async () => {
    const command = await ace.create(SeedDemo, ['--workspace=ghost'])
    await command.exec()

    command.assertFailed()
    command.assertExitCode(1)
  })
})
```

### Group-once setup with a cleanup function

Use `group.setup` when the prep is expensive and every test in the group can share the result. Return the cleanup function instead of a separate `teardown` so a failed setup never runs an orphaned teardown.

```ts title="tests/browser/billing/invoices.spec.ts"
import { test } from '@japa/runner'
import { startStripeMock, stopStripeMock } from '#tests/helpers/stripe_mock'

test.group('Invoices', (group) => {
  group.setup(async () => {
    const mock = await startStripeMock()
    return () => stopStripeMock(mock)
  })

  test('renders the invoice list', async ({ visit, route }) => {
    // every test in this group shares the same stripe mock
  })
})
```

### Event-driven test with `.waitForDone()`

Use the `(ctx, done)` signature when the code under test fires a Node event or invokes a callback and there is no promise to await. Call `done(error)` to fail the test from inside the listener.

```ts title="tests/unit/redis/connection.spec.ts"
import { test } from '@japa/runner'
import { Redis } from 'ioredis'

test('emits ready when the connection opens', (_, done) => {
  const redis = new Redis()
  redis.on('ready', () => done())
  redis.on('error', (error) => done(error))
}).waitForDone()
```

### Reusable resource via `test.macro` and `getActiveTest`

Use `test.macro` for create-with-cleanup helpers that take arguments. Use `getActiveTest` + `test.cleanup` for argument-less helpers that read as plain function calls.

```ts title="tests/helpers/queue.ts"
import { test, getActiveTest } from '@japa/runner'
import { startTestQueue, stopTestQueue } from '#services/queue_test_harness'

export const useTempFile = test.macro(async (t, name: string, contents: string) => {
  const fs = await import('node:fs/promises')
  const path = `./tmp/${name}`
  await fs.writeFile(path, contents)
  t.cleanup(() => fs.rm(path))
  return path
})

export async function useTestQueue() {
  const test = getActiveTest()
  if (!test) throw new Error('useTestQueue must be called inside a test')
  const queue = await startTestQueue()
  test.cleanup(() => stopTestQueue(queue))
  return queue
}
```

```ts title="tests/browser/jobs/dispatch.spec.ts"
import { test } from '@japa/runner'
import { useTempFile, useTestQueue } from '#tests/helpers/queue'

test('queues a job when an import file lands', async ({ visit, route, assert }) => {
  const queue = await useTestQueue()
  const path = await useTempFile('import-1.csv', 'id,total\n1,99\n')

  const page = await visit(route('imports.create'))
  await page.getByLabel('File path', { exact: true }).fill(path)
  await page.getByRole('button', { name: 'Import', exact: true }).click()

  await page.assertVisible(page.getByText('Import queued', { exact: true }))
  assert.equal(queue.size, 1)
})
```

### Type-level assertion (rare)

Use when the input or output of a public helper must stay locked to a specific shape and a runtime test cannot catch silent regressions.

```ts title="tests/unit/helpers/build_query.spec.ts"
import { test } from '@japa/runner'
import { expectTypeOf } from '@japa/expect-type'
import { buildQuery } from '#helpers/build_query'

test('buildQuery rejects unknown filter keys and returns a typed result', () => {
  expectTypeOf(buildQuery)
    .parameter(0)
    .toEqualTypeOf<{ status?: 'draft' | 'published'; authorId?: number }>()

  expectTypeOf(buildQuery({ status: 'draft' }))
    .toEqualTypeOf<{ where: Array<[string, unknown]>; limit: number }>()
})
```
