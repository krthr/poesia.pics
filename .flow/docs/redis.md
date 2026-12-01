# Redis

`@adonisjs/redis` is not installed in this app.

Before installing it, use the package that owns the requested workflow when applicable:

- Application caching — follow `cache.md`.
- Rate limiting or attempt counters — follow `limiter.md`.
- Cross-process mutual exclusion — follow `lock.md`.
- Sessions, durable jobs, or browser live updates — use the corresponding AdonisJS package.

Use `@adonisjs/redis` directly only when the app needs custom Redis data structures, commands, or server-to-server Pub/Sub.

Install Redis with the app's package manager:

```bash
npm install @adonisjs/redis
```

Configure the package:

```bash
node ace configure @adonisjs/redis
```

This publishes `config/redis.ts`, defines Redis environment variables in `start/env.ts`, and registers the service provider.

Then re-run:

```bash
npx @adonisplus/flow install
```

After that, read the real `redis.md` emitted by Flow. Its first step is to inspect `config/redis.ts` before choosing a connection or writing commands.
