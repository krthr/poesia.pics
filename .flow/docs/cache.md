# Cache

## Contents

Read when repeated reads or computations can be reused, or when a write must invalidate previously cached data.

- Reuse an expensive database query, API response, or computed value
- Keep hot reads fast in each process while sharing cached values across servers
- Prevent entity, list, and derived caches from staying stale after a write
- Keep cache keys consistent across every caller in a feature
- Give recently changed and stable values different lifetimes
- Continue serving stale data while a slow or failing source refreshes

## Recommended Defaults

- Inspect `config/cache.ts` before writing cache code. It defines the default store, every name accepted by `cache.use(...)`, each store's L1/L2 layers and bus, and global TTL, grace, and timeout defaults.
- Import the configured singleton from `@adonisjs/cache/services/main`.
- Use `getOrSet({ key, factory, ttl })` for cache-aside reads. It coalesces concurrent factory work for the same key within the current application process.
- Build stable keys from the operation's purpose and every input that changes its result. Normalize user-supplied key parts and never include secrets.
- Cache plain JSON-serializable values. Serialize Lucid models, paginators, dates, and other rich objects into the response shape the caller needs before returning them from the factory.
- Use a finite `ttl` unless the value is truly immutable. The global or store default from `config/cache.ts` applies when an operation omits it.
- Invalidate affected entries only after the source-of-truth write succeeds. After a database transaction, invalidate after commit.
- Delete a known entity key directly. Use a small number of stable tags when one mutation affects an unknown set of list, aggregate, or derived keys.
- Define every reusable application namespace once in `start/cache.ts`, export it, and import that export wherever the feature caches data.
- Keep namespaces static and feature-oriented. Put tenant IDs, user IDs, pagination, filters, and other dynamic dimensions in the key inside that namespace.
- Use a multi-tier store for hot shared data in production: an in-memory L1 provides process-local speed and a shared L2 provides cross-process storage.
- Add `drivers.redisBus(...)` whenever an L1 + L2 store runs in multiple application processes or servers. The bus tells other processes to evict L1 entries after writes, deletes, expiration, and clears.

## Valid Alternatives

- Use `get({ key })` and `set({ key, value, ttl })` separately when the workflow genuinely cannot use a factory and does not require atomic cache-aside behavior.
- Use `cache.use('<store>')` when the operation intentionally needs a non-default store already defined in `config/cache.ts`.
- Omit the bus when an L1 + L2 store can only ever run in one application process.
- Use the factory context's `ctx.setOptions({ ttl })` when the correct lifetime can only be known after fetching the value. Keep a fixed operation or store TTL when the value does not determine its own freshness.
- Use `grace` with `timeout` and `graceBackoff` when stale data is safer than waiting for or failing an expensive dependency refresh.
- Use `forceFresh: true` when an explicit refresh operation must run the factory even while the cached value is fresh.
- Return `ctx.skip()` from a `getOrSet` factory when a valid result should be returned to the caller but must not be cached.
- Use `expire({ key })` instead of `delete({ key })` when the entry's stale value should remain available during its configured grace period.
- Use `setForever` or `getOrSetForever` only for immutable values or when the same feature owns a reliable invalidation path.

## Avoid By Default

- Do not build application caches with `Map`, module variables, direct Redis commands, or direct BentoCache instances; use the configured AdonisJS cache service.
- Do not split a normal cache-aside read into `get`, compute, and `set`; use `getOrSet` so concurrent misses in one process share factory work.
- Do not cache Lucid model instances, query builders, `HttpContext`, services, streams, or class instances. Cache their plain serialized data.
- Do not use request URLs or raw JSON as keys. Construct short, deterministic keys with an explicit feature prefix.
- Do not scatter `cache.namespace(...)` calls across services and controllers; import the namespace exported by `start/cache.ts`.
- Do not create an unbounded namespace per user, tenant, or resource. Export stable feature namespaces and keep dynamic identity in their keys.
- Do not cache authorization decisions, authenticated request state, or one-time security tokens as ordinary reusable data.
- Do not use `clear()` or `clearAll()` in a normal mutation path. Delete exact keys or invalidate feature tags.
- Do not use a memory-only store as shared state across multiple processes or servers.
- Do not deploy a multi-tier L1 + L2 store across multiple processes without a bus; other processes can keep serving stale values from their L1 caches.
- Do not add many per-entry tags. Tag validation adds work to every retrieval; prefer a few stable invalidation groups.
- Do not treat `pull` as an atomic one-time-token redemption mechanism. It performs a read followed by a delete; enforce single use with transactional persistent state or a lock.

