# Transactions

## Contents

Read when multiple database operations must succeed or fail together.

- Make several database writes succeed or fail as one operation
- Ensure every query in a workflow uses the same transaction
- Isolate a nested unit of work with a savepoint
- Send mail, events, or other side effects only after commit
- Prevent concurrent writers from changing the same rows
- Coordinate work that spans more than one database connection

## Recommended Defaults

- Default to the managed form `db.transaction(async (trx) => ...)`. Returns the callback's resolved value; rethrows the original error on rollback.
- Build every query, insert, update, delete, raw call, and model write off `trx`, never `db`. Queries issued through `db` inside the callback run outside the transaction and commit immediately.
- Pass `{ client: trx }` to model queries and finders (`Model.query({ client: trx })`, `Model.find(id, { client: trx })`, `findOrFail`, `findBy`) so reads see the transaction's uncommitted writes. Same option on DB queries: `db.query({ client: trx }).from(...)`.
- Rely on finder auto-attachment: a model loaded through `{ client: trx }` has `$trx` set, so subsequent writes stay in the transaction without a second call.
- Rely on relationship inheritance: `instance.related('rel').create(...)` / `save(...)` / `attach(...)` on a `$trx`-bound instance inherits the transaction automatically.
- Call `instance.useTransaction(trx)` for models constructed in code (not loaded from a trx-bound query) before the first save.
- Keep the connection's default isolation level. Set `isolationLevel: 'serializable'` only when the transaction writes based on rows it read and no existing row can be locked with `.forUpdate()` (for example, insert a booking only when no overlapping booking exists). Per-engine quirks:
  - `'read uncommitted'` — PostgreSQL silently promotes to `read committed`.
  - `'read committed'` — PostgreSQL default.
  - `'snapshot'` — MSSQL only; requires `ALLOW_SNAPSHOT_ISOLATION ON`.
  - `'repeatable read'` — MySQL default; on PostgreSQL raises serialization failures the caller must retry.
  - `'serializable'` — strictest; on PostgreSQL uses SSI and raises serialization failures under contention.
  - SQLite ignores `isolationLevel` (file-level locking).
- On PostgreSQL `repeatable read` or `serializable`, catch serialization-failure errors and retry the whole transaction.
- Scope to a non-default connection with `db.connection(name).transaction(cb, options?)`. Use `Model.transaction(cb, options?)` when the operation is scoped to one model with `static connection` set.
- Register post-commit side effects (cache invalidation, job dispatch, webhook, mail) via `trx.after('commit', cb)` so a rollback never produces orphan side effects.
- Wrap each `after('commit', ...)` hook body in try/catch. Lucid swallows errors thrown inside the hook.
- Expect `after` hooks to run sequentially in registration order.
- Register post-rollback handlers via `trx.after('rollback', cb)`.
- Issue row locks (`.forUpdate()`, `.forShare()`, `.skipLocked()`, `.noWait()`) through `trx`. Without a surrounding transaction the lock releases when the query resolves.

## Valid Alternatives

- Use the manual form (`const trx = await db.transaction(); ... trx.commit() / trx.rollback()`) when the transaction's lifetime spans multiple function boundaries or needs control flow the callback shape cannot express.
- Use a savepoint (`trx.transaction(async (savepoint) => ...)`) when part of a larger unit must roll back without aborting it. Rolling back the savepoint leaves the outer transaction intact.

## Avoid By Default

- Do not open a manual transaction (`const trx = await db.transaction()`) without a reason from Valid Alternatives. Use the managed form `db.transaction(async (trx) => ...)`.
- Do not set `isolationLevel: 'serializable'` by default — it raises serialization failures under contention. Use the default level and lock the rows you read with `.forUpdate()` on `trx`.
- Do not fire side effects (mail, queue, cache, webhook) inline inside the callback. Use `trx.after('commit', cb)`.
- Do not call `instance.useTransaction(trx)` on an instance loaded through `{ client: trx }` — auto-attachment already set `$trx`. Use the instance as loaded.
- Do not reuse a transaction client after commit or rollback — client is inert. Use a new `db.transaction(async (trx) => ...)` for later work.
- Do not perform time-consuming work (outbound HTTP, file uploads, third-party API calls, long computations) inside the callback — long transactions hold pool slots and row locks. Move slow work outside, or to `trx.after('commit', cb)`. Flag this risk to the user when scoping work into a transaction.

