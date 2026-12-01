# Code generation and application warmup

## Contents

Read when generated indexes or types under `.adonisjs/` might be stale.

- Verify application changes without a development server running
- Add, remove, or rename files represented by generated barrels or types
- Add or change routes consumed by route-derived types
- Switch branches, finish a rebase, or resolve generated-file conflicts
- Add operational work to a service provider `start` hook

## Recommended Defaults

- Run `node ace codegen` before linting and typechecking application changes when the development server is not keeping generated output current.
- Run codegen after switching branches, completing a rebase, or resolving source conflicts. Treat a codegen failure as a failed verification gate.
- Keep `.adonisjs/` committed. It is generated source consumed by TypeScript and the production build, not a disposable cache or build directory.
- Let codegen own every file under `.adonisjs/`. Resolve the source tree, regenerate, and commit the resulting output instead of editing generated entries by hand.
- Keep development dependencies installed while running codegen. The command is provided by `@adonisjs/assembler`, which is normally a development dependency.
- Keep framework registration independent of application mode. Provider `start` hooks and preload files run during warmup, and codegen needs the assembled application to match the application that runs.
- Guard only operational side effects in provider `start` hooks with `this.app.getMode() !== 'run'`. Move work that should begin only after startup to `ready` when possible.

## Valid Alternatives

- Rely on the development server during active development; it refreshes both file-based and route-based output continuously.
- Run codegen explicitly in CI after installing development dependencies and before linting, typechecking, testing, building, or pruning development dependencies.

## Avoid By Default

- Do not rely on the test runner or production bundler to refresh route-derived types. They refresh file-based output only; run codegen for the complete refresh.
- Do not start workers, create timers, send emails, update recurring schedules, or open long-lived connections unconditionally in a provider `start` hook. Codegen executes that hook in warmup mode, and provider `shutdown` hooks do not run afterward.

## Invalid Patterns

- Do not add `.adonisjs/` to `.gitignore` or delete it after verification. A fresh checkout must contain the generated modules required to typecheck and build.
- Do not resolve conflicts inside generated barrels or declarations entry by entry. Resolve application source conflicts, run codegen, and stage the regenerated directory.
- Do not guard route, binding, middleware, preload, or event-listener registration by application mode. The generated types would describe a different application from the one that runs.
- Do not assume the `codegen` command starts the HTTP server or reaches application readiness. It writes file-based output, warms the application, writes route-derived output, and exits without running provider `ready` or `shutdown` hooks.

## Recipes

### Refresh generated output before verification

Codegen writes file-based barrels and declarations first, then warms the application and writes route-derived types.

```bash
node ace codegen
npm run lint
npm run typecheck
```

### Resolve generated-file conflicts

Finish resolving application source files before regenerating. Stage `.adonisjs/` together with the source changes.

```bash
node ace codegen
git add .adonisjs/
```

### Keep provider side effects out of warmup

Provider `start` hooks run during codegen. Only the operational schedule belongs behind the mode guard; any route, binding, middleware, or event-listener registration in the same provider must stay outside it.

```ts title="providers/scheduler_provider.ts"
import CleanupExpiredSessions from '#jobs/cleanup_expired_sessions'
import type { ApplicationService } from '@adonisjs/core/types'

export default class SchedulerProvider {
  #app: ApplicationService

  constructor(app: ApplicationService) {
    this.#app = app
  }

  async start() {
    if (this.#app.getMode() !== 'run') {
      return
    }

    await CleanupExpiredSessions.schedule({ retentionDays: 30 })
      .id('cleanup-expired-sessions')
      .cron('0 0 * * *')
      .timezone('UTC')
      .run()
  }
}
```