## Invalid Patterns

- Do not call `cache.get('key')`, `cache.set('key', value, ttl)`, or `cache.delete('key')`. These methods take option objects.
- Do not call `cache.pull({ key })`. `pull` is the exception and takes the key string directly: `cache.pull(key)`.
- Do not return `undefined` from a `getOrSet` factory. BentoCache raises `E_UNDEFINED_VALUE`; return `ctx.skip()` when the result should not be cached.
- Do not assume `get({ key, defaultValue })` populates the cache. It only returns the fallback for that miss; use `getOrSet` to compute and store a value.
- Do not assume stampede protection is a distributed lock. It coalesces same-key factories inside each application process, not across every server.
- Do not treat the bus as another cache layer or expect it to replicate values. It publishes invalidations; a later miss reads the current value from L2.
- Do not write separate L1 and L2 access code. Use the normal cache methods; BentoCache owns lookup, promotion, writes, and invalidation across the configured layers.
- Do not assume invalidating multiple tags requires an entry to have every tag. An entry is invalid when any one of its tags is invalidated.
- Do not pass a store name that is absent from `config/cache.ts`; configured store names are type-checked.
- Do not assume a namespace creates or owns a new cache connection. It wraps the selected store with a key prefix and reuses that store's underlying drivers, clients, memory cache, and bus.
- Do not call the deprecated `ctx.setTtl(...)`; use `ctx.setOptions({ ttl })`.
- Do not pass `grace`, `timeout`, or `tags` to `ctx.setOptions(...)`. It accepts `ttl`, `skipL2Write`, and `skipBusNotify`; use `ctx.setTags(...)` for dynamic tags.
- Do not expect adaptive options to run on a cache hit. The factory context exists only when `getOrSet` executes its factory for a miss or refresh.

## Recipes

### Configure a multi-tier store for multiple app instances

Inspect the existing stores and connection names in `config/cache.ts` first. Preserve the app's selected shared L2 driver; the following Redis shape shows the required layer and bus composition.

```ts title="config/cache.ts"
import { defineConfig, drivers, store } from '@adonisjs/cache'

const cacheConfig = defineConfig({
  default: 'default',
  stores: {
    default: store()
      .useL1Layer(drivers.memory())
      .useL2Layer(drivers.redis({ connectionName: 'main' }))
      .useBus(drivers.redisBus({ connectionName: 'main' })),
  },
})

export default cacheConfig

declare module '@adonisjs/cache/types' {
  interface CacheStores extends InferStores<typeof cacheConfig> {}
}
```

On a read, BentoCache checks L1 first, then L2, and promotes an L2 hit into L1. Writes update both layers. The bus sends only invalidations to other instances, so their next read reloads the value from L2. Application code continues using the ordinary `cache` methods.

### Define the application's cache namespaces

```ts title="start/cache.ts"
import cache from '@adonisjs/cache/services/main'

export const newsCache = cache.namespace('news')
export const productsCache = cache.namespace('products')
```

`namespace()` does not open another connection. BentoCache memoizes the namespaced stack and its drivers reuse the selected store's underlying resources. Add each feature namespace to this file instead of recreating its name at call sites.

When a namespace intentionally belongs to a non-default store, bind the configured store before creating it:

```ts title="start/cache.ts"
import cache from '@adonisjs/cache/services/main'

export const metricsCache = cache.use('memoryOnly').namespace('metrics')
```

