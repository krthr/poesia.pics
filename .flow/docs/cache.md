# Cache

`@adonisjs/cache` is not installed in this app.

Do not implement application caching with a `Map`, module variables, direct Redis commands, or a direct BentoCache instance.

Ask the user which L2 driver to configure:

- `redis` — shared cache for multi-process deployments; requires `@adonisjs/redis` to be installed and configured.
- `database` — shared SQL-backed cache; requires `@adonisjs/lucid` to be installed and configured.
- `file` — local filesystem cache for a single host.
- `dynamodb` — shared DynamoDB cache; requires `@aws-sdk/client-dynamodb` and an existing table.

Ensure the selected driver's dependency and infrastructure are ready first.

Then install Cache with the app's package manager:

```bash
npm install @adonisjs/cache
```

Configure Cache:

```bash
node ace configure @adonisjs/cache
```

The Cache v2 configure hook currently asks an interactive driver question and does not accept a `--driver` flag. Select the driver agreed with the user; do not invent a non-interactive flag.

Then re-run:

```bash
npx @adonisplus/flow install
```

After that, read the real `cache.md` emitted by Flow and follow its path. Its first step is to inspect `config/cache.ts` for the app's configured stores and options.