## Invalid Patterns

- Do not omit `commit` or `rollback` on a manual transaction — connection stays held until the pool forcibly reclaims it. Use `try { ...; await trx.commit() } catch (error) { await trx.rollback(); throw error }`.
- Do not write `await db.from('users')` inside a transaction callback — it runs outside the transaction and commits immediately. Use `await trx.from('users')`.
- Do not rely on errors thrown in `trx.after(...)` hooks reaching the caller — Lucid swallows them. Use try/catch inside the hook and log with `logger.error`.
- Do not call `trx.commit()` twice, or `commit` after `rollback` (or vice versa) — both throw.
- Do not hold a reference to `instance.$trx` after the transaction settles — resets to `undefined`. Use the callback's `trx` only while the transaction is open.

## Recipes

### Cross-model atomic write

```ts title="app/services/accounts_service.ts"
import db from '@adonisjs/lucid/services/db'
import User from '#models/user'
import Wallet from '#models/wallet'

export default class AccountsService {
  async create(payload: { email: string; fullName: string; initialDeposit?: number }) {
    return db.transaction(async (trx) => {
      const user = new User()
      user.email = payload.email
      user.useTransaction(trx)
      await user.save()

      await user.related('profile').create({ fullName: payload.fullName })

      const wallet = await Wallet.findByOrFail({ currency: 'USD' }, { client: trx })
      wallet.balance = wallet.balance + (payload.initialDeposit ?? 0)
      await wallet.save()

      return user
    })
  }
}
```

### Defer side effects until commit

```ts title="app/services/orders_service.ts"
import db from '@adonisjs/lucid/services/db'
import logger from '@adonisjs/core/services/logger'
import mail from '@adonisjs/mail/services/main'
import Order from '#models/order'

export default class OrdersService {
  async place(payload: { customerId: number; customerEmail: string }) {
    return db.transaction(async (trx) => {
      const order = new Order()
      order.useTransaction(trx)
      order.merge(payload)
      await order.save()

      trx.after('commit', async () => {
        try {
          await mail.send((message) => {
            message
              .to(order.customerEmail)
              .subject('Order received')
              .text(`Order #${order.id} received`)
          })
        } catch (error) {
          logger.error({ err: error, orderId: order.id }, 'order confirmation mail failed')
        }
      })

      trx.after('rollback', () => {
        logger.warn({ customerId: order.customerId }, 'order creation rolled back')
      })

      return order
    })
  }
}
```

### Savepoint within a larger transaction

Each row runs in its own savepoint. A failed row rolls back only that row; the outer transaction keeps every successful row plus the error log rows.

```ts title="app/services/imports_service.ts"
import db from '@adonisjs/lucid/services/db'
import Product from '#models/product'

export default class ImportsService {
  async importBatch(rows: { sku: string; price: number }[]) {
    await db.transaction(async (trx) => {
      for (const row of rows) {
        try {
          await trx.transaction(async (savepoint) => {
            const product = new Product()
            product.useTransaction(savepoint)
            product.merge(row)
            await product.save()
          })
        } catch (error) {
          await trx
            .table('import_errors')
            .insert({ sku: row.sku, error: String(error) })
        }
      }
    })
  }
}
```

### Transaction on a non-default connection

`Model.transaction(...)` routes to `static connection`; every query inside runs on that connection.

```ts title="app/models/analytics_event.ts"
import { AnalyticsEventSchema } from '#database/schema'

export default class AnalyticsEvent extends AnalyticsEventSchema {
  static connection = 'analytics'
}
```

```ts title="app/listeners/record_signup_analytics.ts"
import AnalyticsEvent from '#models/analytics_event'
import type UserRegistered from '#events/user_registered'

export default class RecordSignupAnalytics {
  async handle(registration: UserRegistered) {
    await AnalyticsEvent.transaction(async (trx) => {
      const analyticsEvent = new AnalyticsEvent()
      analyticsEvent.useTransaction(trx)
      analyticsEvent.merge({ userId: registration.user.id, kind: 'signup' })
      await analyticsEvent.save()

      const counter = await AnalyticsEvent.findByOrFail(
        { kind: 'signup_counter' },
        { client: trx }
      )
      counter.total = counter.total + 1
      await counter.save()
    })
  }
}
```