Use `memoryOnly` only when that exact store exists in `config/cache.ts`.

### Adapt the TTL to the fetched value

```ts title="app/controllers/news_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'
import NewsItem from '#models/news_item'
import { newsCache } from '#start/cache'

export default class NewsController {
  async show({ params }: HttpContext) {
    return newsCache.getOrSet({
      key: params.id,
      factory: async (ctx) => {
        const newsItem = await NewsItem.findOrFail(params.id)

        ctx.setOptions({
          ttl: newsItem.hasBeenUpdatedRecently ? '5 minutes' : '2 days',
        })

        return newsItem.serialize()
      },
    })
  }
}
```

`setOptions` changes the options used to cache this factory result. It does not modify an entry that was returned as a cache hit.

### Cache a serialized entity

```ts title="app/controllers/products_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'
import Product from '#models/product'
import { productsCache } from '#start/cache'

export default class ProductsController {
  show({ params }: HttpContext) {
    return productsCache.getOrSet({
      key: `item:${params.id}`,
      ttl: '10 minutes',
      factory: async () => {
        const product = await Product.findOrFail(params.id)
        return product.serialize()
      },
    })
  }
}
```

Every input that changes the result belongs in the key. The factory returns plain data, not a live model instance.

### Cache a collection and invalidate after a mutation

```ts title="app/controllers/products_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'
import Product from '#models/product'
import { productsCache } from '#start/cache'
import { updateProductValidator } from '#validators/product'

export default class ProductsController {
  index() {
    return productsCache.getOrSet({
      key: 'featured',
      ttl: '5 minutes',
      tags: ['products'],
      factory: async () => {
        const products = await Product.query().where('isFeatured', true)
        return products.map((product) => product.serialize())
      },
    })
  }

  async update({ params, request }: HttpContext) {
    const payload = await request.validateUsing(updateProductValidator)
    const product = await Product.findOrFail(params.id)
    product.merge(payload)
    await product.save()

    await productsCache.delete({ key: `item:${product.id}` })
    await productsCache.deleteByTag({ tags: ['products'] })

    return product
  }
}
```

The mutation deletes its known entity key directly, then invalidates every collection entry tagged with `products`, only after persistence succeeds.

### Serve stale data during a slow refresh

```ts title="app/controllers/exchange_rates_controller.ts"
import cache from '@adonisjs/cache/services/main'

export default class ExchangeRatesController {
  index() {
    return cache.getOrSet({
      key: 'exchange-rates:usd',
      ttl: '5 minutes',
      grace: '1 hour',
      timeout: '200ms',
      graceBackoff: '30 seconds',
      factory: () => fetchExchangeRates('USD'),
    })
  }
}
```

During the grace window, a slow refresh returns the stale value after the soft timeout. A failed refresh keeps serving stale data and `graceBackoff` delays the next attempt.

### Skip caching an absent value

```ts title="app/controllers/releases_controller.ts"
import Release from '#models/release'
import cache from '@adonisjs/cache/services/main'

export default class ReleasesController {
  show() {
    return cache.getOrSet({
      key: 'releases:current',
      ttl: '5 minutes',
      factory: async (ctx) => {
        const release = await Release.query().where('isCurrent', true).first()

        if (!release) {
          return ctx.skip()
        }

        return release.serialize()
      },
    })
  }
}
```

`ctx.skip()` returns `undefined` to this caller without writing an undefined cache value.

### Use a configured non-default store

```ts title="app/controllers/metrics_controller.ts"
import cache from '@adonisjs/cache/services/main'

const memoryCache = cache.use('memoryOnly')

export default class MetricsController {
  index() {
    return memoryCache.getOrSet({
      key: 'live-metrics',
      ttl: '10 seconds',
      factory: () => collectLiveMetrics(),
    })
  }
}
```

Use `memoryOnly` only when that exact store exists in `config/cache.ts`. Otherwise choose one of the store names declared by the app.
