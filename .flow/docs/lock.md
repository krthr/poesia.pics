# Atomic Locks

`@adonisjs/lock` is not installed in this app.

Do not implement application locks with module variables, a process mutex, direct Redis commands, database polling, or a direct `@verrou/core` instance.

Ask the user which shared store to configure:

- `database` — use the app's SQL database; requires `@adonisjs/lucid` to be installed and configured.
- `redis` — use the app's Redis service; requires `@adonisjs/redis` to be installed and configured.
- `dynamodb` — use a DynamoDB table; requires `@aws-sdk/client-dynamodb` and an explicit client and table configuration.

Ensure the selected store dependency and infrastructure are ready first.

Then install Lock with the app's package manager:

```bash
npm install @adonisjs/lock
```

Configure Lock non-interactively with the selected store:

```bash
node ace configure @adonisjs/lock --store=<database|redis|dynamodb>
```

For the database store, run the generated migration. For DynamoDB, install `@aws-sdk/client-dynamodb` and complete the generated store entry with a `DynamoDBClient` and table name.

Inspect `config/lock.ts` for the generated stores and `start/env.ts` for `LOCK_STORE`. Keep the generated memory store for isolated tests, but do not select it for multi-process coordination.

Then re-run:

```bash
npx @adonisplus/flow install
```

After that, read the real `lock.md` emitted by Flow and follow its path.
