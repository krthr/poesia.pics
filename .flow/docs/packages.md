# Supported AdonisJS packages

When a required harness doc is missing from this folder, find the entry below whose `Owns docs` list contains the missing filename. The corresponding package is not installed in this app.

When a doc is owned by more than one package (e.g. `authorization.md` is owned by both `@adonisjs/bouncer` and `@adonisplus/permissions`), surface every option to the user and let them pick.

## @adonisjs/core (v7.x)

- Purpose: Framework core. Routing, HTTP context, request, controllers, middleware, services, events, application commands, generated code and warmup, cryptography, response, exception handling, transformers, design system, and testing helpers.
- Install: Always installed in every AdonisJS app. If missing, the project is not an AdonisJS app.
- Owns docs: `routing.md`, `http-context.md`, `request.md`, `url-builder.md`, `middleware.md`, `services.md`, `events.md`, `commands.md`, `codegen.md`, `cryptography.md`, `controllers.md`, `response.md`, `exception-handling.md`, `transformers.md`, `design-system.md`, `testing.md`

## @adonisjs/drive (v4.x)

- Purpose: File storage abstraction. Uploads, persistence, serving public and private files.
- Install: `node ace add @adonisjs/drive`
- Owns docs: `file-uploads.md`

## @adonisjs/auth (v10.x)

- Purpose: Authentication. Guards, route protection, accessing the signed-in user.
- Install: `node ace add @adonisjs/auth`
- Owns docs: `authentication.md`

## @adonisjs/mail (v10.x)

- Purpose: Email sending. Mailer setup, sending and queueing emails, reusable mail classes, mail testing.
- Install: `node ace add @adonisjs/mail`
- Owns docs: `mail.md`

## @adonisjs/session (v8.x)

- Purpose: Session storage. Request-to-request state, flash messages, old input, intended URLs, session regeneration.
- Install: `node ace add @adonisjs/session`
- Owns docs: `session.md`

## @adonisjs/redis (v10.x)

- Purpose: Managed Redis connections for application-specific data structures, atomic operations, Pub/Sub, and Redis health checks.
- Install: `npm install @adonisjs/redis`, then `node ace configure @adonisjs/redis`.
- Owns docs: `redis.md`

## @adonisjs/limiter (v3.x)

- Purpose: HTTP and application-operation rate limiting. Route throttles, credential penalties, multi-dimensional limits, and expensive-operation quotas.
- Install: `npm install @adonisjs/limiter`, then `node ace configure @adonisjs/limiter --store=<database|redis>`.
- Owns docs: `limiter.md`

## @adonisjs/cache (v2.x)

- Purpose: Application caching. Cache-aside reads, multi-tier stores, targeted invalidation, namespaces, tags, and resilient refreshes.
- Install: `npm install @adonisjs/cache`, then `node ace configure @adonisjs/cache` and select the agreed driver.
- Owns docs: `cache.md`

## @adonisjs/lock (v2.x)

- Purpose: Atomic application locks. Cross-process coordination, immediate or bounded acquisition, ownership, and safe expiry.
- Install: `npm install @adonisjs/lock`, then `node ace configure @adonisjs/lock --store=<database|redis|dynamodb>`.
- Owns docs: `lock.md`

## @outloud/adonis-scheduler (v1.x)

- Purpose: Recurring application tasks. Cron schedules, task discovery, dedicated scheduler processes, overlap prevention, graceful shutdown, and failure reporting.
- Install: `npm install @outloud/adonis-scheduler`, then `node ace configure @outloud/adonis-scheduler`.
- Owns docs: `scheduler.md`

## @adonisjs/transmit (v3.x)

- Purpose: Server-Sent Events for ephemeral server-to-browser updates. Route registration, broadcasting, private channels, multi-instance synchronization, and server-side tests.
- Install: `npm install @adonisjs/transmit`, then `node ace configure @adonisjs/transmit`.
- Owns docs: `transmit.md`

## @adonisjs/transmit-client (v1.x)

- Purpose: Browser client for an AdonisJS Transmit server. Shared connections, subscriptions, authentication hooks, reconnect recovery, and React/Vue lifecycle integration.
- Install: Install `@adonisjs/transmit-client` with the package manager in the workspace that owns the browser code. This package has no Ace configure hook.
- Owns docs: `transmit-client.md`

## @adonisjs/bouncer (v4.x)

- Purpose: Authorization via policies. Contextual checks like "only creator can delete this resource".
- Install: `node ace add @adonisjs/bouncer`
- Owns docs: `authorization.md`

## @adonisplus/permissions (v0.x)

- Purpose: Authorization via permission keys (RBAC). Coarse role/permission gating.
- Install: `node ace add @adonisplus/permissions`
- Owns docs: `authorization.md`
- Supersedes: `@adonisjs/bouncer`

## @adonisplus/persona (v0.x)

- Purpose: User account operations. Email verification and change, password reset, two-factor authentication, passkeys, social identity linking, and password policy, leaked-password, and disposable-email validation.
- Install: `npm install @adonisplus/persona`, then `node ace configure @adonisplus/persona`. The package is served from the AdonisJS Plus registry, so the app's `.npmrc` must route `@adonisplus` to it.
- Owns docs: `email-management.md`, `password-management.md`, `two-factor.md`, `passkeys.md`, `social-identity.md`, `credential-validation.md`

## @adonisjs/inertia (v4.x and v5.x)

- Purpose: Inertia adapter for AdonisJS. Inertia pages, props, layouts, and frontend data flow for React and Vue apps.
- Install: `node ace add @adonisjs/inertia`
- Owns docs: `frontend.md` (Inertia React or Inertia Vue stacks only)

## edge.js (v6.x)

- Purpose: Edge templating engine. Server-rendered `.edge` views, layouts, components, slots, and the AdonisJS view layer for Hypermedia apps.
- Install: Bundled with the AdonisJS Hypermedia starter kit. Also present in Inertia apps for the root document and email templates.
- Owns docs: `frontend.md` (Hypermedia stack only), `edge-syntax.md`

## @adonisjs/lucid (v22.x)

- Purpose: ORM + database migrations. Lucid models, relationships, query builder, transactions, pagination, schema rules.
- Install: `node ace add @adonisjs/lucid`
- Owns docs: `migrations.md`, `model-relationships.md`, `models.md`, `query-builder.md`, `schema-rules.md`, `transactions.md`, `pagination.md`

## @vinejs/vine (v4.x)

- Purpose: Validation. Validators for request bodies and uploaded files.
- Install: `node ace add @vinejs/vine`
- Owns docs: `validation.md`
